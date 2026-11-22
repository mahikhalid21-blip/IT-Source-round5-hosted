import { BarChart3, Users, Building2, Shield, Activity, DollarSign } from "lucide-react";

export type Tenant = {
  id: string;
  name: string;
  status: "active" | "inactive" | "pending";
  usersCount: number;
  joinedAt: string;
  domain: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "manager" | "employee";
  status: "active" | "inactive";
  lastActive: string;
};

export type SLARule = {
  id: string;
  name: string;
  priority: "low" | "medium" | "high" | "critical";
  responseTimeHours: number;
  resolutionTimeHours: number;
};

export type Visit = {
  id: string;
  ticketId: string;
  engineerId: string;
  scheduledDate: string;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  location: string;
  checkIn?: string;
  checkOut?: string;
  notes?: string;
};

export type SparePart = {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  minStockLevel: number;
  costPrice: number;
  sellingPrice: number;
  category: "cable" | "peripheral" | "component" | "network";
};

export type Device = {
  id: string;
  name: string;
  type: "laptop" | "desktop" | "server" | "network" | "peripheral";
  serialNumber: string;
  tenantId: string;
  assignedToUserId?: string;
  location: string;
  status: "active" | "maintenance" | "retired";
  warrantyExpiresAt: string;
  purchaseDate: string;
  model: string;
};

export type Ticket = {
  id: string;
  title: string;
  description: string;
  status: "open" | "in_progress" | "waiting" | "resolved" | "closed";
  priority: "low" | "medium" | "high" | "critical";
  tenantId: string;
  deviceId?: string;
  createdByUserId: string;
  assignedToEngineerId?: string;
  createdAt: string;
  updatedAt: string;
  slaStatus?: "ok" | "warning" | "breached" | "paused";
  slaBreachTime?: string;
  totalCost?: number;
  messages: {
    id: string;
    senderId: string;
    text: string;
    createdAt: string;
    isInternalNote?: boolean;
  }[];
  csat?: {
    rating: number; // 1-5
    comment?: string;
    submittedAt: string;
  };
};

export type Notification = {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  isRead: boolean;
  createdAt: string;
  link?: string;
};

export const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    userId: "u1",
    title: "Ticket Resolved",
    message: "Your ticket #tk1 regarding 'Laptop won't turn on' has been marked as resolved.",
    type: "success",
    isRead: false,
    createdAt: "2024-05-10T10:35:00Z",
    link: "/tenant/tickets"
  },
  {
    id: "n2",
    userId: "u1",
    title: "SLA Warning",
    message: "Ticket #tk2 is approaching SLA breach deadline.",
    type: "warning",
    isRead: false,
    createdAt: "2024-05-11T13:00:00Z",
    link: "/tenant/tickets"
  },
  {
    id: "n3",
    userId: "admin",
    title: "Low Stock Alert",
    message: "Inventory item 'DDR4 16GB RAM Module' is below minimum stock level.",
    type: "error",
    isRead: true,
    createdAt: "2024-05-12T09:00:00Z",
    link: "/admin/inventory"
  }
];

export const TENANTS: Tenant[] = [
  {
    id: "t1",
    name: "Acme Corp",
    status: "active",
    usersCount: 12,
    joinedAt: "2024-01-15",
    domain: "acme.com",
  },
  {
    id: "t2",
    name: "Globex Inc",
    status: "active",
    usersCount: 150,
    joinedAt: "2023-11-20",
    domain: "globex.io",
  },
  {
    id: "t3",
    name: "Soylent Corp",
    status: "inactive",
    usersCount: 3,
    joinedAt: "2024-02-01",
    domain: "soylent.net",
  },
  {
    id: "t4",
    name: "Initech",
    status: "pending",
    usersCount: 1,
    joinedAt: "2024-03-10",
    domain: "initech.com",
  },
];

export const MOCK_USERS: (User & { tenantId: string })[] = [
  { id: "u1", name: "Alice Johnson", email: "alice@acme.com", role: "admin", status: "active", lastActive: "2 mins ago", tenantId: "t1" },
  { id: "u2", name: "Bob Smith", email: "bob@acme.com", role: "manager", status: "active", lastActive: "1 hour ago", tenantId: "t1" },
  { id: "u3", name: "Charlie Day", email: "charlie@acme.com", role: "employee", status: "inactive", lastActive: "3 days ago", tenantId: "t1" },
  { id: "u4", name: "Dana White", email: "dana@acme.com", role: "employee", status: "active", lastActive: "5 mins ago", tenantId: "t1" },
  { id: "u5", name: "Hank Scorpio", email: "hank@globex.io", role: "admin", status: "active", lastActive: "10 mins ago", tenantId: "t2" },
];

export const MOCK_DEVICES: Device[] = [
  {
    id: "d1",
    name: "Alice's MacBook Pro",
    type: "laptop",
    serialNumber: "FVFXL1J",
    tenantId: "t1",
    assignedToUserId: "u1",
    location: "New York HQ",
    status: "active",
    warrantyExpiresAt: "2025-06-15",
    purchaseDate: "2023-06-15",
    model: "MacBook Pro 14 M2",
  },
  {
    id: "d2",
    name: "Reception Desktop",
    type: "desktop",
    serialNumber: "DELL-9982",
    tenantId: "t1",
    location: "New York HQ",
    status: "active",
    warrantyExpiresAt: "2024-12-01",
    purchaseDate: "2022-01-10",
    model: "Dell OptiPlex 7000",
  },
  {
    id: "d3",
    name: "Main Firewall",
    type: "network",
    serialNumber: "FW-CISCO-88",
    tenantId: "t1",
    location: "Server Room A",
    status: "active",
    warrantyExpiresAt: "2026-01-01",
    purchaseDate: "2023-01-01",
    model: "Cisco Meraki MX85",
  },
];

export const MOCK_SLA_RULES: SLARule[] = [
  { id: "sla1", name: "Critical Incident", priority: "critical", responseTimeHours: 1, resolutionTimeHours: 4 },
  { id: "sla2", name: "High Priority", priority: "high", responseTimeHours: 4, resolutionTimeHours: 24 },
  { id: "sla3", name: "Standard Request", priority: "medium", responseTimeHours: 24, resolutionTimeHours: 72 },
];

export const MOCK_VISITS: Visit[] = [
  { 
    id: "v1", 
    ticketId: "tk1", 
    engineerId: "admin", 
    scheduledDate: "2024-05-12T10:00:00", 
    status: "completed", 
    location: "New York HQ",
    checkIn: "2024-05-12T10:05:00",
    checkOut: "2024-05-12T11:30:00",
    notes: "Replaced motherboard"
  },
  { 
    id: "v2", 
    ticketId: "tk2", 
    engineerId: "admin", 
    scheduledDate: "2024-05-15T14:00:00", 
    status: "scheduled", 
    location: "New York HQ" 
  },
];

export const MOCK_INVENTORY: SparePart[] = [
  { id: "p1", name: "USB-C Docking Station", sku: "ACC-DOCK-01", quantity: 15, minStockLevel: 5, costPrice: 80, sellingPrice: 150, category: "peripheral" },
  { id: "p2", name: "Cat6 Ethernet Cable (10ft)", sku: "CBL-CAT6-10", quantity: 45, minStockLevel: 20, costPrice: 5, sellingPrice: 15, category: "cable" },
  { id: "p3", name: "DDR4 16GB RAM Module", sku: "CMP-RAM-16", quantity: 3, minStockLevel: 5, costPrice: 40, sellingPrice: 90, category: "component" },
  { id: "p4", name: "Cisco Wireless AP", sku: "NET-WAP-01", quantity: 8, minStockLevel: 3, costPrice: 200, sellingPrice: 350, category: "network" },
];

export const MOCK_TICKETS: Ticket[] = [
  {
    id: "tk1",
    title: "Laptop won't turn on",
    description: "My MacBook screen stays black even when plugged in.",
    status: "in_progress",
    priority: "high",
    tenantId: "t1",
    deviceId: "d1",
    createdByUserId: "u1",
    assignedToEngineerId: "admin",
    createdAt: "2024-05-10T09:00:00Z",
    updatedAt: "2024-05-10T10:30:00Z",
    slaStatus: "warning",
    slaBreachTime: "2024-05-11T09:00:00Z",
    totalCost: 150,
    messages: [
      { id: "m1", senderId: "u1", text: "Help! I have a meeting in an hour.", createdAt: "2024-05-10T09:01:00Z" },
      { id: "m2", senderId: "admin", text: "I'm looking into it. Have you tried holding the power button for 10s?", createdAt: "2024-05-10T09:15:00Z" },
    ],
  },
  {
    id: "tk2",
    title: "New employee setup",
    description: "Need a monitor and dock for the new hire starting Monday.",
    status: "open",
    priority: "medium",
    tenantId: "t1",
    createdByUserId: "u2",
    createdAt: "2024-05-11T14:00:00Z",
    updatedAt: "2024-05-11T14:00:00Z",
    slaStatus: "ok",
    slaBreachTime: "2024-05-14T14:00:00Z",
    messages: [],
  },
];

export const MOCK_STATS = [
  { name: "Jan", revenue: 4000, users: 240 },
  { name: "Feb", revenue: 3000, users: 139 },
  { name: "Mar", revenue: 2000, users: 980 },
  { name: "Apr", revenue: 2780, users: 390 },
  { name: "May", revenue: 1890, users: 480 },
  { name: "Jun", revenue: 2390, users: 380 },
  { name: "Jul", revenue: 3490, users: 430 },
];
