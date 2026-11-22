import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ticket, Star, Building2, Clock, ArrowRight, Loader2, CheckCircle } from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { formatDistanceToNow } from "date-fns";
import { DashboardKPICard } from "@/components/dashboard/DashboardKPICard";
import { TicketsTrendChart } from "@/components/dashboard/TicketsTrendChart";
import { TicketsByPriorityChart, PRIORITY_COLORS } from "@/components/dashboard/TicketsByPriorityChart";

export default function EngineerDashboard() {
  const currentUser = useCurrentUser();
  const userId = currentUser?.id || "";

  const { data: dashboardData, isLoading } = useQuery({
    queryKey: ["/api/engineer/dashboard", userId],
    queryFn: () => api.engineer.getDashboard(userId),
    enabled: !!userId,
  });

  const { data: tickets = [] } = useQuery({
    queryKey: ["/api/engineer/tickets", userId],
    queryFn: () => api.engineer.getTickets(userId),
    enabled: !!userId,
  });

  const { data: ticketTrend = [], isLoading: trendLoading } = useQuery<any[]>({
    queryKey: ["/api/engineer/tickets-trend", userId],
    queryFn: async () => {
      const res = await fetch(`/api/engineer/tickets-trend/${userId}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!userId,
  });

  const openTickets = tickets.filter((t: any) => t.status === "open" || t.status === "in_progress");
  const recentTickets = tickets.slice(0, 5);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const resolvedToday = tickets.filter((t: any) => 
    ['resolved', 'closed'].includes(t.status) && 
    new Date(t.updatedAt) >= today
  ).length;

  const priorityStats = tickets
    .filter((t: any) => ['open', 'in_progress', 'waiting'].includes(t.status))
    .reduce((acc: Record<string, number>, t: any) => {
      const priority = t.priority || 'low';
      acc[priority] = (acc[priority] || 0) + 1;
      return acc;
    }, {});

  const priorityChartData = Object.entries(priorityStats).map(([priority, count]) => ({
    name: priority,
    value: count as number,
    color: PRIORITY_COLORS[priority] || '#6b7280'
  }));

  const getPriorityColor = (priority: string) => {
    switch(priority) {
      case "critical": return "text-red-600 bg-red-50 border-red-200";
      case "high": return "text-orange-600 bg-orange-50 border-orange-200";
      case "medium": return "text-blue-600 bg-blue-50 border-blue-200";
      default: return "text-gray-600 bg-gray-50 border-gray-200";
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case "open": return "bg-blue-500";
      case "in_progress": return "bg-amber-500";
      case "resolved": return "bg-emerald-500";
      case "closed": return "bg-gray-500";
      default: return "bg-gray-500";
    }
  };

  if (isLoading) {
    return (
      <EngineerLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </EngineerLayout>
    );
  }

  const stats = dashboardData || {
    openTickets: openTickets.length,
    averageRating: 0,
    totalCompanies: 0,
  };

  return (
    <EngineerLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Engineer Dashboard</h1>
        <p className="text-muted-foreground mt-1">Welcome back, {currentUser?.name || "IT Representative"}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <DashboardKPICard
          title="Open Tickets"
          value={stats.openTickets}
          icon={Ticket}
          iconBgColor="bg-blue-100"
          iconColor="text-blue-600"
          data-testid="kpi-open-tickets"
        />
        <DashboardKPICard
          title="Average Rating"
          value={stats.averageRating?.toFixed(1) || "0.0"}
          icon={Star}
          iconBgColor="bg-yellow-100"
          iconColor="text-yellow-600"
          data-testid="kpi-rating"
        />
        <DashboardKPICard
          title="Resolved Today"
          value={resolvedToday}
          icon={CheckCircle}
          iconBgColor="bg-emerald-100"
          iconColor="text-emerald-600"
          data-testid="kpi-resolved-today"
        />
        <DashboardKPICard
          title="Companies"
          value={stats.totalCompanies}
          icon={Building2}
          iconBgColor="bg-purple-100"
          iconColor="text-purple-600"
          data-testid="kpi-companies"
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
          isLoading={false}
          data-testid="chart-tickets-priority"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="card-odoo">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Recent Tickets</CardTitle>
                <CardDescription>Your latest assigned tickets</CardDescription>
              </div>
              <Link href="/engineer/tickets">
                <Button variant="ghost" size="sm" className="gap-1" data-testid="link-view-all-tickets">
                  View All <ArrowRight size={14} />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentTickets.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground" data-testid="empty-tickets">
                <Ticket className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>No tickets assigned yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentTickets.map((ticket: any) => (
                  <Link key={ticket.id} href={`/engineer/tickets/${ticket.id}`}>
                    <div 
                      className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                      data-testid={`ticket-row-${ticket.id}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${getStatusColor(ticket.status)}`} />
                        <div>
                          <p className="text-sm font-medium">{ticket.title}</p>
                          {ticket.tenantName && (
                            <p className="text-xs text-muted-foreground mt-0.5" data-testid={`text-tenant-${ticket.id}`}>
                              <Building2 size={10} className="inline mr-1" />
                              {ticket.tenantName}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-1">
                            <Clock size={12} className="text-muted-foreground" />
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline" className={getPriorityColor(ticket.priority)}>
                        {ticket.priority}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="card-odoo">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Quick Actions</CardTitle>
            <CardDescription>Frequently used actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/engineer/tickets">
              <Button variant="outline" className="w-full justify-start gap-3" data-testid="action-view-tickets">
                <Ticket size={18} />
                View All Tickets
              </Button>
            </Link>
            <Link href="/engineer/rating">
              <Button variant="outline" className="w-full justify-start gap-3" data-testid="action-view-ratings">
                <Star size={18} />
                Check My Ratings
              </Button>
            </Link>
            <Link href="/engineer/payroll">
              <Button variant="outline" className="w-full justify-start gap-3" data-testid="action-view-payroll">
                <Building2 size={18} />
                View Payroll
              </Button>
            </Link>
            <Link href="/engineer/companies">
              <Button variant="outline" className="w-full justify-start gap-3" data-testid="action-view-companies">
                <Building2 size={18} />
                My Companies
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </EngineerLayout>
  );
}
