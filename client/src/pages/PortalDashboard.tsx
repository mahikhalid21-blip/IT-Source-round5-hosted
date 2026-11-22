import DemoNotice from "@/components/DemoNotice";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  Download, 
  Monitor, 
  Network, 
  Ticket, 
  AlertTriangle, 
  Clock, 
  RefreshCw,
  Loader2,
  LogOut,
  Building2,
  TrendingUp,
  Lightbulb
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, Tooltip as RechartsTooltip } from "recharts";
import logoImage from "@/assets/logo.png";

type Branch = {
  id: string;
  name: string;
  tenantId: string;
};

type KPIs = {
  totalAssets: number;
  networkComponents: number;
  openTickets: number;
  overdueTickets: number;
  avgResolutionTime: number;
  repeatIssueDevices: number;
};

type TicketStatus = {
  status: string;
  count: number;
};

type TicketTrend = {
  week: string;
  created: number;
  resolved: number;
};

type TopIssue = {
  category: string;
  count: number;
  avgResolutionTime: number;
};

type ProblemDevice = {
  deviceId: string;
  assetCode: string;
  name: string;
  ticketCount: number;
  lastIncidentDate: string;
};

type PriorityStats = {
  priority: string;
  count: number;
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "#ef4444",
  high: "#f97316",
  medium: "#eab308",
  low: "#22c55e"
};

const STATUS_COLORS: Record<string, string> = {
  open: "#ef4444",
  in_progress: "#f59e0b",
  waiting: "#8b5cf6",
  resolved: "#22c55e",
  closed: "#6b7280"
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

export default function PortalDashboard() {
  const { toast } = useToast();
  const [selectedBranchId, setSelectedBranchId] = useState<string>("ALL");
  const [range, setRange] = useState<number>(30);
  const [isDownloading, setIsDownloading] = useState(false);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["/api/portal/branches"],
    queryFn: async () => {
      const res = await fetch("/api/portal/branches", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch branches");
      return res.json();
    }
  });

  useEffect(() => {
    if (branches.length === 1) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches]);

  const queryParams = `range=${range}&branchId=${selectedBranchId}`;

  const { data: kpis, isLoading: kpisLoading, isError: kpisError } = useQuery<KPIs>({
    queryKey: ["/api/portal/dashboard/kpis", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/kpis?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch KPIs");
      return res.json();
    }
  });

  const { data: ticketStatus = [], isLoading: statusLoading, isError: statusError } = useQuery<TicketStatus[]>({
    queryKey: ["/api/portal/dashboard/ticket-status", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/ticket-status?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ticket status");
      return res.json();
    }
  });

  const { data: ticketTrend = [], isLoading: trendLoading, isError: trendError } = useQuery<TicketTrend[]>({
    queryKey: ["/api/portal/dashboard/ticket-trend", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/ticket-trend?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ticket trend");
      return res.json();
    }
  });

  const { data: topIssues = [], isLoading: issuesLoading, isError: issuesError } = useQuery<TopIssue[]>({
    queryKey: ["/api/portal/dashboard/top-issues", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/top-issues?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch top issues");
      return res.json();
    }
  });

  const { data: problemDevices = [], isLoading: devicesLoading, isError: devicesError } = useQuery<ProblemDevice[]>({
    queryKey: ["/api/portal/dashboard/problem-devices", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/problem-devices?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch problem devices");
      return res.json();
    }
  });

  const { data: insights = [], isLoading: insightsLoading, isError: insightsError } = useQuery<string[]>({
    queryKey: ["/api/portal/dashboard/insights", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/insights?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch insights");
      return res.json();
    }
  });

  const { data: priorityStats = [], isLoading: priorityLoading, isError: priorityError } = useQuery<PriorityStats[]>({
    queryKey: ["/api/portal/dashboard/tickets-by-priority", range, selectedBranchId],
    queryFn: async () => {
      const res = await fetch(`/api/portal/dashboard/tickets-by-priority?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch priority stats");
      return res.json();
    }
  });

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    try {
      const res = await fetch(`/api/portal/dashboard/pdf-summary?${queryParams}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to generate PDF");
      
      const blob = await res.blob();
      const contentDisposition = res.headers.get('Content-Disposition');
      let filename = 'summary-report.pdf';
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
        description: "Your summary report has been downloaded successfully."
      });
    } catch (error) {
      toast({
        title: "Download Failed",
        description: "Failed to download the PDF report. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    localStorage.removeItem("currentUser");
    window.location.href = "/";
  };

  const showBranchDropdown = branches.length > 1;

  const pieData = ticketStatus.filter(s => s.count > 0).map(s => ({
    name: s.status.replace('_', ' ').toUpperCase(),
    value: s.count,
    color: STATUS_COLORS[s.status] || "#9ca3af"
  }));

  const priorityPieData = priorityStats.filter(p => p.count > 0).map(p => ({
    name: p.priority.charAt(0).toUpperCase() + p.priority.slice(1),
    value: p.count,
    color: PRIORITY_COLORS[p.priority] || "#9ca3af"
  }));
  
  const priorityTotal = priorityStats.reduce((sum, p) => sum + p.count, 0);

  const KPICard = ({ label, value, icon: Icon, isLoading, isError, variant }: {
    label: string;
    value: number | string;
    icon: React.ElementType;
    isLoading?: boolean;
    isError?: boolean;
    variant?: 'warning' | 'default';
  }) => (
    <Card className="card-odoo">
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${
            variant === 'warning' ? 'bg-amber-100' : 'bg-primary/10'
          }`}>
            <Icon className={`h-4 w-4 ${variant === 'warning' ? 'text-amber-600' : 'text-primary'}`} />
          </div>
        </div>
        {isLoading ? (
          <div className="h-8 flex items-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <div className="text-sm text-destructive">Error</div>
        ) : (
          <div className={`text-2xl font-bold ${variant === 'warning' && Number(value) > 0 ? 'text-amber-600' : ''}`}>
            {value}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 h-14 bg-card border-b border-border flex items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-3">
          <img src={logoImage} alt="IT Source" className="w-8 h-8 rounded-lg" />
          <div>
            <span className="font-bold text-foreground">IT Source</span>
            <Badge variant="secondary" className="ml-2 text-xs">Client Portal</Badge>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-2 text-muted-foreground hover:text-foreground">
          <LogOut size={16} />
          Logout
        </Button>
      </header>

      <main className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
<DemoNotice />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground" data-testid="text-portal-title">Company Dashboard</h1>
            <p className="text-muted-foreground mt-1">View your IT service metrics and reports</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {showBranchDropdown && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div>
                      <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                        <SelectTrigger className="w-[180px]" data-testid="select-branch">
                          <Building2 className="h-4 w-4 mr-2 text-muted-foreground" />
                          <SelectValue placeholder="Select Branch" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All Branches</SelectItem>
                          {branches.map(branch => (
                            <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>Filter data by branch location</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            <div className="flex rounded-lg border border-border overflow-hidden">
              <Button
                variant={range === 30 ? "default" : "ghost"}
                size="sm"
                className="rounded-none"
                onClick={() => setRange(30)}
                data-testid="button-range-30"
              >
                30 days
              </Button>
              <Button
                variant={range === 90 ? "default" : "ghost"}
                size="sm"
                className="rounded-none border-l"
                onClick={() => setRange(90)}
                data-testid="button-range-90"
              >
                90 days
              </Button>
            </div>

            <Button 
              onClick={handleDownloadPDF} 
              disabled={isDownloading}
              className="gap-2"
              data-testid="button-download-pdf"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Monthly PDF Summary
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <KPICard
            label="Total Assets"
            value={kpis?.totalAssets ?? 0}
            icon={Monitor}
            isLoading={kpisLoading}
            isError={kpisError}
          />
          <KPICard
            label="Network Components"
            value={kpis?.networkComponents ?? 0}
            icon={Network}
            isLoading={kpisLoading}
            isError={kpisError}
          />
          <KPICard
            label="Open Tickets"
            value={kpis?.openTickets ?? 0}
            icon={Ticket}
            isLoading={kpisLoading}
            isError={kpisError}
          />
          <KPICard
            label="Overdue / At Risk"
            value={kpis?.overdueTickets ?? 0}
            icon={AlertTriangle}
            isLoading={kpisLoading}
            isError={kpisError}
            variant={kpis?.overdueTickets && kpis.overdueTickets > 0 ? 'warning' : 'default'}
          />
          <KPICard
            label="Avg Resolution Time"
            value={kpis?.avgResolutionTime ? `${kpis.avgResolutionTime}h` : '0h'}
            icon={Clock}
            isLoading={kpisLoading}
            isError={kpisError}
          />
          <KPICard
            label="Repeat-Issue Devices"
            value={kpis?.repeatIssueDevices ?? 0}
            icon={RefreshCw}
            isLoading={kpisLoading}
            isError={kpisError}
            variant={kpis?.repeatIssueDevices && kpis.repeatIssueDevices > 0 ? 'warning' : 'default'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="card-odoo">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Ticket Status Snapshot</CardTitle>
              <CardDescription>Distribution of tickets by status</CardDescription>
            </CardHeader>
            <CardContent>
              {statusLoading ? (
                <div className="h-[200px] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : statusError ? (
                <div className="h-[200px] flex items-center justify-center text-destructive">
                  Failed to load data
                </div>
              ) : pieData.length === 0 ? (
                <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                  No tickets in this period
                </div>
              ) : (
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="40%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                      <Legend 
                        layout="horizontal" 
                        verticalAlign="bottom" 
                        align="center"
                        wrapperStyle={{ paddingTop: 15 }}
                        formatter={(value, entry: any) => {
                          const item = pieData.find(d => d.name === value);
                          return `${value}: ${item?.value || 0}`;
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="card-odoo">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Ticket Trend</CardTitle>
              <CardDescription>Weekly ticket creation and resolution</CardDescription>
            </CardHeader>
            <CardContent>
              {trendLoading ? (
                <div className="h-[200px] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : trendError ? (
                <div className="h-[200px] flex items-center justify-center text-destructive">
                  Failed to load data
                </div>
              ) : ticketTrend.length === 0 ? (
                <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                  No trend data available
                </div>
              ) : (
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={ticketTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <RechartsTooltip 
                        contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="created" stroke="#ef4444" name="Created" strokeWidth={2} />
                      <Line type="monotone" dataKey="resolved" stroke="#22c55e" name="Resolved" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="card-odoo">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Tickets by Priority
              </CardTitle>
              <CardDescription>Distribution of active tickets by priority</CardDescription>
            </CardHeader>
            <CardContent>
              {priorityLoading ? (
                <div className="h-[200px] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : priorityError ? (
                <div className="h-[200px] flex items-center justify-center text-destructive">
                  Failed to load data
                </div>
              ) : priorityTotal === 0 ? (
                <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                  No priority data available
                </div>
              ) : (
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={priorityPieData}
                        cx="50%"
                        cy="40%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {priorityPieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip 
                        formatter={(value: number, name: string) => [
                          `${value} tickets (${priorityTotal > 0 ? Math.round((value / priorityTotal) * 100) : 0}%)`,
                          name
                        ]}
                      />
                      <Legend 
                        layout="horizontal" 
                        verticalAlign="bottom" 
                        align="center"
                        wrapperStyle={{ paddingTop: 15 }}
                        formatter={(value, entry: any) => {
                          const item = priorityPieData.find(d => d.name === value);
                          return `${value}: ${item?.value || 0}`;
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="card-odoo">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Top Issues
              </CardTitle>
              <CardDescription>Most common issue categories</CardDescription>
            </CardHeader>
            <CardContent>
              {issuesLoading ? (
                <div className="h-[180px] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : issuesError ? (
                <div className="h-[180px] flex items-center justify-center text-destructive">
                  Failed to load data
                </div>
              ) : topIssues.length === 0 ? (
                <div className="h-[180px] flex items-center justify-center text-muted-foreground">
                  No issues in this period
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Count</TableHead>
                      <TableHead className="text-right">Avg Resolution</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topIssues.map((issue, i) => (
                      <TableRow key={i} data-testid={`row-issue-${i}`}>
                        <TableCell className="font-medium">{CATEGORY_LABELS[issue.category] || issue.category}</TableCell>
                        <TableCell className="text-right">{issue.count}</TableCell>
                        <TableCell className="text-right">{issue.avgResolutionTime}h</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card className="card-odoo">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Problem Devices
              </CardTitle>
              <CardDescription>Devices with multiple incidents</CardDescription>
            </CardHeader>
            <CardContent>
              {devicesLoading ? (
                <div className="h-[180px] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : devicesError ? (
                <div className="h-[180px] flex items-center justify-center text-destructive">
                  Failed to load data
                </div>
              ) : problemDevices.length === 0 ? (
                <div className="h-[180px] flex items-center justify-center text-muted-foreground">
                  No problem devices identified
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asset</TableHead>
                      <TableHead className="text-right">Tickets</TableHead>
                      <TableHead className="text-right">Last Incident</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {problemDevices.map((device, i) => (
                      <TableRow key={device.deviceId} data-testid={`row-device-${i}`}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{device.name}</div>
                            <div className="text-xs text-muted-foreground">{device.assetCode}</div>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="destructive">{device.ticketCount}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {new Date(device.lastIncidentDate).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-amber-400" />
              Quick Insights
            </CardTitle>
          </CardHeader>
          <CardContent>
            {insightsLoading ? (
              <div className="flex items-center">
                <Loader2 className="h-4 w-4 animate-spin mr-2 text-muted-foreground" />
                <span className="text-muted-foreground">Loading insights...</span>
              </div>
            ) : insightsError ? (
              <div className="text-destructive">Failed to load insights</div>
            ) : insights.length === 0 ? (
              <div className="text-muted-foreground">No insights available</div>
            ) : (
              <ul className="space-y-2">
                {insights.map((insight, i) => (
                  <li key={i} className="flex items-start gap-2" data-testid={`text-insight-${i}`}>
                    <span className="text-primary font-bold">•</span>
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
