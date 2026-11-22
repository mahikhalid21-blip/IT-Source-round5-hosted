import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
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
import { PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend } from "recharts";
import type { WidgetConfig } from "./DashboardWidgets";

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

interface WidgetDataProps {
  kpis?: {
    activeCompanies: number;
    totalAssets: number;
    openTickets: number;
    overdueTickets: number;
    avgResolutionTime: number;
    totalMaintenanceCost: number;
  };
  kpisLoading?: boolean;
  kpisError?: boolean;
  ticketStatus?: Record<string, number>;
  statusLoading?: boolean;
  ticketTrend?: { date: string; count: number }[];
  trendLoading?: boolean;
  groupByWeek?: boolean;
  topIssues?: { category: string; count: number; avgResolutionTime: number }[];
  issuesLoading?: boolean;
  topClients?: { id: string; name: string; ticketCount: number; openTickets: number }[];
  clientsLoading?: boolean;
  topTechnicians?: { id: string; name: string; closedTickets: number; avgResolutionTime: number }[];
  techniciansLoading?: boolean;
  problemDevices?: { id: string; name: string; serialNumber: string; companyName: string; branchName: string; ticketCount: number; lastIncident: string }[];
  devicesLoading?: boolean;
  insights?: string[];
  insightsLoading?: boolean;
}

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "kpi-companies", type: "kpi", title: "Active Companies", size: "small", visible: true },
  { id: "kpi-assets", type: "kpi", title: "Total Assets", size: "small", visible: true },
  { id: "kpi-open-tickets", type: "kpi", title: "Open Tickets", size: "small", visible: true },
  { id: "kpi-overdue", type: "kpi", title: "Overdue Tickets", size: "small", visible: true },
  { id: "kpi-resolution", type: "kpi", title: "Avg Resolution", size: "small", visible: true },
  { id: "kpi-cost", type: "kpi", title: "Maintenance Cost", size: "small", visible: true },
  { id: "chart-status", type: "chart", title: "Ticket Status", description: "Distribution of tickets by status", size: "medium", visible: true },
  { id: "chart-trend", type: "chart", title: "Ticket Trend", description: "Tickets created over time", size: "medium", visible: true },
  { id: "table-issues", type: "table", title: "Top Issues", description: "Top 5 issue categories", size: "small", visible: true },
  { id: "table-clients", type: "table", title: "Top Clients", description: "Companies with most tickets", size: "small", visible: true },
  { id: "table-technicians", type: "table", title: "Top Technicians", description: "Engineers with most closed tickets", size: "small", visible: true },
  { id: "table-devices", type: "table", title: "Problem Devices", description: "Devices with 2+ tickets", size: "medium", visible: true },
  { id: "insights", type: "insights", title: "Quick Insights", description: "Key observations from the data", size: "medium", visible: true },
];

function KPIWidget({ 
  title, 
  value, 
  icon: Icon, 
  loading, 
  error,
  variant = "default"
}: { 
  title: string; 
  value: string | number; 
  icon: any;
  loading?: boolean;
  error?: boolean;
  variant?: "default" | "warning" | "danger";
}) {
  const gradients = {
    default: "from-primary/8 via-primary/4 to-transparent",
    warning: "from-amber-500/12 via-amber-400/6 to-transparent",
    danger: "from-red-500/12 via-red-400/6 to-transparent"
  };

  const iconChipStyles = {
    default: "bg-gradient-to-br from-primary/20 to-primary/10 text-primary shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]",
    warning: "bg-gradient-to-br from-amber-500/25 to-amber-400/15 text-amber-600 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]",
    danger: "bg-gradient-to-br from-red-500/25 to-red-400/15 text-red-600 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]"
  };

  const accentColors = {
    default: "bg-primary",
    warning: "bg-amber-500",
    danger: "bg-red-500"
  };

  return (
    <CardContent className={`relative p-6 overflow-hidden bg-gradient-to-br ${gradients[variant]} aspect-square flex flex-col items-center justify-center text-center transition-all duration-300 hover:shadow-lg hover:-translate-y-1`}>
      {/* Subtle accent bar */}
      <div className={`absolute top-0 left-0 right-0 h-1 ${accentColors[variant]} opacity-60`} />
      
      {/* Centered icon */}
      <div className={`w-12 h-12 rounded-2xl ${iconChipStyles[variant]} flex items-center justify-center mb-3 transition-transform duration-200`}>
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      </div>
      
      {/* Label */}
      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground/80 mb-1">
        {title}
      </p>
      
      {/* Value */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 h-9">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <span className="text-sm text-destructive font-medium">Error</span>
      ) : (
        <div 
          className="text-3xl font-bold tracking-tight text-foreground"
          data-testid={`kpi-${title.toLowerCase().replace(/\s+/g, '-')}`}
        >
          {value}
        </div>
      )}
    </CardContent>
  );
}

export function renderWidgetContent(widget: WidgetConfig, data: WidgetDataProps): React.ReactNode {
  const { kpis, kpisLoading, kpisError, ticketStatus = {}, statusLoading, ticketTrend = [], trendLoading, groupByWeek, topIssues = [], issuesLoading, topClients = [], clientsLoading, topTechnicians = [], techniciansLoading, problemDevices = [], devicesLoading, insights = [], insightsLoading } = data;

  switch (widget.id) {
    case "kpi-companies":
      return <KPIWidget title="Active Companies" value={kpis?.activeCompanies ?? 0} icon={Building2} loading={kpisLoading} error={kpisError} />;
    
    case "kpi-assets":
      return <KPIWidget title="Total Assets" value={kpis?.totalAssets ?? 0} icon={Monitor} loading={kpisLoading} error={kpisError} />;
    
    case "kpi-open-tickets":
      return <KPIWidget title="Open Tickets" value={kpis?.openTickets ?? 0} icon={Ticket} loading={kpisLoading} error={kpisError} variant={kpis?.openTickets && kpis.openTickets > 0 ? "warning" : "default"} />;
    
    case "kpi-overdue":
      return <KPIWidget title="Overdue Tickets" value={kpis?.overdueTickets ?? 0} icon={AlertTriangle} loading={kpisLoading} error={kpisError} variant={kpis?.overdueTickets && kpis.overdueTickets > 0 ? "danger" : "default"} />;
    
    case "kpi-resolution":
      return <KPIWidget title="Avg Resolution" value={`${kpis?.avgResolutionTime ?? 0}h`} icon={Clock} loading={kpisLoading} error={kpisError} />;
    
    case "kpi-cost":
      return <KPIWidget title="Maintenance Cost" value={`$${(kpis?.totalMaintenanceCost ?? 0).toLocaleString()}`} icon={DollarSign} loading={kpisLoading} error={kpisError} />;
    
    case "chart-status":
      const pieData = Object.entries(ticketStatus).map(([status, count]) => ({
        name: STATUS_LABELS[status] || status,
        value: count,
        color: STATUS_COLORS[status] || "#6b7280"
      }));
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg">Ticket Status</CardTitle>
            <CardDescription>Distribution of tickets by status</CardDescription>
          </CardHeader>
          <CardContent>
            {statusLoading ? (
              <div className="h-[250px] flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : pieData.length === 0 || pieData.every(d => d.value === 0) ? (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No tickets in this period
              </div>
            ) : (
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie 
                      data={pieData} 
                      cx="50%" 
                      cy="40%" 
                      innerRadius={50} 
                      outerRadius={80} 
                      paddingAngle={2} 
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      formatter={(value: number, name: string) => [`${value} tickets`, name]}
                    />
                    <Legend 
                      layout="horizontal" 
                      verticalAlign="bottom" 
                      align="center"
                      wrapperStyle={{ paddingTop: 20 }}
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
        </>
      );
    
    case "chart-trend":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg">Ticket Trend</CardTitle>
            <CardDescription>Tickets created over time ({groupByWeek ? 'weekly' : 'daily'})</CardDescription>
          </CardHeader>
          <CardContent>
            {trendLoading ? (
              <div className="h-[250px] flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : ticketTrend.length === 0 ? (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No ticket data in this period
              </div>
            ) : (
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ticketTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" fontSize={11} tickFormatter={(value) => { const date = new Date(value); return `${date.getMonth() + 1}/${date.getDate()}`; }} />
                    <YAxis fontSize={11} />
                    <RechartsTooltip />
                    <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: "hsl(var(--primary))", strokeWidth: 2, r: 3 }} name="Tickets" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </>
      );
    
    case "table-issues":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Top Issues
            </CardTitle>
            <CardDescription>Top 5 issue categories</CardDescription>
          </CardHeader>
          <CardContent>
            {issuesLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : topIssues.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No issues in this period
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-center">Count</TableHead>
                    <TableHead className="text-right">Avg Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topIssues.map((issue, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{CATEGORY_LABELS[issue.category] || issue.category}</TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{issue.count}</Badge></TableCell>
                      <TableCell className="text-right text-muted-foreground">{issue.avgResolutionTime}h</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </>
      );
    
    case "table-clients":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="h-5 w-5" />
              Top Clients
            </CardTitle>
            <CardDescription>Companies with most tickets</CardDescription>
          </CardHeader>
          <CardContent>
            {clientsLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : topClients.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No client data available
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Company</TableHead>
                    <TableHead className="text-center">Tickets</TableHead>
                    <TableHead className="text-right">Open</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topClients.map((client) => (
                    <TableRow key={client.id}>
                      <TableCell className="font-medium truncate max-w-[120px]">{client.name}</TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{client.ticketCount}</Badge></TableCell>
                      <TableCell className="text-right"><Badge variant={client.openTickets > 0 ? "destructive" : "outline"}>{client.openTickets}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </>
      );
    
    case "table-technicians":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Wrench className="h-5 w-5" />
              Top Technicians
            </CardTitle>
            <CardDescription>Engineers with most closed tickets</CardDescription>
          </CardHeader>
          <CardContent>
            {techniciansLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : topTechnicians.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No technician data available
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Technician</TableHead>
                    <TableHead className="text-center">Closed</TableHead>
                    <TableHead className="text-right">Avg Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topTechnicians.map((tech) => (
                    <TableRow key={tech.id}>
                      <TableCell className="font-medium truncate max-w-[120px]">{tech.name}</TableCell>
                      <TableCell className="text-center"><Badge variant="default">{tech.closedTickets}</Badge></TableCell>
                      <TableCell className="text-right text-muted-foreground">{tech.avgResolutionTime}h</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </>
      );
    
    case "table-devices":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Problem Devices
            </CardTitle>
            <CardDescription>Devices with 2+ tickets in this period</CardDescription>
          </CardHeader>
          <CardContent>
            {devicesLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : problemDevices.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No problem devices identified
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Device</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead className="text-center">Tickets</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {problemDevices.slice(0, 5).map((device) => (
                    <TableRow key={device.id}>
                      <TableCell className="font-medium">
                        <div className="flex flex-col">
                          <span className="truncate max-w-[120px]">{device.name}</span>
                          <span className="text-xs text-muted-foreground">{device.serialNumber}</span>
                        </div>
                      </TableCell>
                      <TableCell className="truncate max-w-[100px]">{device.companyName}</TableCell>
                      <TableCell className="text-center"><Badge variant="destructive">{device.ticketCount}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </>
      );
    
    case "insights":
      return (
        <>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Lightbulb className="h-5 w-5" />
              Quick Insights
            </CardTitle>
            <CardDescription>Key observations from the data</CardDescription>
          </CardHeader>
          <CardContent>
            {insightsLoading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : insights.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                No insights available for this period
              </div>
            ) : (
              <div className="space-y-4">
                {insights.map((insight, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                    <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-medium text-primary">{i + 1}</span>
                    </div>
                    <p className="text-sm text-foreground">{insight}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </>
      );
    
    default:
      return (
        <CardContent className="p-5">
          <p className="text-muted-foreground">Unknown widget type</p>
        </CardContent>
      );
  }
}
