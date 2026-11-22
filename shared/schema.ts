import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, numeric, boolean, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// ============================================================================
// CORE TABLES
// ============================================================================

// Tenants (Client Companies)
export const tenants = pgTable("tenants", {
  id: varchar("id").primaryKey().$defaultFn(() => `tn_${crypto.randomUUID()}`),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "inactive", "pending"] }).notNull().default("active"),
  logo: text("logo"),
  website: text("website"),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

// Branches (Locations within a tenant)
export const branches = pgTable("branches", {
  id: varchar("id").primaryKey().$defaultFn(() => `br_${crypto.randomUUID()}`),
  name: text("name").notNull(),
  address: text("address"),
  city: text("city"),
  phone: text("phone"),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Users (both admin and tenant users)
export const users = pgTable("users", {
  id: varchar("id").primaryKey().$defaultFn(() => `u_${crypto.randomUUID()}`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role", { enum: ["admin", "manager", "employee", "engineer", "client_viewer", "maintenance_manager"] }).notNull().default("employee"),
  status: text("status", { enum: ["active", "inactive"] }).notNull().default("active"),
  tenantId: varchar("tenant_id").references(() => tenants.id),
  isSystemAdmin: boolean("is_system_admin").notNull().default(false),
  isEngineer: boolean("is_engineer").notNull().default(false),
  hourlyRate: numeric("hourly_rate", { precision: 10, scale: 2 }).notNull().default("0"),
  currency: text("currency").notNull().default("EGP"),
  lastActive: timestamp("last_active").notNull().defaultNow(),
});

// ============================================================================
// ASSET MANAGEMENT
// ============================================================================

// Devices (Assets)
export const devices = pgTable("devices", {
  id: varchar("id").primaryKey().$defaultFn(() => `dev_${crypto.randomUUID()}`),
  name: text("name").notNull(),
  type: text("type", { enum: ["laptop", "desktop", "server", "network", "peripheral", "printer", "router", "phone", "tablet", "monitor", "ups", "scanner", "cctv", "other"] }).notNull(),
  serialNumber: text("serial_number").notNull(),
  model: text("model").notNull(),
  manufacturer: text("manufacturer"),
  specs: text("specs"),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  branchId: varchar("branch_id").references(() => branches.id),
  assignedToUserId: varchar("assigned_to_user_id").references(() => users.id),
  location: text("location").notNull(),
  status: text("status", { enum: ["active", "maintenance", "retired"] }).notNull().default("active"),
  warrantyExpiresAt: timestamp("warranty_expires_at"),
  purchaseDate: timestamp("purchase_date").notNull(),
});

// ============================================================================
// TICKET SYSTEM
// ============================================================================

// Support Tickets
export const tickets = pgTable("tickets", {
  id: varchar("id").primaryKey().$defaultFn(() => `tk_${crypto.randomUUID()}`),
  title: text("title").notNull(),
  description: text("description").notNull(),
  ticketType: text("ticket_type", { enum: ["issue", "request", "inquiry"] }).notNull().default("issue"),
  category: text("category", { enum: ["hardware", "software", "network", "printer", "email", "security", "other"] }).notNull().default("other"),
  status: text("status", { enum: ["open", "in_progress", "waiting", "resolved", "closed"] }).notNull().default("open"),
  priority: text("priority", { enum: ["low", "medium", "high", "critical"] }).notNull().default("medium"),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  branchId: varchar("branch_id").references(() => branches.id),
  deviceId: varchar("device_id").references(() => devices.id),
  createdByUserId: varchar("created_by_user_id").notNull().references(() => users.id),
  assignedToEngineerId: varchar("assigned_to_engineer_id").references(() => users.id),
  technicianHourlyRateAtAssign: numeric("technician_hourly_rate_at_assign", { precision: 10, scale: 2 }).notNull().default("0"),
  technicianCurrencyAtAssign: text("technician_currency_at_assign").notNull().default("EGP"),
  slaStatus: text("sla_status", { enum: ["ok", "warning", "breached", "paused"] }),
  slaBreachTime: timestamp("sla_breach_time"),
  totalCost: numeric("total_cost", { precision: 10, scale: 2 }),
  attachments: text("attachments").array(),
  slaResponseDueAt: timestamp("sla_response_due_at"),
  slaResolveDueAt: timestamp("sla_resolve_due_at"),
  firstResponseAt: timestamp("first_response_at"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  closedAt: timestamp("closed_at"),
});

// Ticket Messages
export const ticketMessages = pgTable("ticket_messages", {
  id: varchar("id").primaryKey().$defaultFn(() => `msg_${crypto.randomUUID()}`),
  ticketId: varchar("ticket_id").notNull().references(() => tickets.id),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  text: text("text").notNull(),
  isInternalNote: boolean("is_internal_note").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Ticket Events (Timeline)
export const ticketEvents = pgTable("ticket_events", {
  id: varchar("id").primaryKey().$defaultFn(() => `te_${crypto.randomUUID()}`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  ticketId: varchar("ticket_id").notNull().references(() => tickets.id),
  type: text("type", { enum: ["CREATED", "STATUS_CHANGED", "ASSIGNED", "PUBLIC_REPLY", "INTERNAL_NOTE", "CLOSED", "PRIORITY_CHANGED", "SLA_BREACH"] }).notNull(),
  meta: jsonb("meta"),
  createdByUserId: varchar("created_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Ticket Ratings (client rates resolved/closed tickets)
export const ticketRatings = pgTable("ticket_ratings", {
  id: varchar("id").primaryKey().$defaultFn(() => `tr_${crypto.randomUUID()}`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  ticketId: varchar("ticket_id").notNull().references(() => tickets.id).unique(),
  ratingOverall: integer("rating_overall").notNull(),
  comment: text("comment"),
  createdByUserId: varchar("created_by_user_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Customer Satisfaction Ratings (for tickets)
export const csatRatings = pgTable("csat_ratings", {
  id: varchar("id").primaryKey().$defaultFn(() => `csat_${crypto.randomUUID()}`),
  ticketId: varchar("ticket_id").notNull().references(() => tickets.id).unique(),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  ratedByUserId: varchar("rated_by_user_id").notNull().references(() => users.id),
  ratedByRole: text("rated_by_role", { enum: ["client_viewer", "employee", "admin", "manager", "maintenance_manager"] }).notNull(),
  technicianId: varchar("technician_id").references(() => users.id),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
});

// Engineer Ratings (clients rate engineers)
export const engineerRatings = pgTable("engineer_ratings", {
  id: varchar("id").primaryKey().$defaultFn(() => `er_${crypto.randomUUID()}`),
  ticketId: varchar("ticket_id").notNull().references(() => tickets.id).unique(),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  ratedByUserId: varchar("rated_by_user_id").notNull().references(() => users.id),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
});

// ============================================================================
// INVENTORY MANAGEMENT
// ============================================================================

// Spare Parts Inventory
export const spareParts = pgTable("spare_parts", {
  id: varchar("id").primaryKey().$defaultFn(() => `sp_${crypto.randomUUID()}`),
  partCode: text("part_code").notNull(),
  name: text("name").notNull(),
  model: text("model"),
  serialNumber: text("serial_number"),
  category: text("category", { enum: ["laptop", "pc", "network", "printer", "cable", "accessory", "other"] }),
  unitCost: numeric("unit_cost", { precision: 10, scale: 2 }).notNull().default("0"),
  qtyAvailable: integer("qty_available").notNull().default(0),
  minStock: integer("min_stock").notNull().default(0),
  tenantId: varchar("tenant_id").references(() => tenants.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Inventory Transactions (for stock adjustments logging)
export const inventoryTransactions = pgTable("inventory_transactions", {
  id: varchar("id").primaryKey().$defaultFn(() => `it_${crypto.randomUUID()}`),
  sparePartId: varchar("spare_part_id").notNull().references(() => spareParts.id),
  type: text("type", { enum: ["IN", "OUT", "ADJUST"] }).notNull(),
  quantity: integer("quantity").notNull(),
  reason: text("reason").notNull(),
  createdByUserId: varchar("created_by_user_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ============================================================================
// ENGINEER PORTAL
// ============================================================================

// Engineer-Company Assignment (Many-to-Many)
export const engineerCompanyAssignments = pgTable("engineer_company_assignments", {
  id: varchar("id").primaryKey().$defaultFn(() => `eca_${crypto.randomUUID()}`),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  companyId: varchar("company_id").notNull().references(() => tenants.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Payroll Slips
export const payrollSlips = pgTable("payroll_slips", {
  id: varchar("id").primaryKey().$defaultFn(() => `ps_${crypto.randomUUID()}`),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  periodYearMonth: text("period_year_month").notNull(),
  baseSalary: numeric("base_salary", { precision: 10, scale: 2 }).notNull(),
  allowances: numeric("allowances", { precision: 10, scale: 2 }).notNull().default("0"),
  deductionsTotal: numeric("deductions_total", { precision: 10, scale: 2 }).notNull().default("0"),
  netSalary: numeric("net_salary", { precision: 10, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("EGP"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Payroll Deductions
export const payrollDeductions = pgTable("payroll_deductions", {
  id: varchar("id").primaryKey().$defaultFn(() => `pd_${crypto.randomUUID()}`),
  payrollSlipId: varchar("payroll_slip_id").notNull().references(() => payrollSlips.id),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  reason: text("reason").notNull(),
  referenceType: text("reference_type", { enum: ["ticket", "policy", "other"] }),
  referenceId: text("reference_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Payroll Allowances (itemized)
export const payrollAllowances = pgTable("payroll_allowances", {
  id: varchar("id").primaryKey().$defaultFn(() => `pa_${crypto.randomUUID()}`),
  payrollSlipId: varchar("payroll_slip_id").notNull().references(() => payrollSlips.id),
  name: text("name").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Employee Evaluations
export const employeeEvaluations = pgTable("employee_evaluations", {
  id: varchar("id").primaryKey().$defaultFn(() => `eval_${crypto.randomUUID()}`),
  userId: varchar("user_id").notNull().references(() => users.id),
  evaluatorId: varchar("evaluator_id").notNull().references(() => users.id),
  periodYearMonth: text("period_year_month").notNull(),
  rating: integer("rating").notNull(),
  performance: text("performance", { enum: ["excellent", "good", "average", "needs_improvement", "poor"] }).notNull(),
  strengths: text("strengths"),
  areasForImprovement: text("areas_for_improvement"),
  comments: text("comments"),
  criteriaCommitment: integer("criteria_commitment"),
  criteriaSocialIntelligence: integer("criteria_social_intelligence"),
  criteriaLearning: integer("criteria_learning"),
  criteriaInnovation: integer("criteria_innovation"),
  criteriaPerformanceQuality: integer("criteria_performance_quality"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ============================================================================
// SLA MANAGEMENT
// ============================================================================

// SLA Rules
export const slaRules = pgTable("sla_rules", {
  id: varchar("id").primaryKey().$defaultFn(() => `sla_${crypto.randomUUID()}`),
  name: text("name").notNull(),
  priority: text("priority", { enum: ["low", "medium", "high", "critical"] }).notNull(),
  responseTimeHours: integer("response_time_hours").notNull(),
  resolutionTimeHours: integer("resolution_time_hours").notNull(),
});

// ============================================================================
// NOTIFICATIONS
// ============================================================================

export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().$defaultFn(() => `notif_${crypto.randomUUID()}`),
  userId: varchar("user_id").notNull().references(() => users.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  type: text("type", { enum: ["info", "success", "warning", "error"] }).notNull().default("info"),
  isRead: boolean("is_read").notNull().default(false),
  link: text("link"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ============================================================================
// TENANT ALERTS (for Manager Dashboard)
// ============================================================================

export const tenantAlerts = pgTable("tenant_alerts", {
  id: varchar("id").primaryKey().$defaultFn(() => `alert_${crypto.randomUUID()}`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  severity: text("severity", { enum: ["critical", "warning"] }).notNull().default("warning"),
  category: text("category", { enum: ["network", "power", "hardware", "software", "security", "maintenance", "general"] }).notNull().default("general"),
  isActive: boolean("is_active").notNull().default(true),
  isAiGenerated: boolean("is_ai_generated").notNull().default(false),
  expiresAt: timestamp("expires_at"),
  createdByUserId: varchar("created_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ============================================================================
// RELATIONS
// ============================================================================

export const tenantsRelations = relations(tenants, ({ many }) => ({
  users: many(users),
  devices: many(devices),
  tickets: many(tickets),
  spareParts: many(spareParts),
  engineerRatings: many(engineerRatings),
  alerts: many(tenantAlerts),
  branches: many(branches),
}));

export const branchesRelations = relations(branches, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [branches.tenantId],
    references: [tenants.id],
  }),
  devices: many(devices),
  tickets: many(tickets),
}));

export const tenantAlertsRelations = relations(tenantAlerts, ({ one }) => ({
  tenant: one(tenants, {
    fields: [tenantAlerts.tenantId],
    references: [tenants.id],
  }),
  createdBy: one(users, {
    fields: [tenantAlerts.createdByUserId],
    references: [users.id],
  }),
}));

export const sparePartsRelations = relations(spareParts, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [spareParts.tenantId],
    references: [tenants.id],
  }),
  transactions: many(inventoryTransactions),
}));

export const inventoryTransactionsRelations = relations(inventoryTransactions, ({ one }) => ({
  sparePart: one(spareParts, {
    fields: [inventoryTransactions.sparePartId],
    references: [spareParts.id],
  }),
  createdBy: one(users, {
    fields: [inventoryTransactions.createdByUserId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [users.tenantId],
    references: [tenants.id],
  }),
  createdTickets: many(tickets, { relationName: "createdTickets" }),
  assignedTickets: many(tickets, { relationName: "assignedTickets" }),
  assignedDevices: many(devices),
  sentMessages: many(ticketMessages),
  notifications: many(notifications),
  engineerRatings: many(engineerRatings),
}));

export const devicesRelations = relations(devices, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [devices.tenantId],
    references: [tenants.id],
  }),
  branch: one(branches, {
    fields: [devices.branchId],
    references: [branches.id],
  }),
  assignedTo: one(users, {
    fields: [devices.assignedToUserId],
    references: [users.id],
  }),
  tickets: many(tickets),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [tickets.tenantId],
    references: [tenants.id],
  }),
  branch: one(branches, {
    fields: [tickets.branchId],
    references: [branches.id],
  }),
  device: one(devices, {
    fields: [tickets.deviceId],
    references: [devices.id],
  }),
  createdBy: one(users, {
    fields: [tickets.createdByUserId],
    references: [users.id],
    relationName: "createdTickets",
  }),
  assignedTo: one(users, {
    fields: [tickets.assignedToEngineerId],
    references: [users.id],
    relationName: "assignedTickets",
  }),
  messages: many(ticketMessages),
  events: many(ticketEvents),
  csatRating: one(csatRatings),
  engineerRating: one(engineerRatings),
  ticketRating: one(ticketRatings),
}));

export const ticketMessagesRelations = relations(ticketMessages, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketMessages.ticketId],
    references: [tickets.id],
  }),
  sender: one(users, {
    fields: [ticketMessages.senderId],
    references: [users.id],
  }),
}));

export const ticketEventsRelations = relations(ticketEvents, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketEvents.ticketId],
    references: [tickets.id],
  }),
  tenant: one(tenants, {
    fields: [ticketEvents.tenantId],
    references: [tenants.id],
  }),
  createdBy: one(users, {
    fields: [ticketEvents.createdByUserId],
    references: [users.id],
  }),
}));

export const ticketRatingsRelations = relations(ticketRatings, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketRatings.ticketId],
    references: [tickets.id],
  }),
  tenant: one(tenants, {
    fields: [ticketRatings.tenantId],
    references: [tenants.id],
  }),
  createdBy: one(users, {
    fields: [ticketRatings.createdByUserId],
    references: [users.id],
  }),
}));

export const csatRatingsRelations = relations(csatRatings, ({ one }) => ({
  ticket: one(tickets, {
    fields: [csatRatings.ticketId],
    references: [tickets.id],
  }),
  tenant: one(tenants, {
    fields: [csatRatings.tenantId],
    references: [tenants.id],
  }),
  ratedBy: one(users, {
    fields: [csatRatings.ratedByUserId],
    references: [users.id],
    relationName: "csatRatingGiven",
  }),
  technician: one(users, {
    fields: [csatRatings.technicianId],
    references: [users.id],
    relationName: "csatRatingReceived",
  }),
}));

export const engineerRatingsRelations = relations(engineerRatings, ({ one }) => ({
  ticket: one(tickets, {
    fields: [engineerRatings.ticketId],
    references: [tickets.id],
  }),
  engineer: one(users, {
    fields: [engineerRatings.engineerId],
    references: [users.id],
  }),
  tenant: one(tenants, {
    fields: [engineerRatings.tenantId],
    references: [tenants.id],
  }),
  ratedBy: one(users, {
    fields: [engineerRatings.ratedByUserId],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const engineerCompanyAssignmentsRelations = relations(engineerCompanyAssignments, ({ one }) => ({
  engineer: one(users, {
    fields: [engineerCompanyAssignments.engineerId],
    references: [users.id],
  }),
  company: one(tenants, {
    fields: [engineerCompanyAssignments.companyId],
    references: [tenants.id],
  }),
}));

export const payrollSlipsRelations = relations(payrollSlips, ({ one, many }) => ({
  engineer: one(users, {
    fields: [payrollSlips.engineerId],
    references: [users.id],
  }),
  deductions: many(payrollDeductions),
}));

export const payrollDeductionsRelations = relations(payrollDeductions, ({ one }) => ({
  payrollSlip: one(payrollSlips, {
    fields: [payrollDeductions.payrollSlipId],
    references: [payrollSlips.id],
  }),
}));

// ============================================================================
// INSERT/SELECT SCHEMAS
// ============================================================================

// Tenants
export const insertTenantSchema = createInsertSchema(tenants).omit({ id: true, joinedAt: true });
export const selectTenantSchema = createSelectSchema(tenants);
export type InsertTenant = z.infer<typeof insertTenantSchema>;
export type Tenant = typeof tenants.$inferSelect;

// Branches
export const insertBranchSchema = createInsertSchema(branches).omit({ id: true, createdAt: true });
export const selectBranchSchema = createSelectSchema(branches);
export type InsertBranch = z.infer<typeof insertBranchSchema>;
export type Branch = typeof branches.$inferSelect;

// Users
export const insertUserSchema = createInsertSchema(users).omit({ id: true, lastActive: true });
export const selectUserSchema = createSelectSchema(users);
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Devices
export const insertDeviceSchema = createInsertSchema(devices).omit({ id: true }).extend({
  purchaseDate: z.coerce.date(),
  warrantyExpiresAt: z.coerce.date().nullable().optional(),
});
export const selectDeviceSchema = createSelectSchema(devices);
export type InsertDevice = z.infer<typeof insertDeviceSchema>;
export type Device = typeof devices.$inferSelect;

// Tickets
export const insertTicketSchema = createInsertSchema(tickets).omit({ id: true, createdAt: true, updatedAt: true, closedAt: true, slaResponseDueAt: true, slaResolveDueAt: true, firstResponseAt: true, resolvedAt: true }).extend({
  slaBreachTime: z.coerce.date().nullable().optional(),
  closedAt: z.coerce.date().nullable().optional(),
  attachments: z.array(z.string()).nullable().optional(),
});
export const selectTicketSchema = createSelectSchema(tickets);
export type InsertTicket = z.infer<typeof insertTicketSchema>;
export type Ticket = typeof tickets.$inferSelect;

// Ticket Messages
export const insertTicketMessageSchema = createInsertSchema(ticketMessages).omit({ id: true, createdAt: true });
export const selectTicketMessageSchema = createSelectSchema(ticketMessages);
export type InsertTicketMessage = z.infer<typeof insertTicketMessageSchema>;
export type TicketMessage = typeof ticketMessages.$inferSelect;

// Ticket Events
export const insertTicketEventSchema = createInsertSchema(ticketEvents).omit({ id: true, createdAt: true });
export const selectTicketEventSchema = createSelectSchema(ticketEvents);
export type InsertTicketEvent = z.infer<typeof insertTicketEventSchema>;
export type TicketEvent = typeof ticketEvents.$inferSelect;

// Ticket Ratings
export const insertTicketRatingSchema = createInsertSchema(ticketRatings).omit({ id: true, createdAt: true });
export const selectTicketRatingSchema = createSelectSchema(ticketRatings);
export type InsertTicketRating = z.infer<typeof insertTicketRatingSchema>;
export type TicketRating = typeof ticketRatings.$inferSelect;

// CSAT Ratings
export const insertCsatRatingSchema = createInsertSchema(csatRatings).omit({ id: true, submittedAt: true });
export const selectCsatRatingSchema = createSelectSchema(csatRatings);
export type InsertCsatRating = z.infer<typeof insertCsatRatingSchema>;
export type CsatRating = typeof csatRatings.$inferSelect;

// Engineer Ratings
export const insertEngineerRatingSchema = createInsertSchema(engineerRatings).omit({ id: true, submittedAt: true });
export const selectEngineerRatingSchema = createSelectSchema(engineerRatings);
export type InsertEngineerRating = z.infer<typeof insertEngineerRatingSchema>;
export type EngineerRating = typeof engineerRatings.$inferSelect;

// Spare Parts
export const insertSparePartSchema = createInsertSchema(spareParts).omit({ id: true, createdAt: true, updatedAt: true });
export const selectSparePartSchema = createSelectSchema(spareParts);
export type InsertSparePart = z.infer<typeof insertSparePartSchema>;
export type SparePart = typeof spareParts.$inferSelect;

// Inventory Transactions
export const insertInventoryTransactionSchema = createInsertSchema(inventoryTransactions).omit({ id: true, createdAt: true });
export const selectInventoryTransactionSchema = createSelectSchema(inventoryTransactions);
export type InsertInventoryTransaction = z.infer<typeof insertInventoryTransactionSchema>;
export type InventoryTransaction = typeof inventoryTransactions.$inferSelect;

// SLA Rules
export const insertSlaRuleSchema = createInsertSchema(slaRules).omit({ id: true });
export const selectSlaRuleSchema = createSelectSchema(slaRules);
export type InsertSlaRule = z.infer<typeof insertSlaRuleSchema>;
export type SlaRule = typeof slaRules.$inferSelect;

// Notifications
export const insertNotificationSchema = createInsertSchema(notifications).omit({ id: true, createdAt: true });
export const selectNotificationSchema = createSelectSchema(notifications);
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;

// Tenant Alerts
export const insertTenantAlertSchema = createInsertSchema(tenantAlerts).omit({ id: true, createdAt: true }).extend({
  expiresAt: z.coerce.date().nullable().optional(),
});
export const selectTenantAlertSchema = createSelectSchema(tenantAlerts);
export type InsertTenantAlert = z.infer<typeof insertTenantAlertSchema>;
export type TenantAlert = typeof tenantAlerts.$inferSelect;

// Engineer Company Assignments
export const insertEngineerCompanyAssignmentSchema = createInsertSchema(engineerCompanyAssignments).omit({ id: true, createdAt: true });
export const selectEngineerCompanyAssignmentSchema = createSelectSchema(engineerCompanyAssignments);
export type InsertEngineerCompanyAssignment = z.infer<typeof insertEngineerCompanyAssignmentSchema>;
export type EngineerCompanyAssignment = typeof engineerCompanyAssignments.$inferSelect;

// Payroll Slips
export const insertPayrollSlipSchema = createInsertSchema(payrollSlips).omit({ id: true, createdAt: true });
export const selectPayrollSlipSchema = createSelectSchema(payrollSlips);
export type InsertPayrollSlip = z.infer<typeof insertPayrollSlipSchema>;
export type PayrollSlip = typeof payrollSlips.$inferSelect;

// Payroll Deductions
export const insertPayrollDeductionSchema = createInsertSchema(payrollDeductions).omit({ id: true, createdAt: true });
export const selectPayrollDeductionSchema = createSelectSchema(payrollDeductions);
export type InsertPayrollDeduction = z.infer<typeof insertPayrollDeductionSchema>;
export type PayrollDeduction = typeof payrollDeductions.$inferSelect;

// Payroll Allowances
export const insertPayrollAllowanceSchema = createInsertSchema(payrollAllowances).omit({ id: true, createdAt: true });
export const selectPayrollAllowanceSchema = createSelectSchema(payrollAllowances);
export type InsertPayrollAllowance = z.infer<typeof insertPayrollAllowanceSchema>;
export type PayrollAllowance = typeof payrollAllowances.$inferSelect;

// Employee Evaluations
export const insertEmployeeEvaluationSchema = createInsertSchema(employeeEvaluations).omit({ id: true, createdAt: true });
export const selectEmployeeEvaluationSchema = createSelectSchema(employeeEvaluations);
export type InsertEmployeeEvaluation = z.infer<typeof insertEmployeeEvaluationSchema>;
export type EmployeeEvaluation = typeof employeeEvaluations.$inferSelect;

// ============================================================================
// PUSH SUBSCRIPTIONS (for Web Push Notifications)
// ============================================================================

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: varchar("id").primaryKey().$defaultFn(() => `push_${crypto.randomUUID()}`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const pushSubscriptionsRelations = relations(pushSubscriptions, ({ one }) => ({
  user: one(users, {
    fields: [pushSubscriptions.userId],
    references: [users.id],
  }),
}));

export const insertPushSubscriptionSchema = createInsertSchema(pushSubscriptions).omit({ id: true, createdAt: true });
export const selectPushSubscriptionSchema = createSelectSchema(pushSubscriptions);
export type InsertPushSubscription = z.infer<typeof insertPushSubscriptionSchema>;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;

// ============================================================================
// ENGINEER ATTENDANCE (GPS-based Check-in/Check-out)
// ============================================================================

export const engineerAttendance = pgTable("engineer_attendance", {
  id: varchar("id").primaryKey().$defaultFn(() => `att_${crypto.randomUUID()}`),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  checkInTime: timestamp("check_in_time").notNull().defaultNow(),
  checkOutTime: timestamp("check_out_time"),
  checkInLatitude: numeric("check_in_latitude", { precision: 10, scale: 7 }),
  checkInLongitude: numeric("check_in_longitude", { precision: 10, scale: 7 }),
  checkInAddress: text("check_in_address"),
  checkOutLatitude: numeric("check_out_latitude", { precision: 10, scale: 7 }),
  checkOutLongitude: numeric("check_out_longitude", { precision: 10, scale: 7 }),
  checkOutAddress: text("check_out_address"),
  totalHours: numeric("total_hours", { precision: 5, scale: 2 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const engineerAttendanceRelations = relations(engineerAttendance, ({ one }) => ({
  engineer: one(users, {
    fields: [engineerAttendance.engineerId],
    references: [users.id],
  }),
}));

// ============================================================================
// AI CHAT (for Ticket Assistant)
// ============================================================================

export const conversations = pgTable("conversations", {
  id: varchar("id").primaryKey().$defaultFn(() => `conv_${crypto.randomUUID()}`),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().$defaultFn(() => `m_${crypto.randomUUID()}`),
  conversationId: varchar("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertConversationSchema = createInsertSchema(conversations).omit({ id: true, createdAt: true });
export const selectConversationSchema = createSelectSchema(conversations);
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Conversation = typeof conversations.$inferSelect;

export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export const selectMessageSchema = createSelectSchema(messages);
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// Engineer Attendance
export const insertEngineerAttendanceSchema = createInsertSchema(engineerAttendance).omit({ id: true, createdAt: true });
export const selectEngineerAttendanceSchema = createSelectSchema(engineerAttendance);
export type InsertEngineerAttendance = z.infer<typeof insertEngineerAttendanceSchema>;
export type EngineerAttendance = typeof engineerAttendance.$inferSelect;

// ============================================================================
// DEVICES INVENTORY (Company Stock)
// ============================================================================

export const devicesInventory = pgTable("devices_inventory", {
  id: varchar("id").primaryKey().$defaultFn(() => `dinv_${crypto.randomUUID()}`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  name: text("name").notNull(),
  category: text("category", { enum: ["Laptop", "Desktop", "Router", "Switch", "Printer", "Other"] }).notNull(),
  brand: text("brand"),
  model: text("model"),
  serialNumber: text("serial_number"),
  assetTag: text("asset_tag"),
  status: text("status", { enum: ["IN_STOCK", "ASSIGNED", "IN_REPAIR", "RETIRED"] }).notNull().default("IN_STOCK"),
  assignedToUserId: varchar("assigned_to_user_id").references(() => users.id),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const devicesInventoryRelations = relations(devicesInventory, ({ one }) => ({
  tenant: one(tenants, {
    fields: [devicesInventory.tenantId],
    references: [tenants.id],
  }),
  assignedTo: one(users, {
    fields: [devicesInventory.assignedToUserId],
    references: [users.id],
  }),
}));

export const insertDevicesInventorySchema = createInsertSchema(devicesInventory).omit({ id: true, createdAt: true });
export const selectDevicesInventorySchema = createSelectSchema(devicesInventory);
export type InsertDevicesInventory = z.infer<typeof insertDevicesInventorySchema>;
export type DevicesInventoryItem = typeof devicesInventory.$inferSelect;

// ============================================================================
// DIRECT MESSAGES (Team Chat Inbox)
// ============================================================================

export const directConversations = pgTable("direct_conversations", {
  id: varchar("id").primaryKey().$defaultFn(() => `dc_${crypto.randomUUID()}`),
  participantAId: varchar("participant_a_id").notNull().references(() => users.id),
  participantBId: varchar("participant_b_id").notNull().references(() => users.id),
  lastMessageAt: timestamp("last_message_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const directMessages = pgTable("direct_messages", {
  id: varchar("id").primaryKey().$defaultFn(() => `dm_${crypto.randomUUID()}`),
  conversationId: varchar("conversation_id").notNull().references(() => directConversations.id, { onDelete: "cascade" }),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  text: text("text").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const directConversationsRelations = relations(directConversations, ({ one, many }) => ({
  participantA: one(users, {
    fields: [directConversations.participantAId],
    references: [users.id],
    relationName: "conversationsAsA",
  }),
  participantB: one(users, {
    fields: [directConversations.participantBId],
    references: [users.id],
    relationName: "conversationsAsB",
  }),
  messages: many(directMessages),
}));

export const directMessagesRelations = relations(directMessages, ({ one }) => ({
  conversation: one(directConversations, {
    fields: [directMessages.conversationId],
    references: [directConversations.id],
  }),
  sender: one(users, {
    fields: [directMessages.senderId],
    references: [users.id],
  }),
}));

export const insertDirectConversationSchema = createInsertSchema(directConversations).omit({ id: true, createdAt: true, lastMessageAt: true });
export const selectDirectConversationSchema = createSelectSchema(directConversations);
export type InsertDirectConversation = z.infer<typeof insertDirectConversationSchema>;
export type DirectConversation = typeof directConversations.$inferSelect;

export const insertDirectMessageSchema = createInsertSchema(directMessages).omit({ id: true, createdAt: true });
export const selectDirectMessageSchema = createSelectSchema(directMessages);
export type InsertDirectMessage = z.infer<typeof insertDirectMessageSchema>;
export type DirectMessage = typeof directMessages.$inferSelect;

// ============================================================================
// COMPANY REPORTS
// ============================================================================

export const companyReports = pgTable("company_reports", {
  id: varchar("id").primaryKey().$defaultFn(() => `cr_${crypto.randomUUID()}`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  ticketId: varchar("ticket_id").references(() => tickets.id),
  title: text("title").notNull(),
  category: text("category", { enum: ["network", "hardware", "software", "security", "other"] }).notNull().default("other"),
  severity: text("severity", { enum: ["low", "medium", "high", "critical"] }).notNull().default("medium"),
  problemDescription: text("problem_description").notNull(),
  rootCause: text("root_cause").notNull(),
  solution: text("solution").notNull(),
  recommendations: text("recommendations").notNull(),
  status: text("status", { enum: ["draft", "published"] }).notNull().default("draft"),
  attachments: text("attachments").array(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const companyReportsRelations = relations(companyReports, ({ one }) => ({
  tenant: one(tenants, {
    fields: [companyReports.tenantId],
    references: [tenants.id],
  }),
  engineer: one(users, {
    fields: [companyReports.engineerId],
    references: [users.id],
  }),
  ticket: one(tickets, {
    fields: [companyReports.ticketId],
    references: [tickets.id],
  }),
}));

export const insertCompanyReportSchema = createInsertSchema(companyReports).omit({ id: true, createdAt: true, updatedAt: true }).extend({
  attachments: z.array(z.string()).nullable().optional(),
  ticketId: z.string().nullable().optional(),
});
export const selectCompanyReportSchema = createSelectSchema(companyReports);
export type InsertCompanyReport = z.infer<typeof insertCompanyReportSchema>;
export type CompanyReport = typeof companyReports.$inferSelect;

// ============================================================================
// PROJECTS
// ============================================================================

export type Milestone = {
  id: string;
  title: string;
  completed: boolean;
};

const milestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  completed: z.boolean(),
});

export const projects = pgTable("projects", {
  id: varchar("id").primaryKey().$defaultFn(() => `proj_${crypto.randomUUID()}`),
  name: text("name").notNull(),
  clientId: varchar("client_id").references(() => tenants.id),
  status: text("status", { enum: ["active", "completed", "on_hold"] }).notNull().default("active"),
  progress: integer("progress").notNull().default(0),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  description: text("description").notNull().default(""),
  engineerIds: text("engineer_ids").array().notNull().default([]),
  milestones: jsonb("milestones").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const projectsRelations = relations(projects, ({ one }) => ({
  client: one(tenants, {
    fields: [projects.clientId],
    references: [tenants.id],
  }),
}));

export const insertProjectSchema = createInsertSchema(projects).omit({ id: true, createdAt: true }).extend({
  engineerIds: z.array(z.string()).optional().default([]),
  milestones: z.array(milestoneSchema).optional().default([]),
});
export const selectProjectSchema = createSelectSchema(projects);
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projects.$inferSelect;

// ============================================================================
// NETWORK PING TARGETS (Engineer Network Connectivity Tester)
// ============================================================================

export const networkPingTargets = pgTable("network_ping_targets", {
  id: varchar("id").primaryKey().$defaultFn(() => `npt_${crypto.randomUUID()}`),
  engineerId: varchar("engineer_id").notNull().references(() => users.id),
  label: text("label").notNull(),
  ipAddress: text("ip_address").notNull(),
  deviceType: text("device_type", { enum: ["server", "printer", "modem", "switch", "other"] }).notNull().default("other"),
  lastStatus: text("last_status", { enum: ["online", "offline", "timeout", "unknown"] }).notNull().default("unknown"),
  lastResponseMs: integer("last_response_ms"),
  lastCheckedAt: timestamp("last_checked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const networkPingTargetsRelations = relations(networkPingTargets, ({ one }) => ({
  engineer: one(users, {
    fields: [networkPingTargets.engineerId],
    references: [users.id],
  }),
}));

export const insertNetworkPingTargetSchema = createInsertSchema(networkPingTargets).omit({ id: true, createdAt: true, lastCheckedAt: true });
export const selectNetworkPingTargetSchema = createSelectSchema(networkPingTargets);
export type InsertNetworkPingTarget = z.infer<typeof insertNetworkPingTargetSchema>;
export type NetworkPingTarget = typeof networkPingTargets.$inferSelect;

// ============================================================================
// REPLIT AUTH (for social login with Google, GitHub, etc.)
// ============================================================================
export * from "./models/auth";
