import { db } from "./db";
import { storage } from "./storage";
import * as bcrypt from "bcrypt";

async function seed() {
  if (process.env.LOCAL_DEMO !== "1") throw new Error("Seed is allowed only for loopback local review");
  console.log("🌱 Seeding database...");

  try {
    // Create tenants
    console.log("Creating tenants...");
    const tenant1 = await storage.createTenant({
      name: "Acme Corporation",
      status: "active",
      website: "acme.com",
    });

    const tenant2 = await storage.createTenant({
      name: "Global Tech Solutions",
      status: "active",
      website: "globaltech.com",
    });

    const tenant3 = await storage.createTenant({
      name: "Digital Innovations LLC",
      status: "active",
      website: "digitalinnovations.com",
    });

    // Create branches for tenants
    console.log("Creating branches...");
    
    // Acme Corporation branches (3 branches)
    await storage.createBranch({
      name: "Headquarters",
      address: "123 Main Street, New York, NY 10001",
      phone: "+1-212-555-0100",
      tenantId: tenant1.id,
    });
    await storage.createBranch({
      name: "West Coast Office",
      address: "456 Tech Boulevard, San Francisco, CA 94102",
      phone: "+1-415-555-0200",
      tenantId: tenant1.id,
    });
    await storage.createBranch({
      name: "Chicago Branch",
      address: "789 Lake Shore Drive, Chicago, IL 60601",
      phone: "+1-312-555-0300",
      tenantId: tenant1.id,
    });

    // Global Tech Solutions branches (2 branches)
    await storage.createBranch({
      name: "Main Office",
      address: "100 Innovation Way, Austin, TX 78701",
      phone: "+1-512-555-0100",
      tenantId: tenant2.id,
    });
    await storage.createBranch({
      name: "Research Center",
      address: "200 R&D Park, Boston, MA 02101",
      phone: "+1-617-555-0200",
      tenantId: tenant2.id,
    });

    // Digital Innovations branches (3 branches)
    await storage.createBranch({
      name: "Corporate HQ",
      address: "500 Digital Drive, Seattle, WA 98101",
      phone: "+1-206-555-0100",
      tenantId: tenant3.id,
    });
    await storage.createBranch({
      name: "Development Center",
      address: "600 Code Lane, Denver, CO 80201",
      phone: "+1-303-555-0200",
      tenantId: tenant3.id,
    });
    await storage.createBranch({
      name: "Sales Office",
      address: "700 Commerce Street, Miami, FL 33101",
      phone: "+1-305-555-0300",
      tenantId: tenant3.id,
    });

    // Create system admin
    console.log("Creating admin user...");
    const hashedAdminPassword = await bcrypt.hash("admin123", 10);
    const adminUser = await storage.createUser({
      username: "admin",
      password: hashedAdminPassword,
      name: "Admin User",
      email: "admin@itsource.com",
      role: "admin",
      status: "active",
      tenantId: null,
      isSystemAdmin: true,
    });

    // Create tenant users
    console.log("Creating tenant users...");
    const hashedUserPassword = await bcrypt.hash("user123", 10);
    
    const tenant1Manager = await storage.createUser({
      username: "john.smith",
      password: hashedUserPassword,
      name: "John Smith",
      email: "john.smith@acme.com",
      role: "manager",
      status: "active",
      tenantId: tenant1.id,
      isSystemAdmin: false,
    });

    const tenant1Employee = await storage.createUser({
      username: "jane.doe",
      password: hashedUserPassword,
      name: "Jane Doe",
      email: "jane.doe@acme.com",
      role: "employee",
      status: "active",
      tenantId: tenant1.id,
      isSystemAdmin: false,
    });

    const tenant2Manager = await storage.createUser({
      username: "bob.wilson",
      password: hashedUserPassword,
      name: "Bob Wilson",
      email: "bob.wilson@globaltech.com",
      role: "manager",
      status: "active",
      tenantId: tenant2.id,
      isSystemAdmin: false,
    });

    // Create devices
    console.log("Creating devices...");
    await storage.createDevice({
      name: "John's Laptop",
      type: "laptop",
      serialNumber: "SN-LAP-001",
      model: "Dell XPS 15",
      tenantId: tenant1.id,
      assignedToUserId: tenant1Manager.id,
      location: "Office Floor 3",
      status: "active",
      warrantyExpiresAt: new Date("2026-12-31"),
      purchaseDate: new Date("2024-01-15"),
    });

    await storage.createDevice({
      name: "Server Room Dell R740",
      type: "server",
      serialNumber: "SN-SRV-001",
      model: "Dell PowerEdge R740",
      tenantId: tenant1.id,
      location: "Data Center",
      status: "active",
      warrantyExpiresAt: new Date("2027-06-30"),
      purchaseDate: new Date("2023-06-15"),
    });

    await storage.createDevice({
      name: "Bob's Desktop",
      type: "desktop",
      serialNumber: "SN-DSK-001",
      model: "HP EliteDesk 800",
      tenantId: tenant2.id,
      assignedToUserId: tenant2Manager.id,
      location: "Main Office",
      status: "active",
      warrantyExpiresAt: new Date("2025-12-31"),
      purchaseDate: new Date("2023-11-01"),
    });

    // Create tickets
    console.log("Creating tickets...");
    const ticket1 = await storage.createTicket({
      title: "Laptop won't turn on",
      description: "Employee's laptop stopped working this morning. No power lights showing.",
      status: "open",
      priority: "high",
      tenantId: tenant1.id,
      createdByUserId: tenant1Manager.id,
      slaStatus: "ok",
    });

    const ticket2 = await storage.createTicket({
      title: "Slow network connection",
      description: "Internet speed is very slow in the office. Multiple employees affected.",
      status: "in_progress",
      priority: "medium",
      tenantId: tenant1.id,
      createdByUserId: tenant1Employee.id,
      assignedToEngineerId: adminUser.id,
      slaStatus: "ok",
    });

    const ticket3 = await storage.createTicket({
      title: "Printer offline",
      description: "Main office printer showing offline status.",
      status: "resolved",
      priority: "low",
      tenantId: tenant2.id,
      createdByUserId: tenant2Manager.id,
      assignedToEngineerId: adminUser.id,
      slaStatus: "ok",
      totalCost: "50.00",
    });

    // Create ticket messages
    console.log("Creating ticket messages...");
    await storage.createTicketMessage({
      ticketId: ticket2.id,
      senderId: tenant1Employee.id,
      text: "This has been affecting our work for the past 2 hours.",
      isInternalNote: false,
    });

    await storage.createTicketMessage({
      ticketId: ticket2.id,
      senderId: adminUser.id,
      text: "I've identified the issue with the network switch. Working on the fix now.",
      isInternalNote: false,
    });

    // Create CSAT rating
    console.log("Creating CSAT ratings...");
    await storage.createCsatRating({
      ticketId: ticket3.id,
      tenantId: tenant2.id,
      ratedByUserId: tenant2Manager.id,
      ratedByRole: "manager",
      rating: 5,
      comment: "Quick response and professional service. Issue resolved promptly!",
    });

    // Create spare parts
    console.log("Creating spare parts...");
    await storage.createSparePart({
      name: "HDMI Cable 2m",
      partCode: "HDMI-2M-001",
      qtyAvailable: 25,
      minStock: 10,
      unitCost: "5.00",
      category: "cable",
    });

    await storage.createSparePart({
      name: "USB-C Hub",
      partCode: "USBC-HUB-001",
      qtyAvailable: 5,
      minStock: 10,
      unitCost: "25.00",
      category: "accessory",
    });

    await storage.createSparePart({
      name: "16GB DDR4 RAM",
      partCode: "RAM-16GB-DDR4",
      qtyAvailable: 12,
      minStock: 5,
      unitCost: "60.00",
      category: "other",
    });

    await storage.createSparePart({
      name: "Ethernet Cable Cat6 5m",
      partCode: "ETH-CAT6-5M",
      qtyAvailable: 30,
      minStock: 15,
      unitCost: "8.00",
      category: "network",
    });

    // Create SLA rules
    console.log("Creating SLA rules...");
    await storage.createSlaRule({
      name: "Critical Priority SLA",
      priority: "critical",
      responseTimeHours: 1,
      resolutionTimeHours: 4,
    });

    await storage.createSlaRule({
      name: "High Priority SLA",
      priority: "high",
      responseTimeHours: 2,
      resolutionTimeHours: 8,
    });

    await storage.createSlaRule({
      name: "Medium Priority SLA",
      priority: "medium",
      responseTimeHours: 4,
      resolutionTimeHours: 24,
    });

    await storage.createSlaRule({
      name: "Low Priority SLA",
      priority: "low",
      responseTimeHours: 8,
      resolutionTimeHours: 48,
    });

    // Create notifications
    console.log("Creating notifications...");
    await storage.createNotification({
      userId: tenant1Manager.id,
      title: "Ticket Assigned",
      message: "You have been assigned to ticket #" + ticket2.id,
      type: "info",
      isRead: false,
      link: "/tenant/tickets",
    });

    await storage.createNotification({
      userId: adminUser.id,
      title: "Low Stock Alert",
      message: "USB-C Hub is below minimum stock level (5 units remaining)",
      type: "warning",
      isRead: false,
      link: "/admin/inventory",
    });

    console.log("✅ Database seeded successfully!");
    console.log("\n📝 Login credentials:");
    console.log("Admin: username='admin', password='admin123'");
    console.log("Client User: username='john.smith', password='user123'");
    
  } catch (error) {
    console.error("❌ Error seeding database:", error);
    throw error;
  }
}

export { seed };
