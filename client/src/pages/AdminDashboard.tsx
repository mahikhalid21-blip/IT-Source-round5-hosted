import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import DeviceNetworkDiagram from "@/components/DeviceNetworkDiagram";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, MoreVertical, Lightbulb, Loader2, Sparkles, Building2, Users, Ticket, CheckCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CreateTenantDialog } from "@/components/CreateTenantDialog";
import { api } from "@/lib/api";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { Link } from "wouter";
import { DashboardKPICard } from "@/components/dashboard/DashboardKPICard";
import { TicketsTrendChart } from "@/components/dashboard/TicketsTrendChart";
import { TicketsByPriorityChart, PRIORITY_COLORS } from "@/components/dashboard/TicketsByPriorityChart";

interface AIInsight {
  title: string;
  description: string;
}

interface Tenant {
  id: string;
  name: string;
  status: string;
  joinedAt: string;
}

interface DashboardStats {
  totalCompanies: number;
  activeEngineers: number;
  activeTickets: number;
  resolvedToday: number;
  companiesChange: number;
  ticketsChange: number;
  resolvedChange: number;
}

interface TicketTrendData {
  label: string;
  created: number;
  resolved: number;
}

interface PriorityStats {
  priority: string;
  count: number;
}

export default function AdminDashboard() {
  const { data: insights = [], isLoading: insightsLoading } = useQuery<AIInsight[]>({
    queryKey: ["/api/admin/ai-insights"],
    queryFn: async () => {
      const res = await fetch("/api/admin/ai-insights", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch insights");
      return res.json();
    },
    staleTime: 1000 * 60 * 5,
  });

  const { data: tenants = [], isLoading: tenantsLoading } = useQuery<Tenant[]>({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
  });

  const { data: users = [] } = useQuery<any[]>({
    queryKey: ["/api/users"],
    queryFn: () => api.users.getAll(),
  });

  const { data: devices = [] } = useQuery<any[]>({
    queryKey: ["/api/admin/all-devices"],
    queryFn: async () => {
      const res = await fetch("/api/admin/all-devices", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const { data: dashboardStats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/admin/dashboard-stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/dashboard-stats", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch dashboard stats");
      return res.json();
    },
  });

  const { data: ticketTrend = [], isLoading: trendLoading } = useQuery<TicketTrendData[]>({
    queryKey: ["/api/admin/tickets-trend"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tickets-trend", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tickets trend");
      return res.json();
    },
  });

  const { data: priorityStats = [], isLoading: priorityLoading } = useQuery<PriorityStats[]>({
    queryKey: ["/api/admin/tickets-by-priority"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tickets-by-priority", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch priority stats");
      return res.json();
    },
  });

  const getUserCountForTenant = (tenantId: string) => {
    return users.filter(u => u.tenantId === tenantId).length;
  };

  const deviceTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    devices.forEach((device: any) => {
      const type = device.type || "other";
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [devices]);

  const stats = dashboardStats || {
    totalCompanies: tenants.length,
    activeEngineers: users.filter(u => u.role === 'engineer').length,
    activeTickets: 0,
    resolvedToday: 0,
    companiesChange: 0,
    ticketsChange: 0,
    resolvedChange: 0,
  };

  const priorityChartData = priorityStats.map(p => ({
    name: p.priority,
    value: p.count,
    color: PRIORITY_COLORS[p.priority] || '#6b7280'
  }));

  return (
    <DashboardLayout isAdmin>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Admin Dashboard</h1>
        <p className="text-muted-foreground mt-1">Overview of all companies, engineers, and service metrics</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <DashboardKPICard
          title="Total Companies"
          value={stats.totalCompanies}
          icon={Building2}
          iconBgColor="bg-blue-100"
          iconColor="text-blue-600"
          trend={stats.companiesChange !== 0 ? { value: stats.companiesChange, label: "from last month", isPositive: stats.companiesChange > 0 } : undefined}
          data-testid="kpi-total-companies"
        />
        <DashboardKPICard
          title="Active Engineers"
          value={stats.activeEngineers}
          icon={Users}
          iconBgColor="bg-purple-100"
          iconColor="text-purple-600"
          data-testid="kpi-active-engineers"
        />
        <DashboardKPICard
          title="Active Tickets"
          value={stats.activeTickets}
          icon={Ticket}
          iconBgColor="bg-amber-100"
          iconColor="text-amber-600"
          trend={stats.ticketsChange !== 0 ? { value: stats.ticketsChange, label: "from last month", isPositive: stats.ticketsChange < 0 } : undefined}
          data-testid="kpi-active-tickets"
        />
        <DashboardKPICard
          title="Resolved Today"
          value={stats.resolvedToday}
          icon={CheckCircle}
          iconBgColor="bg-emerald-100"
          iconColor="text-emerald-600"
          trend={stats.resolvedChange !== 0 ? { value: stats.resolvedChange, label: "from last month", isPositive: stats.resolvedChange > 0 } : undefined}
          data-testid="kpi-resolved-today"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <TicketsTrendChart
          data={ticketTrend}
          isLoading={trendLoading}
          data-testid="chart-tickets-trend"
        />
        <TicketsByPriorityChart
          data={priorityChartData}
          isLoading={priorityLoading}
          data-testid="chart-tickets-priority"
        />
      </div>

      <div className="flex justify-end gap-2 mb-6">
        <Button variant="outline">Export Report</Button>
        <CreateTenantDialog />
      </div>

      {devices.length > 0 && (
        <Card className="mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Device Network Overview</CardTitle>
            <CardDescription>Visual representation of all devices across companies</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center py-4">
            <DeviceNetworkDiagram devices={deviceTypeCounts} size="lg" />
          </CardContent>
        </Card>
      )}

      <div className="mb-6">
        <Card className="card-odoo">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" />
              Quick Insights
            </CardTitle>
            <CardDescription>AI-powered recommendations</CardDescription>
          </CardHeader>
          <CardContent>
            {insightsLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : insights.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No insights available
              </div>
            ) : (
              <div className="space-y-3">
                {insights.slice(0, 4).map((insight, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg hover:bg-muted/80 transition-colors">
                    <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Lightbulb className="h-3 w-3 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{insight.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{insight.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="card-odoo">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="text-lg">Company Management</CardTitle>
            <CardDescription>Manage client companies and service status</CardDescription>
          </div>
          <div className="relative w-64">
             <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
             <Input placeholder="Search companies..." className="pl-9" data-testid="input-search-dashboard" />
          </div>
        </CardHeader>
        <CardContent>
          {tenantsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Users</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((tenant) => (
                  <TableRow key={tenant.id} data-testid={`dashboard-row-tenant-${tenant.id}`}>
                    <TableCell className="font-medium">{tenant.name}</TableCell>
                    <TableCell>
                      <Badge variant={tenant.status === 'active' ? 'outline' : 'secondary'} className={tenant.status === 'active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : ''}>
                        {tenant.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>{getUserCountForTenant(tenant.id)}</TableCell>
                    <TableCell>{format(new Date(tenant.joinedAt), "yyyy-MM-dd")}</TableCell>
                    <TableCell className="text-right">
                      <Link href="/admin/tenants">
                        <Button variant="ghost" size="icon">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
                {tenants.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      No companies found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
