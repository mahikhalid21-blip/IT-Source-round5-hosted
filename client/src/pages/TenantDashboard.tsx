import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Link } from "wouter";
import { 
  AlertTriangle, 
  AlertCircle, 
  Users, 
  Laptop, 
  Ticket, 
  Clock, 
  CheckCircle,
  TrendingUp,
  Wifi,
  Zap,
  HardDrive,
  ShieldAlert,
  Wrench,
  Bell,
  Loader2,
  ArrowRight,
  MapPin
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

const alertCategoryIcons: Record<string, any> = {
  network: Wifi,
  power: Zap,
  hardware: HardDrive,
  software: Laptop,
  security: ShieldAlert,
  maintenance: Wrench,
  general: Bell,
};

export default function TenantDashboard() {
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const tenantId = currentUser?.tenantId;
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all");

  const { data: branchesData = [] } = useQuery({
    queryKey: ["/api/branches", tenantId],
    queryFn: async () => {
      const res = await fetch("/api/branches", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch branches");
      return res.json();
    },
    enabled: !!tenantId,
  });

  useEffect(() => {
    if (branchesData.length === 1) {
      setSelectedBranchId(branchesData[0].id);
    } else {
      setSelectedBranchId("all");
    }
  }, [branchesData]);

  const branchIdParam = selectedBranchId === "all" ? "" : selectedBranchId;

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["/api/dashboard/stats", tenantId, branchIdParam],
    queryFn: async () => {
      const url = branchIdParam 
        ? `/api/dashboard/stats?branchId=${branchIdParam}` 
        : "/api/dashboard/stats";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const { data: alerts = [], isLoading: alertsLoading } = useQuery({
    queryKey: ["/api/tenant/alerts"],
    queryFn: async () => {
      const res = await fetch("/api/tenant/alerts", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch alerts");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["/api/users"],
    queryFn: async () => {
      const res = await fetch("/api/users", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch users");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const { data: devices = [] } = useQuery({
    queryKey: ["/api/devices"],
    queryFn: async () => {
      const res = await fetch("/api/devices", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch devices");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const { data: tickets = [] } = useQuery({
    queryKey: ["/api/tickets"],
    queryFn: async () => {
      const res = await fetch("/api/tickets", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tickets");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const { data: companySummary } = useQuery({
    queryKey: ["/api/tenant/company-summary"],
    queryFn: async () => {
      const res = await fetch("/api/tenant/company-summary", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch company summary");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const criticalAlerts = alerts.filter((a: any) => a.severity === "critical");
  const warningAlerts = alerts.filter((a: any) => a.severity === "warning");

  const activeTickets = tickets.filter((t: any) => !["resolved", "closed"].includes(t.status));
  const openTickets = tickets.filter((t: any) => t.status === "open");
  const inProgressTickets = tickets.filter((t: any) => t.status === "in_progress");

  const activeDevices = devices.filter((d: any) => d.status === "active");
  const maintenanceDevices = devices.filter((d: any) => d.status === "maintenance");

  if (statsLoading) {
    return (
      <DashboardLayout isAdmin={false}>
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout isAdmin={false}>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-heading font-bold text-foreground" data-testid="text-dashboard-title">
              Welcome Back
            </h1>
            <p className="text-muted-foreground mt-1">Here's what's happening with your IT services</p>
          </div>

          {branchesData.length > 1 && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                      <SelectTrigger className="w-[180px]" data-testid="select-branch-filter">
                        <SelectValue placeholder="All Branches" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Branches</SelectItem>
                        {branchesData.map((branch: any) => (
                          <SelectItem key={branch.id} value={branch.id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Filter dashboard metrics by branch</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        {alerts.length > 0 && (
          <div className="space-y-4">
            {criticalAlerts.length > 0 && (
              <Card className="border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
                    <AlertTriangle className="h-5 w-5" />
                    Critical Alerts ({criticalAlerts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {criticalAlerts.map((alert: any) => {
                      const CategoryIcon = alertCategoryIcons[alert.category] || Bell;
                      return (
                        <div
                          key={alert.id}
                          className="flex items-start gap-3 p-3 rounded-lg bg-white dark:bg-red-950/40 border border-red-200 dark:border-red-900"
                          data-testid={`alert-critical-${alert.id}`}
                        >
                          <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/50">
                            <CategoryIcon className="h-4 w-4 text-red-600 dark:text-red-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-red-900 dark:text-red-200">{alert.title}</h4>
                            <p className="text-sm text-red-700 dark:text-red-300 mt-1">{alert.message}</p>
                            <p className="text-xs text-red-500 dark:text-red-400 mt-2">
                              {formatDistanceToNow(new Date(alert.createdAt))} ago
                              {alert.isAiGenerated && (
                                <Badge variant="outline" className="ml-2 text-xs bg-red-100 border-red-300">
                                  AI Analysis
                                </Badge>
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {warningAlerts.length > 0 && (
              <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-5 w-5" />
                    Notices ({warningAlerts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {warningAlerts.slice(0, 3).map((alert: any) => {
                      const CategoryIcon = alertCategoryIcons[alert.category] || Bell;
                      return (
                        <div
                          key={alert.id}
                          className="flex items-start gap-3 p-3 rounded-lg bg-white dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900"
                          data-testid={`alert-warning-${alert.id}`}
                        >
                          <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-900/50">
                            <CategoryIcon className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-amber-900 dark:text-amber-200">{alert.title}</h4>
                            <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">{alert.message}</p>
                            <p className="text-xs text-amber-500 dark:text-amber-400 mt-2">
                              {formatDistanceToNow(new Date(alert.createdAt))} ago
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {warningAlerts.length > 3 && (
                      <p className="text-sm text-amber-600 dark:text-amber-400 text-center">
                        +{warningAlerts.length - 3} more notices
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="hover:shadow-lg hover:-translate-y-1 transition-all duration-300" data-testid="card-stat-employees">
            <CardContent className="p-6 aspect-square flex flex-col items-center justify-center text-center">
              <div className="p-3 rounded-full bg-blue-100 dark:bg-blue-900/30 mb-3 group-hover:scale-110 transition-transform">
                <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Employees</p>
              <p className="text-3xl font-bold mt-1">{users.length}</p>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg hover:-translate-y-1 transition-all duration-300" data-testid="card-stat-devices">
            <CardContent className="p-6 aspect-square flex flex-col items-center justify-center text-center">
              <div className="p-3 rounded-full bg-green-100 dark:bg-green-900/30 mb-3">
                <Laptop className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Devices</p>
              <p className="text-3xl font-bold mt-1">{devices.length}</p>
              {maintenanceDevices.length > 0 && (
                <p className="text-xs text-amber-600 mt-1">{maintenanceDevices.length} in maintenance</p>
              )}
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg hover:-translate-y-1 transition-all duration-300" data-testid="card-stat-tickets">
            <CardContent className="p-6 aspect-square flex flex-col items-center justify-center text-center">
              <div className="p-3 rounded-full bg-orange-100 dark:bg-orange-900/30 mb-3">
                <Ticket className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              </div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Open Tickets</p>
              <p className="text-3xl font-bold mt-1">{openTickets.length}</p>
              {inProgressTickets.length > 0 && (
                <p className="text-xs text-blue-600 mt-1">{inProgressTickets.length} in progress</p>
              )}
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg hover:-translate-y-1 transition-all duration-300" data-testid="card-stat-resolved">
            <CardContent className="p-6 aspect-square flex flex-col items-center justify-center text-center">
              <div className="p-3 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mb-3">
                <CheckCircle className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Resolved Today</p>
              <p className="text-3xl font-bold mt-1">{stats?.resolvedToday || 0}</p>
            </CardContent>
          </Card>
        </div>

        {companySummary && (
          <Card data-testid="card-company-summary">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                {t("companySummary.title")}
              </CardTitle>
              <CardDescription>{t("dashboard.clientDashboard")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-center">
                  <p className="text-2xl font-bold text-blue-600">{companySummary.users?.total || 0}</p>
                  <p className="text-xs text-muted-foreground">{t("companySummary.totalUsers")}</p>
                  <p className="text-xs text-blue-500 mt-1">{companySummary.users?.active || 0} {t("common.active").toLowerCase()}</p>
                </div>
                <div className="p-4 rounded-lg bg-orange-50 dark:bg-orange-950/30 text-center">
                  <p className="text-2xl font-bold text-orange-600">{companySummary.tickets?.total || 0}</p>
                  <p className="text-xs text-muted-foreground">{t("companySummary.totalTickets")}</p>
                  <p className="text-xs text-orange-500 mt-1">{companySummary.tickets?.open || 0} {t("companySummary.ticketsOpen").toLowerCase()}</p>
                </div>
                <div className="p-4 rounded-lg bg-green-50 dark:bg-green-950/30 text-center">
                  <p className="text-2xl font-bold text-green-600">{companySummary.inventory?.totalDevices || 0}</p>
                  <p className="text-xs text-muted-foreground">{t("companySummary.totalDevices")}</p>
                </div>
                <div className="p-4 rounded-lg bg-purple-50 dark:bg-purple-950/30 text-center">
                  <p className="text-2xl font-bold text-purple-600">{companySummary.tickets?.resolved || 0}</p>
                  <p className="text-xs text-muted-foreground">{t("companySummary.ticketsResolved")}</p>
                </div>
              </div>
              
              {companySummary.users?.byRole && companySummary.users.byRole.length > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <p className="text-sm font-medium mb-2">{t("companySummary.usersByRole")}</p>
                  <div className="flex flex-wrap gap-2">
                    {companySummary.users.byRole.map((item: { role: string; count: number }) => {
                      const roleKey = item.role.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
                      return (
                        <Badge key={item.role} variant="secondary" className="capitalize">
                          {t(`users.roles.${roleKey}`, item.role)}: {item.count}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              )}
              
              {companySummary.inventory?.byType && companySummary.inventory.byType.length > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <p className="text-sm font-medium mb-2">{t("companySummary.devicesByType")}</p>
                  <div className="flex flex-wrap gap-2">
                    {companySummary.inventory.byType.map((item: { type: string; count: number }) => (
                      <Badge key={item.type} variant="outline" className="capitalize">
                        {item.type}: {item.count}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-lg">Recent Tickets</CardTitle>
                <CardDescription>Latest support requests</CardDescription>
              </div>
              <Link href="/tenant/tickets">
                <Button variant="ghost" size="sm" className="gap-1">
                  View All <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[280px]">
                {activeTickets.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <CheckCircle className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p>No active tickets</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeTickets.slice(0, 5).map((ticket: any) => (
                      <div
                        key={ticket.id}
                        className="flex items-start gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                        data-testid={`ticket-row-${ticket.id}`}
                      >
                        <div className={cn(
                          "w-2 h-2 rounded-full mt-2",
                          ticket.status === "open" ? "bg-blue-500" :
                          ticket.status === "in_progress" ? "bg-amber-500" :
                          "bg-gray-400"
                        )} />
                        <div className="flex-1 min-w-0">
                          <h4 className="font-medium text-sm truncate">{ticket.title}</h4>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className={cn(
                              "text-xs",
                              ticket.priority === "critical" ? "border-red-300 text-red-700" :
                              ticket.priority === "high" ? "border-orange-300 text-orange-700" :
                              "border-gray-300"
                            )}>
                              {ticket.priority}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(ticket.createdAt))} ago
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-lg">Ticket Overview</CardTitle>
                <CardDescription>Current status distribution</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {stats?.ticketsByStatus?.map((item: any) => (
                  <div key={item.status} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="capitalize font-medium">{item.status.replace("_", " ")}</span>
                      <span className="text-muted-foreground">{item.count}</span>
                    </div>
                    <Progress 
                      value={tickets.length > 0 ? (item.count / tickets.length) * 100 : 0} 
                      className={cn(
                        "h-2",
                        item.status === "open" ? "[&>div]:bg-blue-500" :
                        item.status === "in_progress" ? "[&>div]:bg-amber-500" :
                        item.status === "resolved" ? "[&>div]:bg-green-500" :
                        "[&>div]:bg-gray-400"
                      )}
                    />
                  </div>
                ))}

                {(!stats?.ticketsByStatus || stats.ticketsByStatus.length === 0) && (
                  <div className="text-center py-8 text-muted-foreground">
                    <TrendingUp className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p>No ticket data available</p>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Avg. Response Time</span>
                  <span className="font-medium">
                    {stats?.avgResponseTime ? `${Math.round(stats.avgResponseTime / 60)} min` : "N/A"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-lg">Device Status</CardTitle>
                <CardDescription>Your company's assets</CardDescription>
              </div>
              <Link href="/tenant/inventory">
                <Button variant="ghost" size="sm" className="gap-1">
                  View All <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-4 rounded-lg bg-green-50 dark:bg-green-950/30">
                  <p className="text-2xl font-bold text-green-600">{activeDevices.length}</p>
                  <p className="text-xs text-muted-foreground">Active</p>
                </div>
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                  <p className="text-2xl font-bold text-amber-600">{maintenanceDevices.length}</p>
                  <p className="text-xs text-muted-foreground">Maintenance</p>
                </div>
                <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/30">
                  <p className="text-2xl font-bold text-gray-600">{devices.filter((d: any) => d.status === "retired").length}</p>
                  <p className="text-xs text-muted-foreground">Retired</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-lg">Quick Actions</CardTitle>
                <CardDescription>Common tasks</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                <Link href="/tenant/tickets">
                  <Button variant="outline" className="w-full h-auto py-4 flex-col gap-2" data-testid="button-new-ticket">
                    <Ticket className="h-5 w-5" />
                    <span className="text-xs">New Ticket</span>
                  </Button>
                </Link>
                <Link href="/tenant/inventory">
                  <Button variant="outline" className="w-full h-auto py-4 flex-col gap-2" data-testid="button-view-devices">
                    <Laptop className="h-5 w-5" />
                    <span className="text-xs">View Devices</span>
                  </Button>
                </Link>
                <Link href="/tenant/settings">
                  <Button variant="outline" className="w-full h-auto py-4 flex-col gap-2" data-testid="button-settings">
                    <TrendingUp className="h-5 w-5" />
                    <span className="text-xs">Settings</span>
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
