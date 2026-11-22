import {
  tenants, users, devices, tickets, ticketMessages, csatRatings, engineerRatings,
  spareParts, slaRules, notifications, engineerCompanyAssignments, payrollSlips, payrollDeductions,
  payrollAllowances, employeeEvaluations,
  tenantAlerts, branches, inventoryTransactions, engineerAttendance, pushSubscriptions,
  ticketEvents, ticketRatings, devicesInventory,
  directConversations, directMessages,
  companyReports,
  networkPingTargets,
  projects,
  type Tenant, type InsertTenant,
  type Branch, type InsertBranch,
  type User, type InsertUser,
  type Device, type InsertDevice,
  type Ticket, type InsertTicket,
  type TicketMessage, type InsertTicketMessage,
  type CsatRating, type InsertCsatRating,
  type EngineerRating, type InsertEngineerRating,
  type SparePart, type InsertSparePart,
  type SlaRule, type InsertSlaRule,
  type Notification, type InsertNotification,
  type EngineerCompanyAssignment, type InsertEngineerCompanyAssignment,
  type PayrollSlip, type InsertPayrollSlip,
  type PayrollDeduction, type InsertPayrollDeduction,
  type PayrollAllowance, type InsertPayrollAllowance,
  type EmployeeEvaluation, type InsertEmployeeEvaluation,
  type TenantAlert, type InsertTenantAlert,
  type InventoryTransaction, type InsertInventoryTransaction,
  type EngineerAttendance, type InsertEngineerAttendance,
  type PushSubscription, type InsertPushSubscription,
  type TicketEvent, type InsertTicketEvent,
  type TicketRating, type InsertTicketRating,
  type DevicesInventoryItem, type InsertDevicesInventory,
  type DirectConversation, type InsertDirectConversation,
  type DirectMessage, type InsertDirectMessage,
  type CompanyReport, type InsertCompanyReport,
  type NetworkPingTarget, type InsertNetworkPingTarget,
  type Project as ProjectModel, type InsertProject,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, sql, inArray, gte, or, lte, between } from "drizzle-orm";

export interface IStorage {
  // ============================================================================
  // TENANTS
  // ============================================================================
  getTenants(): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | undefined>;
  createTenant(tenant: InsertTenant): Promise<Tenant>;
  createTenantWithBranches(tenant: InsertTenant, branchesData: Omit<InsertBranch, 'tenantId'>[]): Promise<{ tenant: Tenant; branches: Branch[] }>;
  updateTenant(id: string, tenant: Partial<InsertTenant>): Promise<Tenant | undefined>;
  deleteTenant(id: string): Promise<boolean>;

  // ============================================================================
  // BRANCHES
  // ============================================================================
  getBranches(tenantId: string): Promise<Branch[]>;
  getBranch(id: string, tenantId?: string): Promise<Branch | undefined>;
  createBranch(branch: InsertBranch): Promise<Branch>;
  updateBranch(id: string, branch: Partial<InsertBranch>, tenantId?: string): Promise<Branch | undefined>;
  deleteBranch(id: string, tenantId?: string): Promise<boolean>;

  // ============================================================================
  // USERS
  // ============================================================================
  getUsers(tenantId?: string): Promise<User[]>;
  getUser(id: string, tenantId?: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getEngineers(): Promise<User[]>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, user: Partial<InsertUser>, tenantId?: string): Promise<User | undefined>;
  deleteUser(id: string, tenantId?: string): Promise<boolean>;

  // ============================================================================
  // DEVICES (ASSETS)
  // ============================================================================
  getDevices(tenantId?: string): Promise<Device[]>;
  getDevice(id: string, tenantId?: string): Promise<Device | undefined>;
  getDevicesByAssignedUser(userId: string): Promise<Device[]>;
  createDevice(device: InsertDevice): Promise<Device>;
  updateDevice(id: string, device: Partial<InsertDevice>, tenantId?: string): Promise<Device | undefined>;
  deleteDevice(id: string, tenantId?: string): Promise<boolean>;
  assignDeviceToUser(deviceId: string, userId: string | null, tenantId?: string): Promise<Device | undefined>;

  // ============================================================================
  // TICKETS
  // ============================================================================
  getTickets(tenantId?: string): Promise<Ticket[]>;
  getTicket(id: string, tenantId?: string): Promise<Ticket | undefined>;
  createTicket(ticket: InsertTicket): Promise<Ticket>;
  updateTicket(id: string, ticket: Partial<InsertTicket>, tenantId?: string): Promise<Ticket | undefined>;
  deleteTicket(id: string, tenantId?: string): Promise<boolean>;

  // ============================================================================
  // TICKET MESSAGES
  // ============================================================================
  getTicketMessages(ticketId: string): Promise<TicketMessage[]>;
  createTicketMessage(message: InsertTicketMessage): Promise<TicketMessage>;

  // ============================================================================
  // TICKET EVENTS (TIMELINE)
  // ============================================================================
  getTicketEvents(ticketId: string, tenantId?: string): Promise<TicketEvent[]>;
  createTicketEvent(event: InsertTicketEvent): Promise<TicketEvent>;

  // ============================================================================
  // TICKET RATINGS
  // ============================================================================
  getTicketRating(ticketId: string, tenantId?: string): Promise<TicketRating | undefined>;
  createTicketRating(rating: InsertTicketRating): Promise<TicketRating>;

  // ============================================================================
  // CSAT RATINGS
  // ============================================================================
  getCsatRating(ticketId: string): Promise<CsatRating | undefined>;
  getAllCsatRatings(tenantId?: string): Promise<CsatRating[]>;
  createCsatRating(rating: InsertCsatRating): Promise<CsatRating>;
  getCsatStats(tenantId?: string): Promise<{
    averageRating: number;
    totalRatings: number;
    distribution: { rating: number; count: number }[];
  }>;
  getTechnicianRatingStats(tenantId?: string): Promise<{ engineerId: string; avgRating: number; totalRatings: number }[]>;

  // ============================================================================
  // ENGINEER RATINGS
  // ============================================================================
  getEngineerRating(ticketId: string): Promise<EngineerRating | undefined>;
  createEngineerRating(rating: InsertEngineerRating): Promise<EngineerRating>;
  getEngineerStats(engineerId: string): Promise<{
    averageRating: number;
    totalRatings: number;
  }>;

  // ============================================================================
  // SPARE PARTS
  // ============================================================================
  getSpareParts(tenantId?: string): Promise<SparePart[]>;
  getSparePart(id: string, tenantId?: string): Promise<SparePart | undefined>;
  getSparePartByCode(partCode: string): Promise<SparePart | undefined>;
  createSparePart(sparePart: InsertSparePart): Promise<SparePart>;
  updateSparePart(id: string, sparePart: Partial<InsertSparePart>, tenantId?: string): Promise<SparePart | undefined>;
  deleteSparePart(id: string, tenantId?: string): Promise<boolean>;
  
  // ============================================================================
  // INVENTORY TRANSACTIONS
  // ============================================================================
  getInventoryTransactions(sparePartId: string): Promise<InventoryTransaction[]>;
  createInventoryTransaction(transaction: InsertInventoryTransaction): Promise<InventoryTransaction>;
  adjustStock(sparePartId: string, type: 'IN' | 'OUT' | 'ADJUST', quantity: number, reason: string, userId: string): Promise<SparePart | undefined>;

  // ============================================================================
  // SLA RULES
  // ============================================================================
  getSlaRules(): Promise<SlaRule[]>;
  getSlaRule(id: string): Promise<SlaRule | undefined>;
  createSlaRule(slaRule: InsertSlaRule): Promise<SlaRule>;
  updateSlaRule(id: string, slaRule: Partial<InsertSlaRule>): Promise<SlaRule | undefined>;
  deleteSlaRule(id: string): Promise<boolean>;

  // ============================================================================
  // NOTIFICATIONS
  // ============================================================================
  getNotifications(userId: string): Promise<Notification[]>;
  getNotificationById(id: string): Promise<Notification | undefined>;
  createNotification(notification: InsertNotification): Promise<Notification>;
  markNotificationAsRead(id: string): Promise<Notification | undefined>;
  markAllNotificationsAsRead(userId: string): Promise<boolean>;

  // ============================================================================
  // DASHBOARD STATS
  // ============================================================================
  getDashboardStats(tenantId?: string, branchId?: string): Promise<{
    totalDevices: number;
    activeTickets: number;
    resolvedToday: number;
    avgResponseTime: number;
    ticketsByStatus: { status: string; count: number }[];
    ticketsByPriority: { priority: string; count: number }[];
  }>;

  getCompanySummary(tenantId: string): Promise<{
    users: {
      total: number;
      active: number;
      byRole: { role: string; count: number }[];
    };
    tickets: {
      total: number;
      open: number;
      inProgress: number;
      resolved: number;
      closed: number;
    };
    inventory: {
      totalDevices: number;
      byType: { type: string; count: number }[];
      byStatus: { status: string; count: number }[];
    };
  }>;

  // ============================================================================
  // ENGINEER COMPANY ASSIGNMENTS
  // ============================================================================
  getEngineerCompanyAssignments(engineerId?: string): Promise<EngineerCompanyAssignment[]>;
  getEngineerCompanyAssignment(id: string): Promise<EngineerCompanyAssignment | undefined>;
  createEngineerCompanyAssignment(assignment: InsertEngineerCompanyAssignment): Promise<EngineerCompanyAssignment>;
  updateEngineerCompanyAssignment(id: string, assignment: Partial<InsertEngineerCompanyAssignment>): Promise<EngineerCompanyAssignment | undefined>;
  deleteEngineerCompanyAssignment(id: string): Promise<boolean>;

  // ============================================================================
  // PAYROLL
  // ============================================================================
  getPayrollSlips(engineerId?: string): Promise<PayrollSlip[]>;
  getPayrollSlip(id: string): Promise<PayrollSlip | undefined>;
  createPayrollSlip(slip: InsertPayrollSlip): Promise<PayrollSlip>;
  updatePayrollSlip(id: string, slip: Partial<InsertPayrollSlip>): Promise<PayrollSlip | undefined>;
  deletePayrollSlip(id: string): Promise<boolean>;
  getPayrollDeductions(payrollSlipId: string): Promise<PayrollDeduction[]>;
  createPayrollDeduction(deduction: InsertPayrollDeduction): Promise<PayrollDeduction>;
  updatePayrollDeduction(id: string, deduction: Partial<InsertPayrollDeduction>): Promise<PayrollDeduction | undefined>;
  deletePayrollDeduction(id: string): Promise<boolean>;
  getPayrollAllowances(payrollSlipId: string): Promise<PayrollAllowance[]>;
  createPayrollAllowance(allowance: InsertPayrollAllowance): Promise<PayrollAllowance>;
  updatePayrollAllowance(id: string, allowance: Partial<InsertPayrollAllowance>): Promise<PayrollAllowance | undefined>;
  deletePayrollAllowance(id: string): Promise<boolean>;

  // EMPLOYEE EVALUATIONS
  getEmployeeEvaluations(userId: string): Promise<EmployeeEvaluation[]>;
  getEmployeeEvaluation(id: string): Promise<EmployeeEvaluation | undefined>;
  createEmployeeEvaluation(evaluation: InsertEmployeeEvaluation): Promise<EmployeeEvaluation>;
  updateEmployeeEvaluation(id: string, evaluation: Partial<InsertEmployeeEvaluation>): Promise<EmployeeEvaluation | undefined>;
  deleteEmployeeEvaluation(id: string): Promise<boolean>;

  // CLIENT PERFORMANCE
  getClientPerformanceByEngineerMonth(engineerId: string, periodYearMonth: string): Promise<{
    tenantId: string;
    tenantName: string;
    ticketCount: number;
    avgCsat: number | null;
    csatCount: number;
    billingContribution: string;
  }[]>;
  getClientPerformanceByEngineerYear(engineerId: string, year: number): Promise<{
    tenantId: string;
    tenantName: string;
    ticketCount: number;
    avgCsat: number | null;
    csatCount: number;
    billingContribution: string;
  }[]>;

  // ============================================================================
  // ENGINEER PORTAL
  // ============================================================================
  getEngineerTickets(engineerId: string): Promise<(Ticket & { tenantName: string | null })[]>;
  getEngineerCompanies(engineerId: string): Promise<{ company: Tenant; assignedTicketCount: number }[]>;
  getEngineerRatingsStats(engineerId: string, days?: number): Promise<{
    averageRating: number;
    totalRatings: number;
    ratingDistribution: { [key: number]: number };
    recentFeedback: { id: string; comment: string | null; rating: number; ticketId: string; createdAt: Date; customerName?: string }[];
  }>;

  // ============================================================================
  // EMPLOYEE PORTAL
  // ============================================================================
  getDevicesByUser(userId: string): Promise<Device[]>;
  getTicketsByUser(userId: string): Promise<Ticket[]>;

  // ============================================================================
  // TENANT ALERTS
  // ============================================================================
  getTenantAlerts(tenantId: string): Promise<TenantAlert[]>;
  getTenantAlert(id: string, tenantId?: string): Promise<TenantAlert | undefined>;
  createTenantAlert(alert: InsertTenantAlert): Promise<TenantAlert>;
  updateTenantAlert(id: string, alert: Partial<InsertTenantAlert>, tenantId?: string): Promise<TenantAlert | undefined>;
  deleteTenantAlert(id: string, tenantId?: string): Promise<boolean>;
  getActiveAlertsForTenant(tenantId: string): Promise<TenantAlert[]>;

  // ============================================================================
  // ENGINEER ATTENDANCE
  // ============================================================================
  getEngineerAttendance(engineerId: string, limit?: number): Promise<EngineerAttendance[]>;
  getEngineerActiveAttendance(engineerId: string): Promise<EngineerAttendance | undefined>;
  createEngineerAttendance(attendance: InsertEngineerAttendance): Promise<EngineerAttendance>;
  updateEngineerAttendance(id: string, attendance: Partial<InsertEngineerAttendance>): Promise<EngineerAttendance | undefined>;

  // ============================================================================
  // MAINTENANCE DASHBOARD
  // ============================================================================
  getAllAttendanceByDate(date: string): Promise<EngineerAttendance[]>;
  getAllEngineers(): Promise<User[]>;

  // ============================================================================
  // PUSH SUBSCRIPTIONS
  // ============================================================================
  getPushSubscriptions(userId: string): Promise<PushSubscription[]>;
  getPushSubscriptionByEndpoint(endpoint: string): Promise<PushSubscription | undefined>;
  createPushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription>;
  deletePushSubscription(endpoint: string): Promise<boolean>;
  deletePushSubscriptionsByUser(userId: string): Promise<boolean>;

  // ============================================================================
  // DEVICES INVENTORY
  // ============================================================================
  getDevicesInventory(tenantId: string): Promise<DevicesInventoryItem[]>;
  getDevicesInventoryItem(id: string, tenantId: string): Promise<DevicesInventoryItem | undefined>;
  createDevicesInventoryItem(item: InsertDevicesInventory): Promise<DevicesInventoryItem>;
  updateDevicesInventoryItem(id: string, item: Partial<InsertDevicesInventory>, tenantId: string): Promise<DevicesInventoryItem | undefined>;
  deleteDevicesInventoryItem(id: string, tenantId: string): Promise<boolean>;

  // ============================================================================
  // DIRECT MESSAGES (Chat Inbox)
  // ============================================================================
  getDirectConversations(userId: string): Promise<(DirectConversation & { otherUser: { id: string; name: string; email: string; role: string | null }; lastMessage: DirectMessage | null; unreadCount: number })[]>;
  getOrCreateDirectConversation(userAId: string, userBId: string): Promise<DirectConversation>;
  isDirectConversationParticipant(conversationId: string, userId: string): Promise<boolean>;
  getDirectMessages(conversationId: string, userId: string): Promise<DirectMessage[]>;
  createDirectMessage(message: InsertDirectMessage): Promise<DirectMessage>;
  markDirectMessagesRead(conversationId: string, userId: string): Promise<boolean>;
  getUnreadDirectMessageCount(userId: string): Promise<number>;

  // ============================================================================
  // COMPANY REPORTS
  // ============================================================================
  getCompanyReports(filters?: {
    tenantId?: string;
    engineerId?: string;
    category?: string;
    severity?: string;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<CompanyReport[]>;
  getCompanyReport(id: string): Promise<CompanyReport | undefined>;
  createCompanyReport(report: InsertCompanyReport): Promise<CompanyReport>;
  updateCompanyReport(id: string, report: Partial<InsertCompanyReport>, engineerId?: string): Promise<CompanyReport | undefined>;
  deleteCompanyReport(id: string, engineerId?: string): Promise<boolean>;
  getReportStats(tenantId?: string): Promise<{
    totalReports: number;
    byCompany: { tenantId: string; tenantName: string; count: number }[];
    byCategory: { category: string; count: number }[];
    bySeverity: { severity: string; count: number }[];
    monthlyTrend: { month: string; count: number }[];
  }>;

  // ============================================================================
  // NETWORK PING TARGETS
  // ============================================================================
  getNetworkPingTargets(engineerId: string): Promise<NetworkPingTarget[]>;
  getNetworkPingTarget(id: string, engineerId: string): Promise<NetworkPingTarget | undefined>;
  createNetworkPingTarget(target: InsertNetworkPingTarget): Promise<NetworkPingTarget>;
  updateNetworkPingTarget(id: string, target: Partial<NetworkPingTarget>, engineerId: string): Promise<NetworkPingTarget | undefined>;
  deleteNetworkPingTarget(id: string, engineerId: string): Promise<boolean>;

  // ============================================================================
  // PROJECTS
  // ============================================================================
  getProjects(): Promise<ProjectModel[]>;
  getProject(id: string): Promise<ProjectModel | undefined>;
  createProject(project: InsertProject): Promise<ProjectModel>;
  updateProject(id: string, project: Partial<InsertProject>): Promise<ProjectModel | undefined>;
  deleteProject(id: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  // ============================================================================
  // TENANTS
  // ============================================================================
  async getTenants(): Promise<Tenant[]> {
    return await db.select().from(tenants).orderBy(desc(tenants.joinedAt));
  }

  async getTenant(id: string): Promise<Tenant | undefined> {
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id));
    return tenant || undefined;
  }

  async createTenant(tenant: InsertTenant): Promise<Tenant> {
    const [newTenant] = await db.insert(tenants).values(tenant).returning();
    return newTenant;
  }

  async createTenantWithBranches(tenant: InsertTenant, branchesData: Omit<InsertBranch, 'tenantId'>[]): Promise<{ tenant: Tenant; branches: Branch[] }> {
    return await db.transaction(async (tx) => {
      const [newTenant] = await tx.insert(tenants).values(tenant).returning();
      
      const createdBranches: Branch[] = [];
      for (const branchData of branchesData) {
        const [newBranch] = await tx.insert(branches).values({
          ...branchData,
          tenantId: newTenant.id,
        }).returning();
        createdBranches.push(newBranch);
      }
      
      return { tenant: newTenant, branches: createdBranches };
    });
  }

  async updateTenant(id: string, tenant: Partial<InsertTenant>): Promise<Tenant | undefined> {
    const [updated] = await db.update(tenants).set(tenant).where(eq(tenants.id, id)).returning();
    return updated || undefined;
  }

  async deleteTenant(id: string): Promise<boolean> {
    return await db.transaction(async (tx) => {
      // Delete all related data in order (respecting foreign key constraints)
      
      // Delete ticket messages (references tickets)
      await tx.delete(ticketMessages).where(
        sql`${ticketMessages.ticketId} IN (SELECT id FROM tickets WHERE tenant_id = ${id})`
      );
      
      // Delete CSAT ratings (references tickets)
      await tx.delete(csatRatings).where(
        sql`${csatRatings.ticketId} IN (SELECT id FROM tickets WHERE tenant_id = ${id})`
      );
      
      // Delete tickets
      await tx.delete(tickets).where(eq(tickets.tenantId, id));
      
      // Delete devices
      await tx.delete(devices).where(eq(devices.tenantId, id));
      
      // Delete inventory transactions (linked via spare parts, must delete before spare parts)
      await tx.execute(
        sql`DELETE FROM inventory_transactions WHERE spare_part_id IN (SELECT id FROM spare_parts WHERE tenant_id = ${id})`
      );
      
      // Delete spare parts
      await tx.delete(spareParts).where(eq(spareParts.tenantId, id));
      
      // Delete tenant alerts
      await tx.delete(tenantAlerts).where(eq(tenantAlerts.tenantId, id));
      
      // Delete users belonging to this tenant
      await tx.delete(users).where(eq(users.tenantId, id));
      
      // Delete branches
      await tx.delete(branches).where(eq(branches.tenantId, id));
      
      // Finally delete the tenant
      const result = await tx.delete(tenants).where(eq(tenants.id, id));
      return result.rowCount !== null && result.rowCount > 0;
    });
  }

  // ============================================================================
  // BRANCHES
  // ============================================================================
  async getBranches(tenantId: string): Promise<Branch[]> {
    return await db.select().from(branches).where(eq(branches.tenantId, tenantId)).orderBy(desc(branches.createdAt));
  }

  async getBranch(id: string, tenantId?: string): Promise<Branch | undefined> {
    const conditions = [eq(branches.id, id)];
    if (tenantId) conditions.push(eq(branches.tenantId, tenantId));
    const [branch] = await db.select().from(branches).where(and(...conditions));
    return branch || undefined;
  }

  async createBranch(branch: InsertBranch): Promise<Branch> {
    const [newBranch] = await db.insert(branches).values(branch).returning();
    return newBranch;
  }

  async updateBranch(id: string, branch: Partial<InsertBranch>, tenantId?: string): Promise<Branch | undefined> {
    const conditions = [eq(branches.id, id)];
    if (tenantId) conditions.push(eq(branches.tenantId, tenantId));
    const [updated] = await db.update(branches).set(branch).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteBranch(id: string, tenantId?: string): Promise<boolean> {
    const conditions = [eq(branches.id, id)];
    if (tenantId) conditions.push(eq(branches.tenantId, tenantId));
    const result = await db.delete(branches).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // USERS
  // ============================================================================
  async getUsers(tenantId?: string): Promise<User[]> {
    if (tenantId) {
      return await db.select().from(users).where(eq(users.tenantId, tenantId));
    }
    return await db.select().from(users);
  }

  async getUser(id: string, tenantId?: string): Promise<User | undefined> {
    const conditions = [eq(users.id, id)];
    if (tenantId) conditions.push(eq(users.tenantId, tenantId));
    const [user] = await db.select().from(users).where(and(...conditions));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async getEngineers(): Promise<User[]> {
    return await db.select().from(users).where(
      or(eq(users.isEngineer, true), eq(users.role, 'engineer'))
    );
  }

  async createUser(user: InsertUser): Promise<User> {
    const [newUser] = await db.insert(users).values(user).returning();
    return newUser;
  }

  async updateUser(id: string, user: Partial<InsertUser>, tenantId?: string): Promise<User | undefined> {
    const conditions = [eq(users.id, id)];
    if (tenantId) conditions.push(eq(users.tenantId, tenantId));
    const [updated] = await db.update(users).set(user).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteUser(id: string, tenantId?: string): Promise<boolean> {
    if (tenantId) {
      const user = await this.getUser(id, tenantId);
      if (!user) return false;
    }

    const userTickets = await db.select().from(tickets).where(eq(tickets.createdByUserId, id));
    if (userTickets.length > 0) {
      throw new Error("Cannot delete user who has created tickets. Please reassign or delete those tickets first.");
    }
    
    await db.delete(engineerCompanyAssignments).where(eq(engineerCompanyAssignments.engineerId, id));
    await db.update(devices).set({ assignedToUserId: null }).where(eq(devices.assignedToUserId, id));
    await db.execute(sql`UPDATE tickets SET assigned_to_engineer_id = NULL WHERE assigned_to_engineer_id = ${id}`);
    await db.delete(notifications).where(eq(notifications.userId, id));
    await db.delete(engineerRatings).where(eq(engineerRatings.engineerId, id));
    await db.delete(engineerRatings).where(eq(engineerRatings.ratedByUserId, id));
    await db.delete(ticketMessages).where(eq(ticketMessages.senderId, id));
    
    const conditions = [eq(users.id, id)];
    if (tenantId) conditions.push(eq(users.tenantId, tenantId));
    const result = await db.delete(users).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // DEVICES (ASSETS)
  // ============================================================================
  async getDevices(tenantId?: string): Promise<Device[]> {
    if (tenantId) {
      return await db.select().from(devices).where(eq(devices.tenantId, tenantId)).orderBy(desc(devices.purchaseDate));
    }
    return await db.select().from(devices).orderBy(desc(devices.purchaseDate));
  }

  async getDevice(id: string, tenantId?: string): Promise<Device | undefined> {
    const conditions = [eq(devices.id, id)];
    if (tenantId) conditions.push(eq(devices.tenantId, tenantId));
    const [device] = await db.select().from(devices).where(and(...conditions));
    return device || undefined;
  }

  async getDevicesByAssignedUser(userId: string): Promise<Device[]> {
    return await db.select().from(devices).where(eq(devices.assignedToUserId, userId));
  }

  async createDevice(device: InsertDevice): Promise<Device> {
    const [newDevice] = await db.insert(devices).values(device).returning();
    return newDevice;
  }

  async updateDevice(id: string, device: Partial<InsertDevice>, tenantId?: string): Promise<Device | undefined> {
    const conditions = [eq(devices.id, id)];
    if (tenantId) conditions.push(eq(devices.tenantId, tenantId));
    const [updated] = await db.update(devices).set(device).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteDevice(id: string, tenantId?: string): Promise<boolean> {
    const conditions = [eq(devices.id, id)];
    if (tenantId) conditions.push(eq(devices.tenantId, tenantId));
    const result = await db.delete(devices).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async assignDeviceToUser(deviceId: string, userId: string | null, tenantId?: string): Promise<Device | undefined> {
    const conditions = [eq(devices.id, deviceId)];
    if (tenantId) conditions.push(eq(devices.tenantId, tenantId));
    const [updated] = await db.update(devices).set({ assignedToUserId: userId }).where(and(...conditions)).returning();
    return updated || undefined;
  }

  // ============================================================================
  // TICKETS
  // ============================================================================
  async getTickets(tenantId?: string): Promise<Ticket[]> {
    if (tenantId) {
      return await db.select().from(tickets).where(eq(tickets.tenantId, tenantId)).orderBy(desc(tickets.createdAt));
    }
    return await db.select().from(tickets).orderBy(desc(tickets.createdAt));
  }

  async getTicket(id: string, tenantId?: string): Promise<Ticket | undefined> {
    const conditions = [eq(tickets.id, id)];
    if (tenantId) conditions.push(eq(tickets.tenantId, tenantId));
    const [ticket] = await db.select().from(tickets).where(and(...conditions));
    return ticket || undefined;
  }

  async createTicket(ticket: InsertTicket): Promise<Ticket> {
    const [newTicket] = await db.insert(tickets).values(ticket).returning();
    return newTicket;
  }

  async updateTicket(id: string, ticket: Partial<InsertTicket>, tenantId?: string): Promise<Ticket | undefined> {
    const conditions = [eq(tickets.id, id)];
    if (tenantId) conditions.push(eq(tickets.tenantId, tenantId));
    const [updated] = await db.update(tickets).set({ ...ticket, updatedAt: new Date() }).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteTicket(id: string, tenantId?: string): Promise<boolean> {
    const conditions = [eq(tickets.id, id)];
    if (tenantId) conditions.push(eq(tickets.tenantId, tenantId));
    const result = await db.delete(tickets).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // TICKET MESSAGES
  // ============================================================================
  async getTicketMessages(ticketId: string): Promise<TicketMessage[]> {
    return await db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, ticketId)).orderBy(ticketMessages.createdAt);
  }

  async createTicketMessage(message: InsertTicketMessage): Promise<TicketMessage> {
    const [newMessage] = await db.insert(ticketMessages).values(message).returning();
    return newMessage;
  }

  // ============================================================================
  // TICKET EVENTS (TIMELINE)
  // ============================================================================
  async getTicketEvents(ticketId: string, tenantId?: string): Promise<TicketEvent[]> {
    const conditions = [eq(ticketEvents.ticketId, ticketId)];
    if (tenantId) {
      conditions.push(eq(ticketEvents.tenantId, tenantId));
    }
    return await db.select().from(ticketEvents).where(and(...conditions)).orderBy(desc(ticketEvents.createdAt));
  }

  async createTicketEvent(event: InsertTicketEvent): Promise<TicketEvent> {
    const [newEvent] = await db.insert(ticketEvents).values(event).returning();
    return newEvent;
  }

  // ============================================================================
  // TICKET RATINGS
  // ============================================================================
  async getTicketRating(ticketId: string, tenantId?: string): Promise<TicketRating | undefined> {
    const conditions = [eq(ticketRatings.ticketId, ticketId)];
    if (tenantId) {
      conditions.push(eq(ticketRatings.tenantId, tenantId));
    }
    const [rating] = await db.select().from(ticketRatings).where(and(...conditions));
    return rating || undefined;
  }

  async createTicketRating(rating: InsertTicketRating): Promise<TicketRating> {
    const [newRating] = await db.insert(ticketRatings).values(rating).returning();
    return newRating;
  }

  // ============================================================================
  // CSAT RATINGS
  // ============================================================================
  async getCsatRating(ticketId: string): Promise<CsatRating | undefined> {
    const [rating] = await db.select().from(csatRatings).where(eq(csatRatings.ticketId, ticketId));
    return rating || undefined;
  }

  async createCsatRating(rating: InsertCsatRating): Promise<CsatRating> {
    const [newRating] = await db.insert(csatRatings).values(rating).returning();
    return newRating;
  }

  async getCsatStats(tenantId?: string): Promise<{
    averageRating: number;
    totalRatings: number;
    distribution: { rating: number; count: number }[];
  }> {
    let ratings: CsatRating[];

    if (tenantId) {
      const ticketIds = await db
        .select({ id: tickets.id })
        .from(tickets)
        .where(eq(tickets.tenantId, tenantId));

      if (ticketIds.length === 0) {
        return { averageRating: 0, totalRatings: 0, distribution: [] };
      }

      ratings = await db
        .select()
        .from(csatRatings)
        .where(inArray(csatRatings.ticketId, ticketIds.map(t => t.id)));
    } else {
      ratings = await db.select().from(csatRatings);
    }

    if (ratings.length === 0) {
      return { averageRating: 0, totalRatings: 0, distribution: [] };
    }

    const average = ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length;
    const distribution = [1, 2, 3, 4, 5].map(rating => ({
      rating,
      count: ratings.filter(r => r.rating === rating).length,
    }));

    return {
      averageRating: Math.round(average * 10) / 10,
      totalRatings: ratings.length,
      distribution,
    };
  }

  async getAllCsatRatings(tenantId?: string): Promise<CsatRating[]> {
    if (tenantId) {
      return await db.select().from(csatRatings).where(eq(csatRatings.tenantId, tenantId)).orderBy(csatRatings.submittedAt);
    }
    return await db.select().from(csatRatings).orderBy(csatRatings.submittedAt);
  }

  async getTechnicianRatingStats(tenantId?: string): Promise<{ engineerId: string; avgRating: number; totalRatings: number }[]> {
    let allRatings: CsatRating[];
    
    if (tenantId) {
      allRatings = await db.select().from(csatRatings).where(eq(csatRatings.tenantId, tenantId));
    } else {
      allRatings = await db.select().from(csatRatings);
    }
    
    const statsByTechnician = new Map<string, { total: number; count: number }>();
    
    for (const rating of allRatings) {
      if (rating.technicianId) {
        const current = statsByTechnician.get(rating.technicianId) || { total: 0, count: 0 };
        current.total += rating.rating;
        current.count += 1;
        statsByTechnician.set(rating.technicianId, current);
      }
    }
    
    return Array.from(statsByTechnician.entries()).map(([engineerId, stats]) => ({
      engineerId,
      avgRating: Math.round((stats.total / stats.count) * 10) / 10,
      totalRatings: stats.count,
    }));
  }

  // ============================================================================
  // ENGINEER RATINGS
  // ============================================================================
  async getEngineerRating(ticketId: string): Promise<EngineerRating | undefined> {
    const [rating] = await db.select().from(engineerRatings).where(eq(engineerRatings.ticketId, ticketId));
    return rating || undefined;
  }

  async createEngineerRating(rating: InsertEngineerRating): Promise<EngineerRating> {
    const [newRating] = await db.insert(engineerRatings).values(rating).returning();
    return newRating;
  }

  async getEngineerStats(engineerId: string): Promise<{
    averageRating: number;
    totalRatings: number;
  }> {
    const ratings = await db.select().from(engineerRatings).where(eq(engineerRatings.engineerId, engineerId));

    if (ratings.length === 0) {
      return { averageRating: 0, totalRatings: 0 };
    }

    const average = ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length;

    return {
      averageRating: Math.round(average * 10) / 10,
      totalRatings: ratings.length,
    };
  }

  // ============================================================================
  // SPARE PARTS
  // ============================================================================
  async getSpareParts(tenantId?: string): Promise<SparePart[]> {
    if (tenantId) {
      return await db.select().from(spareParts).where(eq(spareParts.tenantId, tenantId));
    }
    return await db.select().from(spareParts);
  }

  async getSparePart(id: string, tenantId?: string): Promise<SparePart | undefined> {
    const conditions = [eq(spareParts.id, id)];
    if (tenantId) conditions.push(eq(spareParts.tenantId, tenantId));
    const [sparePart] = await db.select().from(spareParts).where(and(...conditions));
    return sparePart || undefined;
  }

  async createSparePart(sparePart: InsertSparePart): Promise<SparePart> {
    const [newSparePart] = await db.insert(spareParts).values(sparePart).returning();
    return newSparePart;
  }

  async updateSparePart(id: string, sparePart: Partial<InsertSparePart>, tenantId?: string): Promise<SparePart | undefined> {
    const conditions = [eq(spareParts.id, id)];
    if (tenantId) conditions.push(eq(spareParts.tenantId, tenantId));
    const [updated] = await db.update(spareParts).set(sparePart).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteSparePart(id: string, tenantId?: string): Promise<boolean> {
    const conditions = [eq(spareParts.id, id)];
    if (tenantId) conditions.push(eq(spareParts.tenantId, tenantId));
    const result = await db.delete(spareParts).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getSparePartByCode(partCode: string): Promise<SparePart | undefined> {
    const [sparePart] = await db.select().from(spareParts).where(eq(spareParts.partCode, partCode));
    return sparePart || undefined;
  }

  // ============================================================================
  // INVENTORY TRANSACTIONS
  // ============================================================================
  async getInventoryTransactions(sparePartId: string): Promise<InventoryTransaction[]> {
    return await db.select().from(inventoryTransactions)
      .where(eq(inventoryTransactions.sparePartId, sparePartId))
      .orderBy(desc(inventoryTransactions.createdAt));
  }

  async createInventoryTransaction(transaction: InsertInventoryTransaction): Promise<InventoryTransaction> {
    const [newTransaction] = await db.insert(inventoryTransactions).values(transaction).returning();
    return newTransaction;
  }

  async adjustStock(sparePartId: string, type: 'IN' | 'OUT' | 'ADJUST', quantity: number, reason: string, userId: string): Promise<SparePart | undefined> {
    // Get current spare part
    const sparePart = await this.getSparePart(sparePartId);
    if (!sparePart) return undefined;

    // Calculate new quantity
    let newQty: number;
    if (type === 'IN') {
      newQty = sparePart.qtyAvailable + quantity;
    } else if (type === 'OUT') {
      if (quantity > sparePart.qtyAvailable) {
        throw new Error('Insufficient stock for OUT adjustment');
      }
      newQty = sparePart.qtyAvailable - quantity;
    } else {
      // ADJUST - set to exact quantity
      newQty = quantity;
    }

    // Create transaction record
    await this.createInventoryTransaction({
      sparePartId,
      type,
      quantity,
      reason,
      createdByUserId: userId,
    });

    // Update spare part quantity
    const [updated] = await db.update(spareParts)
      .set({ qtyAvailable: newQty, updatedAt: new Date() })
      .where(eq(spareParts.id, sparePartId))
      .returning();
    
    return updated || undefined;
  }

  // ============================================================================
  // SLA RULES
  // ============================================================================
  async getSlaRules(): Promise<SlaRule[]> {
    return await db.select().from(slaRules);
  }

  async getSlaRule(id: string): Promise<SlaRule | undefined> {
    const [slaRule] = await db.select().from(slaRules).where(eq(slaRules.id, id));
    return slaRule || undefined;
  }

  async createSlaRule(slaRule: InsertSlaRule): Promise<SlaRule> {
    const [newSlaRule] = await db.insert(slaRules).values(slaRule).returning();
    return newSlaRule;
  }

  async updateSlaRule(id: string, slaRule: Partial<InsertSlaRule>): Promise<SlaRule | undefined> {
    const [updated] = await db.update(slaRules).set(slaRule).where(eq(slaRules.id, id)).returning();
    return updated || undefined;
  }

  async deleteSlaRule(id: string): Promise<boolean> {
    const result = await db.delete(slaRules).where(eq(slaRules.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // NOTIFICATIONS
  // ============================================================================
  async getNotifications(userId: string): Promise<Notification[]> {
    return await db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt));
  }

  async getNotificationById(id: string): Promise<Notification | undefined> {
    const [notification] = await db.select().from(notifications).where(eq(notifications.id, id));
    return notification || undefined;
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [newNotification] = await db.insert(notifications).values(notification).returning();
    return newNotification;
  }

  async markNotificationAsRead(id: string): Promise<Notification | undefined> {
    const [updated] = await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id)).returning();
    return updated || undefined;
  }

  async markAllNotificationsAsRead(userId: string): Promise<boolean> {
    const result = await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, userId));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // DASHBOARD STATS
  // ============================================================================
  async getDashboardStats(tenantId?: string, branchId?: string): Promise<{
    totalDevices: number;
    activeTickets: number;
    resolvedToday: number;
    avgResponseTime: number;
    ticketsByStatus: { status: string; count: number }[];
    ticketsByPriority: { priority: string; count: number }[];
  }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let deviceConditions = [];
    let ticketConditions = [];

    if (tenantId) {
      deviceConditions.push(eq(devices.tenantId, tenantId));
      ticketConditions.push(eq(tickets.tenantId, tenantId));
    }

    if (branchId) {
      deviceConditions.push(eq(devices.branchId, branchId));
      ticketConditions.push(eq(tickets.branchId, branchId));
    }

    const allDevices = deviceConditions.length > 0
      ? await db.select().from(devices).where(and(...deviceConditions))
      : await db.select().from(devices);

    const allTickets = ticketConditions.length > 0
      ? await db.select().from(tickets).where(and(...ticketConditions))
      : await db.select().from(tickets);

    const activeTickets = allTickets.filter(t => 
      t.status === "open" || t.status === "in_progress" || t.status === "waiting"
    );

    const resolvedToday = allTickets.filter(t => 
      (t.status === "resolved" || t.status === "closed") && 
      t.updatedAt >= today
    );

    const statusCounts: { [key: string]: number } = {};
    const priorityCounts: { [key: string]: number } = {};

    allTickets.forEach(t => {
      statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
      priorityCounts[t.priority] = (priorityCounts[t.priority] || 0) + 1;
    });

    return {
      totalDevices: allDevices.length,
      activeTickets: activeTickets.length,
      resolvedToday: resolvedToday.length,
      avgResponseTime: 2.5,
      ticketsByStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      ticketsByPriority: Object.entries(priorityCounts).map(([priority, count]) => ({ priority, count })),
    };
  }

  // ============================================================================
  // COMPANY SUMMARY
  // ============================================================================
  async getCompanySummary(tenantId: string): Promise<{
    users: {
      total: number;
      active: number;
      byRole: { role: string; count: number }[];
    };
    tickets: {
      total: number;
      open: number;
      inProgress: number;
      resolved: number;
      closed: number;
    };
    inventory: {
      totalDevices: number;
      byType: { type: string; count: number }[];
      byStatus: { status: string; count: number }[];
    };
  }> {
    const companyUsers = await db.select().from(users).where(eq(users.tenantId, tenantId));
    const companyTickets = await db.select().from(tickets).where(eq(tickets.tenantId, tenantId));
    const companyDevices = await db.select().from(devices).where(eq(devices.tenantId, tenantId));

    const activeUsers = companyUsers.filter(u => u.status === 'active').length;
    const roleGroups = companyUsers.reduce((acc, u) => {
      acc[u.role] = (acc[u.role] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const byRole = Object.entries(roleGroups).map(([role, count]) => ({ role, count }));

    const ticketStatusCounts = {
      open: companyTickets.filter(t => t.status === 'open').length,
      inProgress: companyTickets.filter(t => t.status === 'in_progress').length,
      resolved: companyTickets.filter(t => t.status === 'resolved').length,
      closed: companyTickets.filter(t => t.status === 'closed').length,
    };

    const deviceTypeGroups = companyDevices.reduce((acc, d) => {
      acc[d.type] = (acc[d.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const byType = Object.entries(deviceTypeGroups).map(([type, count]) => ({ type, count }));

    const deviceStatusGroups = companyDevices.reduce((acc, d) => {
      acc[d.status] = (acc[d.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const byStatus = Object.entries(deviceStatusGroups).map(([status, count]) => ({ status, count }));

    return {
      users: {
        total: companyUsers.length,
        active: activeUsers,
        byRole,
      },
      tickets: {
        total: companyTickets.length,
        ...ticketStatusCounts,
      },
      inventory: {
        totalDevices: companyDevices.length,
        byType,
        byStatus,
      },
    };
  }

  // ============================================================================
  // ENGINEER COMPANY ASSIGNMENTS
  // ============================================================================
  async getEngineerCompanyAssignments(engineerId?: string): Promise<EngineerCompanyAssignment[]> {
    if (engineerId) {
      return await db.select().from(engineerCompanyAssignments).where(eq(engineerCompanyAssignments.engineerId, engineerId));
    }
    return await db.select().from(engineerCompanyAssignments);
  }

  async getEngineerCompanyAssignment(id: string): Promise<EngineerCompanyAssignment | undefined> {
    const [assignment] = await db.select().from(engineerCompanyAssignments).where(eq(engineerCompanyAssignments.id, id));
    return assignment || undefined;
  }

  async createEngineerCompanyAssignment(assignment: InsertEngineerCompanyAssignment): Promise<EngineerCompanyAssignment> {
    const [newAssignment] = await db.insert(engineerCompanyAssignments).values(assignment).returning();
    return newAssignment;
  }

  async updateEngineerCompanyAssignment(id: string, assignment: Partial<InsertEngineerCompanyAssignment>): Promise<EngineerCompanyAssignment | undefined> {
    const [updated] = await db.update(engineerCompanyAssignments).set(assignment).where(eq(engineerCompanyAssignments.id, id)).returning();
    return updated || undefined;
  }

  async deleteEngineerCompanyAssignment(id: string): Promise<boolean> {
    const result = await db.delete(engineerCompanyAssignments).where(eq(engineerCompanyAssignments.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // PAYROLL
  // ============================================================================
  async getPayrollSlips(engineerId?: string): Promise<PayrollSlip[]> {
    if (engineerId) {
      return await db.select().from(payrollSlips).where(eq(payrollSlips.engineerId, engineerId)).orderBy(desc(payrollSlips.periodYearMonth));
    }
    return await db.select().from(payrollSlips).orderBy(desc(payrollSlips.periodYearMonth));
  }

  async getPayrollSlip(id: string): Promise<PayrollSlip | undefined> {
    const [slip] = await db.select().from(payrollSlips).where(eq(payrollSlips.id, id));
    return slip || undefined;
  }

  async createPayrollSlip(slip: InsertPayrollSlip): Promise<PayrollSlip> {
    const [newSlip] = await db.insert(payrollSlips).values(slip).returning();
    return newSlip;
  }

  async updatePayrollSlip(id: string, slip: Partial<InsertPayrollSlip>): Promise<PayrollSlip | undefined> {
    const [updated] = await db.update(payrollSlips).set(slip).where(eq(payrollSlips.id, id)).returning();
    return updated || undefined;
  }

  async deletePayrollSlip(id: string): Promise<boolean> {
    await db.delete(payrollAllowances).where(eq(payrollAllowances.payrollSlipId, id));
    await db.delete(payrollDeductions).where(eq(payrollDeductions.payrollSlipId, id));
    const result = await db.delete(payrollSlips).where(eq(payrollSlips.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getPayrollDeductions(payrollSlipId: string): Promise<PayrollDeduction[]> {
    return await db.select().from(payrollDeductions).where(eq(payrollDeductions.payrollSlipId, payrollSlipId));
  }

  async createPayrollDeduction(deduction: InsertPayrollDeduction): Promise<PayrollDeduction> {
    const [newDeduction] = await db.insert(payrollDeductions).values(deduction).returning();
    return newDeduction;
  }

  async updatePayrollDeduction(id: string, deduction: Partial<InsertPayrollDeduction>): Promise<PayrollDeduction | undefined> {
    const [updated] = await db.update(payrollDeductions).set(deduction).where(eq(payrollDeductions.id, id)).returning();
    return updated || undefined;
  }

  async deletePayrollDeduction(id: string): Promise<boolean> {
    const result = await db.delete(payrollDeductions).where(eq(payrollDeductions.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getPayrollAllowances(payrollSlipId: string): Promise<PayrollAllowance[]> {
    return await db.select().from(payrollAllowances).where(eq(payrollAllowances.payrollSlipId, payrollSlipId));
  }

  async createPayrollAllowance(allowance: InsertPayrollAllowance): Promise<PayrollAllowance> {
    const [newAllowance] = await db.insert(payrollAllowances).values(allowance).returning();
    return newAllowance;
  }

  async updatePayrollAllowance(id: string, allowance: Partial<InsertPayrollAllowance>): Promise<PayrollAllowance | undefined> {
    const [updated] = await db.update(payrollAllowances).set(allowance).where(eq(payrollAllowances.id, id)).returning();
    return updated || undefined;
  }

  async deletePayrollAllowance(id: string): Promise<boolean> {
    const result = await db.delete(payrollAllowances).where(eq(payrollAllowances.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getEmployeeEvaluations(userId: string): Promise<EmployeeEvaluation[]> {
    return await db.select().from(employeeEvaluations).where(eq(employeeEvaluations.userId, userId)).orderBy(desc(employeeEvaluations.createdAt));
  }

  async getEmployeeEvaluation(id: string): Promise<EmployeeEvaluation | undefined> {
    const [evaluation] = await db.select().from(employeeEvaluations).where(eq(employeeEvaluations.id, id));
    return evaluation || undefined;
  }

  async createEmployeeEvaluation(evaluation: InsertEmployeeEvaluation): Promise<EmployeeEvaluation> {
    const [newEvaluation] = await db.insert(employeeEvaluations).values(evaluation).returning();
    return newEvaluation;
  }

  async updateEmployeeEvaluation(id: string, evaluation: Partial<InsertEmployeeEvaluation>): Promise<EmployeeEvaluation | undefined> {
    const [updated] = await db.update(employeeEvaluations).set(evaluation).where(eq(employeeEvaluations.id, id)).returning();
    return updated || undefined;
  }

  async deleteEmployeeEvaluation(id: string): Promise<boolean> {
    const result = await db.delete(employeeEvaluations).where(eq(employeeEvaluations.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getClientPerformanceByEngineerMonth(engineerId: string, periodYearMonth: string): Promise<{
    tenantId: string;
    tenantName: string;
    ticketCount: number;
    avgCsat: number | null;
    csatCount: number;
    billingContribution: string;
  }[]> {
    const [year, month] = periodYearMonth.split("-").map(Number);
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 1);

    const allTickets = await db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.assignedToEngineerId, engineerId),
          gte(tickets.createdAt, startDate),
          sql`${tickets.createdAt} < ${endDate}`
        )
      );

    const allCsatRatings = await db
      .select()
      .from(csatRatings)
      .where(eq(csatRatings.technicianId, engineerId));

    const csatMap = new Map<string, number>();
    for (const r of allCsatRatings) {
      csatMap.set(r.ticketId, r.rating);
    }

    const tenantMap = new Map<string, { ticketIds: string[]; csatValues: number[]; billing: number }>();
    for (const t of allTickets) {
      if (!tenantMap.has(t.tenantId)) {
        tenantMap.set(t.tenantId, { ticketIds: [], csatValues: [], billing: 0 });
      }
      const entry = tenantMap.get(t.tenantId)!;
      entry.ticketIds.push(t.id);
      if (csatMap.has(t.id)) entry.csatValues.push(csatMap.get(t.id)!);
      entry.billing += parseFloat(t.totalCost || "0") || 0;
    }

    const tenantIds = Array.from(tenantMap.keys());
    const tenantRecords = tenantIds.length > 0
      ? await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(inArray(tenants.id, tenantIds))
      : [];
    const tenantNameMap = new Map(tenantRecords.map((t) => [t.id, t.name]));

    const result = Array.from(tenantMap.entries()).map(([tenantId, data]) => ({
      tenantId,
      tenantName: tenantNameMap.get(tenantId) || tenantId,
      ticketCount: data.ticketIds.length,
      avgCsat: data.csatValues.length > 0
        ? Math.round((data.csatValues.reduce((s: number, r: number) => s + r, 0) / data.csatValues.length) * 100) / 100
        : null,
      csatCount: data.csatValues.length,
      billingContribution: data.billing.toFixed(2),
    }));

    return result.sort((a, b) => b.ticketCount - a.ticketCount);
  }

  async getClientPerformanceByEngineerYear(engineerId: string, year: number): Promise<{
    tenantId: string;
    tenantName: string;
    ticketCount: number;
    avgCsat: number | null;
    csatCount: number;
    billingContribution: string;
  }[]> {
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year + 1, 0, 1);

    const allTickets = await db
      .select()
      .from(tickets)
      .where(
        and(
          eq(tickets.assignedToEngineerId, engineerId),
          gte(tickets.createdAt, startDate),
          sql`${tickets.createdAt} < ${endDate}`
        )
      );

    const allCsatRatings = await db
      .select()
      .from(csatRatings)
      .where(eq(csatRatings.technicianId, engineerId));

    const csatMap = new Map<string, number>();
    for (const r of allCsatRatings) {
      csatMap.set(r.ticketId, r.rating);
    }

    const tenantMap = new Map<string, { ticketIds: string[]; csatValues: number[]; billing: number }>();
    for (const t of allTickets) {
      if (!tenantMap.has(t.tenantId)) {
        tenantMap.set(t.tenantId, { ticketIds: [], csatValues: [], billing: 0 });
      }
      const entry = tenantMap.get(t.tenantId)!;
      entry.ticketIds.push(t.id);
      if (csatMap.has(t.id)) entry.csatValues.push(csatMap.get(t.id)!);
      entry.billing += parseFloat(t.totalCost || "0") || 0;
    }

    const tenantIds = Array.from(tenantMap.keys());
    const tenantRecords = tenantIds.length > 0
      ? await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(inArray(tenants.id, tenantIds))
      : [];
    const tenantNameMap = new Map(tenantRecords.map((t) => [t.id, t.name]));

    const result = Array.from(tenantMap.entries()).map(([tenantId, data]) => ({
      tenantId,
      tenantName: tenantNameMap.get(tenantId) || tenantId,
      ticketCount: data.ticketIds.length,
      avgCsat: data.csatValues.length > 0
        ? Math.round((data.csatValues.reduce((s: number, r: number) => s + r, 0) / data.csatValues.length) * 100) / 100
        : null,
      csatCount: data.csatValues.length,
      billingContribution: data.billing.toFixed(2),
    }));

    return result.sort((a, b) => b.ticketCount - a.ticketCount);
  }

  // ============================================================================
  // ENGINEER PORTAL
  // ============================================================================
  async getEngineerTickets(engineerId: string): Promise<(Ticket & { tenantName: string | null })[]> {
    const rows = await db
      .select({ ticket: tickets, tenantName: tenants.name })
      .from(tickets)
      .leftJoin(tenants, eq(tickets.tenantId, tenants.id))
      .where(eq(tickets.assignedToEngineerId, engineerId))
      .orderBy(desc(tickets.createdAt));
    return rows.map(r => ({ ...r.ticket, tenantName: r.tenantName ?? null }));
  }

  async getEngineerCompanies(engineerId: string): Promise<{ company: Tenant; assignedTicketCount: number }[]> {
    const assignments = await db.select().from(engineerCompanyAssignments)
      .where(and(eq(engineerCompanyAssignments.engineerId, engineerId), eq(engineerCompanyAssignments.isActive, true)));
    
    const result: { company: Tenant; assignedTicketCount: number }[] = [];
    
    for (const assignment of assignments) {
      const [company] = await db.select().from(tenants).where(eq(tenants.id, assignment.companyId));
      if (company) {
        const companyTickets = await db.select().from(tickets)
          .where(and(
            eq(tickets.tenantId, assignment.companyId),
            eq(tickets.assignedToEngineerId, engineerId)
          ));
        result.push({
          company,
          assignedTicketCount: companyTickets.length,
        });
      }
    }
    
    return result;
  }

  async getEngineerRatingsStats(engineerId: string, days: number = 365): Promise<{
    averageRating: number;
    totalRatings: number;
    ratingDistribution: { [key: number]: number };
    recentFeedback: { id: string; comment: string | null; rating: number; ticketId: string; createdAt: Date; customerName?: string }[];
  }> {
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);

    const ratings = await db.select().from(engineerRatings)
      .where(and(
        eq(engineerRatings.engineerId, engineerId),
        gte(engineerRatings.submittedAt, sinceDate)
      ))
      .orderBy(desc(engineerRatings.submittedAt));

    const totalRatings = ratings.length;
    const averageRating = totalRatings > 0 
      ? ratings.reduce((sum, r) => sum + r.rating, 0) / totalRatings 
      : 0;

    // Calculate rating distribution
    const ratingDistribution: { [key: number]: number } = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of ratings) {
      if (r.rating >= 1 && r.rating <= 5) {
        ratingDistribution[r.rating]++;
      }
    }

    // Get recent feedback with customer info
    const recentFeedback = [];
    for (const r of ratings.slice(0, 10)) {
      let customerName: string | undefined;
      if (r.ratedByUserId) {
        const [submitter] = await db.select().from(users).where(eq(users.id, r.ratedByUserId));
        customerName = submitter?.name;
      }
      recentFeedback.push({
        id: r.id,
        comment: r.comment,
        rating: r.rating,
        ticketId: r.ticketId,
        createdAt: r.submittedAt,
        customerName,
      });
    }

    return { averageRating, totalRatings, ratingDistribution, recentFeedback };
  }

  // ============================================================================
  // EMPLOYEE PORTAL
  // ============================================================================
  async getDevicesByUser(userId: string): Promise<Device[]> {
    return await db.select().from(devices).where(eq(devices.assignedToUserId, userId)).orderBy(desc(devices.purchaseDate));
  }

  async getTicketsByUser(userId: string): Promise<Ticket[]> {
    return await db.select().from(tickets).where(eq(tickets.createdByUserId, userId)).orderBy(desc(tickets.createdAt));
  }

  // ============================================================================
  // TENANT ALERTS
  // ============================================================================
  async getTenantAlerts(tenantId: string): Promise<TenantAlert[]> {
    return await db.select().from(tenantAlerts)
      .where(eq(tenantAlerts.tenantId, tenantId))
      .orderBy(desc(tenantAlerts.createdAt));
  }

  async getTenantAlert(id: string, tenantId?: string): Promise<TenantAlert | undefined> {
    const conditions = [eq(tenantAlerts.id, id)];
    if (tenantId) conditions.push(eq(tenantAlerts.tenantId, tenantId));
    const [alert] = await db.select().from(tenantAlerts).where(and(...conditions));
    return alert || undefined;
  }

  async createTenantAlert(alert: InsertTenantAlert): Promise<TenantAlert> {
    const [newAlert] = await db.insert(tenantAlerts).values(alert).returning();
    return newAlert;
  }

  async updateTenantAlert(id: string, alert: Partial<InsertTenantAlert>, tenantId?: string): Promise<TenantAlert | undefined> {
    const conditions = [eq(tenantAlerts.id, id)];
    if (tenantId) conditions.push(eq(tenantAlerts.tenantId, tenantId));
    const [updated] = await db.update(tenantAlerts).set(alert).where(and(...conditions)).returning();
    return updated || undefined;
  }

  async deleteTenantAlert(id: string, tenantId?: string): Promise<boolean> {
    const conditions = [eq(tenantAlerts.id, id)];
    if (tenantId) conditions.push(eq(tenantAlerts.tenantId, tenantId));
    const result = await db.delete(tenantAlerts).where(and(...conditions));
    return (result.rowCount ?? 0) > 0;
  }

  async getActiveAlertsForTenant(tenantId: string): Promise<TenantAlert[]> {
    const now = new Date();
    const allAlerts = await db.select().from(tenantAlerts)
      .where(and(
        eq(tenantAlerts.tenantId, tenantId),
        eq(tenantAlerts.isActive, true)
      ))
      .orderBy(desc(tenantAlerts.createdAt));
    
    // Filter out expired alerts
    return allAlerts.filter(alert => !alert.expiresAt || new Date(alert.expiresAt) > now);
  }

  // ============================================================================
  // ENGINEER ATTENDANCE
  // ============================================================================
  async getEngineerAttendance(engineerId: string, limit?: number): Promise<EngineerAttendance[]> {
    const query = db.select().from(engineerAttendance)
      .where(eq(engineerAttendance.engineerId, engineerId))
      .orderBy(desc(engineerAttendance.checkInTime));
    
    if (limit) {
      return await query.limit(limit);
    }
    return await query;
  }

  async getEngineerActiveAttendance(engineerId: string): Promise<EngineerAttendance | undefined> {
    const [active] = await db.select().from(engineerAttendance)
      .where(and(
        eq(engineerAttendance.engineerId, engineerId),
        sql`${engineerAttendance.checkOutTime} IS NULL`
      ))
      .orderBy(desc(engineerAttendance.checkInTime))
      .limit(1);
    return active || undefined;
  }

  async createEngineerAttendance(attendance: InsertEngineerAttendance): Promise<EngineerAttendance> {
    const [newAttendance] = await db.insert(engineerAttendance).values(attendance).returning();
    return newAttendance;
  }

  async updateEngineerAttendance(id: string, attendance: Partial<InsertEngineerAttendance>): Promise<EngineerAttendance | undefined> {
    const [updated] = await db.update(engineerAttendance).set(attendance).where(eq(engineerAttendance.id, id)).returning();
    return updated || undefined;
  }

  // ============================================================================
  // MAINTENANCE DASHBOARD
  // ============================================================================
  async getAllAttendanceByDate(date: string): Promise<EngineerAttendance[]> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);
    
    return await db.select().from(engineerAttendance)
      .where(and(
        gte(engineerAttendance.checkInTime, startOfDay),
        sql`${engineerAttendance.checkInTime} <= ${endOfDay}`
      ))
      .orderBy(desc(engineerAttendance.checkInTime));
  }

  async getAllEngineers(): Promise<User[]> {
    return await db.select().from(users)
      .where(or(
        eq(users.role, 'engineer'),
        eq(users.isEngineer, true)
      ))
      .orderBy(users.name);
  }

  // ============================================================================
  // PUSH SUBSCRIPTIONS
  // ============================================================================
  async getPushSubscriptions(userId: string): Promise<PushSubscription[]> {
    return await db.select().from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId))
      .orderBy(desc(pushSubscriptions.createdAt));
  }

  async getPushSubscriptionByEndpoint(endpoint: string): Promise<PushSubscription | undefined> {
    const [subscription] = await db.select().from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint));
    return subscription || undefined;
  }

  async createPushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription> {
    const [newSubscription] = await db.insert(pushSubscriptions).values(subscription).returning();
    return newSubscription;
  }

  async deletePushSubscription(endpoint: string): Promise<boolean> {
    const result = await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
    return (result.rowCount ?? 0) > 0;
  }

  async deletePushSubscriptionsByUser(userId: string): Promise<boolean> {
    const result = await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
    return (result.rowCount ?? 0) > 0;
  }

  // ============================================================================
  // DEVICES INVENTORY
  // ============================================================================
  async getDevicesInventory(tenantId: string): Promise<DevicesInventoryItem[]> {
    return await db.select().from(devicesInventory)
      .where(eq(devicesInventory.tenantId, tenantId))
      .orderBy(desc(devicesInventory.createdAt));
  }

  async getDevicesInventoryItem(id: string, tenantId: string): Promise<DevicesInventoryItem | undefined> {
    const [item] = await db.select().from(devicesInventory)
      .where(and(eq(devicesInventory.id, id), eq(devicesInventory.tenantId, tenantId)));
    return item || undefined;
  }

  async createDevicesInventoryItem(item: InsertDevicesInventory): Promise<DevicesInventoryItem> {
    const [newItem] = await db.insert(devicesInventory).values(item).returning();
    return newItem;
  }

  async updateDevicesInventoryItem(id: string, item: Partial<InsertDevicesInventory>, tenantId: string): Promise<DevicesInventoryItem | undefined> {
    const [updated] = await db.update(devicesInventory).set(item)
      .where(and(eq(devicesInventory.id, id), eq(devicesInventory.tenantId, tenantId)))
      .returning();
    return updated || undefined;
  }

  async deleteDevicesInventoryItem(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(devicesInventory)
      .where(and(eq(devicesInventory.id, id), eq(devicesInventory.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  // ============================================================================
  // DIRECT MESSAGES (Chat Inbox)
  // ============================================================================
  async getDirectConversations(userId: string): Promise<(DirectConversation & { otherUser: { id: string; name: string; email: string; role: string | null }; lastMessage: DirectMessage | null; unreadCount: number })[]> {
    const convs = await db.select().from(directConversations)
      .where(or(
        eq(directConversations.participantAId, userId),
        eq(directConversations.participantBId, userId)
      ))
      .orderBy(desc(directConversations.lastMessageAt));

    const result = [];
    for (const conv of convs) {
      const otherUserId = conv.participantAId === userId ? conv.participantBId : conv.participantAId;
      const [otherUserRow] = await db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      }).from(users).where(eq(users.id, otherUserId));
      if (!otherUserRow) continue;

      const [lastMessage] = await db.select().from(directMessages)
        .where(eq(directMessages.conversationId, conv.id))
        .orderBy(desc(directMessages.createdAt))
        .limit(1);

      const unreadResult = await db.select({ count: sql<number>`count(*)` }).from(directMessages)
        .where(and(
          eq(directMessages.conversationId, conv.id),
          eq(directMessages.isRead, false),
          sql`${directMessages.senderId} != ${userId}`
        ));

      result.push({
        ...conv,
        otherUser: otherUserRow,
        lastMessage: lastMessage || null,
        unreadCount: Number(unreadResult[0]?.count || 0),
      });
    }
    return result;
  }

  async getOrCreateDirectConversation(userAId: string, userBId: string): Promise<DirectConversation> {
    const [existing] = await db.select().from(directConversations)
      .where(or(
        and(eq(directConversations.participantAId, userAId), eq(directConversations.participantBId, userBId)),
        and(eq(directConversations.participantAId, userBId), eq(directConversations.participantBId, userAId))
      ));
    if (existing) return existing;

    const [newConv] = await db.insert(directConversations)
      .values({ participantAId: userAId, participantBId: userBId })
      .returning();
    return newConv;
  }

  async isDirectConversationParticipant(conversationId: string, userId: string): Promise<boolean> {
    const [conv] = await db.select({ id: directConversations.id }).from(directConversations)
      .where(and(
        eq(directConversations.id, conversationId),
        or(
          eq(directConversations.participantAId, userId),
          eq(directConversations.participantBId, userId)
        )
      ));
    return !!conv;
  }

  async getDirectMessages(conversationId: string, userId: string): Promise<DirectMessage[]> {
    const conv = await db.select().from(directConversations)
      .where(and(
        eq(directConversations.id, conversationId),
        or(
          eq(directConversations.participantAId, userId),
          eq(directConversations.participantBId, userId)
        )
      ));
    if (conv.length === 0) return [];

    return await db.select().from(directMessages)
      .where(eq(directMessages.conversationId, conversationId))
      .orderBy(directMessages.createdAt);
  }

  async createDirectMessage(message: InsertDirectMessage): Promise<DirectMessage> {
    const [newMsg] = await db.insert(directMessages).values(message).returning();
    await db.update(directConversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(directConversations.id, message.conversationId));
    return newMsg;
  }

  async markDirectMessagesRead(conversationId: string, userId: string): Promise<boolean> {
    await db.update(directMessages)
      .set({ isRead: true })
      .where(and(
        eq(directMessages.conversationId, conversationId),
        eq(directMessages.isRead, false),
        sql`${directMessages.senderId} != ${userId}`
      ));
    return true;
  }

  async getUnreadDirectMessageCount(userId: string): Promise<number> {
    const convs = await db.select({ id: directConversations.id }).from(directConversations)
      .where(or(
        eq(directConversations.participantAId, userId),
        eq(directConversations.participantBId, userId)
      ));
    if (convs.length === 0) return 0;

    const convIds = convs.map(c => c.id);
    const result = await db.select({ count: sql<number>`count(*)` }).from(directMessages)
      .where(and(
        inArray(directMessages.conversationId, convIds),
        eq(directMessages.isRead, false),
        sql`${directMessages.senderId} != ${userId}`
      ));
    return Number(result[0]?.count || 0);
  }

  // ============================================================================
  // COMPANY REPORTS
  // ============================================================================
  async getCompanyReports(filters?: {
    tenantId?: string;
    engineerId?: string;
    category?: string;
    severity?: string;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<CompanyReport[]> {
    const conditions = [];
    if (filters?.tenantId) conditions.push(eq(companyReports.tenantId, filters.tenantId));
    if (filters?.engineerId) conditions.push(eq(companyReports.engineerId, filters.engineerId));
    if (filters?.category) conditions.push(sql`${companyReports.category} = ${filters.category}`);
    if (filters?.severity) conditions.push(sql`${companyReports.severity} = ${filters.severity}`);
    if (filters?.status) conditions.push(sql`${companyReports.status} = ${filters.status}`);
    if (filters?.dateFrom) conditions.push(gte(companyReports.createdAt, filters.dateFrom));
    if (filters?.dateTo) conditions.push(lte(companyReports.createdAt, filters.dateTo));

    if (conditions.length > 0) {
      return await db.select().from(companyReports).where(and(...conditions)).orderBy(desc(companyReports.createdAt));
    }
    return await db.select().from(companyReports).orderBy(desc(companyReports.createdAt));
  }

  async getCompanyReport(id: string): Promise<CompanyReport | undefined> {
    const [report] = await db.select().from(companyReports).where(eq(companyReports.id, id));
    return report || undefined;
  }

  async createCompanyReport(report: InsertCompanyReport): Promise<CompanyReport> {
    const [newReport] = await db.insert(companyReports).values(report).returning();
    return newReport;
  }

  async updateCompanyReport(id: string, report: Partial<InsertCompanyReport>, engineerId?: string): Promise<CompanyReport | undefined> {
    const conditions = [eq(companyReports.id, id)];
    if (engineerId) conditions.push(eq(companyReports.engineerId, engineerId));
    const [updated] = await db.update(companyReports)
      .set({ ...report, updatedAt: new Date() })
      .where(and(...conditions))
      .returning();
    return updated || undefined;
  }

  async deleteCompanyReport(id: string, engineerId?: string): Promise<boolean> {
    const conditions = [eq(companyReports.id, id)];
    if (engineerId) conditions.push(eq(companyReports.engineerId, engineerId));
    const result = await db.delete(companyReports).where(and(...conditions));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getReportStats(tenantId?: string): Promise<{
    totalReports: number;
    byCompany: { tenantId: string; tenantName: string; count: number }[];
    byCategory: { category: string; count: number }[];
    bySeverity: { severity: string; count: number }[];
    monthlyTrend: { month: string; count: number }[];
  }> {
    const baseConditions = tenantId ? [eq(companyReports.tenantId, tenantId)] : [];

    const totalResult = await db.select({ count: sql<number>`count(*)` })
      .from(companyReports)
      .where(baseConditions.length > 0 ? and(...baseConditions) : undefined);
    const totalReports = Number(totalResult[0]?.count || 0);

    const byCategoryResult = await db.select({
      category: companyReports.category,
      count: sql<number>`count(*)`
    }).from(companyReports)
      .where(baseConditions.length > 0 ? and(...baseConditions) : undefined)
      .groupBy(companyReports.category);

    const bySeverityResult = await db.select({
      severity: companyReports.severity,
      count: sql<number>`count(*)`
    }).from(companyReports)
      .where(baseConditions.length > 0 ? and(...baseConditions) : undefined)
      .groupBy(companyReports.severity);

    const byCompanyResult = await db.select({
      tenantId: companyReports.tenantId,
      tenantName: tenants.name,
      count: sql<number>`count(*)`
    }).from(companyReports)
      .innerJoin(tenants, eq(companyReports.tenantId, tenants.id))
      .where(baseConditions.length > 0 ? and(...baseConditions) : undefined)
      .groupBy(companyReports.tenantId, tenants.name);

    const monthlyTrendResult = await db.select({
      month: sql<string>`to_char(${companyReports.createdAt}, 'YYYY-MM')`,
      count: sql<number>`count(*)`
    }).from(companyReports)
      .where(baseConditions.length > 0 ? and(...baseConditions) : gte(companyReports.createdAt, new Date(new Date().getFullYear() - 1, new Date().getMonth(), 1)))
      .groupBy(sql`to_char(${companyReports.createdAt}, 'YYYY-MM')`)
      .orderBy(sql`to_char(${companyReports.createdAt}, 'YYYY-MM')`);

    return {
      totalReports,
      byCompany: byCompanyResult.map(r => ({ tenantId: r.tenantId, tenantName: r.tenantName, count: Number(r.count) })),
      byCategory: byCategoryResult.map(r => ({ category: r.category, count: Number(r.count) })),
      bySeverity: bySeverityResult.map(r => ({ severity: r.severity, count: Number(r.count) })),
      monthlyTrend: monthlyTrendResult.map(r => ({ month: r.month, count: Number(r.count) })),
    };
  }

  // ============================================================================
  // NETWORK PING TARGETS
  // ============================================================================
  async getNetworkPingTargets(engineerId: string): Promise<NetworkPingTarget[]> {
    return await db.select().from(networkPingTargets)
      .where(eq(networkPingTargets.engineerId, engineerId))
      .orderBy(desc(networkPingTargets.createdAt));
  }

  async getNetworkPingTarget(id: string, engineerId: string): Promise<NetworkPingTarget | undefined> {
    const [target] = await db.select().from(networkPingTargets)
      .where(and(eq(networkPingTargets.id, id), eq(networkPingTargets.engineerId, engineerId)));
    return target || undefined;
  }

  async createNetworkPingTarget(target: InsertNetworkPingTarget): Promise<NetworkPingTarget> {
    const [newTarget] = await db.insert(networkPingTargets).values(target).returning();
    return newTarget;
  }

  async updateNetworkPingTarget(id: string, target: Partial<NetworkPingTarget>, engineerId: string): Promise<NetworkPingTarget | undefined> {
    const [updated] = await db.update(networkPingTargets)
      .set(target)
      .where(and(eq(networkPingTargets.id, id), eq(networkPingTargets.engineerId, engineerId)))
      .returning();
    return updated || undefined;
  }

  async deleteNetworkPingTarget(id: string, engineerId: string): Promise<boolean> {
    const result = await db.delete(networkPingTargets)
      .where(and(eq(networkPingTargets.id, id), eq(networkPingTargets.engineerId, engineerId)));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ============================================================================
  // PROJECTS
  // ============================================================================
  async getProjects(): Promise<ProjectModel[]> {
    return await db.select().from(projects).orderBy(desc(projects.createdAt));
  }

  async getProject(id: string): Promise<ProjectModel | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project || undefined;
  }

  async createProject(project: InsertProject): Promise<ProjectModel> {
    const [newProject] = await db.insert(projects).values(project).returning();
    return newProject;
  }

  async updateProject(id: string, project: Partial<InsertProject>): Promise<ProjectModel | undefined> {
    const [updated] = await db.update(projects).set(project).where(eq(projects.id, id)).returning();
    return updated || undefined;
  }

  async deleteProject(id: string): Promise<boolean> {
    const result = await db.delete(projects).where(eq(projects.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
}

export const storage = new DatabaseStorage();
