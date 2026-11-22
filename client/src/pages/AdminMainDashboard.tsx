import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import DeviceNetworkDiagram from "@/components/DeviceNetworkDiagram";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  Download, 
  Building2, 
  Monitor, 
  Ticket, 
  AlertTriangle, 
  Clock, 
  DollarSign,
  Loader2,
  TrendingUp,
  Lightbulb,
  Users,
  Wrench
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, Tooltip as RechartsTooltip } from "recharts";
import { DashboardWidgets, useWidgetLayout, type WidgetConfig } from "@/components/dashboard/DashboardWidgets";
import { DEFAULT_WIDGETS, renderWidgetContent } from "@/components/dashboard/WidgetContents";

type Company = {
  id: string;
  name: string;
};

type Branch = {
  id: string;
  name: string;
  tenantId: string;
  companyName?: string;
};

type AdminKPIs = {
  activeCompanies: number;
  totalAssets: number;
  openTickets: number;
  overdueTickets: number;
  avgResolutionTime: number;
  totalMaintenanceCost: number;
};

type TopClient = {
  id: string;
  name: string;
  ticketCount: number;
  openTickets: number;
};

type TopTechnician = {
  id: string;
  name: string;
  closedTickets: number;
  avgResolutionTime: number;
};

type TopIssue = {
  category: string;
  count: number;
  avgResolutionTime: number;
};

type ProblemDevice = {
  id: string;
  name: string;
  serialNumber: string;
  companyName: string;
  branchName: string;
  ticketCount: number;
  lastIncident: string;
};

type TicketTrend = {
  date: string;
  count: number;
};

const STATUS_COLORS: Record<string, string> = {
  open: "#ef4444",
  in_progress: "#f59e0b",
  waiting: "#8b5cf6",
  resolved: "#22c55e",
  closed: "#6b7280"
};

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  in_progress: "In Progress",
  waiting: "Waiting",
  resolved: "Resolved",
  closed: "Closed"
};

const CATEGORY_LABELS: Record<string, string> = {
  hardware: "Hardware",
  software: "Software",
  network: "Network",
  printer: "Printer",
  email: "Email",
  security: "Security",
  other: "Other"
};

export default function AdminMainDashboard() {
  const { toast } = useToast();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("ALL");
  const [selectedBranchId, setSelectedBranchId] = useState<string>("ALL");
  const [range, setRange] = useState<number>(30);
  const [isDownloading, setIsDownloading] = useState(false);
  const [widgets, setWidgets] = useWidgetLayout("admin-dashboard-layout", DEFAULT_WIDGETS);

  const { data: companies = [] } = useQuery<Company[]>({
    queryKey: ["/api/admin/filters/companies"],
    queryFn: async () => {
      const res = await fetch("/api/admin/filters/companies", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch companies");
      return res.json();
    }
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["/api/admin/filters/branches", selectedCompanyId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/filters/branches?companyId=${selectedCompanyId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch branches");
      return res.json();
    }
  });

  useEffect(() => {
    setSelectedBranchId("ALL");
  }, [selectedCompanyId]);

  useEffect(() => {
    if (branches.length === 1) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches]);

  const queryParams = `range=${range}&companyId=${selectedCompanyId}&branchId=${selectedBranchId}`;

  const { data: kpis, isLoading: kpisLoading, isError: kpisError } = useQuery<AdminKPIs>({
    queryKey: ["/api/admin/dashboard/kpis", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/kpis?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch KPIs");
      return res.json();
    }
  });

  const { data: ticketStatus = {}, isLoading: statusLoading } = useQuery<Record<string, number>>({
    queryKey: ["/api/admin/dashboard/ticket-status", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/ticket-status?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ticket status");
      return res.json();
    }
  });

  const { data: ticketTrendData, isLoading: trendLoading } = useQuery<{ trend: TicketTrend[], groupByWeek: boolean }>({
    queryKey: ["/api/admin/dashboard/ticket-trend", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/ticket-trend?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ticket trend");
      return res.json();
    }
  });

  const { data: topIssues = [], isLoading: issuesLoading } = useQuery<TopIssue[]>({
    queryKey: ["/api/admin/dashboard/top-issues", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/top-issues?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch top issues");
      return res.json();
    }
  });

  const { data: topClients = [], isLoading: clientsLoading } = useQuery<TopClient[]>({
    queryKey: ["/api/admin/dashboard/top-clients", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/top-clients?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch top clients");
      return res.json();
    }
  });

  const { data: topTechnicians = [], isLoading: techniciansLoading } = useQuery<TopTechnician[]>({
    queryKey: ["/api/admin/dashboard/top-technicians", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/top-technicians?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch top technicians");
      return res.json();
    }
  });

  const { data: problemDevices = [], isLoading: devicesLoading } = useQuery<ProblemDevice[]>({
    queryKey: ["/api/admin/dashboard/problem-devices", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/problem-devices?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch problem devices");
      return res.json();
    }
  });

  const { data: insights = [], isLoading: insightsLoading } = useQuery<string[]>({
    queryKey: ["/api/admin/dashboard/insights", range, selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/insights?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch insights");
      return res.json();
    }
  });

  const { data: filteredDevicesForDiagram = [] } = useQuery<any[]>({
    queryKey: ["/api/admin/dashboard/devices", selectedCompanyId, selectedBranchId],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("companyId", selectedCompanyId);
      params.append("branchId", selectedBranchId);
      const res = await fetch(`/api/admin/all-devices?${params.toString()}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    }
  });

  const deviceTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredDevicesForDiagram.forEach((device: any) => {
      const type = device.type || "other";
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [filteredDevicesForDiagram]);

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    try {
      const res = await fetch(`/api/admin/dashboard/pdf-summary?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to generate PDF");
      
      const blob = await res.blob();
      const contentDisposition = res.headers.get('Content-Disposition');
      let filename = 'admin-dashboard-summary.pdf';
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+)"/);
        if (match) filename = match[1];
      }
      
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      toast({
        title: "PDF Downloaded",
        description: "Your dashboard summary has been downloaded successfully.",
      });
    } catch (error) {
      toast({
        title: "Download Failed",
        description: "Failed to generate PDF. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const pieData = Object.entries(ticketStatus).map(([status, count]) => ({
    name: STATUS_LABELS[status] || status,
    value: count,
    color: STATUS_COLORS[status] || "#6b7280"
  }));

  const ticketTrend = ticketTrendData?.trend || [];
  const groupByWeek = ticketTrendData?.groupByWeek || false;

  const widgetData = {
    kpis,
    kpisLoading,
    kpisError,
    ticketStatus,
    statusLoading,
    ticketTrend,
    trendLoading,
    groupByWeek,
    topIssues,
    issuesLoading,
    topClients,
    clientsLoading,
    topTechnicians,
    techniciansLoading,
    problemDevices,
    devicesLoading,
    insights,
    insightsLoading
  };

  const handleRenderWidget = (widget: WidgetConfig) => {
    return renderWidgetContent(widget, widgetData);
  };

  return (
    <DashboardLayout isAdmin>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground" data-testid="text-page-title">Admin Dashboard</h1>
            <p className="text-muted-foreground mt-1">Operational control and performance overview</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            {companies.length > 1 && (
              <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                <SelectTrigger className="w-[180px]" data-testid="select-company">
                  <SelectValue placeholder="All Companies" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Companies</SelectItem>
                  {companies.map(company => (
                    <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            
            {branches.length > 1 && (
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="w-[180px]" data-testid="select-branch">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Branches</SelectItem>
                  {branches.map(branch => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.companyName ? `${branch.companyName} - ${branch.name}` : branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={String(range)} onValueChange={(v) => setRange(parseInt(v))}>
              <SelectTrigger className="w-[120px]" data-testid="select-range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 Days</SelectItem>
                <SelectItem value="90">90 Days</SelectItem>
              </SelectContent>
            </Select>

            <Button 
              onClick={handleDownloadPDF} 
              disabled={isDownloading}
              data-testid="button-download-pdf"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-2" />
              )}
              Download PDF Summary
            </Button>
          </div>
        </div>

        {/* Device Network Diagram */}
        {filteredDevicesForDiagram.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Device Network Overview</CardTitle>
              <CardDescription>
                {selectedCompanyId === "ALL" 
                  ? "All devices across companies" 
                  : selectedBranchId === "ALL" 
                    ? "Devices for selected company" 
                    : "Devices for selected branch"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center py-4">
              <DeviceNetworkDiagram devices={deviceTypeCounts} size="lg" />
            </CardContent>
          </Card>
        )}

        <DashboardWidgets
          widgets={widgets}
          onWidgetsChange={setWidgets}
          renderWidget={handleRenderWidget}
          availableWidgets={DEFAULT_WIDGETS}
        />
      </div>
    </DashboardLayout>
  );
}
