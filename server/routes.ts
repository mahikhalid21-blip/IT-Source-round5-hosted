import { hostedDemo, staffOnly, storageEnabled } from './demoSafety';
import { pool } from './db';
import type { Express } from "express";
import { createServer, type Server } from "http";
import crypto from "crypto";
import net from "net";
import { z } from "zod";
import { storage } from "./storage";
import * as bcrypt from "bcrypt";
import OpenAI from "openai";
import rateLimit from "express-rate-limit";
import { PostgresRateLimitStore, isAccountLocked, recordFailedAttempt, clearFailedAttempts } from "./authThrottle";
import {
  insertTenantSchema, insertBranchSchema, insertUserSchema,
  insertDeviceSchema, insertTicketSchema, insertTicketMessageSchema,
  insertCsatRatingSchema, insertEngineerRatingSchema, insertSparePartSchema,
  insertSlaRuleSchema, insertNotificationSchema,
  insertEngineerCompanyAssignmentSchema, insertPayrollSlipSchema, insertPayrollDeductionSchema,
  insertPayrollAllowanceSchema, insertEmployeeEvaluationSchema,
  insertTenantAlertSchema,
  insertTicketEventSchema, insertTicketRatingSchema,
  insertDevicesInventorySchema,
  tickets,
  insertDirectMessageSchema,
  insertCompanyReportSchema,
  insertNetworkPingTargetSchema,
  insertProjectSchema,
} from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";
import { sendNewTicketNotification, sendTicketAssignmentNotification, sendSecretaryEmail } from "./services/emailService";
import { rlsMiddleware } from "./middleware/rls";
import { sendPushNotification, getVapidPublicKey } from "./services/pushService";
import { runSlaBreachSweep } from "./services/slaSweep";
import { notifyNewTicket } from "./whatsapp";

// Rate limiter for login endpoint - max 5 attempts per 15 minutes
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  store: new PostgresRateLimitStore("login-ip"),
  message: { error: "Too many login attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
});

let openai: OpenAI | undefined;
function getOpenAI(): OpenAI {
  if (process.env.AI_ENABLED !== "1") throw new Error("AI is disabled for this demo.");
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("AI service is not configured.");
  return openai ??= new OpenAI({
    apiKey,
    baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  });
}

function computeSlaDueDates(priority: string): { slaResponseDueAt: Date; slaResolveDueAt: Date } {
  const now = new Date();
  const responseHours: Record<string, number> = { critical: 1, high: 4, medium: 8, low: 24 };
  const resolveHours: Record<string, number> = { critical: 4, high: 8, medium: 24, low: 72 };
  const rh = responseHours[priority] || 8;
  const rvh = resolveHours[priority] || 24;
  return {
    slaResponseDueAt: new Date(now.getTime() + rh * 60 * 60 * 1000),
    slaResolveDueAt: new Date(now.getTime() + rvh * 60 * 60 * 1000),
  };
}

// Resolve due dates from the stored configurable SLA rules (sla_rules table).
// Falls back to the built-in priority defaults when no rule matches or the
// lookup fails, so ticket creation never breaks on SLA configuration.
async function resolveSlaDueDates(priority: string): Promise<{ slaResponseDueAt: Date; slaResolveDueAt: Date }> {
  try {
    const rules = await storage.getSlaRules();
    const rule = rules.find((r) => r.priority === priority);
    if (rule) {
      const now = Date.now();
      return {
        slaResponseDueAt: new Date(now + rule.responseTimeHours * 60 * 60 * 1000),
        slaResolveDueAt: new Date(now + rule.resolutionTimeHours * 60 * 60 * 1000),
      };
    }
  } catch (error) {
    console.error("SLA rule lookup failed, using built-in defaults:", error);
  }
  return computeSlaDueDates(priority);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup Replit Auth (for social login with Google, GitHub, etc.)
  await setupAuth(app);
  registerAuthRoutes(app);
  
  // Setup Object Storage for file uploads
  // File API is registered after the authenticated request context below.
  
  // Apply Row Level Security middleware for tenant data isolation
  // One transaction and non-owner RLS role per authenticated request
  app.use("/api", rlsMiddleware);
  registerObjectStorageRoutes(app);
  
  // ============================================================================
  // PUBLIC ENDPOINTS (No authentication required - for login page)
  // ============================================================================
  
  // Get all tenants for login page department selection
  app.get("/api/public/tenants", async (req, res) => {
    if (hostedDemo) return res.status(403).json({ error: "Company directory is private in hosted demos" });
    try {
      const tenants = await storage.getTenants();
      // Return only basic info for public display
      const publicTenants = tenants.map(t => ({
        id: t.id,
        name: t.name,
        status: t.status
      })).filter(t => t.status === 'active');
      res.json(publicTenants);
    } catch (error) {
      console.error("Get public tenants error:", error);
      res.status(500).json({ error: "Failed to fetch tenants" });
    }
  });

  // Get user count by tenant (secure - no user details exposed)
  app.get("/api/public/tenants/:tenantId/user-count", async (req, res) => {
    if (hostedDemo) return res.status(403).json({ error: "Company directory is private in hosted demos" });
    try {
      const users = await storage.getUsers(req.params.tenantId);
      const activeCount = users.filter(u => u.status === 'active').length;
      res.json({ count: activeCount });
    } catch (error) {
      console.error("Get tenant user count error:", error);
      res.status(500).json({ error: "Failed to fetch user count" });
    }
  });

  // Create a new user from login page (public registration)
  app.post("/api/public/register", async (req, res) => {
    if (hostedDemo) return res.status(403).json({ error: "Public registration is disabled. Ask the demo administrator." });
    try {
      const { tenantId, name, username, password, role } = req.body;
      
      if (!tenantId || !name || !username || !password) {
        return res.status(400).json({ error: "All fields are required" });
      }
      
      // Check if tenant exists and is active
      const tenant = await storage.getTenant(tenantId);
      if (!tenant || tenant.status !== 'active') {
        return res.status(400).json({ error: "Invalid department" });
      }
      
      // Check if username already exists
      const existingUser = await storage.getUserByUsername(username);
      if (existingUser) {
        return res.status(400).json({ error: "Username already exists" });
      }
      
      // Only allow employee role for public registration
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await storage.createUser({
        tenantId,
        name,
        username,
        email: `${username}@temp.local`, // Generate placeholder email
        password: hashedPassword,
        role: 'employee', // Force employee role for public registration
        status: 'active',
        isSystemAdmin: false,
        isEngineer: false
      });
      
      const { password: _, ...userWithoutPassword } = user;
      res.status(201).json(userWithoutPassword);
    } catch (error) {
      console.error("Public register error:", error);
      res.status(500).json({ error: "Failed to create user" });
    }
  });

  // ============================================================================
  // AUTHENTICATION
  // ============================================================================
  
  app.post("/api/auth/login", loginRateLimiter, async (req: any, res) => {
    try {
      const { username, password, rememberMe } = req.body;
      const clientIp = req.ip || req.headers['x-forwarded-for'] || 'unknown';
      
      if (typeof username !== "string" || !username || username.length > 254 || typeof password !== "string" || !password || password.length > 256) {
        return res.status(400).json({ error: "Username and password are required" });
      }

      // Check if account is locked due to too many failed attempts
      if (await isAccountLocked(username)) {
        console.log(`Login blocked - account locked: ${username} from IP: ${clientIp}`);
        return res.status(401).json({ error: "Invalid username or password" });
      }

      // Try to find user by username or email
      let user = await storage.getUserByUsername(username);
      if (!user) {
        user = await storage.getUserByEmail(username);
      }
      
      // Use same error for user not found and wrong password (prevent enumeration)
      if (!user) {
        await recordFailedAttempt(username);
        console.log(`Login failed - user not found: ${username} from IP: ${clientIp}`);
        return res.status(401).json({ error: "Invalid username or password" });
      }

      // Check if user is active
      if (user.status !== 'active') {
        await recordFailedAttempt(username);
        console.log(`Login failed - inactive account: ${username} from IP: ${clientIp}`);
        return res.status(401).json({ error: "Invalid username or password" });
      }

      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        await recordFailedAttempt(username);
        console.log(`Login failed - wrong password: ${username} from IP: ${clientIp}`);
        return res.status(401).json({ error: "Invalid username or password" });
      }

      // Successful login - clear failed attempts
      await clearFailedAttempts(username);
      console.log(`Login successful: ${username} from IP: ${clientIp}`);

      // Set session data
      req.session.userId = user.id;
      req.session.isEngineer = user.isEngineer || user.role === 'engineer';
      req.session.isSystemAdmin = user.isSystemAdmin;
      req.session.role = user.role;
      req.session.tenantId = user.tenantId;
      req.session.rememberMe = !!rememberMe;

      // If "Remember Me" is checked, extend the session cookie to 30 days
      if (rememberMe) {
        req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
      }

      const { password: _, ...userWithoutPassword } = user;
      
      // Explicitly save session before responding to ensure it's persisted
      req.session.save((err: any) => {
        if (err) {
          console.error("Session save error:", err);
          return res.status(500).json({ error: "Failed to create session" });
        }
        console.log(`Session saved for ${username}: isEngineer=${req.session.isEngineer}, role=${req.session.role}, rememberMe=${rememberMe}`);
        res.json({ user: userWithoutPassword });
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "An error occurred. Please try again." });
    }
  });

  app.get("/api/auth/me", async (req: any, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }
    const { password: _, ...userWithoutPassword } = user;
    res.json({ user: userWithoutPassword });
  });

  // Logout endpoint
  app.post("/api/auth/logout", async (req: any, res) => {
    req.session.destroy((err: any) => {
      if (err) {
        return res.status(500).json({ error: "Failed to logout" });
      }
      res.clearCookie("connect.sid");
      res.json({ success: true });
    });
  });

  // ============================================================================
  // PUSH NOTIFICATIONS
  // ============================================================================

  const pushSubscriptionSchema = z.object({
    subscription: z.object({
      endpoint: z.string().url(),
      keys: z.object({
        p256dh: z.string().min(1),
        auth: z.string().min(1),
      }),
    }),
    userAgent: z.string().optional(),
    deviceToken: z.string().min(1),
  });

  app.get("/api/push/vapid-public-key", async (req: any, res) => {
    if (!req.session.deviceToken) {
      req.session.deviceToken = crypto.randomBytes(32).toString("hex");
    }
    res.json({ 
      publicKey: getVapidPublicKey(),
      deviceToken: req.session.deviceToken 
    });
  });

  app.post("/api/push/subscribe", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const parsed = pushSubscriptionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid subscription data", details: parsed.error.format() });
      }

      const { subscription, userAgent, deviceToken } = parsed.data;

      if (deviceToken !== req.session.deviceToken) {
        return res.status(403).json({ error: "Invalid device token" });
      }

      const existing = await storage.getPushSubscriptionByEndpoint(subscription.endpoint);
      if (existing) {
        if (existing.userId !== req.session.userId) {
          return res.status(403).json({ error: "Subscription belongs to another user" });
        }
        return res.json({ success: true, message: "Already subscribed" });
      }

      await storage.createPushSubscription({
        userId: req.session.userId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent || null,
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Push subscribe error:", error);
      res.status(500).json({ error: "Failed to subscribe" });
    }
  });

  app.post("/api/push/unsubscribe", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const { endpoint } = req.body;
      if (endpoint) {
        const existing = await storage.getPushSubscriptionByEndpoint(endpoint);
        if (existing && existing.userId !== req.session.userId) {
          return res.status(403).json({ error: "Cannot unsubscribe another user's device" });
        }
        await storage.deletePushSubscription(endpoint);
      } else {
        await storage.deletePushSubscriptionsByUser(req.session.userId);
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Push unsubscribe error:", error);
      res.status(500).json({ error: "Failed to unsubscribe" });
    }
  });

  app.get("/api/push/status", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const subscriptions = await storage.getPushSubscriptions(req.session.userId);
      res.json({ 
        subscribed: subscriptions.length > 0,
        subscriptionCount: subscriptions.length 
      });
    } catch (error) {
      console.error("Push status error:", error);
      res.status(500).json({ error: "Failed to get status" });
    }
  });

  const testPushRateLimiter = rateLimit({
    store: new PostgresRateLimitStore("push-test"),
    windowMs: 60 * 1000,
    max: 3,
    message: { error: "Too many test notifications. Please wait a minute." },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
  });

  app.post("/api/push/test", testPushRateLimiter, async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const result = await sendPushNotification(req.session.userId, {
        title: "IT Pulse",
        body: "Push notifications are working! You will receive alerts here.",
        data: { url: "/" }
      });

      res.json({ sent: true, successCount: result.success, failedCount: result.failed });
    } catch (error) {
      console.error("Push test error:", error);
      res.status(500).json({ error: "Failed to send test notification" });
    }
  });

  // Get current user from session
  app.get("/api/auth/me", async (req: any, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }
    const { password: _, ...userWithoutPassword } = user;
    res.json({ user: userWithoutPassword });
  });

  // Check if setup is needed (no admin exists)
  app.get("/api/setup/check", async (req, res) => {
    try {
      const allUsers = await storage.getUsers();
      const existingAdmin = allUsers.find(u => u.isSystemAdmin);
      res.json({ needsSetup: !existingAdmin });
    } catch (error) {
      res.status(503).json({ error: "Setup status unavailable" });
    }
  });

  // Setup endpoint - creates initial admin if none exists
  // Protected by SETUP_SECRET environment variable
  app.post("/api/setup/init-admin", async (req: any, res) => {
    if (hostedDemo && process.env.ENABLE_SETUP !== "1") return res.status(403).json({ error: "Hosted setup is disabled" });
    try {
      const { username, password, name, email, setupKey } = req.body;
      
      // Require setup key for security
      const expectedKey = process.env.SETUP_SECRET;
      if (setupKey !== expectedKey) {
        return res.status(403).json({ error: "Invalid setup key" });
      }
      
      if (!username || !password) {
        return res.status(400).json({ error: "Username and password are required" });
      }

      if (hostedDemo && (typeof password !== "string" || password.length < 12)) return res.status(400).json({ error: "Use at least 12 characters" });

      // One owner connection + advisory lock makes first-admin creation atomic.
      const client = await pool.connect();
      let adminUser;
      try {
        await client.query('BEGIN');
        await client.query('select pg_advisory_xact_lock(72819431)');
        const existing = await client.query('select id from users where is_system_admin = true limit 1');
        if (existing.rowCount) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'Admin already exists' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const inserted = await client.query(`insert into users(id,username,password,name,email,role,status,is_system_admin,is_engineer)
          values($1,$2,$3,$4,$5,'admin','active',true,false) returning id,username,name,email,role,status,is_system_admin`,
          [`u_${crypto.randomUUID()}`, username, hashedPassword, name || 'Demo administrator', email || 'admin@demo.invalid']);
        const row = inserted.rows[0];
        adminUser = { ...row, isSystemAdmin: row.is_system_admin };
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }

      const { password: _, ...userWithoutPassword } = adminUser;
      res.status(201).json({ 
        message: "Admin user created successfully", 
        user: userWithoutPassword 
      });
    } catch (error: any) {
      console.error("Init admin error:", error);
      if (error.message?.includes("duplicate")) {
        return res.status(400).json({ error: "Username already exists" });
      }
      res.status(500).json({ error: "Failed to create admin user" });
    }
  });

  // ============================================================================
  // TENANTS (Admin-only management, tenants can view their own)
  // ============================================================================

  app.get("/api/tenants", async (req: any, res) => {
    try {
      // Only system admins and maintenance managers can list all tenants
      if (!req.session?.isSystemAdmin && req.session?.role !== 'maintenance_manager') {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const tenants = await storage.getTenants();
      res.json(tenants);
    } catch (error) {
      console.error("Get tenants error:", error);
      res.status(500).json({ error: "Failed to fetch tenants" });
    }
  });

  app.get("/api/tenants/current", async (req: any, res) => {
    try {
      if (!req.session?.tenantId) {
        return res.status(404).json({ error: "No tenant associated with user" });
      }
      
      const tenant = await storage.getTenant(req.session.tenantId);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error) {
      console.error("Get current tenant error:", error);
      res.status(500).json({ error: "Failed to fetch tenant" });
    }
  });

  app.get("/api/tenants/:id", async (req: any, res) => {
    try {
      // Admins and maintenance managers can view any tenant; users can view their own tenant
      if (!req.session?.isSystemAdmin && req.session?.role !== 'maintenance_manager' && req.session?.tenantId !== req.params.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const tenant = await storage.getTenant(req.params.id);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error) {
      console.error("Get tenant error:", error);
      res.status(500).json({ error: "Failed to fetch tenant" });
    }
  });

  app.post("/api/tenants", async (req: any, res) => {
    try {
      // Only admins can create tenants
      if (!req.session?.isSystemAdmin) {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const { branches: branchesData, ...tenantData } = req.body;
      
      const validation = insertTenantSchema.safeParse(tenantData);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      // If branches are provided, create tenant with branches in transaction
      if (branchesData && Array.isArray(branchesData) && branchesData.length > 0) {
        // Validate and sanitize branches - strip id and tenantId to prevent injection
        const sanitizedBranches: { name: string; address?: string; phone?: string; city?: string; isActive?: boolean }[] = [];
        
        for (const branch of branchesData) {
          // Extract only allowed fields (ignore id, tenantId to prevent cross-tenant injection)
          const { name, address, phone, city, isActive } = branch;
          
          if (!name || typeof name !== 'string' || name.trim().length === 0) {
            return res.status(400).json({ error: "Each branch must have a name" });
          }
          
          sanitizedBranches.push({
            name: name.trim(),
            address: address || undefined,
            phone: phone || undefined,
            city: city || undefined,
            isActive: isActive !== undefined ? isActive : true,
          });
        }
        
        // Check for duplicate branch names
        const branchNames = sanitizedBranches.map((b) => b.name.toLowerCase());
        const uniqueNames = new Set(branchNames);
        if (uniqueNames.size !== branchNames.length) {
          return res.status(400).json({ error: "Branch names must be unique within the company" });
        }
        
        const result = await storage.createTenantWithBranches(validation.data, sanitizedBranches);
        res.status(201).json({ ...result.tenant, branches: result.branches });
      } else {
        const tenant = await storage.createTenant(validation.data);
        res.status(201).json(tenant);
      }
    } catch (error) {
      console.error("Create tenant error:", error);
      res.status(500).json({ error: "Failed to create tenant" });
    }
  });

  app.get("/api/tenants/:id/branches", async (req: any, res) => {
    try {
      // Admins can view any tenant's branches, users can view their own tenant's branches
      if (!req.session?.isSystemAdmin && req.session?.tenantId !== req.params.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const branches = await storage.getBranches(req.params.id);
      res.json(branches);
    } catch (error) {
      console.error("Get tenant branches error:", error);
      res.status(500).json({ error: "Failed to fetch branches" });
    }
  });

  app.patch("/api/tenants/:id", async (req: any, res) => {
    try {
      // Only admins can update tenants
      if (!req.session?.isSystemAdmin) {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const tenant = await storage.updateTenant(req.params.id, req.body);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json(tenant);
    } catch (error) {
      console.error("Update tenant error:", error);
      res.status(500).json({ error: "Failed to update tenant" });
    }
  });

  app.delete("/api/tenants/:id", async (req: any, res) => {
    try {
      // Only admins can delete tenants
      if (!req.session?.isSystemAdmin) {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const success = await storage.deleteTenant(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete tenant error:", error);
      res.status(500).json({ error: "Failed to delete tenant" });
    }
  });

  // ============================================================================
  // BRANCHES
  // ============================================================================

  app.get("/api/branches", async (req: any, res) => {
    try {
      let tenantId: string;
      
      if (req.session?.isSystemAdmin) {
        const queryTenantId = req.query.tenantId as string | undefined;
        if (!queryTenantId) {
          return res.status(400).json({ error: "tenantId is required for admin queries" });
        }
        tenantId = queryTenantId;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const branchList = await storage.getBranches(tenantId);
      res.json(branchList);
    } catch (error) {
      console.error("Get branches error:", error);
      res.status(500).json({ error: "Failed to fetch branches" });
    }
  });

  app.get("/api/branches/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const branch = await storage.getBranch(req.params.id, scopedTenantId);
      if (!branch) {
        return res.status(404).json({ error: "Branch not found" });
      }
      
      if (!req.session?.isSystemAdmin && req.session?.tenantId !== branch.tenantId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      res.json(branch);
    } catch (error) {
      console.error("Get branch error:", error);
      res.status(500).json({ error: "Failed to fetch branch" });
    }
  });

  app.post("/api/branches", async (req: any, res) => {
    try {
      let tenantId: string;
      
      if (req.session?.isSystemAdmin && req.body.tenantId) {
        tenantId = req.body.tenantId;
      } else if (req.session?.tenantId && (req.session?.role === 'admin' || req.session?.role === 'manager')) {
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const validation = insertBranchSchema.safeParse({ ...req.body, tenantId });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const branch = await storage.createBranch(validation.data);
      res.status(201).json(branch);
    } catch (error) {
      console.error("Create branch error:", error);
      res.status(500).json({ error: "Failed to create branch" });
    }
  });

  app.patch("/api/branches/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingBranch = await storage.getBranch(req.params.id, scopedTenantId);
      if (!existingBranch) {
        return res.status(404).json({ error: "Branch not found" });
      }
      
      if (!req.session?.isSystemAdmin && req.session?.tenantId !== existingBranch.tenantId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin' && req.session?.role !== 'manager') {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const branch = await storage.updateBranch(req.params.id, req.body, scopedTenantId);
      res.json(branch);
    } catch (error) {
      console.error("Update branch error:", error);
      res.status(500).json({ error: "Failed to update branch" });
    }
  });

  app.delete("/api/branches/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingBranch = await storage.getBranch(req.params.id, scopedTenantId);
      if (!existingBranch) {
        return res.status(404).json({ error: "Branch not found" });
      }
      
      if (!req.session?.isSystemAdmin && req.session?.tenantId !== existingBranch.tenantId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin' && req.session?.role !== 'manager') {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const success = await storage.deleteBranch(req.params.id, scopedTenantId);
      res.json({ success });
    } catch (error) {
      console.error("Delete branch error:", error);
      res.status(500).json({ error: "Failed to delete branch" });
    }
  });

  // ============================================================================
  // USERS
  // ============================================================================

  app.get("/api/users", async (req: any, res) => {
    try {
      let tenantId: string | undefined;
      
      if (req.session?.isSystemAdmin) {
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.role === 'maintenance_manager' && !req.session?.tenantId) {
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      } else if (req.session?.isEngineer) {
        return res.json([]);
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const users = await storage.getUsers(tenantId);
      
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);
      res.json(usersWithoutPasswords);
    } catch (error) {
      console.error("Get users error:", error);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  app.get("/api/engineers", async (req: any, res) => {
    try {
      const canAccess = req.session?.isSystemAdmin || 
        (req.session?.tenantId && ['admin', 'manager', 'maintenance_manager'].includes(req.session.role)) ||
        (req.session?.role === 'maintenance_manager');
      
      if (!canAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const engineers = await storage.getEngineers();
      const engineersWithoutPasswords = engineers.map(({ password, ...user }) => user);
      res.json(engineersWithoutPasswords);
    } catch (error) {
      console.error("Get engineers error:", error);
      res.status(500).json({ error: "Failed to fetch engineers" });
    }
  });

  app.post("/api/users", async (req: any, res) => {
    try {
      const validation = insertUserSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      let tenantId = validation.data.tenantId;
      
      // Authorization: Only admins can create users for any tenant
      if (req.session?.isSystemAdmin) {
        // Admins can create users for any tenant
      } else if (req.session?.tenantId && (req.session.role === 'admin' || req.session.role === 'manager')) {
        // Tenant admin/manager can only create users for their own tenant
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied. Admin or manager only." });
      }

      if (!req.session?.isSystemAdmin && !["employee", "manager", "client_viewer"].includes(validation.data.role || "employee")) {
        return res.status(403).json({ error: "Company managers cannot create IT staff roles." });
      }
      if (hostedDemo && validation.data.password.length < 12) return res.status(400).json({ error: "Use at least 12 characters" });

      // Reject a duplicate username with a clear message instead of a generic 500
      const usernameTaken = await storage.getUserByUsername(validation.data.username);
      if (usernameTaken) {
        return res.status(409).json({ error: "That username is already taken" });
      }

      const hashedPassword = await bcrypt.hash(validation.data.password, 10);
      const userData = { ...validation.data, password: hashedPassword, tenantId };
      
      // Prevent non-system-admins from creating system admins or engineers
      if (!req.session?.isSystemAdmin) {
        userData.isSystemAdmin = false;
        userData.isEngineer = false;
      }

      const user = await storage.createUser(userData);
      const { password: _, ...userWithoutPassword } = user;
      res.status(201).json(userWithoutPassword);
    } catch (error: any) {
      console.error("Create user error:", error);
      // Unique constraint on username (or email) still means a clear conflict, not a server error
      if (error?.code === '23505' || /duplicate key/i.test(String(error?.message || ''))) {
        return res.status(409).json({ error: "That username is already taken" });
      }
      res.status(500).json({ error: "Failed to create user" });
    }
  });

  app.patch("/api/users/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingUser = await storage.getUser(req.params.id, scopedTenantId);
      if (!existingUser) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Authorization check
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && existingUser.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      } else if (req.session?.userId === req.params.id) {
        // Users can update their own profile (limited fields)
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const updateData = { ...req.body };
      if (!req.session?.isSystemAdmin && updateData.role && !["employee", "manager", "client_viewer"].includes(updateData.role)) {
        return res.status(403).json({ error: "Company users cannot grant IT staff roles." });
      }
      if (updateData.password) {
        if (hostedDemo && (typeof updateData.password !== "string" || updateData.password.length < 12)) return res.status(400).json({ error: "Use at least 12 characters" });
        updateData.password = await bcrypt.hash(updateData.password, 10);
      }
      
      // Prevent non-admins from changing sensitive fields
      if (!req.session?.isSystemAdmin) {
        delete updateData.tenantId;
        delete updateData.isSystemAdmin;
        delete updateData.isEngineer;
      }
      
      // Regular users can only update limited fields
      if (req.session?.userId === req.params.id && req.session.role !== 'admin' && req.session.role !== 'manager') {
        const allowedFields = ['password', 'email', 'phone'];
        Object.keys(updateData).forEach(key => {
          if (!allowedFields.includes(key)) delete updateData[key];
        });
      }

      const user = await storage.updateUser(req.params.id, updateData, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      const { password: _, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } catch (error) {
      console.error("Update user error:", error);
      res.status(500).json({ error: "Failed to update user" });
    }
  });

  app.delete("/api/users/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingUser = await storage.getUser(req.params.id, scopedTenantId);
      if (!existingUser) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Authorization check - only admins can delete users
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && existingUser.tenantId === req.session.tenantId && 
                 req.session.role === 'admin') {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const success = await storage.deleteUser(req.params.id, scopedTenantId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete user error:", error);
      if (error.message?.includes("Cannot delete user who has created tickets")) {
        return res.status(400).json({ error: error.message });
      }
      res.status(500).json({ error: "Failed to delete user" });
    }
  });

  // ============================================================================
  // USER PROFILE & ASSIGNED DEVICES
  // ============================================================================

  // Get user by ID with profile details
  app.get("/api/users/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const user = await storage.getUser(req.params.id, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      // Authorization check
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && user.tenantId === req.session.tenantId) {
        hasAccess = true;
      } else if (req.session?.userId === req.params.id) {
        hasAccess = true;
      }

      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }

      const { password: _, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  // Get devices assigned to a user
  app.get("/api/users/:id/assigned-devices", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const user = await storage.getUser(req.params.id, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      // Authorization check
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && user.tenantId === req.session.tenantId) {
        hasAccess = true;
      } else if (req.session?.userId === req.params.id) {
        hasAccess = true;
      }

      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }

      const devices = await storage.getDevicesByAssignedUser(req.params.id);
      res.json(devices);
    } catch (error) {
      console.error("Get assigned devices error:", error);
      res.status(500).json({ error: "Failed to fetch assigned devices" });
    }
  });

  // Assign device to user (admin/manager only)
  app.post("/api/users/:id/assign-device", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const { deviceId } = req.body;
      if (!deviceId) {
        return res.status(400).json({ error: "Device ID is required" });
      }

      const user = await storage.getUser(req.params.id, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      // Authorization: only admins/managers can assign devices
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && user.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      }

      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }

      const device = await storage.getDevice(deviceId, scopedTenantId);
      if (!device) {
        return res.status(404).json({ error: "Device not found" });
      }

      // Ensure device belongs to the same tenant
      if (device.tenantId !== user.tenantId) {
        return res.status(400).json({ error: "Device must belong to the same company as the user" });
      }

      const updatedDevice = await storage.assignDeviceToUser(deviceId, req.params.id, scopedTenantId);
      res.json(updatedDevice);
    } catch (error) {
      console.error("Assign device error:", error);
      res.status(500).json({ error: "Failed to assign device" });
    }
  });

  // Unassign device from user (admin/manager only)
  app.post("/api/users/:id/unassign-device", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const { deviceId } = req.body;
      if (!deviceId) {
        return res.status(400).json({ error: "Device ID is required" });
      }

      const user = await storage.getUser(req.params.id, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      // Authorization: only admins/managers can unassign devices
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && user.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      }

      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }

      const device = await storage.getDevice(deviceId, scopedTenantId);
      if (!device) {
        return res.status(404).json({ error: "Device not found" });
      }

      // Ensure device is actually assigned to this user
      if (device.assignedToUserId !== req.params.id) {
        return res.status(400).json({ error: "Device is not assigned to this user" });
      }

      const updatedDevice = await storage.assignDeviceToUser(deviceId, null, scopedTenantId);
      res.json(updatedDevice);
    } catch (error) {
      console.error("Unassign device error:", error);
      res.status(500).json({ error: "Failed to unassign device" });
    }
  });

  // Get available devices for assignment (unassigned devices in tenant)
  app.get("/api/users/:id/available-devices", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const user = await storage.getUser(req.params.id, scopedTenantId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      // Authorization: only admins/managers can see available devices
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && user.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      }

      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }

      const allDevices = await storage.getDevices(user.tenantId || undefined);
      const availableDevices = allDevices.filter(d => !d.assignedToUserId);
      res.json(availableDevices);
    } catch (error) {
      console.error("Get available devices error:", error);
      res.status(500).json({ error: "Failed to fetch available devices" });
    }
  });

  // ============================================================================
  // DEVICES
  // ============================================================================

  app.get("/api/devices", async (req: any, res) => {
    try {
      let tenantId: string | undefined;
      
      if (req.session?.isSystemAdmin) {
        // Admins can optionally filter by tenantId
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.tenantId) {
        // Non-admin users MUST only see their own tenant - ignore query param
        tenantId = req.session.tenantId;
      } else if (req.session?.isEngineer) {
        // Engineers don't have access to device lists
        return res.json([]);
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const devices = await storage.getDevices(tenantId);
      res.json(devices);
    } catch (error) {
      console.error("Get devices error:", error);
      res.status(500).json({ error: "Failed to fetch devices" });
    }
  });

  app.post("/api/devices", async (req: any, res) => {
    try {
      const validation = insertDeviceSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      let tenantId = validation.data.tenantId;
      
      // Authorization: Non-admins can only create devices for their own tenant
      if (req.session?.isSystemAdmin) {
        if (!tenantId) {
          return res.status(400).json({ error: "Tenant ID is required" });
        }
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }

      const device = await storage.createDevice({ ...validation.data, tenantId });
      res.status(201).json(device);
    } catch (error) {
      console.error("Create device error:", error);
      res.status(500).json({ error: "Failed to create device" });
    }
  });

  app.patch("/api/devices/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingDevice = await storage.getDevice(req.params.id, scopedTenantId);
      if (!existingDevice) {
        return res.status(404).json({ error: "Device not found" });
      }
      
      // Authorization check
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && existingDevice.tenantId === req.session.tenantId) {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Prevent non-admins from changing tenantId
      const updateData = { ...req.body };
      if (!req.session?.isSystemAdmin) {
        delete updateData.tenantId;
      }
      
      const device = await storage.updateDevice(req.params.id, updateData, scopedTenantId);
      res.json(device);
    } catch (error) {
      console.error("Update device error:", error);
      res.status(500).json({ error: "Failed to update device" });
    }
  });

  app.delete("/api/devices/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const existingDevice = await storage.getDevice(req.params.id, scopedTenantId);
      if (!existingDevice) {
        return res.status(404).json({ error: "Device not found" });
      }
      
      // Authorization check - only admins and tenant admin/managers can delete
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && existingDevice.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const success = await storage.deleteDevice(req.params.id, scopedTenantId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete device error:", error);
      res.status(500).json({ error: "Failed to delete device" });
    }
  });

  // ============================================================================
  // DEVICES INVENTORY (Company Stock)
  // ============================================================================

  app.get("/api/inventory", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const tenantId = req.session.isSystemAdmin
        ? (req.query.tenantId as string | undefined)
        : req.session.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }
      const items = await storage.getDevicesInventory(tenantId);
      res.json(items);
    } catch (error) {
      console.error("Get devices inventory error:", error);
      res.status(500).json({ error: "Failed to fetch inventory" });
    }
  });

  app.post("/api/inventory", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const tenantId = req.session.isSystemAdmin
        ? (req.body.tenantId || req.session.tenantId)
        : req.session.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }
      const validation = insertDevicesInventorySchema.safeParse({ ...req.body, tenantId });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      if (validation.data.assignedToUserId) {
        const assignee = await storage.getUser(validation.data.assignedToUserId, tenantId);
        if (!assignee) {
          return res.status(404).json({ error: "Assigned user not found in this company" });
        }
      }
      const item = await storage.createDevicesInventoryItem({ ...validation.data, tenantId });
      res.status(201).json(item);
    } catch (error) {
      console.error("Create inventory item error:", error);
      res.status(500).json({ error: "Failed to create inventory item" });
    }
  });

  app.patch("/api/inventory/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const tenantId = req.session.isSystemAdmin
        ? (req.session.tenantId || req.body.tenantId)
        : req.session.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }
      const existing = await storage.getDevicesInventoryItem(req.params.id, tenantId);
      if (!existing) {
        return res.status(404).json({ error: "Inventory item not found" });
      }
      const updateData = { ...req.body };
      delete updateData.tenantId;
      delete updateData.id;
      if (updateData.assignedToUserId) {
        const assignee = await storage.getUser(updateData.assignedToUserId, tenantId);
        if (!assignee) {
          return res.status(404).json({ error: "Assigned user not found in this company" });
        }
      }
      const updated = await storage.updateDevicesInventoryItem(req.params.id, updateData, tenantId);
      res.json(updated);
    } catch (error) {
      console.error("Update inventory item error:", error);
      res.status(500).json({ error: "Failed to update inventory item" });
    }
  });

  app.delete("/api/inventory/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const tenantId = req.session.isSystemAdmin
        ? (req.session.tenantId || req.query.tenantId as string)
        : req.session.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }
      const existing = await storage.getDevicesInventoryItem(req.params.id, tenantId);
      if (!existing) {
        return res.status(404).json({ error: "Inventory item not found" });
      }
      if (!req.session.isSystemAdmin && (req.session.role !== 'admin' || !!req.session.tenantId) && req.session.role !== 'manager') {
        return res.status(403).json({ error: "Access denied. Admin or manager only." });
      }
      const updated = await storage.updateDevicesInventoryItem(req.params.id, { status: "RETIRED" }, tenantId);
      res.json(updated);
    } catch (error) {
      console.error("Retire inventory item error:", error);
      res.status(500).json({ error: "Failed to retire inventory item" });
    }
  });

  // ============================================================================
  // TICKETS
  // ============================================================================

  app.get("/api/tickets/open-count", async (req: any, res) => {
    try {
      const allowedRoles = ['maintenance_manager', 'manager', 'admin'];
      if (!req.session?.isSystemAdmin && !allowedRoles.includes(req.session?.role)) {
        return res.status(403).json({ error: "Forbidden" });
      }
      const tenantId: string | undefined = req.session?.isSystemAdmin
        ? (req.query.tenantId as string | undefined)
        : (req.session?.tenantId as string | undefined);
      const allTickets = await storage.getTickets(tenantId);
      const count = allTickets.filter((t) => t.status === 'open').length;
      return res.json({ count });
    } catch (err) {
      console.error("Error fetching open ticket count:", err);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/tickets", async (req: any, res) => {
    try {
      // System admins can see all or filter by tenant
      if (req.session?.isSystemAdmin) {
        const tenantId = req.query.tenantId as string | undefined;
        const tickets = await storage.getTickets(tenantId);
        return res.json(tickets);
      }

      // Maintenance managers always see all tickets (can filter by tenant)
      if (req.session?.role === 'maintenance_manager') {
        const tenantId = req.query.tenantId as string | undefined;
        const tickets = await storage.getTickets(tenantId);
        return res.json(tickets);
      }
      
      // Engineers get tickets from their assigned companies only
      if (req.session?.isEngineer && req.session?.userId) {
        const assignments = await storage.getEngineerCompanyAssignments(req.session.userId);
        const assignedCompanyIds = assignments.filter(a => a.isActive).map(a => a.companyId);
        
        if (assignedCompanyIds.length === 0) {
          return res.json([]);
        }
        
        // Fetch tickets for each assigned company and combine
        const ticketPromises = assignedCompanyIds.map(cid => storage.getTickets(cid));
        const ticketArrays = await Promise.all(ticketPromises);
        const allTickets = ticketArrays.flat();
        return res.json(allTickets);
      }
      
      // Tenant users MUST only see their own tenant - ignore query param
      if (req.session?.tenantId) {
        const tickets = await storage.getTickets(req.session.tenantId);
        return res.json(tickets);
      }
      
      return res.status(403).json({ error: "Access denied" });
    } catch (error) {
      console.error("Get tickets error:", error);
      res.status(500).json({ error: "Failed to fetch tickets" });
    }
  });

  app.get("/api/tickets/:id", async (req: any, res) => {
    try {
      const isMaintMgr = req.session?.role === 'maintenance_manager';
      const scopedTenantId = (req.session?.isSystemAdmin || isMaintMgr) ? undefined : (req.session?.isEngineer ? undefined : req.session?.tenantId);
      const ticket = await storage.getTicket(req.params.id, scopedTenantId);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      
      // Authorization check
      if (req.session?.isSystemAdmin) {
        return res.json(ticket);
      }

      // Maintenance managers can see any ticket
      if (isMaintMgr) {
        return res.json(ticket);
      }
      
      if (req.session?.isEngineer && req.session?.userId) {
        const assignments = await storage.getEngineerCompanyAssignments(req.session.userId);
        const assignedCompanyIds = assignments.filter(a => a.isActive).map(a => a.companyId);
        if (ticket.tenantId && assignedCompanyIds.includes(ticket.tenantId)) {
          return res.json(ticket);
        }
        return res.status(403).json({ error: "Access denied" });
      }
      
      if (req.session?.tenantId) {
        if (ticket.tenantId === req.session.tenantId) {
          return res.json(ticket);
        }
        return res.status(403).json({ error: "Access denied" });
      }
      
      return res.status(403).json({ error: "Access denied" });
    } catch (error) {
      console.error("Get ticket error:", error);
      res.status(500).json({ error: "Failed to fetch ticket" });
    }
  });

  app.post("/api/tickets", async (req: any, res) => {
    try {
      // An administrator has no company of their own: say plainly that one must be chosen,
      // instead of failing schema validation with a field-level message.
      if (req.session?.isSystemAdmin && !req.body?.tenantId) {
        return res.status(400).json({ error: "Select a company before creating a ticket" });
      }

      const validation = insertTicketSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      let tenantId = validation.data.tenantId;
      
      // Authorization: Non-admins can only create tickets for their own tenant
      if (req.session?.isSystemAdmin) {
        // Admins can create tickets for any tenant, but must name one
        if (!tenantId) {
          return res.status(400).json({ error: "Select a company before creating a ticket" });
        }
      } else if (req.session?.tenantId) {
        // Tenant users must create tickets for their own tenant only
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }

      // Verify tenant exists
      const tenant = await storage.getTenant(tenantId);
      if (!tenant) {
        return res.status(400).json({ error: "Invalid tenant ID" });
      }

      // Set createdByUserId from session if not provided
      const createdByUserId = req.session?.userId;
      if (!createdByUserId) {
        return res.status(400).json({ error: "User ID is required" });
      }

      const slaDueDates = await resolveSlaDueDates(validation.data.priority || 'medium');
      const ticket = await storage.createTicket({ ...validation.data, tenantId, createdByUserId, ...slaDueDates });

      await storage.createTicketEvent({
        ticketId: ticket.id,
        tenantId,
        type: 'CREATED',
        createdByUserId,
        meta: { title: ticket.title, priority: ticket.priority, status: ticket.status },
      }).catch(err => console.error('Failed to log ticket CREATED event:', err));

      // Send email notification to admins and managers asynchronously
      await (async () => {
        try {
          // Get creator info
          const creator = ticket.createdByUserId ? await storage.getUser(ticket.createdByUserId) : null;
          
          // Get admins and managers to notify
          const allUsers = await storage.getUsers();
          const notifyUsers = allUsers.filter(u => 
            u.status === 'active' && 
            u.email && 
            (u.isSystemAdmin || (u.tenantId === tenantId && (u.role === 'admin' || u.role === 'manager')))
          );
          
          for (const user of notifyUsers) {
            if (user.email) {
              await sendNewTicketNotification({
                ticketId: ticket.id,
                ticketTitle: ticket.title,
                ticketDescription: ticket.description || '',
                priority: ticket.priority,
                category: ticket.category || 'general',
                companyName: tenant.name,
                createdByName: creator?.name || 'Unknown',
                recipientEmail: user.email,
                recipientName: user.name
              });
            }
          }
        } catch (emailError) {
          console.error('Failed to send ticket notification emails:', emailError);
        }
      })();
      
      res.status(201).json(ticket);
    } catch (error) {
      console.error("Create ticket error:", error);
      res.status(500).json({ error: "Failed to create ticket" });
    }
  });

  app.patch("/api/tickets/:id", async (req: any, res) => {
    try {
      const isMaintMgr = req.session?.role === 'maintenance_manager';
      const scopedTenantId = (req.session?.isSystemAdmin || isMaintMgr) ? undefined : (req.session?.isEngineer ? undefined : req.session?.tenantId);
      // First check if user has access to this ticket
      const existingTicket = await storage.getTicket(req.params.id, scopedTenantId);
      if (!existingTicket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      
      // Authorization check
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (isMaintMgr) {
        hasAccess = true;
      } else if (req.session?.isEngineer && req.session?.userId) {
        const assignments = await storage.getEngineerCompanyAssignments(req.session.userId);
        const assignedCompanyIds = assignments.filter(a => a.isActive).map(a => a.companyId);
        if (existingTicket.tenantId && assignedCompanyIds.includes(existingTicket.tenantId)) {
          hasAccess = true;
        }
      } else if (req.session?.tenantId && existingTicket.tenantId === req.session.tenantId) {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Prevent non-admins from changing tenantId
      const updateData = { ...req.body };
      if (!req.session?.isSystemAdmin) {
        delete updateData.tenantId;
      }
      
      // Check if IT Representative is being assigned
      const isNewAssignment = updateData.assignedToEngineerId && 
        updateData.assignedToEngineerId !== existingTicket.assignedToEngineerId;
      
      // Validate IT Rep has access to this company before assignment
      if (isNewAssignment) {
        const engineer = await storage.getUser(updateData.assignedToEngineerId);
        if (!engineer) {
          return res.status(400).json({ error: "IT Representative not found" });
        }
        
        // Verify the user is an IT Representative
        if (!engineer.isEngineer && engineer.role !== 'engineer') {
          return res.status(400).json({ error: "Selected user is not an IT Representative" });
        }
        
        // Check if IT Rep has active access to this company
        const assignments = await storage.getEngineerCompanyAssignments(updateData.assignedToEngineerId);
        const hasCompanyAccess = assignments.some(
          a => a.companyId === existingTicket.tenantId && a.isActive
        );
        
        // If IT Rep is not authorized for this company, auto-authorize them
        if (!hasCompanyAccess && existingTicket.tenantId) {
          await storage.createEngineerCompanyAssignment({
            engineerId: updateData.assignedToEngineerId,
            companyId: existingTicket.tenantId,
            isActive: true,
          });
        }
        
        // Snapshot the IT Rep's rate at assignment time
        updateData.technicianHourlyRateAtAssign = engineer.hourlyRate || "0";
        updateData.technicianCurrencyAtAssign = engineer.currency || "EGP";
      }
      
      const statusChanging = updateData.status && updateData.status !== existingTicket.status;
      if (statusChanging) {
        if ((updateData.status === 'resolved' || updateData.status === 'closed') && !existingTicket.resolvedAt) {
          updateData.resolvedAt = new Date();
        }
      }

      const ticket = await storage.updateTicket(req.params.id, updateData, scopedTenantId);

      if (ticket) {
        const actorId = req.session?.userId;
        const tenantIdForEvent = existingTicket.tenantId;

        if (statusChanging && tenantIdForEvent) {
          await storage.createTicketEvent({
            ticketId: ticket.id,
            tenantId: tenantIdForEvent,
            type: updateData.status === 'closed' ? 'CLOSED' : 'STATUS_CHANGED',
            createdByUserId: actorId,
            meta: { oldStatus: existingTicket.status, newStatus: updateData.status },
          }).catch(err => console.error('Failed to log STATUS_CHANGED event:', err));
        }

        if (isNewAssignment && tenantIdForEvent) {
          await storage.createTicketEvent({
            ticketId: ticket.id,
            tenantId: tenantIdForEvent,
            type: 'ASSIGNED',
            createdByUserId: actorId,
            meta: { assignedToEngineerId: updateData.assignedToEngineerId },
          }).catch(err => console.error('Failed to log ASSIGNED event:', err));
        }
      }

      // Send email notification when ticket is assigned to IT Representative
      if (isNewAssignment && ticket) {
        const ticketForEmail = ticket;
        await (async () => {
          try {
            const engineer = await storage.getUser(updateData.assignedToEngineerId);
            const tenant = existingTicket.tenantId ? await storage.getTenant(existingTicket.tenantId) : null;
            const assignedBy = req.session?.userId ? await storage.getUser(req.session.userId) : null;
            
            if (engineer) {
              await sendTicketAssignmentNotification({
                ticketId: ticketForEmail.id,
                ticketTitle: ticketForEmail.title,
                ticketDescription: ticketForEmail.description || '',
                priority: ticketForEmail.priority,
                category: ticketForEmail.category || 'general',
                companyName: tenant?.name || 'Unknown Company',
                assignedEngineerName: engineer.name,
                assignedByName: assignedBy?.name || 'System'
              });
            }
          } catch (emailError) {
            console.error('Failed to send ticket assignment notification:', emailError);
          }
        })();
      }
      
      res.json(ticket);
    } catch (error) {
      console.error("Update ticket error:", error);
      res.status(500).json({ error: "Failed to update ticket" });
    }
  });

  app.delete("/api/tickets/:id", async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      // First check if user has access to this ticket
      const existingTicket = await storage.getTicket(req.params.id, scopedTenantId);
      if (!existingTicket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      
      // Authorization check - only admins and tenant admins can delete tickets
      let hasAccess = false;
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.tenantId && existingTicket.tenantId === req.session.tenantId && 
                 (req.session.role === 'admin' || req.session.role === 'manager')) {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. Only admins can delete tickets." });
      }
      
      const success = await storage.deleteTicket(req.params.id, scopedTenantId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete ticket error:", error);
      res.status(500).json({ error: "Failed to delete ticket" });
    }
  });

  // ============================================================================
  // TICKET MESSAGES
  // ============================================================================

  // Helper function to check ticket access
  const checkTicketAccess = async (ticketId: string, session: any): Promise<{ allowed: boolean; ticket?: any }> => {
    const isMaintMgr = session?.role === 'maintenance_manager';
    const scopedTenantId = (session?.isSystemAdmin || isMaintMgr) ? undefined : (session?.isEngineer ? undefined : session?.tenantId);
    const ticket = await storage.getTicket(ticketId, scopedTenantId);
    if (!ticket) return { allowed: false };
    
    if (session?.isSystemAdmin) return { allowed: true, ticket };
    if (isMaintMgr) return { allowed: true, ticket };
    
    if (session?.isEngineer && session?.userId) {
      const assignments = await storage.getEngineerCompanyAssignments(session.userId);
      const assignedCompanyIds = assignments.filter(a => a.isActive).map(a => a.companyId);
      if (ticket.tenantId && assignedCompanyIds.includes(ticket.tenantId)) {
        return { allowed: true, ticket };
      }
      return { allowed: false };
    }
    
    if (session?.tenantId && ticket.tenantId === session.tenantId) {
      return { allowed: true, ticket };
    }
    
    return { allowed: false };
  };

  app.get("/api/tickets/:ticketId/messages", async (req: any, res) => {
    try {
      const { allowed } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const messages = await storage.getTicketMessages(req.params.ticketId);
      res.json(messages);
    } catch (error) {
      console.error("Get ticket messages error:", error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post("/api/tickets/:ticketId/messages", async (req: any, res) => {
    try {
      const { allowed, ticket: existingTicket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !existingTicket) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const validation = insertTicketMessageSchema.safeParse({
        ...req.body,
        ticketId: req.params.ticketId,
        senderId: req.session?.userId || req.body.senderId,
      });
      
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const message = await storage.createTicketMessage(validation.data);

      if (existingTicket.tenantId) {
        const isInternal = req.body.isInternalNote === true || req.body.isInternal === true;
        const isStaffReply = req.session?.isSystemAdmin || req.session?.isEngineer ||
          (req.session?.role === 'admin' || req.session?.role === 'manager');

        await storage.createTicketEvent({
          ticketId: existingTicket.id,
          tenantId: existingTicket.tenantId,
          type: isInternal ? 'INTERNAL_NOTE' : 'PUBLIC_REPLY',
          createdByUserId: req.session?.userId,
          meta: { messageId: message.id, isInternal },
        }).catch(err => console.error('Failed to log message event:', err));

        if (isStaffReply && !existingTicket.firstResponseAt) {
          await storage.updateTicket(existingTicket.id, { firstResponseAt: new Date() } as any, existingTicket.tenantId || undefined)
            .catch(err => console.error('Failed to set firstResponseAt:', err));
        }
      }

      res.status(201).json(message);
    } catch (error) {
      console.error("Create ticket message error:", error);
      res.status(500).json({ error: "Failed to create message" });
    }
  });

  // ============================================================================
  // CSAT RATINGS
  // ============================================================================

  app.get("/api/tickets/:ticketId/csat", async (req: any, res) => {
    try {
      const { allowed } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const rating = await storage.getCsatRating(req.params.ticketId);
      res.json(rating || null);
    } catch (error) {
      console.error("Get CSAT rating error:", error);
      res.status(500).json({ error: "Failed to fetch CSAT rating" });
    }
  });

  app.post("/api/tickets/:ticketId/csat", async (req: any, res) => {
    try {
      const { allowed, ticket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !ticket) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const existingRating = await storage.getCsatRating(req.params.ticketId);
      if (existingRating) {
        return res.status(400).json({ error: "Ticket already has a rating" });
      }
      
      if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
        return res.status(400).json({ error: "Can only rate resolved or closed tickets" });
      }
      
      const validation = insertCsatRatingSchema.safeParse({
        ...req.body,
        ticketId: req.params.ticketId,
        tenantId: ticket.tenantId,
        ratedByUserId: req.session?.userId,
        ratedByRole: req.session?.role || 'employee',
        technicianId: ticket.assignedToEngineerId || null,
      });
      
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const rating = await storage.createCsatRating(validation.data);
      res.status(201).json(rating);
    } catch (error) {
      console.error("Create CSAT rating error:", error);
      res.status(500).json({ error: "Failed to create CSAT rating" });
    }
  });

  app.get("/api/csat/stats", async (req: any, res) => {
    try {
      let tenantId: string | undefined;
      
      if (req.session?.isSystemAdmin) {
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const stats = await storage.getCsatStats(tenantId);
      res.json(stats);
    } catch (error) {
      console.error("Get CSAT stats error:", error);
      res.status(500).json({ error: "Failed to fetch CSAT stats" });
    }
  });

  app.get("/api/csat/all", async (req: any, res) => {
    try {
      if (!req.session?.isSystemAdmin && !['admin', 'manager', 'maintenance_manager'].includes(req.session?.role)) {
        return res.status(403).json({ error: "Access denied - requires admin or manager role" });
      }
      
      let tenantId: string | undefined;
      if (req.session?.isSystemAdmin || req.session?.role === 'maintenance_manager') {
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      }
      
      const ratings = await storage.getAllCsatRatings(tenantId);
      res.json(ratings);
    } catch (error) {
      console.error("Get all CSAT ratings error:", error);
      res.status(500).json({ error: "Failed to fetch CSAT ratings" });
    }
  });

  app.get("/api/csat/technician-stats", async (req: any, res) => {
    try {
      if (!req.session?.isSystemAdmin && !['admin', 'manager', 'maintenance_manager'].includes(req.session?.role)) {
        return res.status(403).json({ error: "Access denied - requires admin or manager role" });
      }
      
      let tenantId: string | undefined;
      if (req.session?.isSystemAdmin || req.session?.role === 'maintenance_manager') {
        tenantId = req.query.tenantId as string | undefined;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
      }
      
      const stats = await storage.getTechnicianRatingStats(tenantId);
      res.json(stats);
    } catch (error) {
      console.error("Get technician rating stats error:", error);
      res.status(500).json({ error: "Failed to fetch technician rating stats" });
    }
  });

  // ============================================================================
  // TICKET EVENTS (TIMELINE)
  // ============================================================================
  app.get("/api/tickets/:ticketId/events", async (req: any, res) => {
    try {
      const { allowed, ticket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !ticket) {
        return res.status(403).json({ error: "Access denied" });
      }

      const events = await storage.getTicketEvents(req.params.ticketId, ticket.tenantId || undefined);

      const isClient = !req.session?.isSystemAdmin && !req.session?.isEngineer &&
        req.session?.role !== 'admin' && req.session?.role !== 'manager' && req.session?.role !== 'maintenance_manager';
      const filteredEvents = isClient
        ? events.filter(e => e.type !== 'INTERNAL_NOTE')
        : events;

      res.json(filteredEvents);
    } catch (error) {
      console.error("Get ticket events error:", error);
      res.status(500).json({ error: "Failed to fetch ticket events" });
    }
  });

  // ============================================================================
  // TICKET RATINGS
  // ============================================================================
  app.get("/api/tickets/:ticketId/rating", async (req: any, res) => {
    try {
      const { allowed, ticket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !ticket) {
        return res.status(403).json({ error: "Access denied" });
      }

      const rating = await storage.getTicketRating(req.params.ticketId, ticket.tenantId || undefined);
      res.json(rating || null);
    } catch (error) {
      console.error("Get ticket rating error:", error);
      res.status(500).json({ error: "Failed to fetch ticket rating" });
    }
  });

  app.post("/api/tickets/:ticketId/rating", async (req: any, res) => {
    try {
      const { allowed, ticket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !ticket) {
        return res.status(403).json({ error: "Access denied" });
      }

      if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
        return res.status(400).json({ error: "Ticket must be resolved or closed to rate" });
      }

      const existingRating = await storage.getTicketRating(req.params.ticketId, ticket.tenantId || undefined);
      if (existingRating) {
        return res.status(409).json({ error: "Ticket has already been rated" });
      }

      const validation = insertTicketRatingSchema.safeParse({
        ...req.body,
        ticketId: req.params.ticketId,
        tenantId: ticket.tenantId,
        createdByUserId: req.session?.userId,
      });

      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const rating = await storage.createTicketRating(validation.data);
      res.status(201).json(rating);
    } catch (error) {
      console.error("Create ticket rating error:", error);
      res.status(500).json({ error: "Failed to create ticket rating" });
    }
  });

  // ============================================================================
  // ENGINEER RATINGS
  // ============================================================================

  app.get("/api/tickets/:ticketId/engineer-rating", async (req: any, res) => {
    try {
      const { allowed } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const rating = await storage.getEngineerRating(req.params.ticketId);
      res.json(rating || null);
    } catch (error) {
      console.error("Get engineer rating error:", error);
      res.status(500).json({ error: "Failed to fetch engineer rating" });
    }
  });

  app.post("/api/tickets/:ticketId/engineer-rating", async (req: any, res) => {
    try {
      const { allowed, ticket } = await checkTicketAccess(req.params.ticketId, req.session);
      if (!allowed || !ticket) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Set required fields from session and ticket
      const validation = insertEngineerRatingSchema.safeParse({
        ...req.body,
        ticketId: req.params.ticketId,
        ratedByUserId: req.session?.userId,
        tenantId: ticket.tenantId,
        engineerId: ticket.assignedToEngineerId,
      });
      
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const rating = await storage.createEngineerRating(validation.data);
      res.status(201).json(rating);
    } catch (error) {
      console.error("Create engineer rating error:", error);
      res.status(500).json({ error: "Failed to create engineer rating" });
    }
  });

  app.get("/api/engineers/:id/stats", async (req: any, res) => {
    try {
      // Only admins or the engineer themselves can view stats
      if (!req.session?.isSystemAdmin && req.session?.userId !== req.params.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const stats = await storage.getEngineerStats(req.params.id);
      res.json(stats);
    } catch (error) {
      console.error("Get engineer stats error:", error);
      res.status(500).json({ error: "Failed to fetch engineer stats" });
    }
  });

  // ============================================================================
  // SPARE PARTS (Admin and Manager management)
  // ============================================================================

  // Helper to check if user can manage inventory (admins and managers)
  const canManageInventory = (session: any) => {
    return session?.isSystemAdmin || session?.role === 'admin' || session?.role === 'manager';
  };

  app.get("/api/spare-parts", async (req: any, res) => {
    try {
      // Admins and managers can view spare parts
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      // System admins can view all or filter by tenantId from query
      // Company admins/managers can only view their company's spare parts
      let tenantId: string | undefined;
      if (req.session.isSystemAdmin) {
        tenantId = req.query.tenantId as string | undefined;
      } else {
        tenantId = req.session.tenantId;
        if (!tenantId) {
          return res.status(400).json({ error: "No company associated with your account" });
        }
      }
      
      const spareParts = await storage.getSpareParts(tenantId);
      res.json(spareParts);
    } catch (error) {
      console.error("Get spare parts error:", error);
      res.status(500).json({ error: "Failed to fetch spare parts" });
    }
  });

  app.post("/api/spare-parts", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      // Auto-set tenantId for non-system admins
      const dataWithTenant = {
        ...req.body,
        tenantId: req.session.isSystemAdmin ? req.body.tenantId : req.session.tenantId
      };
      
      const validation = insertSparePartSchema.safeParse(dataWithTenant);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      
      // Check for duplicate partCode
      const existing = await storage.getSparePartByCode(validation.data.partCode);
      if (existing) {
        return res.status(400).json({ error: "Part code already exists" });
      }

      const sparePart = await storage.createSparePart(validation.data);
      res.status(201).json(sparePart);
    } catch (error) {
      console.error("Create spare part error:", error);
      res.status(500).json({ error: "Failed to create spare part" });
    }
  });

  app.patch("/api/spare-parts/:id", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      // Verify spare part belongs to user's company (non-system admins)
      const existing = await storage.getSparePart(req.params.id, scopedTenantId);
      if (!existing) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      if (!req.session.isSystemAdmin && existing.tenantId !== req.session.tenantId) {
        return res.status(403).json({ error: "Access denied. This spare part belongs to another company." });
      }
      
      const sparePart = await storage.updateSparePart(req.params.id, req.body, scopedTenantId);
      if (!sparePart) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      res.json(sparePart);
    } catch (error) {
      console.error("Update spare part error:", error);
      res.status(500).json({ error: "Failed to update spare part" });
    }
  });

  app.delete("/api/spare-parts/:id", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      // Verify spare part belongs to user's company (non-system admins)
      const existing = await storage.getSparePart(req.params.id, scopedTenantId);
      if (!existing) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      if (!req.session.isSystemAdmin && existing.tenantId !== req.session.tenantId) {
        return res.status(403).json({ error: "Access denied. This spare part belongs to another company." });
      }
      
      // Check if spare part has transactions (prevent delete if used)
      const transactions = await storage.getInventoryTransactions(req.params.id);
      if (transactions.length > 0) {
        return res.status(400).json({ 
          error: "Cannot delete spare part with transaction history. Consider archiving instead.",
          hasTransactions: true 
        });
      }
      
      const success = await storage.deleteSparePart(req.params.id, scopedTenantId);
      if (!success) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete spare part error:", error);
      res.status(500).json({ error: "Failed to delete spare part" });
    }
  });

  // Get single spare part by ID
  app.get("/api/spare-parts/:id", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const sparePart = await storage.getSparePart(req.params.id, scopedTenantId);
      if (!sparePart) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      
      // Verify spare part belongs to user's company (non-system admins)
      if (!req.session.isSystemAdmin && sparePart.tenantId !== req.session.tenantId) {
        return res.status(403).json({ error: "Access denied. This spare part belongs to another company." });
      }
      
      res.json(sparePart);
    } catch (error) {
      console.error("Get spare part error:", error);
      res.status(500).json({ error: "Failed to fetch spare part" });
    }
  });

  // Stock adjustment endpoint
  app.post("/api/spare-parts/:id/adjust", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      // Verify spare part belongs to user's company (non-system admins)
      const existing = await storage.getSparePart(req.params.id, scopedTenantId);
      if (!existing) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      if (!req.session.isSystemAdmin && existing.tenantId !== req.session.tenantId) {
        return res.status(403).json({ error: "Access denied. This spare part belongs to another company." });
      }
      
      const { type, quantity, reason } = req.body;
      
      // Validation
      if (!type || !['IN', 'OUT', 'ADJUST'].includes(type)) {
        return res.status(400).json({ error: "Invalid type. Must be IN, OUT, or ADJUST" });
      }
      if (!quantity || quantity <= 0) {
        return res.status(400).json({ error: "Quantity must be a positive number" });
      }
      if (!reason || reason.trim().length === 0) {
        return res.status(400).json({ error: "Reason is required" });
      }
      
      const sparePart = await storage.adjustStock(
        req.params.id,
        type,
        quantity,
        reason,
        req.session.userId
      );
      
      if (!sparePart) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      
      res.json({ success: true, sparePart });
    } catch (error: any) {
      console.error("Adjust stock error:", error);
      if (error.message?.includes('Insufficient stock')) {
        return res.status(400).json({ error: error.message });
      }
      res.status(500).json({ error: "Failed to adjust stock" });
    }
  });

  // Get inventory transactions for a spare part
  app.get("/api/spare-parts/:id/transactions", async (req: any, res) => {
    try {
      if (!canManageInventory(req.session)) {
        return res.status(403).json({ error: "Access denied. Admin or Manager only." });
      }
      
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      // Verify spare part belongs to user's company (non-system admins)
      const existing = await storage.getSparePart(req.params.id, scopedTenantId);
      if (!existing) {
        return res.status(404).json({ error: "Spare part not found" });
      }
      if (!req.session.isSystemAdmin && existing.tenantId !== req.session.tenantId) {
        return res.status(403).json({ error: "Access denied. This spare part belongs to another company." });
      }
      
      const transactions = await storage.getInventoryTransactions(req.params.id);
      res.json(transactions);
    } catch (error) {
      console.error("Get transactions error:", error);
      res.status(500).json({ error: "Failed to fetch transactions" });
    }
  });

  // ============================================================================
  // NOTIFICATIONS
  // ============================================================================

  app.get("/api/notifications", async (req: any, res) => {
    try {
      // Users can only see their own notifications
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      // Only allow fetching own notifications (ignore userId query param)
      const notifications = await storage.getNotifications(req.session.userId);
      res.json(notifications);
    } catch (error) {
      console.error("Get notifications error:", error);
      res.status(500).json({ error: "Failed to fetch notifications" });
    }
  });

  app.post("/api/notifications", async (req: any, res) => {
    try {
      // Only admins can create notifications for other users
      if (!req.session?.isSystemAdmin) {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      
      const validation = insertNotificationSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const notification = await storage.createNotification(validation.data);
      
      // Send push notification
      try {
        await sendPushNotification(validation.data.userId, {
          title: validation.data.title,
          body: validation.data.message,
          tag: `notification-${notification.id}`,
          data: { url: validation.data.link || '/' }
        });
      } catch (pushError) {
        console.error("Push notification failed:", pushError);
      }
      
      res.status(201).json(notification);
    } catch (error) {
      console.error("Create notification error:", error);
      res.status(500).json({ error: "Failed to create notification" });
    }
  });

  app.patch("/api/notifications/:id/read", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      // First fetch the notification to check ownership BEFORE modifying
      const existingNotification = await storage.getNotificationById(req.params.id);
      if (!existingNotification) {
        return res.status(404).json({ error: "Notification not found" });
      }
      
      // Check ownership BEFORE marking as read
      if (existingNotification.userId !== req.session.userId && !req.session.isSystemAdmin) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Now safe to mark as read
      const notification = await storage.markNotificationAsRead(req.params.id);
      res.json(notification);
    } catch (error) {
      console.error("Mark notification read error:", error);
      res.status(500).json({ error: "Failed to mark notification as read" });
    }
  });

  app.post("/api/notifications/mark-all-read", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      // Users can only mark their own notifications as read (ignore userId in body)
      const success = await storage.markAllNotificationsAsRead(req.session.userId);
      res.json({ success });
    } catch (error) {
      console.error("Mark all notifications read error:", error);
      res.status(500).json({ error: "Failed to mark all notifications as read" });
    }
  });

  // ============================================================================
  // DASHBOARD STATS
  // ============================================================================

  app.get("/api/dashboard/stats", async (req: any, res) => {
    try {
      let tenantId: string | undefined;
      let branchId: string | undefined;
      
      if (req.session?.isSystemAdmin) {
        tenantId = req.query.tenantId as string | undefined;
        branchId = req.query.branchId as string | undefined;
      } else if (req.session?.tenantId) {
        tenantId = req.session.tenantId;
        branchId = req.query.branchId as string | undefined;
        if (branchId) {
          const branch = await storage.getBranch(branchId, tenantId);
          if (!branch || branch.tenantId !== tenantId) {
            return res.status(403).json({ error: "Access denied to this branch" });
          }
        }
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const stats = await storage.getDashboardStats(tenantId, branchId);
      res.json(stats);
    } catch (error) {
      console.error("Get dashboard stats error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard stats" });
    }
  });

  // ============================================================================
  // ENGINEER PORTAL (with session-based authorization)
  // ============================================================================

  // Middleware to verify engineer access (uses session)
  const requireEngineer = async (req: any, res: any, next: any) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Authentication required. Please login." });
    }
    if (!req.session.isEngineer) {
      return res.status(403).json({ error: "Access denied. Engineers only." });
    }
    
    // Fetch fresh user data to verify status
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: "User not found" });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: "Account is not active" });
    }
    // Check both isEngineer boolean AND role === 'engineer' for backward compatibility
    if (!user.isEngineer && user.role !== 'engineer') {
      return res.status(403).json({ error: "Access denied. Engineers only." });
    }
    
    req.engineerId = user.id;
    req.currentUser = user;
    next();
  };

  // Middleware to require admin access (uses session)
  const requireAdmin = async (req: any, res: any, next: any) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Authentication required. Please login." });
    }
    if (!req.session.isSystemAdmin && (req.session.role !== 'admin' || !!req.session.tenantId)) {
      return res.status(403).json({ error: "Access denied. Admin only." });
    }
    
    // Fetch fresh user data to verify status
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: "User not found" });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: "Account is not active" });
    }
    if (!user.isSystemAdmin && (user.role !== 'admin' || !!user.tenantId)) {
      return res.status(403).json({ error: "Access denied. Admin only." });
    }
    
    req.currentUser = user;
    next();
  };

  // ============================================================================
  // SLA RULES
  // ============================================================================

  const slaWriteSchema = z.object({
    name: z.string().trim().min(1).max(120),
    priority: z.enum(["low", "medium", "high", "critical"]),
    responseTimeHours: z.number().int().min(1).max(8760),
    resolutionTimeHours: z.number().int().min(1).max(8760),
  }).strict();

  app.get("/api/sla-rules", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const slaRules = await storage.getSlaRules();
      res.json(slaRules);
    } catch (error) {
      console.error("Get SLA rules error:", error);
      res.status(500).json({ error: "Failed to fetch SLA rules" });
    }
  });

  app.post("/api/sla-rules", requireAdmin, async (req: any, res) => {
    try {
      const validation = slaWriteSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      if (validation.data.resolutionTimeHours < validation.data.responseTimeHours) {
        return res.status(400).json({ error: "Resolution time must be at least response time." });
      }
      const existing = await storage.getSlaRules();
      if (existing.some(r => r.priority === validation.data.priority)) {
        return res.status(409).json({ error: "A rule for this priority already exists. Edit it instead." });
      }
      const slaRule = await storage.createSlaRule(validation.data);
      res.status(201).json(slaRule);
    } catch (error) {
      console.error("Create SLA rule error:", error);
      res.status(500).json({ error: "Failed to create SLA rule" });
    }
  });

  app.patch("/api/sla-rules/:id", requireAdmin, async (req: any, res) => {
    try {
      const validation = slaWriteSchema.partial().strict().safeParse(req.body);
      if (!validation.success || !Object.keys(validation.data || {}).length) {
        return res.status(400).json({ error: "Provide valid SLA fields; hours must be integers from 1 to 8760." });
      }
      const current = await storage.getSlaRule(req.params.id);
      if (!current) return res.status(404).json({ error: "SLA rule not found" });
      const merged = { ...current, ...validation.data };
      if (merged.resolutionTimeHours < merged.responseTimeHours) {
        return res.status(400).json({ error: "Resolution time must be at least response time." });
      }
      const existing = await storage.getSlaRules();
      if (existing.some(r => r.id !== current.id && r.priority === merged.priority)) {
        return res.status(409).json({ error: "A rule for this priority already exists." });
      }
      const slaRule = await storage.updateSlaRule(req.params.id, validation.data);
      if (!slaRule) {
        return res.status(404).json({ error: "SLA rule not found" });
      }
      res.json(slaRule);
    } catch (error) {
      console.error("Update SLA rule error:", error);
      res.status(500).json({ error: "Failed to update SLA rule" });
    }
  });


  // Run the automatic SLA breach check now. The sweep itself is a system
  // process (server/services/slaSweep.ts); this endpoint only gives hosts that
  // do not keep a background timer a way to trigger it, and is IT-admin only.
  app.post("/api/admin/sla-sweep", requireAdmin, async (_req: any, res) => {
    try {
      const sweep = await runSlaBreachSweep();
      res.json(sweep);
    } catch (error) {
      console.error("SLA breach sweep error:", error);
      res.status(500).json({ error: "Failed to run the SLA breach check" });
    }
  });

  // Get engineer dashboard stats
  app.get("/api/engineer/dashboard", requireEngineer, async (req: any, res) => {
    try {
      const engineerId = req.engineerId;
      
      // Get open tickets count
      const tickets = await storage.getEngineerTickets(engineerId);
      const openTickets = tickets.filter((t: any) => t.status === 'open' || t.status === 'in_progress').length;
      
      // Get average rating
      const ratingsStats = await storage.getEngineerRatingsStats(engineerId, 365);
      const averageRating = ratingsStats?.averageRating || 0;
      
      // Get assigned companies count
      const companies = await storage.getEngineerCompanies(engineerId);
      const totalCompanies = companies?.length || 0;
      
      res.json({
        openTickets,
        averageRating,
        totalCompanies,
      });
    } catch (error) {
      console.error("Get engineer dashboard error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard data" });
    }
  });

  // Get engineer's tickets trend (monthly created vs resolved)
  app.get("/api/engineer/tickets-trend/:engineerId", requireEngineer, async (req: any, res) => {
    try {
      const engineerId = req.engineerId;
      const tickets = await storage.getEngineerTickets(engineerId);
      
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const now = new Date();
      const trendData: { label: string; created: number; resolved: number }[] = [];
      
      // Get last 6 months
      for (let i = 5; i >= 0; i--) {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
        
        const created = tickets.filter((t: any) => {
          const date = new Date(t.createdAt);
          return date >= monthDate && date <= monthEnd;
        }).length;
        
        const resolved = tickets.filter((t: any) => {
          if (!['resolved', 'closed'].includes(t.status)) return false;
          const date = new Date(t.updatedAt);
          return date >= monthDate && date <= monthEnd;
        }).length;
        
        trendData.push({
          label: months[monthDate.getMonth()],
          created,
          resolved
        });
      }
      
      res.json(trendData);
    } catch (error) {
      console.error("Engineer tickets trend error:", error);
      res.status(500).json({ error: "Failed to fetch tickets trend" });
    }
  });

  // Get engineer's tickets only
  app.get("/api/engineer/tickets", requireEngineer, async (req: any, res) => {
    try {
      const tickets = await storage.getEngineerTickets(req.engineerId);
      res.json(tickets);
    } catch (error) {
      console.error("Get engineer tickets error:", error);
      res.status(500).json({ error: "Failed to fetch tickets" });
    }
  });

  // Get single ticket (only if assigned to engineer)
  app.get("/api/engineer/tickets/:id", requireEngineer, async (req: any, res) => {
    try {
      const ticket = await storage.getTicket(req.params.id);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.assignedToEngineerId !== req.engineerId) {
        return res.status(403).json({ error: "Access denied. This ticket is not assigned to you." });
      }
      const [tenant, creator] = await Promise.all([
        ticket.tenantId ? storage.getTenant(ticket.tenantId) : Promise.resolve(undefined),
        ticket.createdByUserId ? storage.getUser(ticket.createdByUserId) : Promise.resolve(undefined),
      ]);
      res.json({
        ...ticket,
        tenantName: tenant?.name ?? null,
        createdByName: creator?.name ?? null,
      });
    } catch (error) {
      console.error("Get engineer ticket error:", error);
      res.status(500).json({ error: "Failed to fetch ticket" });
    }
  });

  // Add note to engineer's ticket
  app.post("/api/engineer/tickets/:id/notes", requireEngineer, async (req: any, res) => {
    try {
      const ticket = await storage.getTicket(req.params.id);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.assignedToEngineerId !== req.engineerId) {
        return res.status(403).json({ error: "Access denied. This ticket is not assigned to you." });
      }

      const validation = insertTicketMessageSchema.safeParse({
        ticketId: req.params.id,
        senderId: req.engineerId,
        text: req.body.text,
        isInternalNote: req.body.isInternalNote || false,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }

      const message = await storage.createTicketMessage(validation.data);
      res.status(201).json(message);
    } catch (error) {
      console.error("Add note error:", error);
      res.status(500).json({ error: "Failed to add note" });
    }
  });

  // Update ticket status (engineer)
  app.put("/api/engineer/tickets/:id/status", requireEngineer, async (req: any, res) => {
    try {
      const ticket = await storage.getTicket(req.params.id);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.assignedToEngineerId !== req.engineerId) {
        return res.status(403).json({ error: "Access denied. This ticket is not assigned to you." });
      }

      const { status } = req.body;
      if (!status) {
        return res.status(400).json({ error: "Status is required" });
      }

      const updated = await storage.updateTicket(req.params.id, { status });
      res.json(updated);
    } catch (error) {
      console.error("Update ticket status error:", error);
      res.status(500).json({ error: "Failed to update ticket status" });
    }
  });

  // Get engineer's assigned companies
  app.get("/api/engineer/companies", requireEngineer, async (req: any, res) => {
    try {
      const companies = await storage.getEngineerCompanies(req.engineerId);
      res.json(companies);
    } catch (error) {
      console.error("Get engineer companies error:", error);
      res.status(500).json({ error: "Failed to fetch companies" });
    }
  });

  // Get engineer's ratings stats
  app.get("/api/engineer/ratings", requireEngineer, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 365;
      const stats = await storage.getEngineerRatingsStats(req.engineerId, range);
      res.json(stats);
    } catch (error) {
      console.error("Get engineer ratings error:", error);
      res.status(500).json({ error: "Failed to fetch ratings" });
    }
  });

  // Get engineer's payroll slips
  app.get("/api/engineer/payroll", requireEngineer, async (req: any, res) => {
    try {
      const slips = await storage.getPayrollSlips(req.engineerId);
      res.json(slips);
    } catch (error) {
      console.error("Get engineer payroll error:", error);
      res.status(500).json({ error: "Failed to fetch payroll" });
    }
  });

  // Get single payroll slip (only if belongs to engineer)
  app.get("/api/engineer/payroll/:id", requireEngineer, async (req: any, res) => {
    try {
      const slip = await storage.getPayrollSlip(req.params.id);
      if (!slip) {
        return res.status(404).json({ error: "Payroll slip not found" });
      }
      if (slip.engineerId !== req.engineerId) {
        return res.status(403).json({ error: "Access denied. This payroll slip does not belong to you." });
      }

      const deductions = await storage.getPayrollDeductions(slip.id);
      const allowancesList = await storage.getPayrollAllowances(slip.id);
      res.json({ ...slip, deductions, allowancesList });
    } catch (error) {
      console.error("Get payroll slip error:", error);
      res.status(500).json({ error: "Failed to fetch payroll slip" });
    }
  });

  app.get("/api/engineer/evaluations", requireEngineer, async (req: any, res) => {
    try {
      const evaluations = await storage.getEmployeeEvaluations(req.engineerId);
      res.json(evaluations);
    } catch (error) {
      console.error("Get engineer evaluations error:", error);
      res.status(500).json({ error: "Failed to fetch evaluations" });
    }
  });

  // ============================================================================
  // ENGINEER ATTENDANCE (GPS-based check-in/check-out)
  // ============================================================================

  // Get engineer's attendance history
  app.get("/api/engineer/attendance", requireEngineer, async (req: any, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit) : 30;
      const attendance = await storage.getEngineerAttendance(req.engineerId, limit);
      res.json(attendance);
    } catch (error) {
      console.error("Get engineer attendance error:", error);
      res.status(500).json({ error: "Failed to fetch attendance records" });
    }
  });

  // Get engineer's current active attendance (if checked in)
  app.get("/api/engineer/attendance/active", requireEngineer, async (req: any, res) => {
    try {
      const active = await storage.getEngineerActiveAttendance(req.engineerId);
      res.json(active || null);
    } catch (error) {
      console.error("Get active attendance error:", error);
      res.status(500).json({ error: "Failed to fetch active attendance" });
    }
  });

  // Check in with GPS location
  app.post("/api/engineer/attendance/check-in", requireEngineer, async (req: any, res) => {
    try {
      // Check if already checked in
      const existing = await storage.getEngineerActiveAttendance(req.engineerId);
      if (existing) {
        return res.status(400).json({ error: "You are already checked in. Please check out first." });
      }

      const { latitude, longitude, address, notes } = req.body;
      const attendance = await storage.createEngineerAttendance({
        engineerId: req.engineerId,
        checkInLatitude: latitude ? String(latitude) : null,
        checkInLongitude: longitude ? String(longitude) : null,
        checkInAddress: address || null,
        notes: notes || null,
      });
      res.status(201).json(attendance);
    } catch (error) {
      console.error("Check-in error:", error);
      res.status(500).json({ error: "Failed to check in" });
    }
  });

  // Check out with GPS location
  app.post("/api/engineer/attendance/check-out", requireEngineer, async (req: any, res) => {
    try {
      // Find active attendance record
      const active = await storage.getEngineerActiveAttendance(req.engineerId);
      if (!active) {
        return res.status(400).json({ error: "You are not currently checked in." });
      }

      const { latitude, longitude, address, notes } = req.body;
      const checkOutTime = new Date();
      const checkInTime = new Date(active.checkInTime);
      const totalHours = (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);

      const updated = await storage.updateEngineerAttendance(active.id, {
        checkOutTime: checkOutTime,
        checkOutLatitude: latitude ? String(latitude) : null,
        checkOutLongitude: longitude ? String(longitude) : null,
        checkOutAddress: address || null,
        totalHours: String(totalHours.toFixed(2)),
        notes: notes ? `${active.notes || ""}\n${notes}` : active.notes,
      });
      res.json(updated);
    } catch (error) {
      console.error("Check-out error:", error);
      res.status(500).json({ error: "Failed to check out" });
    }
  });

  // Export attendance to Excel
  app.get("/api/engineer/attendance/export", requireEngineer, async (req: any, res) => {
    try {
      const ExcelJS = await import("exceljs");
      const attendance = await storage.getEngineerAttendance(req.engineerId, 1000);
      
      const data = attendance.map(record => ({
        "Date": record.checkInTime ? new Date(record.checkInTime).toLocaleDateString() : "",
        "Check In Time": record.checkInTime ? new Date(record.checkInTime).toLocaleTimeString() : "",
        "Check In Address": record.checkInAddress || "",
        "Check Out Time": record.checkOutTime ? new Date(record.checkOutTime).toLocaleTimeString() : "",
        "Check Out Address": record.checkOutAddress || "",
        "Total Hours": record.totalHours ? parseFloat(record.totalHours).toFixed(2) : "",
        "Status": record.checkOutTime ? "Completed" : "Active",
        "Notes": record.notes || ""
      }));

      const workbook = new ExcelJS.default.Workbook();
      const worksheet = workbook.addWorksheet("Attendance");
      
      worksheet.columns = [
        { header: "Date", key: "Date", width: 15 },
        { header: "Check In Time", key: "Check In Time", width: 20 },
        { header: "Check In Address", key: "Check In Address", width: 30 },
        { header: "Check Out Time", key: "Check Out Time", width: 20 },
        { header: "Check Out Address", key: "Check Out Address", width: 30 },
        { header: "Total Hours", key: "Total Hours", width: 15 },
        { header: "Status", key: "Status", width: 15 },
        { header: "Notes", key: "Notes", width: 30 }
      ];
      
      data.forEach(row => worksheet.addRow(row));
      
      const buffer = await workbook.xlsx.writeBuffer();
      
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="attendance_${new Date().toISOString().split("T")[0]}.xlsx"`);
      res.send(buffer);
    } catch (error) {
      console.error("Export attendance error:", error);
      res.status(500).json({ error: "Failed to export attendance" });
    }
  });

  // ============================================================================
  // ADMIN: ENGINEER COMPANY ASSIGNMENTS
  // ============================================================================

  app.get("/api/admin/engineer-company-assignments", requireAdmin, async (req: any, res) => {
    try {
      const engineerId = req.query.engineerId as string | undefined;
      const assignments = await storage.getEngineerCompanyAssignments(engineerId);
      res.json(assignments);
    } catch (error) {
      console.error("Get assignments error:", error);
      res.status(500).json({ error: "Failed to fetch assignments" });
    }
  });

  app.post("/api/admin/engineer-company-assignments", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertEngineerCompanyAssignmentSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const assignment = await storage.createEngineerCompanyAssignment(validation.data);
      res.status(201).json(assignment);
    } catch (error) {
      console.error("Create assignment error:", error);
      res.status(500).json({ error: "Failed to create assignment" });
    }
  });

  app.patch("/api/admin/engineer-company-assignments/:id", requireAdmin, async (req: any, res) => {
    try {
      const assignment = await storage.updateEngineerCompanyAssignment(req.params.id, req.body);
      if (!assignment) {
        return res.status(404).json({ error: "Assignment not found" });
      }
      res.json(assignment);
    } catch (error) {
      console.error("Update assignment error:", error);
      res.status(500).json({ error: "Failed to update assignment" });
    }
  });

  app.delete("/api/admin/engineer-company-assignments/:id", requireAdmin, async (req: any, res) => {
    try {
      const success = await storage.deleteEngineerCompanyAssignment(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Assignment not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete assignment error:", error);
      res.status(500).json({ error: "Failed to delete assignment" });
    }
  });

  // Get IT Representatives authorized for a specific company (for ticket assignment dropdown)
  app.get("/api/companies/:companyId/authorized-engineers", async (req: any, res) => {
    try {
      // Authorization: must be system admin, or belong to this company as admin/manager
      const companyId = req.params.companyId;
      let hasAccess = false;
      
      if (req.session?.isSystemAdmin) {
        hasAccess = true;
      } else if (req.session?.role === 'maintenance_manager') {
        hasAccess = true;
      } else if (req.session?.tenantId === companyId && 
                 ['admin', 'manager'].includes(req.session.role)) {
        hasAccess = true;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Get all active assignments for this company
      const allAssignments = await storage.getEngineerCompanyAssignments();
      const companyAssignments = allAssignments.filter(
        a => a.companyId === companyId && a.isActive
      );
      
      // Get the engineer details for each assignment
      const engineers = await Promise.all(
        companyAssignments.map(async (assignment) => {
          const engineer = await storage.getUser(assignment.engineerId);
          if (engineer && engineer.status === 'active') {
            return {
              id: engineer.id,
              name: engineer.name,
              email: engineer.email,
              hourlyRate: engineer.hourlyRate,
              currency: engineer.currency
            };
          }
          return null;
        })
      );
      
      res.json(engineers.filter(e => e !== null));
    } catch (error) {
      console.error("Get authorized engineers error:", error);
      res.status(500).json({ error: "Failed to fetch authorized engineers" });
    }
  });

  // Assign an IT Representative to a company
  app.post("/api/engineers/:engineerId/companies/:companyId", requireAdmin, async (req: any, res) => {
    try {
      const { engineerId, companyId } = req.params;
      
      // Verify engineer exists and is valid
      const engineer = await storage.getUser(engineerId);
      if (!engineer || (engineer.role !== 'engineer' && !engineer.isEngineer)) {
        return res.status(404).json({ error: "IT Representative not found" });
      }
      
      // Verify company exists
      const company = await storage.getTenant(companyId);
      if (!company) {
        return res.status(404).json({ error: "Company not found" });
      }
      
      // Check if assignment already exists
      const allAssignments = await storage.getEngineerCompanyAssignments();
      const existing = allAssignments.find(
        a => a.engineerId === engineerId && a.companyId === companyId
      );
      
      if (existing) {
        // Reactivate if inactive
        if (!existing.isActive) {
          const updated = await storage.updateEngineerCompanyAssignment(existing.id, { isActive: true });
          return res.json(updated);
        }
        return res.status(400).json({ error: "IT Representative is already assigned to this company" });
      }
      
      // Create new assignment
      const assignment = await storage.createEngineerCompanyAssignment({
        engineerId,
        companyId,
        isActive: true,
      });
      
      res.json(assignment);
    } catch (error) {
      console.error("Assign engineer to company error:", error);
      res.status(500).json({ error: "Failed to assign IT Representative" });
    }
  });

  // Remove an IT Representative from a company
  app.delete("/api/engineers/:engineerId/companies/:companyId", requireAdmin, async (req: any, res) => {
    try {
      const { engineerId, companyId } = req.params;
      
      // Find the assignment
      const allAssignments = await storage.getEngineerCompanyAssignments();
      const assignment = allAssignments.find(
        a => a.engineerId === engineerId && a.companyId === companyId && a.isActive
      );
      
      if (!assignment) {
        return res.status(404).json({ error: "Assignment not found" });
      }
      
      // Soft delete by setting isActive to false
      const updated = await storage.updateEngineerCompanyAssignment(assignment.id, { isActive: false });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Remove engineer from company error:", error);
      res.status(500).json({ error: "Failed to remove IT Representative" });
    }
  });

  // ============================================================================
  // ADMIN: PAYROLL SLIPS
  // ============================================================================

  async function recalcSlipTotals(slipId: string) {
    const slip = await storage.getPayrollSlip(slipId);
    if (!slip) return;
    const allowances = await storage.getPayrollAllowances(slipId);
    const deductions = await storage.getPayrollDeductions(slipId);
    const totalAllowances = allowances.reduce((s, a) => s + parseFloat(String(a.amount)), 0);
    const totalDeductions = deductions.reduce((s, d) => s + parseFloat(String(d.amount)), 0);
    const baseSalary = parseFloat(String(slip.baseSalary)) || 0;
    await storage.updatePayrollSlip(slipId, {
      allowances: totalAllowances.toFixed(2),
      deductionsTotal: totalDeductions.toFixed(2),
      netSalary: (baseSalary + totalAllowances - totalDeductions).toFixed(2),
    });
  }

  app.get("/api/admin/payroll-slips", requireAdmin, async (req: any, res) => {
    try {
      const engineerId = req.query.engineerId as string | undefined;
      const slips = await storage.getPayrollSlips(engineerId);
      res.json(slips);
    } catch (error) {
      console.error("Get payroll slips error:", error);
      res.status(500).json({ error: "Failed to fetch payroll slips" });
    }
  });

  app.post("/api/admin/payroll-slips", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertPayrollSlipSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const slip = await storage.createPayrollSlip(validation.data);
      res.status(201).json(slip);
    } catch (error) {
      console.error("Create payroll slip error:", error);
      res.status(500).json({ error: "Failed to create payroll slip" });
    }
  });

  app.patch("/api/admin/payroll-slips/:id", requireAdmin, async (req: any, res) => {
    try {
      const slip = await storage.updatePayrollSlip(req.params.id, req.body);
      if (!slip) {
        return res.status(404).json({ error: "Payroll slip not found" });
      }
      res.json(slip);
    } catch (error) {
      console.error("Update payroll slip error:", error);
      res.status(500).json({ error: "Failed to update payroll slip" });
    }
  });

  app.delete("/api/admin/payroll-slips/:id", requireAdmin, async (req: any, res) => {
    try {
      const success = await storage.deletePayrollSlip(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Payroll slip not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete payroll slip error:", error);
      res.status(500).json({ error: "Failed to delete payroll slip" });
    }
  });

  app.get("/api/admin/payroll-slips/:id/deductions", requireAdmin, async (req: any, res) => {
    try {
      const deductions = await storage.getPayrollDeductions(req.params.id);
      res.json(deductions);
    } catch (error) {
      console.error("Get deductions error:", error);
      res.status(500).json({ error: "Failed to fetch deductions" });
    }
  });

  app.post("/api/admin/payroll-slips/:id/deductions", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertPayrollDeductionSchema.safeParse({
        ...req.body,
        payrollSlipId: req.params.id,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const deduction = await storage.createPayrollDeduction(validation.data);
      await recalcSlipTotals(req.params.id);
      res.status(201).json(deduction);
    } catch (error) {
      console.error("Create deduction error:", error);
      res.status(500).json({ error: "Failed to create deduction" });
    }
  });

  app.delete("/api/admin/payroll-deductions/:id", requireAdmin, async (req: any, res) => {
    try {
      const slipId = req.query.slipId as string;
      const success = await storage.deletePayrollDeduction(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Deduction not found" });
      }
      if (slipId) await recalcSlipTotals(slipId).catch(() => {});
      res.json({ success: true });
    } catch (error) {
      console.error("Delete deduction error:", error);
      res.status(500).json({ error: "Failed to delete deduction" });
    }
  });

  app.patch("/api/admin/payroll-deductions/:id", requireAdmin, async (req: any, res) => {
    try {
      const slipId = req.query.slipId as string;
      const validation = insertPayrollDeductionSchema.partial().safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const updated = await storage.updatePayrollDeduction(req.params.id, validation.data);
      if (!updated) {
        return res.status(404).json({ error: "Deduction not found" });
      }
      if (slipId) await recalcSlipTotals(slipId).catch(() => {});
      res.json(updated);
    } catch (error) {
      console.error("Update deduction error:", error);
      res.status(500).json({ error: "Failed to update deduction" });
    }
  });

  app.get("/api/admin/payroll-slips/:id/allowances", requireAdmin, async (req: any, res) => {
    try {
      const allowances = await storage.getPayrollAllowances(req.params.id);
      res.json(allowances);
    } catch (error) {
      console.error("Get allowances error:", error);
      res.status(500).json({ error: "Failed to fetch allowances" });
    }
  });

  app.post("/api/admin/payroll-slips/:id/allowances", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertPayrollAllowanceSchema.safeParse({
        ...req.body,
        payrollSlipId: req.params.id,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const allowance = await storage.createPayrollAllowance(validation.data);
      await recalcSlipTotals(req.params.id);
      res.status(201).json(allowance);
    } catch (error) {
      console.error("Create allowance error:", error);
      res.status(500).json({ error: "Failed to create allowance" });
    }
  });

  app.delete("/api/admin/payroll-allowances/:id", requireAdmin, async (req: any, res) => {
    try {
      const slipId = req.query.slipId as string;
      const success = await storage.deletePayrollAllowance(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Allowance not found" });
      }
      if (slipId) await recalcSlipTotals(slipId).catch(() => {});
      res.json({ success: true });
    } catch (error) {
      console.error("Delete allowance error:", error);
      res.status(500).json({ error: "Failed to delete allowance" });
    }
  });

  app.patch("/api/admin/payroll-allowances/:id", requireAdmin, async (req: any, res) => {
    try {
      const slipId = req.query.slipId as string;
      const validation = insertPayrollAllowanceSchema.partial().safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const updated = await storage.updatePayrollAllowance(req.params.id, validation.data);
      if (!updated) {
        return res.status(404).json({ error: "Allowance not found" });
      }
      if (slipId) await recalcSlipTotals(slipId).catch(() => {});
      res.json(updated);
    } catch (error) {
      console.error("Update allowance error:", error);
      res.status(500).json({ error: "Failed to update allowance" });
    }
  });

  app.get("/api/admin/evaluations", requireAdmin, async (req: any, res) => {
    try {
      const userId = req.query.userId as string | undefined;
      if (userId) {
        const evaluations = await storage.getEmployeeEvaluations(userId);
        return res.json(evaluations);
      }
      res.json([]);
    } catch (error) {
      console.error("Get evaluations error:", error);
      res.status(500).json({ error: "Failed to fetch evaluations" });
    }
  });

  app.post("/api/admin/evaluations", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertEmployeeEvaluationSchema.safeParse({
        ...req.body,
        evaluatorId: req.currentUser.id,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const evaluation = await storage.createEmployeeEvaluation(validation.data);

      const criteriaKeys = ["criteriaCommitment", "criteriaSocialIntelligence", "criteriaLearning", "criteriaInnovation", "criteriaPerformanceQuality"] as const;
      const totalImpact = criteriaKeys.reduce((sum, key) => {
        const score = (evaluation as any)[key];
        return sum + (score != null ? (score - 50) * 10 : 0);
      }, 0);

      if (totalImpact !== 0) {
        const slips = await storage.getPayrollSlips(evaluation.userId);
        const matchingSlip = slips.find((s: any) => s.periodYearMonth === evaluation.periodYearMonth);

        if (matchingSlip) {
          const existingAllowances = await storage.getPayrollAllowances(matchingSlip.id);
          const existingEvalAllowance = existingAllowances.find((a: any) => a.name === `Evaluation Bonus (${evaluation.periodYearMonth})`);
          if (existingEvalAllowance) await storage.deletePayrollAllowance(existingEvalAllowance.id);

          const existingDeductions = await storage.getPayrollDeductions(matchingSlip.id);
          const existingEvalDeduction = existingDeductions.find((d: any) => d.reason === `Evaluation Deduction (${evaluation.periodYearMonth})`);
          if (existingEvalDeduction) await storage.deletePayrollDeduction(existingEvalDeduction.id);

          if (totalImpact > 0) {
            await storage.createPayrollAllowance({
              payrollSlipId: matchingSlip.id,
              name: `Evaluation Bonus (${evaluation.periodYearMonth})`,
              amount: totalImpact.toFixed(2),
            });
          } else {
            await storage.createPayrollDeduction({
              payrollSlipId: matchingSlip.id,
              amount: Math.abs(totalImpact).toFixed(2),
              reason: `Evaluation Deduction (${evaluation.periodYearMonth})`,
              referenceType: "other",
            });
          }
          await recalcSlipTotals(matchingSlip.id);
        }
      }

      res.status(201).json(evaluation);
    } catch (error) {
      console.error("Create evaluation error:", error);
      res.status(500).json({ error: "Failed to create evaluation" });
    }
  });

  app.get("/api/admin/payroll-client-performance", requireAdmin, async (req: any, res) => {
    try {
      const { engineerId, periodYearMonth } = req.query as { engineerId?: string; periodYearMonth?: string };
      if (!engineerId || !periodYearMonth) {
        return res.status(400).json({ error: "engineerId and periodYearMonth are required" });
      }
      const result = await storage.getClientPerformanceByEngineerMonth(engineerId, periodYearMonth);
      res.json(result);
    } catch (error) {
      console.error("Client performance error:", error);
      res.status(500).json({ error: "Failed to fetch client performance data" });
    }
  });

  app.get("/api/admin/payroll-client-performance-annual", requireAdmin, async (req: any, res) => {
    try {
      const { engineerId, year } = req.query as { engineerId?: string; year?: string };
      if (!engineerId || !year) {
        return res.status(400).json({ error: "engineerId and year are required" });
      }
      const parsedYear = parseInt(year);
      if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        return res.status(400).json({ error: "year must be a valid 4-digit year" });
      }
      const result = await storage.getClientPerformanceByEngineerYear(engineerId, parsedYear);
      res.json(result);
    } catch (error) {
      console.error("Annual client performance error:", error);
      res.status(500).json({ error: "Failed to fetch annual client performance data" });
    }
  });

  app.delete("/api/admin/evaluations/:id", requireAdmin, async (req: any, res) => {
    try {
      const evaluation = await storage.getEmployeeEvaluation(req.params.id);
      if (!evaluation) {
        return res.status(404).json({ error: "Evaluation not found" });
      }

      const criteriaKeys = ["criteriaCommitment", "criteriaSocialIntelligence", "criteriaLearning", "criteriaInnovation", "criteriaPerformanceQuality"] as const;
      const totalImpact = criteriaKeys.reduce((sum, key) => {
        const score = (evaluation as any)[key];
        return sum + (score != null ? (score - 50) * 10 : 0);
      }, 0);

      const success = await storage.deleteEmployeeEvaluation(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Evaluation not found" });
      }

      if (totalImpact !== 0) {
        const slips = await storage.getPayrollSlips(evaluation.userId);
        const matchingSlip = slips.find((s: any) => s.periodYearMonth === evaluation.periodYearMonth);
        if (matchingSlip) {
          const evalLabel = totalImpact > 0
            ? `Evaluation Bonus (${evaluation.periodYearMonth})`
            : `Evaluation Deduction (${evaluation.periodYearMonth})`;

          if (totalImpact > 0) {
            const allowances = await storage.getPayrollAllowances(matchingSlip.id);
            const evalAllowance = allowances.find((a: any) => a.name === evalLabel);
            if (evalAllowance) {
              await storage.deletePayrollAllowance(evalAllowance.id);
            }
          } else {
            const deductions = await storage.getPayrollDeductions(matchingSlip.id);
            const evalDeduction = deductions.find((d: any) => d.reason === evalLabel);
            if (evalDeduction) {
              await storage.deletePayrollDeduction(evalDeduction.id);
            }
          }
          await recalcSlipTotals(matchingSlip.id);
        }
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Delete evaluation error:", error);
      res.status(500).json({ error: "Failed to delete evaluation" });
    }
  });

  // ============================================================================
  // EMPLOYEE PORTAL
  // ============================================================================

  // Middleware to require employee access (regular employees only, not admins/managers/engineers)
  const requireEmployee = async (req: any, res: any, next: any) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Authentication required. Please login." });
    }
    
    // Block engineers and system admins
    if (req.session.isEngineer || req.session.role === 'engineer') {
      return res.status(403).json({ error: "Access denied. Employee portal only." });
    }
    if (req.session.isSystemAdmin) {
      return res.status(403).json({ error: "Access denied. Employee portal only." });
    }
    
    // Fetch fresh user data to verify
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: "User not found" });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: "Account is not active" });
    }
    if (!user.tenantId) {
      return res.status(403).json({ error: "Employee portal requires a company association" });
    }
    
    // Block tenant admins and managers - they should use the tenant dashboard
    if (user.role === 'admin' || user.role === 'manager') {
      return res.status(403).json({ error: "Access denied. Employee portal is for employees only. Please use the management dashboard." });
    }
    
    req.currentUser = user;
    next();
  };

  app.get("/api/employee/me", requireEmployee, async (req: any, res) => {
    try {
      const { password: _, ...userWithoutPassword } = req.currentUser;
      res.json(userWithoutPassword);
    } catch (error) {
      console.error("Get employee error:", error);
      res.status(500).json({ error: "Failed to fetch employee data" });
    }
  });

  app.get("/api/employee/devices", requireEmployee, async (req: any, res) => {
    try {
      const devices = await storage.getDevicesByUser(req.currentUser.id);
      res.json(devices);
    } catch (error) {
      console.error("Get employee devices error:", error);
      res.status(500).json({ error: "Failed to fetch devices" });
    }
  });

  app.get("/api/employee/tickets", requireEmployee, async (req: any, res) => {
    try {
      const tickets = await storage.getTicketsByUser(req.currentUser.id);
      
      // Enrich tickets with engineer name and rating info for past tickets
      const enrichedTickets = await Promise.all(tickets.map(async (ticket) => {
        let assignedEngineerName = null;
        let engineerRating = null;
        
        if (ticket.assignedToEngineerId) {
          const engineer = await storage.getUser(ticket.assignedToEngineerId);
          if (engineer) {
            assignedEngineerName = engineer.name;
          }
          // Get existing rating if any (for resolved/closed tickets)
          if (['resolved', 'closed'].includes(ticket.status)) {
            engineerRating = await storage.getEngineerRating(ticket.id);
          }
        }
        
        let ticketRating = null;
        if (['resolved', 'closed'].includes(ticket.status)) {
          ticketRating = await storage.getTicketRating(ticket.id, ticket.tenantId || undefined);
        }
        
        return {
          ...ticket,
          assignedEngineerName,
          engineerRating,
          ticketRating
        };
      }));
      
      res.json(enrichedTickets);
    } catch (error) {
      console.error("Get employee tickets error:", error);
      res.status(500).json({ error: "Failed to fetch tickets" });
    }
  });

  app.post("/api/employee/tickets", requireEmployee, async (req: any, res) => {
    try {
      const validation = insertTicketSchema.safeParse({
        ...req.body,
        tenantId: req.currentUser.tenantId,
        createdByUserId: req.currentUser.id,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const ticket = await storage.createTicket(validation.data);
      
      // Send notification to admins, managers, and system admins about new employee ticket
      await (async () => {
        try {
          const tenantId = req.currentUser.tenantId;
          const tenant = await storage.getTenant(tenantId);
          const allUsers = await storage.getUsers();
          
          // Get company managers
          const managers = allUsers.filter(u => 
            u.tenantId === tenantId && 
            (u.role === 'admin' || u.role === 'manager')
          );
          
          // Get system admins (no tenantId means system admin)
          const systemAdmins = allUsers.filter(u => !u.tenantId && u.role === 'admin');
          
          const priorityLabels: Record<string, string> = {
            critical: '🔴 Critical',
            high: '🟠 High',
            medium: '🟡 Medium',
            low: '🟢 Low'
          };
          
          const typeLabels: Record<string, string> = {
            issue: 'Technical Issue',
            request: 'New Device Request',
            inquiry: 'General Inquiry'
          };
          
          // Notify company managers
          for (const manager of managers) {
            await storage.createNotification({
              userId: manager.id,
              title: `New Ticket from ${req.currentUser.name}`,
              message: `${typeLabels[ticket.ticketType || 'issue'] || 'Ticket'}: "${ticket.title}" - Priority: ${priorityLabels[ticket.priority] || ticket.priority}`,
              type: ticket.priority === 'critical' ? 'warning' : 'info',
              link: `/tenant/tickets/${ticket.id}`
            });
          }
          
          // Notify system admins with company name
          const companyName = tenant?.name || 'Unknown Company';
          for (const sysAdmin of systemAdmins) {
            await storage.createNotification({
              userId: sysAdmin.id,
              title: `New Ticket - ${companyName}`,
              message: `${req.currentUser.name} created: "${ticket.title}" - ${typeLabels[ticket.ticketType || 'issue'] || 'Ticket'} - Priority: ${priorityLabels[ticket.priority] || ticket.priority}`,
              type: ticket.priority === 'critical' ? 'warning' : 'info',
              link: `/app/tickets`
            });
          }
          notifyNewTicket(
            ticket,
            req.currentUser.name,
            companyName
          ).catch(err => console.error('WhatsApp notification error:', err));
        } catch (notifyError) {
          console.error('Failed to send new ticket notifications:', notifyError);
        }
      })();
      
      res.status(201).json(ticket);
    } catch (error) {
      console.error("Create employee ticket error:", error);
      res.status(500).json({ error: "Failed to create ticket" });
    }
  });

  app.get("/api/employee/tickets/:ticketId", requireEmployee, async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const ticket = await storage.getTicket(req.params.ticketId, scopedTenantId);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.createdByUserId !== req.currentUser.id) {
        return res.status(403).json({ error: "Access denied. You can only view your own tickets." });
      }
      
      let assignedEngineerName = null;
      if (ticket.assignedToEngineerId) {
        const engineer = await storage.getUser(ticket.assignedToEngineerId);
        if (engineer) {
          assignedEngineerName = engineer.name;
        }
      }
      
      res.json({ ...ticket, assignedEngineerName });
    } catch (error) {
      console.error("Get employee ticket detail error:", error);
      res.status(500).json({ error: "Failed to fetch ticket" });
    }
  });

  app.get("/api/employee/tickets/:ticketId/messages", requireEmployee, async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const ticket = await storage.getTicket(req.params.ticketId, scopedTenantId);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.createdByUserId !== req.currentUser.id) {
        return res.status(403).json({ error: "Access denied. You can only view your own tickets." });
      }
      
      const messages = await storage.getTicketMessages(req.params.ticketId);
      
      const enrichedMessages = await Promise.all(messages.map(async (msg) => {
        const sender = await storage.getUser(msg.senderId);
        return {
          ...msg,
          senderName: sender?.name || "Unknown",
          senderRole: sender?.role || "unknown"
        };
      }));
      
      res.json(enrichedMessages);
    } catch (error) {
      console.error("Get employee ticket messages error:", error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post("/api/employee/tickets/:ticketId/messages", requireEmployee, async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const ticket = await storage.getTicket(req.params.ticketId, scopedTenantId);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      if (ticket.createdByUserId !== req.currentUser.id) {
        return res.status(403).json({ error: "Access denied. You can only comment on your own tickets." });
      }
      
      const { content } = req.body;
      if (!content || content.trim().length === 0) {
        return res.status(400).json({ error: "Message content is required" });
      }
      
      const message = await storage.createTicketMessage({
        ticketId: req.params.ticketId,
        senderId: req.currentUser.id,
        text: content.trim(),
        isInternalNote: false,
      });
      
      if (ticket.assignedToEngineerId) {
        await storage.createNotification({
          userId: ticket.assignedToEngineerId,
          title: "New Comment on Ticket",
          message: `${req.currentUser.name} added a comment: "${content.slice(0, 50)}${content.length > 50 ? '...' : ''}"`,
          type: "info",
          link: `/engineer/tickets/${ticket.id}`
        });
        
        try {
          await sendPushNotification(ticket.assignedToEngineerId, {
            title: "New Comment on Ticket",
            body: `${req.currentUser.name}: ${content.slice(0, 80)}`,
            data: { url: `/engineer/tickets/${ticket.id}` }
          });
        } catch (e) {
          console.error("Push notification failed:", e);
        }
      }
      
      res.status(201).json(message);
    } catch (error) {
      console.error("Create employee ticket message error:", error);
      res.status(500).json({ error: "Failed to add comment" });
    }
  });

  app.get("/api/employee/payroll", requireEmployee, async (req: any, res) => {
    try {
      const slips = await storage.getPayrollSlips(req.currentUser.id);
      res.json(slips);
    } catch (error) {
      console.error("Get employee payroll error:", error);
      res.status(500).json({ error: "Failed to fetch payroll" });
    }
  });

  app.get("/api/employee/payroll/:id", requireEmployee, async (req: any, res) => {
    try {
      const slip = await storage.getPayrollSlip(req.params.id);
      if (!slip) {
        return res.status(404).json({ error: "Payroll slip not found" });
      }
      if (slip.engineerId !== req.currentUser.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      const deductions = await storage.getPayrollDeductions(slip.id);
      const allowances = await storage.getPayrollAllowances(slip.id);
      res.json({ ...slip, deductions, allowancesList: allowances });
    } catch (error) {
      console.error("Get employee payroll slip error:", error);
      res.status(500).json({ error: "Failed to fetch payroll slip" });
    }
  });

  app.get("/api/employee/evaluations", requireEmployee, async (req: any, res) => {
    try {
      const evaluations = await storage.getEmployeeEvaluations(req.currentUser.id);
      res.json(evaluations);
    } catch (error) {
      console.error("Get employee evaluations error:", error);
      res.status(500).json({ error: "Failed to fetch evaluations" });
    }
  });

  app.get("/api/my/evaluations", async (req: any, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }
    try {
      const evaluations = await storage.getEmployeeEvaluations(req.session.userId);
      res.json(evaluations);
    } catch (error) {
      console.error("Get my evaluations error:", error);
      res.status(500).json({ error: "Failed to fetch evaluations" });
    }
  });

  app.get("/api/my/payroll", async (req: any, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }
    try {
      const slips = await storage.getPayrollSlips(req.session.userId);
      res.json(slips);
    } catch (error) {
      console.error("Get my payroll error:", error);
      res.status(500).json({ error: "Failed to fetch payroll" });
    }
  });

  app.get("/api/my/payroll/:id", async (req: any, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }
    try {
      const slip = await storage.getPayrollSlip(req.params.id);
      if (!slip || slip.engineerId !== req.session.userId) {
        return res.status(404).json({ error: "Payroll slip not found" });
      }
      const deductions = await storage.getPayrollDeductions(slip.id);
      const allowances = await storage.getPayrollAllowances(slip.id);
      res.json({ ...slip, deductions, allowancesList: allowances });
    } catch (error) {
      console.error("Get my payroll slip error:", error);
      res.status(500).json({ error: "Failed to fetch payroll slip" });
    }
  });

  // ============================================================================
  // TENANT ALERTS
  // ============================================================================

  // Get active alerts for a tenant (tenant managers view)
  app.get("/api/tenant/alerts", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      if (!req.session.tenantId) {
        return res.status(403).json({ error: "Tenant access required" });
      }
      const alerts = await storage.getActiveAlertsForTenant(req.session.tenantId);
      res.json(alerts);
    } catch (error) {
      console.error("Get tenant alerts error:", error);
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  // Get company summary for tenant users
  app.get("/api/tenant/company-summary", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }
      if (!req.session.tenantId) {
        return res.status(403).json({ error: "Tenant access required" });
      }
      const summary = await storage.getCompanySummary(req.session.tenantId);
      res.json(summary);
    } catch (error) {
      console.error("Get company summary error:", error);
      res.status(500).json({ error: "Failed to fetch company summary" });
    }
  });

  // Admin: Get company summary for any tenant
  app.get("/api/admin/companies/:tenantId/summary", requireAdmin, async (req: any, res) => {
    try {
      const summary = await storage.getCompanySummary(req.params.tenantId);
      res.json(summary);
    } catch (error) {
      console.error("Get company summary error:", error);
      res.status(500).json({ error: "Failed to fetch company summary" });
    }
  });

  // Admin: Get all alerts for a tenant
  app.get("/api/admin/tenants/:tenantId/alerts", requireAdmin, async (req: any, res) => {
    try {
      const alerts = await storage.getTenantAlerts(req.params.tenantId);
      res.json(alerts);
    } catch (error) {
      console.error("Get admin tenant alerts error:", error);
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  // Admin: Create an alert for a tenant
  app.post("/api/admin/tenants/:tenantId/alerts", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertTenantAlertSchema.safeParse({
        ...req.body,
        tenantId: req.params.tenantId,
        createdByUserId: req.session.userId,
      });
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const alert = await storage.createTenantAlert(validation.data);
      res.status(201).json(alert);
    } catch (error) {
      console.error("Create tenant alert error:", error);
      res.status(500).json({ error: "Failed to create alert" });
    }
  });

  // Admin: Update an alert
  app.patch("/api/admin/alerts/:id", requireAdmin, async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const alert = await storage.updateTenantAlert(req.params.id, req.body, scopedTenantId);
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      res.json(alert);
    } catch (error) {
      console.error("Update tenant alert error:", error);
      res.status(500).json({ error: "Failed to update alert" });
    }
  });

  // Admin: Delete an alert
  app.delete("/api/admin/alerts/:id", requireAdmin, async (req: any, res) => {
    try {
      const scopedTenantId = req.session?.isSystemAdmin ? undefined : req.session?.tenantId;
      const success = await storage.deleteTenantAlert(req.params.id, scopedTenantId);
      if (!success) {
        return res.status(404).json({ error: "Alert not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete tenant alert error:", error);
      res.status(500).json({ error: "Failed to delete alert" });
    }
  });

  // Admin: AI Analysis for tenant - generates insights based on ticket patterns
  app.post("/api/admin/tenants/:tenantId/ai-analyze", requireAdmin, async (req: any, res) => {
    try {
      const tenantId = req.params.tenantId;
      const tenant = await storage.getTenant(tenantId);
      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }

      const tickets = await storage.getTickets(tenantId);
      const devices = await storage.getDevices(tenantId);

      // Analyze ticket patterns
      const ticketsByDevice: Record<string, number> = {};
      const ticketsByCategory: Record<string, number> = {};
      const recentTickets = tickets.filter((t: any) => {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        return new Date(t.createdAt) > thirtyDaysAgo;
      });

      for (const ticket of recentTickets) {
        if (ticket.deviceId) {
          ticketsByDevice[ticket.deviceId] = (ticketsByDevice[ticket.deviceId] || 0) + 1;
        }
        if (ticket.category) {
          ticketsByCategory[ticket.category] = (ticketsByCategory[ticket.category] || 0) + 1;
        }
      }

      // Find problematic devices (more than 3 tickets in 30 days)
      const problematicDeviceIds = Object.entries(ticketsByDevice)
        .filter(([_, count]) => count >= 3)
        .map(([deviceId]) => deviceId);

      const problematicDevices = devices.filter((d: any) => problematicDeviceIds.includes(d.id));

      // Prepare analysis data for AI
      const analysisData = {
        totalTicketsLast30Days: recentTickets.length,
        ticketsByCategory,
        problematicDevices: problematicDevices.map((d: any) => ({
          name: d.name,
          type: d.type,
          model: d.model,
          ticketCount: ticketsByDevice[d.id],
          purchaseDate: d.purchaseDate,
        })),
        openTicketsCount: tickets.filter((t: any) => t.status === "open").length,
        criticalTicketsCount: tickets.filter((t: any) => t.priority === "critical" && !["resolved", "closed"].includes(t.status)).length,
      };

      // Generate AI insights
      const systemPrompt = `You are an IT service analyst. Analyze the following data for company "${tenant.name}" and provide concise, actionable insights in Arabic. Focus on:
1. Devices that need attention or replacement
2. Recurring issues patterns
3. Resource optimization suggestions

Be brief and direct. Avoid generic advice. Return JSON with these fields:
{
  "criticalAlerts": [{ "title": "...", "message": "...", "category": "hardware|software|network|..." }],
  "warningAlerts": [{ "title": "...", "message": "...", "category": "..." }],
  "summary": "Brief overall assessment (1-2 sentences)"
}`;

      const response = await getOpenAI().chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(analysisData) }
        ],
        response_format: { type: "json_object" },
        max_tokens: 1000,
      });

      const aiContent = response.choices[0].message.content;
      let insights;
      try {
        insights = JSON.parse(aiContent || "{}");
      } catch {
        insights = { summary: "Unable to generate analysis", criticalAlerts: [], warningAlerts: [] };
      }

      // Create alerts based on AI insights
      const createdAlerts = [];
      
      for (const alert of (insights.criticalAlerts || [])) {
        const newAlert = await storage.createTenantAlert({
          tenantId,
          title: alert.title,
          message: alert.message,
          severity: "critical",
          category: alert.category || "general",
          isAiGenerated: true,
          isActive: true,
          createdByUserId: req.session.userId,
        });
        createdAlerts.push(newAlert);
      }

      for (const alert of (insights.warningAlerts || [])) {
        const newAlert = await storage.createTenantAlert({
          tenantId,
          title: alert.title,
          message: alert.message,
          severity: "warning",
          category: alert.category || "general",
          isAiGenerated: true,
          isActive: true,
          createdByUserId: req.session.userId,
        });
        createdAlerts.push(newAlert);
      }

      res.json({
        success: true,
        summary: insights.summary,
        alertsCreated: createdAlerts.length,
        analysisData,
      });
    } catch (error) {
      console.error("AI analysis error:", error);
      res.status(500).json({ error: "Failed to perform AI analysis" });
    }
  });

  // ============================================================================
  // TICKET AI ASSISTANT
  // ============================================================================

  app.post("/api/tickets/:id/ai-assist", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Authentication required" });
      }

      const ticketId = req.params.id;
      const { question, conversationHistory = [] } = req.body;

      if (!question) {
        return res.status(400).json({ error: "Question is required" });
      }

      const scopedTenantId = req.session?.isSystemAdmin ? undefined : (req.session?.isEngineer ? undefined : req.session?.tenantId);
      const ticket = await storage.getTicket(ticketId, scopedTenantId);
      if (!ticket) {
        return res.status(404).json({ error: "Ticket not found" });
      }

      if (!req.session.isSystemAdmin && ticket.tenantId !== req.session.tenantId && !req.session.isEngineer) {
        return res.status(403).json({ error: "Access denied" });
      }

      const ticketMessages = await storage.getTicketMessages(ticketId);
      let tenant = null;
      if (ticket.tenantId) {
        tenant = await storage.getTenant(ticket.tenantId);
      }

      const sanitizedMessages = ticketMessages
        .filter(m => !m.isInternalNote)
        .map(m => m.text.substring(0, 500))
        .join('\n');

      const systemPrompt = `You are an IT support assistant helping resolve technical support tickets. 
You have access to the following ticket information:

TICKET DETAILS:
- Title: ${ticket.title}
- Description: ${ticket.description?.substring(0, 1000) || "No description"}
- Status: ${ticket.status}
- Priority: ${ticket.priority}
${tenant ? `- Company: ${tenant.name}` : ''}

RECENT MESSAGES:
${sanitizedMessages}

Based on this context, help answer questions and provide solutions. Be concise and helpful. If suggesting a solution, provide step-by-step instructions when applicable.`;

      const messages: any[] = [
        { role: "system", content: systemPrompt },
        ...conversationHistory.slice(-10).map((msg: any) => ({
          role: msg.role === "user" ? "user" : "assistant",
          content: String(msg.content).substring(0, 500)
        })),
        { role: "user", content: String(question).substring(0, 500) }
      ];

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();

      let clientClosed = false;
      req.on("close", () => { clientClosed = true; });

      const stream = await getOpenAI().chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        stream: true,
        max_tokens: 1024,
      });

      let fullResponse = "";
      for await (const chunk of stream) {
        if (clientClosed) break;
        const content = chunk.choices[0]?.delta?.content || "";
        if (content) {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      if (!clientClosed) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (error) {
      console.error("AI assist error:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Failed to get AI response" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to get AI response" });
      }
    }
  });

  // ============================================================================
  // CLIENT PORTAL (CLIENT_VIEWER role - Read-only access)
  // ============================================================================

  // Middleware to check if user is a client_viewer
  const requireClientViewer = (req: any, res: any, next: any) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    if (req.session.role !== 'client_viewer' && !req.session.isSystemAdmin) {
      return res.status(403).json({ error: "Access denied. Client viewer role required." });
    }
    if (!req.session.tenantId && !req.session.isSystemAdmin) {
      return res.status(403).json({ error: "No company associated with this account" });
    }
    next();
  };

  // Helper to validate branch belongs to tenant
  const validateBranchForTenant = async (branchId: string, tenantId: string): Promise<boolean> => {
    if (branchId === 'ALL' || !branchId) return true;
    const branch = await storage.getBranch(branchId, tenantId);
    return branch?.tenantId === tenantId;
  };

  // Get branches for portal
  app.get("/api/portal/branches", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const branches = await storage.getBranches(tenantId);
      res.json(branches);
    } catch (error) {
      console.error("Portal get branches error:", error);
      res.status(500).json({ error: "Failed to fetch branches" });
    }
  });

  // Get KPIs for portal dashboard
  app.get("/api/portal/dashboard/kpis", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      // Validate branch ownership
      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      // Get devices
      const allDevices = await storage.getDevices(tenantId);
      const filteredDevices = branchId && branchId !== 'ALL' 
        ? allDevices.filter(d => d.branchId === branchId)
        : allDevices;

      const totalAssets = filteredDevices.length;
      const networkComponents = filteredDevices.filter(d => 
        ['router', 'network', 'ups'].includes(d.type)
      ).length;

      // Get tickets
      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      const openTickets = recentTickets.filter(t => 
        ['open', 'in_progress', 'waiting'].includes(t.status)
      ).length;

      // Overdue tickets (SLA breached or open > 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      const overdueTickets = recentTickets.filter(t => {
        if (t.slaStatus === 'breached') return true;
        if (['open', 'in_progress'].includes(t.status) && new Date(t.createdAt) < sevenDaysAgo) return true;
        return false;
      }).length;

      // Average resolution time (for resolved/closed tickets)
      const resolvedTickets = filteredTickets.filter(t => 
        ['resolved', 'closed'].includes(t.status) &&
        new Date(t.createdAt) >= rangeDate
      );

      let avgResolutionTime = 0;
      if (resolvedTickets.length > 0) {
        const totalHours = resolvedTickets.reduce((sum, t) => {
          const created = new Date(t.createdAt).getTime();
          const resolved = new Date(t.updatedAt).getTime();
          return sum + (resolved - created) / (1000 * 60 * 60);
        }, 0);
        avgResolutionTime = Math.round(totalHours / resolvedTickets.length);
      }

      // Repeat-issue devices (devices with >= 2 tickets in range)
      const deviceTicketCount: Record<string, number> = {};
      recentTickets.forEach(t => {
        if (t.deviceId) {
          deviceTicketCount[t.deviceId] = (deviceTicketCount[t.deviceId] || 0) + 1;
        }
      });
      const repeatIssueDevices = Object.values(deviceTicketCount).filter(count => count >= 2).length;

      res.json({
        totalAssets,
        networkComponents,
        openTickets,
        overdueTickets,
        avgResolutionTime,
        repeatIssueDevices
      });
    } catch (error) {
      console.error("Portal KPIs error:", error);
      res.status(500).json({ error: "Failed to fetch KPIs" });
    }
  });

  // Get ticket status distribution for portal
  app.get("/api/portal/dashboard/ticket-status", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      const statusCounts: Record<string, number> = {
        open: 0,
        in_progress: 0,
        waiting: 0,
        resolved: 0,
        closed: 0
      };

      recentTickets.forEach(t => {
        if (statusCounts[t.status] !== undefined) {
          statusCounts[t.status]++;
        }
      });

      const distribution = Object.entries(statusCounts).map(([status, count]) => ({
        status,
        count
      }));

      res.json(distribution);
    } catch (error) {
      console.error("Portal ticket status error:", error);
      res.status(500).json({ error: "Failed to fetch ticket status" });
    }
  });

  // Get ticket trend for portal (weekly data)
  app.get("/api/portal/dashboard/ticket-trend", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      // Group by week
      const weeks: Record<string, { created: number; resolved: number }> = {};
      const numWeeks = Math.ceil(range / 7);
      
      for (let i = 0; i < numWeeks; i++) {
        const weekStart = new Date();
        weekStart.setDate(weekStart.getDate() - (i + 1) * 7);
        const weekEnd = new Date();
        weekEnd.setDate(weekEnd.getDate() - i * 7);
        
        const weekLabel = `Week ${numWeeks - i}`;
        
        const weekTickets = recentTickets.filter(t => {
          const created = new Date(t.createdAt);
          return created >= weekStart && created < weekEnd;
        });

        const resolvedTickets = recentTickets.filter(t => {
          const updated = new Date(t.updatedAt);
          return ['resolved', 'closed'].includes(t.status) && 
                 updated >= weekStart && updated < weekEnd;
        });

        weeks[weekLabel] = {
          created: weekTickets.length,
          resolved: resolvedTickets.length
        };
      }

      const trend = Object.entries(weeks).map(([week, data]) => ({
        week,
        created: data.created,
        resolved: data.resolved
      }));

      res.json(trend);
    } catch (error) {
      console.error("Portal ticket trend error:", error);
      res.status(500).json({ error: "Failed to fetch ticket trend" });
    }
  });

  // Get tickets by priority for portal
  app.get("/api/portal/dashboard/tickets-by-priority", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      let filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;
      
      filteredTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate && 
        ['open', 'in_progress', 'waiting'].includes(t.status)
      );

      const priorityCounts: Record<string, number> = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0
      };

      filteredTickets.forEach(t => {
        const priority = t.priority || 'low';
        if (priorityCounts[priority] !== undefined) {
          priorityCounts[priority]++;
        }
      });

      res.json(Object.entries(priorityCounts).map(([priority, count]) => ({
        priority,
        count
      })));
    } catch (error) {
      console.error("Portal tickets by priority error:", error);
      res.status(500).json({ error: "Failed to fetch priority stats" });
    }
  });

  // Get top issues for portal
  app.get("/api/portal/dashboard/top-issues", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      // Group by category
      const categoryStats: Record<string, { count: number; totalResolutionTime: number; resolvedCount: number }> = {};
      
      recentTickets.forEach(t => {
        const category = t.category || 'other';
        if (!categoryStats[category]) {
          categoryStats[category] = { count: 0, totalResolutionTime: 0, resolvedCount: 0 };
        }
        categoryStats[category].count++;
        
        if (['resolved', 'closed'].includes(t.status)) {
          const resolutionTime = (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60);
          categoryStats[category].totalResolutionTime += resolutionTime;
          categoryStats[category].resolvedCount++;
        }
      });

      const topIssues = Object.entries(categoryStats)
        .map(([category, stats]) => ({
          category,
          count: stats.count,
          avgResolutionTime: stats.resolvedCount > 0 
            ? Math.round(stats.totalResolutionTime / stats.resolvedCount) 
            : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      res.json(topIssues);
    } catch (error) {
      console.error("Portal top issues error:", error);
      res.status(500).json({ error: "Failed to fetch top issues" });
    }
  });

  // Get problem devices for portal
  app.get("/api/portal/dashboard/problem-devices", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      const allDevices = await storage.getDevices(tenantId);
      
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate && t.deviceId
      );

      // Group tickets by device
      const deviceTickets: Record<string, { count: number; lastIncident: Date }> = {};
      
      recentTickets.forEach(t => {
        if (t.deviceId) {
          if (!deviceTickets[t.deviceId]) {
            deviceTickets[t.deviceId] = { count: 0, lastIncident: new Date(0) };
          }
          deviceTickets[t.deviceId].count++;
          const ticketDate = new Date(t.createdAt);
          if (ticketDate > deviceTickets[t.deviceId].lastIncident) {
            deviceTickets[t.deviceId].lastIncident = ticketDate;
          }
        }
      });

      const problemDevices = Object.entries(deviceTickets)
        .filter(([, data]) => data.count >= 2)
        .map(([deviceId, data]) => {
          const device = allDevices.find(d => d.id === deviceId);
          return {
            deviceId,
            assetCode: device?.serialNumber || 'Unknown',
            name: device?.name || 'Unknown Device',
            ticketCount: data.count,
            lastIncidentDate: data.lastIncident.toISOString()
          };
        })
        .sort((a, b) => b.ticketCount - a.ticketCount)
        .slice(0, 5);

      res.json(problemDevices);
    } catch (error) {
      console.error("Portal problem devices error:", error);
      res.status(500).json({ error: "Failed to fetch problem devices" });
    }
  });

  // Get quick insights for portal
  app.get("/api/portal/dashboard/insights", requireClientViewer, async (req: any, res) => {
    try {
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      const insights: string[] = [];

      // Insight 1: Most common issue category
      const categoryCount: Record<string, number> = {};
      recentTickets.forEach(t => {
        categoryCount[t.category] = (categoryCount[t.category] || 0) + 1;
      });
      const topCategory = Object.entries(categoryCount).sort((a, b) => b[1] - a[1])[0];
      if (topCategory) {
        insights.push(`Most common issue type: ${topCategory[0]} (${topCategory[1]} tickets)`);
      }

      // Insight 2: Resolution rate
      const resolvedCount = recentTickets.filter(t => ['resolved', 'closed'].includes(t.status)).length;
      const resolutionRate = recentTickets.length > 0 
        ? Math.round((resolvedCount / recentTickets.length) * 100) 
        : 0;
      insights.push(`Resolution rate: ${resolutionRate}% of tickets resolved in this period`);

      // Insight 3: Critical/high priority tickets
      const highPriorityCount = recentTickets.filter(t => 
        ['critical', 'high'].includes(t.priority)
      ).length;
      if (highPriorityCount > 0) {
        insights.push(`${highPriorityCount} high/critical priority tickets in this period`);
      } else {
        insights.push('No high-priority incidents in this period');
      }

      res.json(insights);
    } catch (error) {
      console.error("Portal insights error:", error);
      res.status(500).json({ error: "Failed to fetch insights" });
    }
  });

  // Generate PDF Summary
  app.get("/api/portal/dashboard/pdf-summary", requireClientViewer, async (req: any, res) => {
    try {
      const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
      
      const tenantId = req.session.tenantId;
      const range = parseInt(req.query.range as string) || 30;
      const branchId = req.query.branchId as string;

      if (branchId && branchId !== 'ALL') {
        const isValid = await validateBranchForTenant(branchId, tenantId);
        if (!isValid) {
          return res.status(403).json({ error: "Invalid branch access" });
        }
      }

      const tenant = await storage.getTenant(tenantId);
      const companyName = tenant?.name || 'Unknown Company';
      
      let branchName = 'All Branches';
      if (branchId && branchId !== 'ALL') {
        const branch = await storage.getBranch(branchId, tenantId);
        branchName = branch?.name || 'Unknown Branch';
      }

      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      // Gather all data
      const allDevices = await storage.getDevices(tenantId);
      const filteredDevices = branchId && branchId !== 'ALL' 
        ? allDevices.filter(d => d.branchId === branchId)
        : allDevices;

      const allTickets = await storage.getTickets(tenantId);
      const filteredTickets = branchId && branchId !== 'ALL'
        ? allTickets.filter(t => t.branchId === branchId)
        : allTickets;

      const recentTickets = filteredTickets.filter(t => 
        new Date(t.createdAt) >= rangeDate
      );

      // Calculate KPIs
      const totalAssets = filteredDevices.length;
      const networkComponents = filteredDevices.filter(d => 
        ['router', 'network', 'ups'].includes(d.type)
      ).length;
      const openTickets = recentTickets.filter(t => 
        ['open', 'in_progress', 'waiting'].includes(t.status)
      ).length;

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const overdueTickets = recentTickets.filter(t => {
        if (t.slaStatus === 'breached') return true;
        if (['open', 'in_progress'].includes(t.status) && new Date(t.createdAt) < sevenDaysAgo) return true;
        return false;
      }).length;

      const resolvedTickets = recentTickets.filter(t => 
        ['resolved', 'closed'].includes(t.status)
      );
      let avgResolutionTime = 0;
      if (resolvedTickets.length > 0) {
        const totalHours = resolvedTickets.reduce((sum, t) => {
          const created = new Date(t.createdAt).getTime();
          const resolved = new Date(t.updatedAt).getTime();
          return sum + (resolved - created) / (1000 * 60 * 60);
        }, 0);
        avgResolutionTime = Math.round(totalHours / resolvedTickets.length);
      }

      const deviceTicketCount: Record<string, number> = {};
      recentTickets.forEach(t => {
        if (t.deviceId) {
          deviceTicketCount[t.deviceId] = (deviceTicketCount[t.deviceId] || 0) + 1;
        }
      });
      const repeatIssueDevices = Object.values(deviceTicketCount).filter(count => count >= 2).length;

      // Status distribution
      const statusCounts: Record<string, number> = { open: 0, in_progress: 0, waiting: 0, resolved: 0, closed: 0 };
      recentTickets.forEach(t => {
        if (statusCounts[t.status] !== undefined) statusCounts[t.status]++;
      });

      // Top issues
      const categoryStats: Record<string, { count: number; totalTime: number; resolvedCount: number }> = {};
      recentTickets.forEach(t => {
        const cat = t.category || 'other';
        if (!categoryStats[cat]) categoryStats[cat] = { count: 0, totalTime: 0, resolvedCount: 0 };
        categoryStats[cat].count++;
        if (['resolved', 'closed'].includes(t.status)) {
          categoryStats[cat].totalTime += (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60);
          categoryStats[cat].resolvedCount++;
        }
      });
      const topIssues = Object.entries(categoryStats)
        .map(([cat, stats]) => ({
          category: cat,
          count: stats.count,
          avgTime: stats.resolvedCount > 0 ? Math.round(stats.totalTime / stats.resolvedCount) : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Problem devices
      const deviceTickets: Record<string, { count: number; lastIncident: Date }> = {};
      recentTickets.filter(t => t.deviceId).forEach(t => {
        if (!deviceTickets[t.deviceId!]) deviceTickets[t.deviceId!] = { count: 0, lastIncident: new Date(0) };
        deviceTickets[t.deviceId!].count++;
        const ticketDate = new Date(t.createdAt);
        if (ticketDate > deviceTickets[t.deviceId!].lastIncident) {
          deviceTickets[t.deviceId!].lastIncident = ticketDate;
        }
      });
      const problemDevices = Object.entries(deviceTickets)
        .filter(([, d]) => d.count >= 2)
        .map(([deviceId, data]) => {
          const device = allDevices.find(d => d.id === deviceId);
          return { name: device?.name || 'Unknown', code: device?.serialNumber || 'N/A', count: data.count, lastIncident: data.lastIncident };
        })
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Insights
      const insights: string[] = [];
      const categoryCount: Record<string, number> = {};
      recentTickets.forEach(t => { categoryCount[t.category] = (categoryCount[t.category] || 0) + 1; });
      const topCat = Object.entries(categoryCount).sort((a, b) => b[1] - a[1])[0];
      if (topCat) insights.push(`Most common issue: ${topCat[0]} (${topCat[1]} tickets)`);
      const resRate = recentTickets.length > 0 ? Math.round((resolvedTickets.length / recentTickets.length) * 100) : 0;
      insights.push(`Resolution rate: ${resRate}%`);
      const highPriority = recentTickets.filter(t => ['critical', 'high'].includes(t.priority)).length;
      insights.push(highPriority > 0 ? `${highPriority} high/critical priority tickets` : 'No high-priority incidents');

      // Create PDF
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      
      const page = pdfDoc.addPage([595, 842]); // A4 size
      const { width, height } = page.getSize();
      let y = height - 50;

      const drawText = (text: string, x: number, size: number, bold = false) => {
        page.drawText(text, { x, y, size, font: bold ? boldFont : font, color: rgb(0, 0, 0) });
      };

      // Header
      drawText('IT Pulse Management System', 50, 18, true);
      y -= 25;
      drawText('Monthly Summary Report', 50, 14, true);
      y -= 20;
      drawText(`Company: ${companyName}`, 50, 11);
      y -= 15;
      drawText(`Branch: ${branchName}`, 50, 11);
      y -= 15;
      drawText(`Period: Last ${range} days | Generated: ${new Date().toLocaleDateString()}`, 50, 10);
      y -= 30;

      // KPI Summary
      page.drawRectangle({ x: 50, y: y - 80, width: width - 100, height: 80, color: rgb(0.95, 0.95, 0.95) });
      y -= 20;
      drawText('KPI Summary', 60, 12, true);
      y -= 18;
      drawText(`Total Assets: ${totalAssets}    |    Network Components: ${networkComponents}    |    Open Tickets: ${openTickets}`, 60, 10);
      y -= 15;
      drawText(`Overdue Tickets: ${overdueTickets}    |    Avg Resolution Time: ${avgResolutionTime}h    |    Repeat-Issue Devices: ${repeatIssueDevices}`, 60, 10);
      y -= 60;

      // Ticket Status
      drawText('Ticket Status Breakdown', 50, 12, true);
      y -= 18;
      Object.entries(statusCounts).forEach(([status, count]) => {
        drawText(`${status}: ${count}`, 60, 10);
        y -= 14;
      });
      y -= 15;

      // Top Issues
      drawText('Top 5 Issues by Category', 50, 12, true);
      y -= 18;
      topIssues.forEach((issue, i) => {
        drawText(`${i + 1}. ${issue.category}: ${issue.count} tickets (avg ${issue.avgTime}h resolution)`, 60, 10);
        y -= 14;
      });
      y -= 15;

      // Problem Devices
      drawText('Top 5 Problem Devices', 50, 12, true);
      y -= 18;
      if (problemDevices.length === 0) {
        drawText('No problem devices identified', 60, 10);
        y -= 14;
      } else {
        problemDevices.forEach((device, i) => {
          drawText(`${i + 1}. ${device.name} (${device.code}): ${device.count} tickets, last: ${device.lastIncident.toLocaleDateString()}`, 60, 10);
          y -= 14;
        });
      }
      y -= 15;

      // Quick Insights
      drawText('Quick Insights', 50, 12, true);
      y -= 18;
      insights.forEach(insight => {
        drawText(`• ${insight}`, 60, 10);
        y -= 14;
      });

      // Footer
      page.drawText('Generated by IT Pulse Management System', { x: 50, y: 30, size: 8, font, color: rgb(0.5, 0.5, 0.5) });

      const pdfBytes = await pdfDoc.save();

      const safeBranchName = branchName.replace(/[^a-zA-Z0-9]/g, '-');
      const safeCompanyName = companyName.replace(/[^a-zA-Z0-9]/g, '-');
      const now = new Date();
      const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const filename = `company-${safeCompanyName}-branch-${safeBranchName}-summary-${yearMonth}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(pdfBytes));
    } catch (error) {
      console.error("Portal PDF generation error:", error);
      res.status(500).json({ error: "Failed to generate PDF" });
    }
  });

  // ============================================================================
  // ADMIN DASHBOARD (ADMIN and OPERATIONS_MANAGER roles)
  // ============================================================================

  // Middleware for admin dashboard access
  const requireAdminDashboard = (req: any, res: any, next: any) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    // Allow system admins or tenant admins/managers
    if (!req.session.isSystemAdmin && !['admin', 'manager'].includes(req.session.role)) {
      return res.status(403).json({ error: "Access denied. Admin or Manager role required." });
    }
    next();
  };

  // Get companies filter for admin dashboard
  app.get("/api/admin/filters/companies", requireAdminDashboard, async (req: any, res) => {
    try {
      let companies;
      if (req.session.isSystemAdmin) {
        // System admin sees all companies
        companies = await storage.getTenants();
      } else {
        // Tenant admin sees only their company
        const tenant = await storage.getTenant(req.session.tenantId);
        companies = tenant ? [tenant] : [];
      }
      res.json(companies.filter(c => c.status === 'active').map(c => ({ id: c.id, name: c.name })));
    } catch (error) {
      console.error("Admin get companies error:", error);
      res.status(500).json({ error: "Failed to fetch companies" });
    }
  });

  // Get branches filter for admin dashboard
  app.get("/api/admin/filters/branches", requireAdminDashboard, async (req: any, res) => {
    try {
      const companyId = req.query.companyId as string;
      
      if (companyId && companyId !== 'ALL') {
        // Validate access
        if (!req.session.isSystemAdmin && req.session.tenantId !== companyId) {
          return res.status(403).json({ error: "Access denied" });
        }
        const branches = await storage.getBranches(companyId);
        res.json(branches.filter(b => b.isActive));
      } else if (req.session.isSystemAdmin) {
        // System admin with ALL companies - get branches from all companies
        const companies = await storage.getTenants();
        const allBranches: any[] = [];
        for (const company of companies.filter(c => c.status === 'active')) {
          const branches = await storage.getBranches(company.id);
          allBranches.push(...branches.filter(b => b.isActive).map(b => ({ ...b, companyName: company.name })));
        }
        res.json(allBranches);
      } else {
        // Tenant admin - get branches for their tenant
        const branches = await storage.getBranches(req.session.tenantId);
        res.json(branches.filter(b => b.isActive));
      }
    } catch (error) {
      console.error("Admin get branches error:", error);
      res.status(500).json({ error: "Failed to fetch branches" });
    }
  });

  // Helper to get tenant-scoped data for admin dashboard
  const getAdminDashboardScope = async (req: any): Promise<{ tenantIds: string[], companyId: string | null, branchId: string | null }> => {
    const companyId = req.query.companyId as string;
    const branchId = req.query.branchId as string;
    
    let tenantIds: string[] = [];
    
    if (req.session.isSystemAdmin) {
      if (companyId && companyId !== 'ALL') {
        tenantIds = [companyId];
      } else {
        const companies = await storage.getTenants();
        tenantIds = companies.filter(c => c.status === 'active').map(c => c.id);
      }
    } else {
      tenantIds = [req.session.tenantId];
    }
    
    return {
      tenantIds,
      companyId: companyId && companyId !== 'ALL' ? companyId : null,
      branchId: branchId && branchId !== 'ALL' ? branchId : null
    };
  };

  // Simple Admin Dashboard Stats (for the overview cards)
  app.get("/api/admin/dashboard-stats", requireAdmin, async (req: any, res) => {
    try {
      const tenants = await storage.getTenants();
      const users = await storage.getUsers();
      const engineers = users.filter((u: any) => u.role === 'engineer');
      
      let allTickets: any[] = [];
      for (const tenant of tenants) {
        const tickets = await storage.getTickets(tenant.id);
        allTickets.push(...tickets);
      }
      
      const activeTickets = allTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status));
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const resolvedToday = allTickets.filter(t => 
        ['resolved', 'closed'].includes(t.status) && 
        new Date(t.updatedAt) >= today
      );
      
      // Calculate month-over-month changes
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      const twoMonthsAgo = new Date();
      twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);
      
      const lastMonthTickets = allTickets.filter(t => {
        const created = new Date(t.createdAt);
        return created >= lastMonth;
      });
      const prevMonthTickets = allTickets.filter(t => {
        const created = new Date(t.createdAt);
        return created >= twoMonthsAgo && created < lastMonth;
      });
      
      const lastMonthActive = lastMonthTickets.filter((t: any) => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
      const prevMonthActive = prevMonthTickets.filter((t: any) => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
      const ticketsChange = prevMonthActive > 0 ? Math.round(((lastMonthActive - prevMonthActive) / prevMonthActive) * 100) : 0;
      
      const lastMonthCompanies = tenants.filter(t => new Date(t.joinedAt) >= lastMonth).length;
      const prevMonthCompanies = tenants.filter(t => {
        const joined = new Date(t.joinedAt);
        return joined >= twoMonthsAgo && joined < lastMonth;
      }).length;
      const companiesChange = prevMonthCompanies > 0 ? Math.round(((lastMonthCompanies) / prevMonthCompanies) * 100) : (lastMonthCompanies > 0 ? 100 : 0);
      
      res.json({
        totalCompanies: tenants.length,
        activeEngineers: engineers.length,
        activeTickets: activeTickets.length,
        resolvedToday: resolvedToday.length,
        companiesChange,
        ticketsChange,
        resolvedChange: 0
      });
    } catch (error) {
      console.error("Dashboard stats error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard stats" });
    }
  });

  // Tickets trend for dashboard (monthly created vs resolved)
  app.get("/api/admin/tickets-trend", requireAdmin, async (req: any, res) => {
    try {
      const tenants = await storage.getTenants();
      let allTickets: any[] = [];
      for (const tenant of tenants) {
        const tickets = await storage.getTickets(tenant.id);
        allTickets.push(...tickets);
      }
      
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const now = new Date();
      const trendData: { label: string; created: number; resolved: number }[] = [];
      
      // Get last 6 months
      for (let i = 5; i >= 0; i--) {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
        
        const created = allTickets.filter(t => {
          const date = new Date(t.createdAt);
          return date >= monthDate && date <= monthEnd;
        }).length;
        
        const resolved = allTickets.filter(t => {
          if (!['resolved', 'closed'].includes(t.status)) return false;
          const date = new Date(t.updatedAt);
          return date >= monthDate && date <= monthEnd;
        }).length;
        
        trendData.push({
          label: months[monthDate.getMonth()],
          created,
          resolved
        });
      }
      
      res.json(trendData);
    } catch (error) {
      console.error("Tickets trend error:", error);
      res.status(500).json({ error: "Failed to fetch tickets trend" });
    }
  });

  // Tickets by priority for dashboard
  app.get("/api/admin/tickets-by-priority", requireAdmin, async (req: any, res) => {
    try {
      const tenants = await storage.getTenants();
      let allTickets: any[] = [];
      for (const tenant of tenants) {
        const tickets = await storage.getTickets(tenant.id);
        allTickets.push(...tickets);
      }
      
      const activeTickets = allTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status));
      
      const priorityCounts: Record<string, number> = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0
      };
      
      activeTickets.forEach(t => {
        const priority = t.priority || 'low';
        if (priorityCounts[priority] !== undefined) {
          priorityCounts[priority]++;
        }
      });
      
      res.json(Object.entries(priorityCounts).map(([priority, count]) => ({
        priority,
        count
      })));
    } catch (error) {
      console.error("Tickets by priority error:", error);
      res.status(500).json({ error: "Failed to fetch priority stats" });
    }
  });

  // Admin Dashboard KPIs
  app.get("/api/admin/dashboard/kpis", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      let totalDevices: any[] = [];
      let totalTickets: any[] = [];
      let activeCompanies = 0;

      for (const tenantId of tenantIds) {
        const devices = await storage.getDevices(tenantId);
        const filteredDevices = branchId ? devices.filter(d => d.branchId === branchId) : devices;
        totalDevices.push(...filteredDevices);

        const tickets = await storage.getTickets(tenantId);
        const filteredTickets = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        totalTickets.push(...filteredTickets);

        if (filteredDevices.length > 0 || filteredTickets.length > 0) {
          activeCompanies++;
        }
      }

      const recentTickets = totalTickets.filter(t => new Date(t.createdAt) >= rangeDate);
      const openTickets = recentTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status)).length;

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const overdueTickets = recentTickets.filter(t => {
        if (t.slaStatus === 'breached') return true;
        if (['open', 'in_progress'].includes(t.status) && new Date(t.createdAt) < sevenDaysAgo) return true;
        return false;
      }).length;

      const resolvedTickets = totalTickets.filter(t => 
        ['resolved', 'closed'].includes(t.status) && new Date(t.createdAt) >= rangeDate
      );

      let avgResolutionTime = 0;
      if (resolvedTickets.length > 0) {
        const totalHours = resolvedTickets.reduce((sum, t) => {
          const created = new Date(t.createdAt).getTime();
          const resolved = new Date(t.updatedAt).getTime();
          return sum + (resolved - created) / (1000 * 60 * 60);
        }, 0);
        avgResolutionTime = Math.round(totalHours / resolvedTickets.length);
      }

      // Calculate total maintenance cost from resolved tickets
      const totalMaintenanceCost = resolvedTickets.reduce((sum, t) => {
        return sum + (parseFloat(t.totalCost as string) || 0);
      }, 0);

      res.json({
        activeCompanies,
        totalAssets: totalDevices.length,
        openTickets,
        overdueTickets,
        avgResolutionTime,
        totalMaintenanceCost: Math.round(totalMaintenanceCost * 100) / 100
      });
    } catch (error) {
      console.error("Admin dashboard KPIs error:", error);
      res.status(500).json({ error: "Failed to fetch KPIs" });
    }
  });

  // Admin Dashboard Ticket Status
  app.get("/api/admin/dashboard/ticket-status", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      let allTickets: any[] = [];
      for (const tenantId of tenantIds) {
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        allTickets.push(...filtered.filter(t => new Date(t.createdAt) >= rangeDate));
      }

      const statusCounts: Record<string, number> = {
        open: 0,
        in_progress: 0,
        waiting: 0,
        resolved: 0,
        closed: 0
      };

      allTickets.forEach(t => {
        if (statusCounts[t.status] !== undefined) {
          statusCounts[t.status]++;
        }
      });

      res.json(statusCounts);
    } catch (error) {
      console.error("Admin dashboard ticket status error:", error);
      res.status(500).json({ error: "Failed to fetch ticket status" });
    }
  });

  // Admin Dashboard Ticket Trend
  app.get("/api/admin/dashboard/ticket-trend", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      let allTickets: any[] = [];
      for (const tenantId of tenantIds) {
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        allTickets.push(...filtered.filter(t => new Date(t.createdAt) >= rangeDate));
      }

      // Group by day (30 days) or week (90 days)
      const groupByWeek = range >= 90;
      const trendData: Record<string, number> = {};

      allTickets.forEach(t => {
        const date = new Date(t.createdAt);
        let key: string;
        if (groupByWeek) {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else {
          key = date.toISOString().split('T')[0];
        }
        trendData[key] = (trendData[key] || 0) + 1;
      });

      const sortedTrend = Object.entries(trendData)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count }));

      res.json({ trend: sortedTrend, groupByWeek });
    } catch (error) {
      console.error("Admin dashboard ticket trend error:", error);
      res.status(500).json({ error: "Failed to fetch ticket trend" });
    }
  });

  // Admin Dashboard Top Issues
  app.get("/api/admin/dashboard/top-issues", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      let allTickets: any[] = [];
      for (const tenantId of tenantIds) {
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        allTickets.push(...filtered.filter(t => new Date(t.createdAt) >= rangeDate));
      }

      const categoryStats: Record<string, { count: number; totalTime: number; resolvedCount: number }> = {};

      allTickets.forEach(t => {
        const cat = t.category || 'other';
        if (!categoryStats[cat]) {
          categoryStats[cat] = { count: 0, totalTime: 0, resolvedCount: 0 };
        }
        categoryStats[cat].count++;
        if (['resolved', 'closed'].includes(t.status)) {
          const hours = (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60);
          categoryStats[cat].totalTime += hours;
          categoryStats[cat].resolvedCount++;
        }
      });

      const topIssues = Object.entries(categoryStats)
        .map(([category, stats]) => ({
          category,
          count: stats.count,
          avgResolutionTime: stats.resolvedCount > 0 ? Math.round(stats.totalTime / stats.resolvedCount) : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      res.json(topIssues);
    } catch (error) {
      console.error("Admin dashboard top issues error:", error);
      res.status(500).json({ error: "Failed to fetch top issues" });
    }
  });

  // Admin Dashboard Top Clients
  app.get("/api/admin/dashboard/top-clients", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const clientStats: Record<string, { name: string; ticketCount: number; openTickets: number }> = {};

      for (const tenantId of tenantIds) {
        const tenant = await storage.getTenant(tenantId);
        if (!tenant) continue;

        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        const recent = filtered.filter(t => new Date(t.createdAt) >= rangeDate);

        if (!clientStats[tenantId]) {
          clientStats[tenantId] = { name: tenant.name, ticketCount: 0, openTickets: 0 };
        }

        clientStats[tenantId].ticketCount = recent.length;
        clientStats[tenantId].openTickets = recent.filter(t => 
          ['open', 'in_progress', 'waiting'].includes(t.status)
        ).length;
      }

      const topClients = Object.entries(clientStats)
        .map(([id, stats]) => ({ id, ...stats }))
        .sort((a, b) => b.ticketCount - a.ticketCount)
        .slice(0, 5);

      res.json(topClients);
    } catch (error) {
      console.error("Admin dashboard top clients error:", error);
      res.status(500).json({ error: "Failed to fetch top clients" });
    }
  });

  // Admin Dashboard Top Technicians
  app.get("/api/admin/dashboard/top-technicians", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const techStats: Record<string, { name: string; closedTickets: number; totalTime: number }> = {};

      for (const tenantId of tenantIds) {
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        const recent = filtered.filter(t => new Date(t.createdAt) >= rangeDate);

        for (const ticket of recent) {
          if (!ticket.assignedToEngineerId) continue;
          if (!['resolved', 'closed'].includes(ticket.status)) continue;

          if (!techStats[ticket.assignedToEngineerId]) {
            const engineer = await storage.getUser(ticket.assignedToEngineerId);
            techStats[ticket.assignedToEngineerId] = {
              name: engineer?.name || 'Unknown',
              closedTickets: 0,
              totalTime: 0
            };
          }

          techStats[ticket.assignedToEngineerId].closedTickets++;
          const hours = (new Date(ticket.updatedAt).getTime() - new Date(ticket.createdAt).getTime()) / (1000 * 60 * 60);
          techStats[ticket.assignedToEngineerId].totalTime += hours;
        }
      }

      const topTechnicians = Object.entries(techStats)
        .map(([id, stats]) => ({
          id,
          name: stats.name,
          closedTickets: stats.closedTickets,
          avgResolutionTime: stats.closedTickets > 0 ? Math.round(stats.totalTime / stats.closedTickets) : 0
        }))
        .sort((a, b) => b.closedTickets - a.closedTickets)
        .slice(0, 5);

      res.json(topTechnicians);
    } catch (error) {
      console.error("Admin dashboard top technicians error:", error);
      res.status(500).json({ error: "Failed to fetch top technicians" });
    }
  });

  // Admin Dashboard Problem Devices
  app.get("/api/admin/dashboard/problem-devices", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      const deviceTickets: Record<string, { device: any; companyName: string; branchName: string; count: number; lastIncident: Date }> = {};

      for (const tenantId of tenantIds) {
        const tenant = await storage.getTenant(tenantId);
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        const recent = filtered.filter(t => new Date(t.createdAt) >= rangeDate && t.deviceId);

        for (const ticket of recent) {
          if (!ticket.deviceId) continue;

          if (!deviceTickets[ticket.deviceId]) {
            const device = await storage.getDevice(ticket.deviceId);
            if (!device) continue;
            
            let branchName = 'N/A';
            if (device.branchId) {
              const branch = await storage.getBranch(device.branchId);
              branchName = branch?.name || 'N/A';
            }

            deviceTickets[ticket.deviceId] = {
              device,
              companyName: tenant?.name || 'Unknown',
              branchName,
              count: 0,
              lastIncident: new Date(ticket.createdAt)
            };
          }

          deviceTickets[ticket.deviceId].count++;
          const ticketDate = new Date(ticket.createdAt);
          if (ticketDate > deviceTickets[ticket.deviceId].lastIncident) {
            deviceTickets[ticket.deviceId].lastIncident = ticketDate;
          }
        }
      }

      const problemDevices = Object.values(deviceTickets)
        .filter(d => d.count >= 2)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
        .map(d => ({
          id: d.device.id,
          name: d.device.name,
          serialNumber: d.device.serialNumber,
          companyName: d.companyName,
          branchName: d.branchName,
          ticketCount: d.count,
          lastIncident: d.lastIncident.toISOString()
        }));

      res.json(problemDevices);
    } catch (error) {
      console.error("Admin dashboard problem devices error:", error);
      res.status(500).json({ error: "Failed to fetch problem devices" });
    }
  });

  // Admin Dashboard Insights
  app.get("/api/admin/dashboard/insights", requireAdminDashboard, async (req: any, res) => {
    try {
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);
      const prevRangeDate = new Date(rangeDate);
      prevRangeDate.setDate(prevRangeDate.getDate() - range);

      let currentTickets: any[] = [];
      let prevTickets: any[] = [];

      for (const tenantId of tenantIds) {
        const tickets = await storage.getTickets(tenantId);
        const filtered = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        
        currentTickets.push(...filtered.filter(t => new Date(t.createdAt) >= rangeDate));
        prevTickets.push(...filtered.filter(t => {
          const created = new Date(t.createdAt);
          return created >= prevRangeDate && created < rangeDate;
        }));
      }

      const insights: string[] = [];

      // Open tickets comparison
      const currentOpen = currentTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
      const prevOpen = prevTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
      if (prevOpen > 0) {
        const change = Math.round(((currentOpen - prevOpen) / prevOpen) * 100);
        if (change > 0) {
          insights.push(`Open tickets increased by ${change}% compared to the previous period.`);
        } else if (change < 0) {
          insights.push(`Open tickets decreased by ${Math.abs(change)}% compared to the previous period.`);
        }
      }

      // Find company with highest ticket volume
      const companyTicketCounts: Record<string, { name: string; count: number }> = {};
      for (const tenantId of tenantIds) {
        const tenant = await storage.getTenant(tenantId);
        const tenantTickets = currentTickets.filter(t => t.tenantId === tenantId);
        if (tenantTickets.length > 0) {
          companyTicketCounts[tenantId] = { name: tenant?.name || 'Unknown', count: tenantTickets.length };
        }
      }
      const topCompany = Object.values(companyTicketCounts).sort((a, b) => b.count - a.count)[0];
      if (topCompany && Object.keys(companyTicketCounts).length > 1) {
        insights.push(`${topCompany.name} generated the highest ticket volume (${topCompany.count} tickets).`);
      }

      // Resolution time comparison
      const currentResolved = currentTickets.filter(t => ['resolved', 'closed'].includes(t.status));
      const prevResolved = prevTickets.filter(t => ['resolved', 'closed'].includes(t.status));
      
      const calcAvgTime = (tickets: any[]) => {
        if (tickets.length === 0) return 0;
        const total = tickets.reduce((sum, t) => {
          return sum + (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60);
        }, 0);
        return total / tickets.length;
      };

      const currentAvg = calcAvgTime(currentResolved);
      const prevAvg = calcAvgTime(prevResolved);
      
      if (prevAvg > 0 && currentAvg > 0) {
        const change = Math.round(((currentAvg - prevAvg) / prevAvg) * 100);
        if (change > 10) {
          insights.push(`Resolution time worsened by ${change}% compared to the previous period.`);
        } else if (change < -10) {
          insights.push(`Resolution time improved by ${Math.abs(change)}% compared to the previous period.`);
        }
      }

      res.json(insights.slice(0, 3));
    } catch (error) {
      console.error("Admin dashboard insights error:", error);
      res.status(500).json({ error: "Failed to fetch insights" });
    }
  });

  // Admin Dashboard PDF Summary
  app.get("/api/admin/dashboard/pdf-summary", requireAdminDashboard, async (req: any, res) => {
    try {
      const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
      const range = parseInt(req.query.range as string) || 30;
      const { tenantIds, companyId, branchId } = await getAdminDashboardScope(req);
      
      const rangeDate = new Date();
      rangeDate.setDate(rangeDate.getDate() - range);

      // Get company and branch names for header
      let companyName = 'All Companies';
      let branchName = 'All Branches';
      
      if (companyId) {
        const company = await storage.getTenant(companyId);
        companyName = company?.name || 'Unknown';
      }
      if (branchId) {
        const branch = await storage.getBranch(branchId);
        branchName = branch?.name || 'Unknown';
      }

      // Gather data
      let totalDevices: any[] = [];
      let totalTickets: any[] = [];
      let activeCompanies = 0;

      for (const tenantId of tenantIds) {
        const devices = await storage.getDevices(tenantId);
        const filteredDevices = branchId ? devices.filter(d => d.branchId === branchId) : devices;
        totalDevices.push(...filteredDevices);

        const tickets = await storage.getTickets(tenantId);
        const filteredTickets = branchId ? tickets.filter(t => t.branchId === branchId) : tickets;
        totalTickets.push(...filteredTickets);

        if (filteredDevices.length > 0 || filteredTickets.length > 0) {
          activeCompanies++;
        }
      }

      const recentTickets = totalTickets.filter(t => new Date(t.createdAt) >= rangeDate);
      const openTickets = recentTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
      
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const overdueTickets = recentTickets.filter(t => {
        if (t.slaStatus === 'breached') return true;
        if (['open', 'in_progress'].includes(t.status) && new Date(t.createdAt) < sevenDaysAgo) return true;
        return false;
      }).length;

      const resolvedTickets = totalTickets.filter(t => 
        ['resolved', 'closed'].includes(t.status) && new Date(t.createdAt) >= rangeDate
      );

      let avgResolutionTime = 0;
      if (resolvedTickets.length > 0) {
        const totalHours = resolvedTickets.reduce((sum, t) => {
          const created = new Date(t.createdAt).getTime();
          const resolved = new Date(t.updatedAt).getTime();
          return sum + (resolved - created) / (1000 * 60 * 60);
        }, 0);
        avgResolutionTime = Math.round(totalHours / resolvedTickets.length);
      }

      // Status counts
      const statusCounts: Record<string, number> = { open: 0, in_progress: 0, waiting: 0, resolved: 0, closed: 0 };
      recentTickets.forEach(t => {
        if (statusCounts[t.status] !== undefined) statusCounts[t.status]++;
      });

      // Top issues
      const categoryStats: Record<string, { count: number; totalTime: number; resolvedCount: number }> = {};
      recentTickets.forEach(t => {
        const cat = t.category || 'other';
        if (!categoryStats[cat]) categoryStats[cat] = { count: 0, totalTime: 0, resolvedCount: 0 };
        categoryStats[cat].count++;
        if (['resolved', 'closed'].includes(t.status)) {
          const hours = (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60);
          categoryStats[cat].totalTime += hours;
          categoryStats[cat].resolvedCount++;
        }
      });

      const topIssues = Object.entries(categoryStats)
        .map(([category, stats]) => ({
          category,
          count: stats.count,
          avgTime: stats.resolvedCount > 0 ? Math.round(stats.totalTime / stats.resolvedCount) : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Problem devices
      const deviceTicketCounts: Record<string, { name: string; code: string; count: number; lastIncident: Date }> = {};
      for (const ticket of recentTickets) {
        if (!ticket.deviceId) continue;
        if (!deviceTicketCounts[ticket.deviceId]) {
          const device = await storage.getDevice(ticket.deviceId);
          if (!device) continue;
          deviceTicketCounts[ticket.deviceId] = {
            name: device.name,
            code: device.serialNumber,
            count: 0,
            lastIncident: new Date(ticket.createdAt)
          };
        }
        deviceTicketCounts[ticket.deviceId].count++;
        const ticketDate = new Date(ticket.createdAt);
        if (ticketDate > deviceTicketCounts[ticket.deviceId].lastIncident) {
          deviceTicketCounts[ticket.deviceId].lastIncident = ticketDate;
        }
      }

      const problemDevices = Object.values(deviceTicketCounts)
        .filter(d => d.count >= 2)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Generate insights
      const insights: string[] = [];
      if (openTickets > overdueTickets) {
        insights.push(`${openTickets} tickets currently open, ${overdueTickets} are overdue.`);
      }
      if (topIssues.length > 0) {
        insights.push(`${topIssues[0].category} is the most common issue category.`);
      }
      if (avgResolutionTime > 0) {
        insights.push(`Average resolution time: ${avgResolutionTime} hours.`);
      }

      // Generate PDF
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      
      const page = pdfDoc.addPage([595, 842]);
      const { width, height } = page.getSize();
      let y = height - 50;

      const drawText = (text: string, x: number, size: number, bold = false) => {
        page.drawText(text, { x, y, size, font: bold ? boldFont : font, color: rgb(0, 0, 0) });
      };

      // Header
      drawText('IT Pulse Management System', 50, 18, true);
      y -= 25;
      drawText('Dashboard Summary Report', 50, 14, true);
      y -= 20;
      drawText(`Company: ${companyName}`, 50, 11);
      y -= 15;
      drawText(`Branch: ${branchName}`, 50, 11);
      y -= 15;
      drawText(`Period: Last ${range} days | Generated: ${new Date().toLocaleDateString()}`, 50, 10);
      y -= 30;

      // KPI Summary
      page.drawRectangle({ x: 50, y: y - 80, width: width - 100, height: 80, color: rgb(0.95, 0.95, 0.95) });
      y -= 20;
      drawText('KPI Summary', 60, 12, true);
      y -= 18;
      drawText(`Active Companies: ${activeCompanies}    |    Total Assets: ${totalDevices.length}    |    Open Tickets: ${openTickets}`, 60, 10);
      y -= 15;
      drawText(`Overdue Tickets: ${overdueTickets}    |    Avg Resolution Time: ${avgResolutionTime}h`, 60, 10);
      y -= 60;

      // Ticket Status
      drawText('Ticket Status Breakdown', 50, 12, true);
      y -= 18;
      Object.entries(statusCounts).forEach(([status, count]) => {
        drawText(`${status}: ${count}`, 60, 10);
        y -= 14;
      });
      y -= 15;

      // Top Issues
      drawText('Top 5 Issues by Category', 50, 12, true);
      y -= 18;
      topIssues.forEach((issue, i) => {
        drawText(`${i + 1}. ${issue.category}: ${issue.count} tickets (avg ${issue.avgTime}h resolution)`, 60, 10);
        y -= 14;
      });
      y -= 15;

      // Problem Devices
      drawText('Top 5 Problem Devices', 50, 12, true);
      y -= 18;
      if (problemDevices.length === 0) {
        drawText('No problem devices identified', 60, 10);
        y -= 14;
      } else {
        problemDevices.forEach((device, i) => {
          drawText(`${i + 1}. ${device.name} (${device.code}): ${device.count} tickets, last: ${device.lastIncident.toLocaleDateString()}`, 60, 10);
          y -= 14;
        });
      }
      y -= 15;

      // Quick Insights
      drawText('Quick Insights', 50, 12, true);
      y -= 18;
      insights.forEach(insight => {
        drawText(`- ${insight}`, 60, 10);
        y -= 14;
      });

      // Footer
      page.drawText('Generated by IT Pulse Management System', { x: 50, y: 30, size: 8, font, color: rgb(0.5, 0.5, 0.5) });

      const pdfBytes = await pdfDoc.save();

      const safeCompanyName = companyName.replace(/[^a-zA-Z0-9]/g, '-');
      const safeBranchName = branchName.replace(/[^a-zA-Z0-9]/g, '-');
      const now = new Date();
      const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const filename = `admin-dashboard-${safeCompanyName}-${safeBranchName}-${yearMonth}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(pdfBytes));
    } catch (error) {
      console.error("Admin PDF generation error:", error);
      res.status(500).json({ error: "Failed to generate PDF" });
    }
  });

  // Get all devices across all tenants (for admin network diagram)
  app.get("/api/admin/all-devices", requireAdmin, async (req: any, res) => {
    try {
      const { companyId, branchId } = req.query;
      const tenants = await storage.getTenants();
      let allDevices: any[] = [];
      
      for (const tenant of tenants) {
        // Skip if filtering by company and doesn't match
        if (companyId && companyId !== "ALL" && tenant.id !== companyId) continue;
        
        const devices = await storage.getDevices(tenant.id);
        allDevices.push(...devices.map(d => ({ 
          ...d, 
          tenantName: tenant.name,
          tenantId: tenant.id 
        })));
      }
      
      // Filter by branch if specified
      if (branchId && branchId !== "ALL") {
        allDevices = allDevices.filter(d => d.branchId === branchId);
      }
      
      res.json(allDevices);
    } catch (error) {
      console.error("Error fetching all devices:", error);
      res.status(500).json({ error: "Failed to fetch devices" });
    }
  });

  // AI-Powered Quick Insights for Admin Dashboard
  app.get("/api/admin/ai-insights", requireAdmin, async (req: any, res) => {
    try {
      const tenants = await storage.getTenants();
      const allTickets: any[] = [];
      const allDevices: any[] = [];
      const allUsers: any[] = [];

      for (const tenant of tenants) {
        const tickets = await storage.getTickets(tenant.id);
        const devices = await storage.getDevices(tenant.id);
        const users = await storage.getUsers(tenant.id);
        allTickets.push(...tickets);
        allDevices.push(...devices);
        allUsers.push(...users);
      }

      const last30Days = new Date();
      last30Days.setDate(last30Days.getDate() - 30);
      
      const recentTickets = allTickets.filter(t => new Date(t.createdAt) >= last30Days);
      const openTickets = allTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status));
      const resolvedTickets = recentTickets.filter(t => ['resolved', 'closed'].includes(t.status));

      const ticketsByPriority = recentTickets.reduce((acc: Record<string, number>, t) => {
        acc[t.priority] = (acc[t.priority] || 0) + 1;
        return acc;
      }, {});

      const ticketsByCategory = recentTickets.reduce((acc: Record<string, number>, t) => {
        if (t.category) acc[t.category] = (acc[t.category] || 0) + 1;
        return acc;
      }, {});

      const analysisData = {
        totalCompanies: tenants.length,
        activeCompanies: tenants.filter(t => t.status === 'active').length,
        totalDevices: allDevices.length,
        totalUsers: allUsers.length,
        totalTicketsLast30Days: recentTickets.length,
        openTickets: openTickets.length,
        resolvedLast30Days: resolvedTickets.length,
        ticketsByPriority,
        ticketsByCategory,
      };

      const systemPrompt = `You are an IT management analyst. Based on the following system data, provide 4-5 actionable insights and recommendations for system administrators. Be concise and specific. Focus on:
1. Areas needing immediate attention
2. Performance trends
3. Resource optimization
4. Risk mitigation

Return a JSON object with an "insights" array containing objects with "title" and "description" fields. Keep descriptions under 80 characters.`;

      const response = await getOpenAI().chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(analysisData) }
        ],
        response_format: { type: "json_object" },
        max_tokens: 800,
      });

      const aiContent = response.choices[0].message.content;
      let result;
      try {
        result = JSON.parse(aiContent || "{}");
      } catch {
        result = { insights: [{ title: "System Healthy", description: "All systems operating normally." }] };
      }

      res.json(result.insights || []);
    } catch (error) {
      console.error("AI insights error:", error);
      res.json([
        { title: "Monitor Open Tickets", description: "Review high priority tickets requiring attention." },
        { title: "Regular Maintenance", description: "Schedule preventive maintenance for active devices." },
        { title: "User Activity", description: "Check user engagement and support patterns." }
      ]);
    }
  });

  // ============================================================================
  // MAINTENANCE MANAGER DASHBOARD
  // ============================================================================

  const requireMaintenanceManager = async (req: any, res: any, next: any) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    if (!req.session.isSystemAdmin && !['admin', 'manager', 'maintenance_manager'].includes(req.session.role)) {
      return res.status(403).json({ error: "Access denied. Admin, Manager, or Maintenance Manager role required." });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.status !== 'active') {
      return res.status(403).json({ error: "Account is not active" });
    }
    req.currentUser = user;
    next();
  };

  async function getFilteredEngineers(req: any) {
    const allEngineers = await storage.getAllEngineers();
    if (req.session.isSystemAdmin) return allEngineers;
    if (req.session.role === 'maintenance_manager') return allEngineers;
    const tenantId = req.session.tenantId;
    if (!tenantId) return [];
    const assignments = await storage.getEngineerCompanyAssignments();
    const assignedIds = new Set(assignments.filter(a => a.companyId === tenantId && a.isActive).map(a => a.engineerId));
    return allEngineers.filter(e => assignedIds.has(e.id));
  }

  async function getFilteredTickets(req: any) {
    if (req.session.isSystemAdmin) return storage.getTickets();
    if (req.session.role === 'maintenance_manager') return storage.getTickets();
    const tenantId = req.session.tenantId;
    if (!tenantId) return [];
    return storage.getTickets(tenantId);
  }

  app.get("/api/maintenance-dashboard/summary", requireMaintenanceManager, async (req: any, res) => {
    try {
      const allEngineers = await getFilteredEngineers(req);
      const today = new Date().toISOString().split('T')[0];
      const todayAttendance = await storage.getAllAttendanceByDate(today);

      const engineerIds = new Set(allEngineers.map(e => e.id));
      const filteredAttendance = todayAttendance.filter(a => engineerIds.has(a.engineerId));
      const checkedInIds = new Set(filteredAttendance.map(a => a.engineerId));

      const allTickets = await getFilteredTickets(req);
      const openTickets = allTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status));
      const overdueTickets = allTickets.filter(t => t.slaStatus === 'breached' && !['resolved', 'closed'].includes(t.status));

      const closedTickets = allTickets.filter(t => ['resolved', 'closed'].includes(t.status) && t.updatedAt);
      let avgResolutionHours = 0;
      if (closedTickets.length > 0) {
        const totalHours = closedTickets.reduce((sum, t) => {
          const created = new Date(t.createdAt).getTime();
          const closed = new Date(t.closedAt || t.updatedAt).getTime();
          return sum + (closed - created) / (1000 * 60 * 60);
        }, 0);
        avgResolutionHours = Math.round((totalHours / closedTickets.length) * 10) / 10;
      }

      let avgRating = 0;
      let totalRatingCount = 0;
      for (const eng of allEngineers) {
        const stats = await storage.getEngineerStats(eng.id);
        if (stats.totalRatings > 0) {
          avgRating += stats.averageRating * stats.totalRatings;
          totalRatingCount += stats.totalRatings;
        }
      }
      if (totalRatingCount > 0) {
        avgRating = Math.round((avgRating / totalRatingCount) * 10) / 10;
      }

      res.json({
        totalTechnicians: allEngineers.length,
        checkedInToday: checkedInIds.size,
        openTickets: openTickets.length,
        overdueTickets: overdueTickets.length,
        avgResolutionHours,
        avgRating,
      });
    } catch (error) {
      console.error("Maintenance dashboard summary error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard summary" });
    }
  });

  app.get("/api/maintenance-dashboard/attendance", requireMaintenanceManager, async (req: any, res) => {
    try {
      const date = (req.query.date as string) || new Date().toISOString().split('T')[0];
      const technicianId = req.query.technicianId as string | undefined;

      let attendance = await storage.getAllAttendanceByDate(date);
      if (technicianId) {
        attendance = attendance.filter(a => a.engineerId === technicianId);
      }

      const allEngineers = await getFilteredEngineers(req);
      const engineerIds = new Set(allEngineers.map(e => e.id));
      attendance = attendance.filter(a => engineerIds.has(a.engineerId));

      const result = allEngineers.map(eng => {
        const record = attendance.find(a => a.engineerId === eng.id);
        let status: 'present' | 'absent' | 'active' = 'absent';
        let checkInTime = null;
        let checkOutTime = null;
        let workingHours = null;

        if (record) {
          checkInTime = record.checkInTime;
          checkOutTime = record.checkOutTime;
          if (record.checkOutTime) {
            status = 'present';
            workingHours = record.totalHours ? parseFloat(record.totalHours) : null;
          } else {
            status = 'active';
            const now = new Date();
            const checkIn = new Date(record.checkInTime);
            workingHours = Math.round(((now.getTime() - checkIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;
          }
        }

        return {
          technicianId: eng.id,
          technicianName: eng.name,
          checkInTime,
          checkOutTime,
          workingHours,
          status,
        };
      });

      if (technicianId) {
        res.json(result.filter(r => r.technicianId === technicianId));
      } else {
        res.json(result);
      }
    } catch (error) {
      console.error("Maintenance dashboard attendance error:", error);
      res.status(500).json({ error: "Failed to fetch attendance data" });
    }
  });

  app.get("/api/maintenance-dashboard/performance", requireMaintenanceManager, async (req: any, res) => {
    try {
      const allEngineers = await getFilteredEngineers(req);
      const allTickets = await getFilteredTickets(req);
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

      const performanceData = await Promise.all(allEngineers.map(async (eng) => {
        const assignedTickets = allTickets.filter(t => t.assignedToEngineerId === eng.id);
        const openTickets = assignedTickets.filter(t => ['open', 'in_progress', 'waiting'].includes(t.status));
        const closedThisMonth = assignedTickets.filter(t =>
          ['resolved', 'closed'].includes(t.status) &&
          new Date(t.closedAt || t.updatedAt) >= startOfMonth
        );

        let avgResolutionHours = 0;
        const resolvedTickets = assignedTickets.filter(t => ['resolved', 'closed'].includes(t.status));
        if (resolvedTickets.length > 0) {
          const totalHours = resolvedTickets.reduce((sum, t) => {
            const created = new Date(t.createdAt).getTime();
            const closed = new Date(t.closedAt || t.updatedAt).getTime();
            return sum + (closed - created) / (1000 * 60 * 60);
          }, 0);
          avgResolutionHours = Math.round((totalHours / resolvedTickets.length) * 10) / 10;
        }

        const ratingStats = await storage.getEngineerStats(eng.id);

        let attendanceDays = 0;
        const allAttendance = await storage.getEngineerAttendance(eng.id, 1000);
        const monthAttendance = allAttendance.filter(a =>
          new Date(a.checkInTime) >= startOfMonth
        );
        const uniqueDays = new Set(monthAttendance.map(a =>
          new Date(a.checkInTime).toISOString().split('T')[0]
        ));
        attendanceDays = uniqueDays.size;
        const daysSoFar = Math.min(now.getDate(), daysInMonth);
        const workingDaysSoFar = Math.max(1, Math.round(daysSoFar * 5 / 7));
        const attendancePercentage = Math.round((attendanceDays / workingDaysSoFar) * 100);

        return {
          technicianId: eng.id,
          technicianName: eng.name,
          assignedTickets: assignedTickets.length,
          openTickets: openTickets.length,
          closedThisMonth: closedThisMonth.length,
          avgResolutionHours,
          avgRating: ratingStats.averageRating,
          totalRatings: ratingStats.totalRatings,
          attendancePercentage: Math.min(attendancePercentage, 100),
        };
      }));

      res.json(performanceData);
    } catch (error) {
      console.error("Maintenance dashboard performance error:", error);
      res.status(500).json({ error: "Failed to fetch performance data" });
    }
  });

  app.get("/api/maintenance-dashboard/tickets", requireMaintenanceManager, async (req: any, res) => {
    try {
      const technicianId = req.query.technicianId as string | undefined;
      const allEngineers = await getFilteredEngineers(req);
      const allTickets = await getFilteredTickets(req);
      const allTenants = await storage.getTenants();
      const tenantMap = new Map(allTenants.map(t => [t.id, t.name]));

      const engineerIds = technicianId ? [technicianId] : allEngineers.map(e => e.id);
      const engineerMap = new Map(allEngineers.map(e => [e.id, e.name]));

      const result = engineerIds.map(engId => {
        const engTickets = allTickets
          .filter(t => t.assignedToEngineerId === engId)
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
          .slice(0, 50)
          .map(t => ({
            ticketId: t.id,
            title: t.title,
            company: tenantMap.get(t.tenantId) || 'Unknown',
            status: t.status,
            priority: t.priority,
            createdAt: t.createdAt,
            updatedAt: t.updatedAt,
          }));

        return {
          technicianId: engId,
          technicianName: engineerMap.get(engId) || 'Unknown',
          tickets: engTickets,
        };
      }).filter(r => r.tickets.length > 0);

      res.json(result);
    } catch (error) {
      console.error("Maintenance dashboard tickets error:", error);
      res.status(500).json({ error: "Failed to fetch tickets data" });
    }
  });

  // ============================================================================
  // AI REPORT GENERATOR
  // ============================================================================

  app.post("/api/generate-report", async (req: any, res) => {
    try {
      if (!req.session.userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const user = await storage.getUser(req.session.userId);
      if (!user) return res.status(401).json({ error: "User not found" });
      if (user.role !== "admin" && user.role !== "engineer" && user.role !== "maintenance_manager") {
        return res.status(403).json({ error: "Only admins, engineers, and maintenance managers can generate reports" });
      }

      const reportSchema = z.object({
        clientName: z.string().min(1, "Client name is required"),
        projectName: z.string().min(1, "Project name is required"),
        engineerName: z.string().min(1, "Engineer name is required"),
        visitDate: z.string().min(1, "Visit date is required"),
        visitType: z.string().default("maintenance"),
        summary: z.string().min(1, "Summary is required"),
        keyPoints: z.array(z.string()).optional().default([]),
        recommendations: z.array(z.string()).optional().default([]),
      });
      const parsed = reportSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: fromZodError(parsed.error).message });
      }
      const { clientName, projectName, engineerName, visitDate, visitType, summary, keyPoints, recommendations } = parsed.data;

      const visitTypeLabels: Record<string, string> = {
        maintenance: "Preventive Maintenance",
        installation: "Installation",
        repair: "Repair",
        inspection: "Inspection",
        consultation: "Consultation",
        training: "Training",
        emergency: "Emergency Response",
        followup: "Follow-up",
      };

      const systemPrompt = `You are a professional technical report writer for an IT services company. 
You generate polished, detailed technical visit reports from brief notes provided by engineers.

Instructions:
- Write in a formal, professional tone suitable for client-facing documentation
- Expand brief notes into clear, detailed paragraphs
- Use proper technical language
- Structure the report with clear sections using Markdown headings
- Include an executive summary at the top
- The report should look like it was written by a senior professional
- Do NOT fabricate specific technical details not implied by the notes
- Keep the report factual and grounded in the provided information
- Write the report in the same language as the input notes (if notes are in Arabic, write in Arabic; if in English, write in English)`;

      const userPrompt = `Generate a professional technical visit report with the following details:

**Client/Company:** ${clientName}
**Project/Subject:** ${projectName}
**Engineer:** ${engineerName}
**Visit Date:** ${visitDate}
**Visit Type:** ${visitTypeLabels[visitType] || visitType}

**Summary of Work Done:**
${summary}

${keyPoints && keyPoints.length > 0 ? `**Key Findings:**\n${keyPoints.map((k: string, i: number) => `${i + 1}. ${k}`).join("\n")}` : ""}

${recommendations && recommendations.length > 0 ? `**Recommendations:**\n${recommendations.map((r: string, i: number) => `${i + 1}. ${r}`).join("\n")}` : ""}

Please generate a complete, professional technical visit report with the following sections:
1. Report Header (title, client, date, engineer, visit type)
2. Executive Summary
3. Scope of Work
4. Detailed Findings
5. Actions Taken
6. Recommendations
7. Conclusion`;

      const completion = await getOpenAI().chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 2048,
        temperature: 0.7,
      });

      const report = completion.choices[0]?.message?.content || "Failed to generate report.";

      res.json({
        report,
        metadata: { clientName, projectName, engineerName, visitDate, visitType: visitTypeLabels[visitType] || visitType },
      });
    } catch (error) {
      console.error("Report generation error:", error);
      res.status(500).json({ error: "Failed to generate report" });
    }
  });

  // ============================================================================
  // AI SECRETARY
  // ============================================================================

  // AI Secretary chat endpoint
  app.post("/api/secretary/chat", requireSecretaryAccess, async (req: any, res) => {
    try {

      const { messages: conversationHistory } = req.body;

      if (!Array.isArray(conversationHistory)) {
        return res.status(400).json({ error: "messages must be an array" });
      }

      // Fetch file list server-side for integrity (not from client payload)
      let fileContext = '';
      try {
        const { bucketName, secretaryPrefix, bucket } = await getSecretaryStorageConfig();
        const [storageFiles] = await bucket.getFiles({ prefix: secretaryPrefix });
        const serverFileList = storageFiles.filter(f => !f.name.endsWith('/'));
        if (serverFileList.length > 0) {
          fileContext = `\n\nThe user currently has the following files in their storage:\n${serverFileList.map(f => {
            const size = f.metadata?.size ? Math.round(parseInt(String(f.metadata.size)) / 1024) + ' KB' : 'unknown size';
            return `- ${f.name.split('/').pop()} (${size})`;
          }).join('\n')}`;
        }
      } catch {
        // If storage config not available, skip file context
      }

      const systemPrompt = `You are an elite executive AI Secretary. Your communication style is concise, professional, and action-oriented.

Core Methodology:
- BLUF (Bottom Line Up Front): Lead every response with the key takeaway
- Action Item Extraction: Identify and list concrete next steps from any input
- Eisenhower Matrix: When asked about priorities, categorize tasks as Urgent/Important, Urgent/Not-Important, Not-Urgent/Important, Not-Urgent/Not-Important
- Meeting Agendas: Structure agendas with time allocations, objectives, and decision points
- Email Drafting: Write crisp, professional emails with clear subject lines, context, ask, and deadline
- Follow-up Cadence: Suggest appropriate follow-up timelines (24h for urgent, 48-72h for standard)
- Scheduling Etiquette: Propose meeting times in a considerate, efficient manner

When drafting emails:
1. Start with a compelling subject line
2. Open with context (1 sentence)
3. State the ask or key message clearly
4. Include any necessary details
5. Close with a clear call-to-action and deadline

When creating meeting agendas:
1. Title and objective
2. Attendees and roles
3. Time-boxed agenda items
4. Pre-read materials needed
5. Expected outcomes/decisions

Always be actionable, not verbose.${fileContext}`;

      const completion = await getOpenAI().chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          ...conversationHistory.map((m: any) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })),
        ],
        max_tokens: 1024,
        temperature: 0.7,
      });

      const reply = completion.choices[0]?.message?.content || "I couldn't generate a response. Please try again.";

      res.json({ message: reply });
    } catch (error) {
      console.error("Secretary chat error:", error);
      res.status(500).json({ error: "Failed to get AI response" });
    }
  });

  // Email send endpoint
  app.post("/api/secretary/email/send", requireSecretaryAccess, async (req: any, res) => {
    try {

      const schema = z.object({
        to: z.string().email(),
        subject: z.string().min(1),
        html: z.string().optional(),
        text: z.string().optional(),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request", details: parsed.error.format() });
      }

      const { to, subject, html, text } = parsed.data;

      await sendSecretaryEmail({
        to,
        subject,
        html: html || `<p>${text || ''}</p>`,
      });

      res.json({ success: true, message: "Email sent successfully" });
    } catch (error) {
      console.error("Secretary email send error:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  });

  // Helper to resolve the secretary storage prefix (server-side only, no client input)
  async function getSecretaryStorageConfig() {
    const { ObjectStorageService, objectStorageClient } = await import('./replit_integrations/object_storage');
    const objectStorageService = new ObjectStorageService();
    const privateDir = objectStorageService.getPrivateObjectDir().replace(/\/$/, '');
    const parts = privateDir.replace(/^\//, '').split('/');
    const bucketName = parts[0];
    const dirPath = parts.slice(1).join('/');
    const secretaryPrefix = `${dirPath}/secretary/`;
    const bucket = objectStorageClient.bucket(bucketName);
    return { bucketName, dirPath, secretaryPrefix, bucket };
  }

  // Middleware: require admin or system admin for secretary routes
  function requireSecretaryAccess(req: any, res: any, next: any) {
    staffOnly(req, res, next);
  }
  app.use('/api/secretary/files', storageEnabled);

  // File management - list files
  app.get("/api/secretary/files", requireSecretaryAccess, async (req: any, res) => {
    try {
      const { bucketName, secretaryPrefix, bucket } = await getSecretaryStorageConfig();
      const [files] = await bucket.getFiles({ prefix: secretaryPrefix });

      const fileList = files
        .filter(f => !f.name.endsWith('/'))
        .map(f => {
          const metadata = f.metadata;
          return {
            key: `${bucketName}/${f.name}`,
            name: f.name.split('/').pop() || f.name,
            size: metadata.size ? parseInt(String(metadata.size)) : 0,
            contentType: metadata.contentType || 'application/octet-stream',
            updated: metadata.updated || null,
          };
        });

      res.json(fileList);
    } catch (error) {
      console.error("Secretary files list error:", error);
      res.status(500).json({ error: "Failed to list files" });
    }
  });

  // File management - upload (get presigned URL) - both paths for compatibility
  const handleSecretaryUploadUrl = async (req: any, res: any) => {
    try {
      const { name, contentType } = req.body;
      if (!name) {
        return res.status(400).json({ error: "File name is required" });
      }

      const { bucketName, secretaryPrefix } = await getSecretaryStorageConfig();
      const sanitizedName = name.replace(/[^a-zA-Z0-9._\- ]/g, '_');
      const objectName = `${secretaryPrefix}${Date.now()}_${sanitizedName}`;

      const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";
      const signRequest = {
        bucket_name: bucketName,
        object_name: objectName,
        method: "PUT",
        expires_at: new Date(Date.now() + 900 * 1000).toISOString(),
      };
      const signResponse = await fetch(
        `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(signRequest),
        }
      );
      if (!signResponse.ok) {
        throw new Error(`Failed to sign URL: ${signResponse.status}`);
      }
      const { signed_url: uploadURL } = await signResponse.json();

      res.json({ uploadURL, key: `${bucketName}/${objectName}`, name: sanitizedName });
    } catch (error) {
      console.error("Secretary file upload URL error:", error);
      res.status(500).json({ error: "Failed to generate upload URL" });
    }
  };

  app.post("/api/secretary/files/upload", requireSecretaryAccess, handleSecretaryUploadUrl);
  app.post("/api/secretary/files/upload-url", requireSecretaryAccess, handleSecretaryUploadUrl);

  // File management - delete file
  app.delete("/api/secretary/files/:key(*)", requireSecretaryAccess, async (req: any, res) => {
    try {
      const rawKey = req.params.key;
      if (!rawKey || rawKey.includes('%') || rawKey.includes('\\') || rawKey.split('/').some((part: string) => part === '..' || part === '.')) {
        return res.status(400).json({ error: "File key is required" });
      }

      const { bucketName, secretaryPrefix, bucket } = await getSecretaryStorageConfig();

      // Parse key as "bucketName/objectName"
      const keyParts = rawKey.replace(/^\//, '').split('/');
      const keyBucket = keyParts[0];
      const objectName = keyParts.slice(1).join('/');

      // Enforce that the key belongs to the correct bucket and secretary prefix
      if (keyBucket !== bucketName || !objectName.startsWith(secretaryPrefix)) {
        return res.status(403).json({ error: "Access denied to this file" });
      }

      const { objectStorageClient } = await import('./replit_integrations/object_storage');
      const file = objectStorageClient.bucket(bucketName).file(objectName);
      const [exists] = await file.exists();

      if (!exists) {
        return res.status(404).json({ error: "File not found" });
      }

      await file.delete();
      res.json({ success: true });
    } catch (error) {
      console.error("Secretary file delete error:", error);
      res.status(500).json({ error: "Failed to delete file" });
    }
  });

  // File management - download (get presigned URL)
  app.get("/api/secretary/files/download/:key(*)", requireSecretaryAccess, async (req: any, res) => {
    try {
      const rawKey = req.params.key;
      if (!rawKey || rawKey.includes('%') || rawKey.includes('\\') || rawKey.split('/').some((part: string) => part === '..' || part === '.')) {
        return res.status(400).json({ error: "File key is required" });
      }

      const { bucketName, secretaryPrefix } = await getSecretaryStorageConfig();

      // Parse key as "bucketName/objectName"
      const keyParts = rawKey.replace(/^\//, '').split('/');
      const keyBucket = keyParts[0];
      const objectName = keyParts.slice(1).join('/');

      // Enforce that the key belongs to the correct bucket and secretary prefix
      if (keyBucket !== bucketName || !objectName.startsWith(secretaryPrefix)) {
        return res.status(403).json({ error: "Access denied to this file" });
      }

      const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";
      const signRequest = {
        bucket_name: bucketName,
        object_name: objectName,
        method: "GET",
        expires_at: new Date(Date.now() + 300 * 1000).toISOString(),
      };
      const signResponse = await fetch(
        `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(signRequest),
        }
      );
      if (!signResponse.ok) {
        throw new Error(`Failed to sign URL: ${signResponse.status}`);
      }
      const { signed_url: downloadURL } = await signResponse.json();

      res.json({ downloadURL });
    } catch (error) {
      console.error("Secretary file download error:", error);
      res.status(500).json({ error: "Failed to generate download URL" });
    }
  });

  // ============================================================================
  // DIRECT MESSAGES (Chat Inbox)
  // ============================================================================

  // Middleware: only Admin, Tenant staff, and Engineer roles may use direct chat.
  // Explicitly excluded: client_viewer (portal) role.
  const CHAT_ALLOWED_ROLES = new Set(["admin", "manager", "employee", "engineer", "maintenance_manager"]);
  const requireChatRole = (req: any, res: any, next: any) => {
    if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
    const allowed = req.session.isSystemAdmin || req.session.isEngineer ||
      (req.session.role && CHAT_ALLOWED_ROLES.has(req.session.role));
    if (!allowed) return res.status(403).json({ error: "Chat is not available for your role" });
    next();
  };

  // Shared: resolve allowed chat recipients for a given session (authoritative).
  // Excludes client_viewer (portal-only) users from all recipient lists.
  const CHAT_EXCLUDED_ROLES = new Set(["client_viewer"]);
  const isChatEligibleUser = (u: any) => !CHAT_EXCLUDED_ROLES.has(u.role);

  const getChatRecipients = async (session: any): Promise<{ id: string; name: string; email: string; role: string }[]> => {
    if (session.isSystemAdmin) {
      const users = await storage.getUsers();
      return users.filter((u: any) => u.id !== session.userId && isChatEligibleUser(u))
        .map((u: any) => ({ id: u.id, name: u.name, email: u.email, role: u.role }));
    }
    if (session.isEngineer) {
      const engineers = await storage.getEngineers();
      const allUsers = await storage.getUsers();
      const adminUsers = allUsers.filter((u: any) => u.isSystemAdmin);
      const combined = [...engineers, ...adminUsers];
      const seen = new Set<string>();
      return combined
        .filter((u: any) => {
          if (seen.has(u.id) || u.id === session.userId || !isChatEligibleUser(u)) return false;
          seen.add(u.id);
          return true;
        })
        .map((u: any) => ({ id: u.id, name: u.name, email: u.email, role: u.role }));
    }
    if (session.tenantId) {
      const tenantUsers = await storage.getUsers(session.tenantId);
      return tenantUsers
        .filter((u: any) => u.id !== session.userId && isChatEligibleUser(u))
        .map((u: any) => ({ id: u.id, name: u.name, email: u.email, role: u.role }));
    }
    return [];
  };

  // ============================================================================
  // COMPANY REPORTS
  // ============================================================================

  // GET /api/reports/stats - must come before /api/reports/:id (admin/manager only)
  app.get("/api/reports/stats", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, isSystemAdmin, tenantId } = req.session;
      if (!isSystemAdmin && role !== "manager" && role !== "maintenance_manager") {
        return res.status(403).json({ error: "Access denied" });
      }
      // Tenant-side managers are scoped to their own company; only staff see all.
      const filterTenantId = (role === "manager" && tenantId)
        ? tenantId
        : (req.query.tenantId as string | undefined);
      const stats = await storage.getReportStats(filterTenantId || undefined);
      res.json(stats);
    } catch (error) {
      console.error("Get report stats error:", error);
      res.status(500).json({ error: "Failed to fetch report statistics" });
    }
  });

  // GET /api/reports - list reports with optional filters
  app.get("/api/reports", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, isSystemAdmin, tenantId, userId } = req.session;
      const { category, severity, status, tenantId: filterTenantId, dateFrom, dateTo } = req.query;

      const filters: any = {};
      if (category) filters.category = category;
      if (severity) filters.severity = severity;

      if (role === "client_viewer") {
        // Tenant viewers see only published reports for their company
        filters.tenantId = tenantId;
        filters.status = "published";
      } else if (role === "engineer") {
        // Engineers see their own reports (across companies)
        filters.engineerId = userId;
        if (status) filters.status = status;
        if (filterTenantId) filters.tenantId = filterTenantId;
      } else if (role === "manager" && tenantId) {
        // Tenant-side managers see only published reports for their own company
        filters.tenantId = tenantId;
        filters.status = "published";
      } else if (isSystemAdmin || (role === "manager" && !tenantId) || role === "maintenance_manager") {
        // Staff see all reports, with optional filters
        if (filterTenantId) filters.tenantId = filterTenantId;
        if (status) filters.status = status;
      } else {
        return res.status(403).json({ error: "Access denied" });
      }

      if (dateFrom) filters.dateFrom = new Date(dateFrom as string);
      if (dateTo) filters.dateTo = new Date(dateTo as string);

      const reports = await storage.getCompanyReports(filters);
      res.json(reports);
    } catch (error) {
      console.error("Get reports error:", error);
      res.status(500).json({ error: "Failed to fetch reports" });
    }
  });

  // POST /api/reports - create a new report (engineers only)
  app.post("/api/reports", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, userId } = req.session;
      if (role !== "engineer") return res.status(403).json({ error: "Only engineers can create reports" });

      const parsed = insertCompanyReportSchema.safeParse({
        ...req.body,
        engineerId: userId,
      });
      if (!parsed.success) {
        return res.status(400).json({ error: fromZodError(parsed.error).message });
      }

      // Verify engineer is assigned to the company
      const assignments = await storage.getEngineerCompanyAssignments(userId);
      const isAssigned = assignments.some(a => a.companyId === parsed.data.tenantId && a.isActive);
      if (!isAssigned) {
        return res.status(403).json({ error: "You are not assigned to this company" });
      }

      // If a ticketId is provided, verify it belongs to the engineer and the company
      if (parsed.data.ticketId) {
        const ticket = await storage.getTicket(parsed.data.ticketId);
        if (!ticket || ticket.tenantId !== parsed.data.tenantId || ticket.assignedToEngineerId !== userId) {
          return res.status(403).json({ error: "Ticket does not belong to this company or is not assigned to you" });
        }
      }

      const report = await storage.createCompanyReport(parsed.data);
      res.status(201).json(report);
    } catch (error) {
      console.error("Create report error:", error);
      res.status(500).json({ error: "Failed to create report" });
    }
  });

  // GET /api/reports/:id - get a single report
  app.get("/api/reports/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, isSystemAdmin, tenantId } = req.session;
      const report = await storage.getCompanyReport(req.params.id);
      if (!report) return res.status(404).json({ error: "Report not found" });

      // Role-based access
      if (role === "client_viewer") {
        if (report.tenantId !== tenantId || report.status !== "published") {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (role === "engineer") {
        if (report.engineerId !== req.session.userId) {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (role === "manager" && tenantId) {
        // Tenant-side managers: own company's published reports only
        if (report.tenantId !== tenantId || report.status !== "published") {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (!isSystemAdmin && !(role === "manager" && !tenantId) && role !== "maintenance_manager") {
        return res.status(403).json({ error: "Access denied" });
      }

      res.json(report);
    } catch (error) {
      console.error("Get report error:", error);
      res.status(500).json({ error: "Failed to fetch report" });
    }
  });

  // PUT /api/reports/:id - update a report
  app.put("/api/reports/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, isSystemAdmin, userId } = req.session;

      const report = await storage.getCompanyReport(req.params.id);
      if (!report) return res.status(404).json({ error: "Report not found" });

      // Engineers can only update their own reports; staff can update any.
      // Tenant-side managers (manager with a tenantId) cannot modify reports.
      const engineerOnly = role === "engineer";
      const isStaff = isSystemAdmin || (role === "manager" && !req.session.tenantId) || role === "maintenance_manager";
      if (!isStaff && !engineerOnly) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (engineerOnly && report.engineerId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }

      // For engineers, validate company assignment if tenantId is being changed
      const effectiveTenantId = req.body.tenantId || report.tenantId;
      if (engineerOnly && req.body.tenantId && req.body.tenantId !== report.tenantId) {
        const assignments = await storage.getEngineerCompanyAssignments(userId);
        const isAssigned = assignments.some(a => a.companyId === req.body.tenantId && a.isActive);
        if (!isAssigned) {
          return res.status(403).json({ error: "You are not assigned to this company" });
        }
      }

      // If ticketId is being set or changed, validate it belongs to the engineer and company
      const newTicketId = req.body.ticketId !== undefined ? req.body.ticketId : report.ticketId;
      if (newTicketId && newTicketId !== report.ticketId) {
        const ticket = await storage.getTicket(newTicketId);
        if (!ticket || ticket.tenantId !== effectiveTenantId) {
          return res.status(403).json({ error: "Ticket does not belong to this company" });
        }
        if (engineerOnly && ticket.assignedToEngineerId !== userId) {
          return res.status(403).json({ error: "Ticket is not assigned to you" });
        }
      }

      // Strip engineerId from body to prevent tampering
      const { engineerId: _eid, ...safeBody } = req.body;

      const updated = await storage.updateCompanyReport(
        req.params.id,
        safeBody,
        engineerOnly ? userId : undefined
      );
      if (!updated) return res.status(404).json({ error: "Report not found" });
      res.json(updated);
    } catch (error) {
      console.error("Update report error:", error);
      res.status(500).json({ error: "Failed to update report" });
    }
  });

  // DELETE /api/reports/:id - delete a report
  app.delete("/api/reports/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      const { role, isSystemAdmin, userId } = req.session;

      const report = await storage.getCompanyReport(req.params.id);
      if (!report) return res.status(404).json({ error: "Report not found" });

      const engineerOnly = role === "engineer";
      const isStaff = isSystemAdmin || (role === "manager" && !req.session.tenantId) || role === "maintenance_manager";
      if (!isStaff && !engineerOnly) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (engineerOnly && report.engineerId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }

      const deleted = await storage.deleteCompanyReport(req.params.id, engineerOnly ? userId : undefined);
      if (!deleted) return res.status(404).json({ error: "Report not found" });
      res.json({ success: true });
    } catch (error) {
      console.error("Delete report error:", error);
      res.status(500).json({ error: "Failed to delete report" });
    }
  });

  // Get valid chat recipients for the current user (role-aware)
  app.get("/api/chat/recipients", requireChatRole, async (req: any, res) => {
    try {
      const recipients = await getChatRecipients(req.session);
      res.json(recipients);
    } catch (error) {
      console.error("Get chat recipients error:", error);
      res.status(500).json({ error: "Failed to fetch recipients" });
    }
  });

  // List conversations for current user
  app.get("/api/chat/conversations", requireChatRole, async (req: any, res) => {
    try {
      const convs = await storage.getDirectConversations(req.session.userId);
      res.json(convs);
    } catch (error) {
      console.error("Get conversations error:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  // Get or create conversation with a specific user
  app.post("/api/chat/conversations", requireChatRole, async (req: any, res) => {
    try {
      const { otherUserId } = req.body;
      if (!otherUserId) return res.status(400).json({ error: "otherUserId is required" });
      if (otherUserId === req.session.userId) return res.status(400).json({ error: "Cannot chat with yourself" });
      const allowedRecipients = await getChatRecipients(req.session);
      const isAllowed = allowedRecipients.some((u) => u.id === otherUserId);
      if (!isAllowed) return res.status(403).json({ error: "You are not allowed to message this user" });
      const conv = await storage.getOrCreateDirectConversation(req.session.userId, otherUserId);
      res.json(conv);
    } catch (error) {
      console.error("Create conversation error:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });

  // Get messages in a conversation
  app.get("/api/chat/conversations/:id/messages", requireChatRole, async (req: any, res) => {
    try {
      const msgs = await storage.getDirectMessages(req.params.id, req.session.userId);
      res.json(msgs);
    } catch (error) {
      console.error("Get direct messages error:", error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  // Send a message in a conversation
  app.post("/api/chat/conversations/:id/messages", requireChatRole, async (req: any, res) => {
    try {
      const { text } = req.body;
      if (!text?.trim()) return res.status(400).json({ error: "Message text is required" });
      const isParticipant = await storage.isDirectConversationParticipant(req.params.id, req.session.userId);
      if (!isParticipant) return res.status(403).json({ error: "Access denied" });
      const msg = await storage.createDirectMessage({
        conversationId: req.params.id,
        senderId: req.session.userId,
        text: text.trim(),
        isRead: false,
      });
      res.status(201).json(msg);
    } catch (error) {
      console.error("Send direct message error:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  // Mark messages in conversation as read
  app.post("/api/chat/conversations/:id/read", requireChatRole, async (req: any, res) => {
    try {
      const isParticipant = await storage.isDirectConversationParticipant(req.params.id, req.session.userId);
      if (!isParticipant) return res.status(403).json({ error: "Access denied" });
      await storage.markDirectMessagesRead(req.params.id, req.session.userId);
      res.json({ success: true });
    } catch (error) {
      console.error("Mark read error:", error);
      res.status(500).json({ error: "Failed to mark messages as read" });
    }
  });

  // Get unread count for current user
  app.get("/api/chat/unread-count", requireChatRole, async (req: any, res) => {
    try {
      const count = await storage.getUnreadDirectMessageCount(req.session.userId);
      res.json({ count });
    } catch (error) {
      console.error("Get unread count error:", error);
      res.status(500).json({ error: "Failed to get unread count" });
    }
  });

  // ============================================================================
  // NETWORK PING TARGETS
  // ============================================================================

  function isEngineerRole(session: any): boolean {
    return session?.userId && (session.isEngineer === true || session.role === "engineer");
  }

  function isValidIPv4(ip: string): boolean {
    const ipv4Re = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const m = ip.match(ipv4Re);
    if (!m) return false;
    return m.slice(1).every(octet => parseInt(octet, 10) <= 255);
  }

  function isForbiddenIP(ip: string): boolean {
    const parts = ip.split(".").map(Number);
    const [a, b, c, d] = parts;
    return (
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254 && c === 169 && d === 254) ||
      ip === "255.255.255.255"
    );
  }

  function tcpProbe(host: string, port: number, timeoutMs: number): Promise<{ reachable: boolean; responseMs: number }> {
    return new Promise((resolve) => {
      const start = Date.now();
      const socket = new net.Socket();
      let resolved = false;

      const finish = (reachable: boolean) => {
        if (resolved) return;
        resolved = true;
        socket.destroy();
        resolve({ reachable, responseMs: Date.now() - start });
      };

      socket.setTimeout(timeoutMs);
      socket.connect(port, host, () => finish(true));
      socket.on("error", () => finish(false));
      socket.on("timeout", () => finish(false));
    });
  }

  async function pingTarget(ipAddress: string): Promise<{ status: "online" | "offline" | "timeout"; responseMs: number | null }> {
    const TIMEOUT_MS = 3000;
    const COMMON_PORTS = [80, 443, 22, 23, 21, 8080];

    try {
      const results = await Promise.all(
        COMMON_PORTS.map(port => tcpProbe(ipAddress, port, TIMEOUT_MS))
      );
      const online = results.find(r => r.reachable);
      if (online) {
        return { status: "online", responseMs: online.responseMs };
      }
      const minTime = Math.min(...results.map(r => r.responseMs));
      if (minTime >= TIMEOUT_MS) {
        return { status: "timeout", responseMs: null };
      }
      return { status: "offline", responseMs: null };
    } catch {
      return { status: "offline", responseMs: null };
    }
  }

  const pingRateLimiter = rateLimit({
    store: new PostgresRateLimitStore("ping"),
    windowMs: 60 * 1000,
    max: 20,
    message: { error: "Too many ping requests. Please wait a minute." },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
  });

  const DEMO_SEED_TARGETS = [
    { label: "Main Router", ipAddress: "192.168.1.1", deviceType: "modem" as const },
    { label: "Office Printer", ipAddress: "192.168.1.50", deviceType: "printer" as const },
    { label: "File Server", ipAddress: "192.168.1.100", deviceType: "server" as const },
    { label: "Core Switch", ipAddress: "192.168.1.254", deviceType: "switch" as const },
  ];

  app.get("/api/network-targets", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      if (!isEngineerRole(req.session)) return res.status(403).json({ error: "Access denied. Engineers only." });
      const userId = req.session.userId;

      let targets = await storage.getNetworkPingTargets(userId);

      if (targets.length === 0) {
        for (const seed of DEMO_SEED_TARGETS) {
          await storage.createNetworkPingTarget({
            engineerId: userId,
            label: seed.label,
            ipAddress: seed.ipAddress,
            deviceType: seed.deviceType,
            lastStatus: "unknown",
            lastResponseMs: null,
          });
        }
        targets = await storage.getNetworkPingTargets(userId);
      }

      res.json(targets);
    } catch (error) {
      console.error("Get network targets error:", error);
      res.status(500).json({ error: "Failed to fetch network targets" });
    }
  });

  app.post("/api/network-targets", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      if (!isEngineerRole(req.session)) return res.status(403).json({ error: "Access denied. Engineers only." });

      const { ipAddress } = req.body;
      if (!ipAddress || !isValidIPv4(ipAddress)) {
        return res.status(400).json({ error: "A valid IPv4 address is required." });
      }
      if (isForbiddenIP(ipAddress)) {
        return res.status(400).json({ error: "Loopback or reserved IP addresses are not allowed." });
      }

      const parsed = insertNetworkPingTargetSchema.safeParse({
        ...req.body,
        engineerId: req.session.userId,
        lastStatus: "unknown",
        lastResponseMs: null,
      });

      if (!parsed.success) {
        return res.status(400).json({ error: fromZodError(parsed.error).message });
      }

      const target = await storage.createNetworkPingTarget(parsed.data);
      res.status(201).json(target);
    } catch (error) {
      console.error("Create network target error:", error);
      res.status(500).json({ error: "Failed to create network target" });
    }
  });

  app.delete("/api/network-targets/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      if (!isEngineerRole(req.session)) return res.status(403).json({ error: "Access denied. Engineers only." });

      const deleted = await storage.deleteNetworkPingTarget(req.params.id, req.session.userId);
      if (!deleted) return res.status(404).json({ error: "Target not found" });
      res.json({ success: true });
    } catch (error) {
      console.error("Delete network target error:", error);
      res.status(500).json({ error: "Failed to delete network target" });
    }
  });

  app.post("/api/network-targets/:id/ping", pingRateLimiter, async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      if (!isEngineerRole(req.session)) return res.status(403).json({ error: "Access denied. Engineers only." });

      const target = await storage.getNetworkPingTarget(req.params.id, req.session.userId);
      if (!target) return res.status(404).json({ error: "Target not found" });

      const result = await pingTarget(target.ipAddress);

      const updated = await storage.updateNetworkPingTarget(req.params.id, {
        lastStatus: result.status,
        lastResponseMs: result.responseMs,
        lastCheckedAt: new Date(),
      }, req.session.userId);

      res.json(updated);
    } catch (error) {
      console.error("Ping network target error:", error);
      res.status(500).json({ error: "Failed to ping target" });
    }
  });

  app.patch("/api/network-targets/:id/status", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ error: "Not authenticated" });
      if (!isEngineerRole(req.session)) return res.status(403).json({ error: "Access denied. Engineers only." });

      const target = await storage.getNetworkPingTarget(req.params.id, req.session.userId);
      if (!target) return res.status(404).json({ error: "Target not found" });

      const { status, responseMs } = req.body;
      const validStatuses = ["online", "offline", "timeout", "unknown"];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: "Invalid status value" });
      }

      const safeResponseMs =
        typeof responseMs === "number" && Number.isFinite(responseMs) && responseMs >= 0
          ? responseMs
          : null;

      const updated = await storage.updateNetworkPingTarget(req.params.id, {
        lastStatus: status,
        lastResponseMs: safeResponseMs,
        lastCheckedAt: new Date(),
      }, req.session.userId);

      res.json(updated);
    } catch (error) {
      console.error("Update network target status error:", error);
      res.status(500).json({ error: "Failed to update target status" });
    }
  });

  // ============================================================================
  // PROJECTS
  // ============================================================================

  app.get("/api/projects", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      // Projects are an internal admin-side feature (admin panel only).
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin' && req.session?.role !== 'maintenance_manager') {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      const projectList = await storage.getProjects();
      res.json(projectList);
    } catch (error) {
      console.error("Get projects error:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  app.post("/api/projects", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin') {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      const validation = insertProjectSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const project = await storage.createProject(validation.data);
      res.status(201).json(project);
    } catch (error) {
      console.error("Create project error:", error);
      res.status(500).json({ error: "Failed to create project" });
    }
  });

  app.patch("/api/projects/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin') {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      const validation = insertProjectSchema.partial().safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: fromZodError(validation.error).message });
      }
      const updated = await storage.updateProject(req.params.id, validation.data);
      if (!updated) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Update project error:", error);
      res.status(500).json({ error: "Failed to update project" });
    }
  });

  app.delete("/api/projects/:id", async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      if (!req.session?.isSystemAdmin && req.session?.role !== 'admin') {
        return res.status(403).json({ error: "Access denied. Admin only." });
      }
      const deleted = await storage.deleteProject(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete project error:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  return httpServer;
}
