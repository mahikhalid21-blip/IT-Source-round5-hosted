import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { format } from "date-fns";
import { FileText, Search, Loader2, BarChart3, TrendingUp, ShieldAlert, Network, HardDrive, Monitor, AlertTriangle } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";

type CompanyReport = {
  id: string;
  tenantId: string;
  engineerId: string;
  ticketId: string | null;
  title: string;
  category: string;
  severity: string;
  problemDescription: string;
  rootCause: string;
  solution: string;
  recommendations: string;
  status: string;
  attachments: string[] | null;
  createdAt: string;
  updatedAt: string;
};

type ReportStats = {
  totalReports: number;
  byCompany: { tenantId: string; tenantName: string; count: number }[];
  byCategory: { category: string; count: number }[];
  bySeverity: { severity: string; count: number }[];
  monthlyTrend: { month: string; count: number }[];
};

const categoryColors: Record<string, string> = {
  network: "bg-blue-100 text-blue-800 border-blue-200",
  hardware: "bg-orange-100 text-orange-800 border-orange-200",
  software: "bg-purple-100 text-purple-800 border-purple-200",
  security: "bg-red-100 text-red-800 border-red-200",
  other: "bg-gray-100 text-gray-800 border-gray-200",
};

const severityColors: Record<string, string> = {
  low: "bg-green-100 text-green-800 border-green-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  high: "bg-orange-100 text-orange-800 border-orange-200",
  critical: "bg-red-100 text-red-800 border-red-200",
};

const CHART_COLORS = ["#3b82f6", "#f97316", "#8b5cf6", "#ef4444", "#6b7280"];

type Tenant = { id: string; name: string };
type Engineer = { id: string; name: string };

export default function AdminCompanyReports() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [tenantFilter, setTenantFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [viewingReport, setViewingReport] = useState<CompanyReport | null>(null);

  const buildQuery = () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (severityFilter !== "all") params.set("severity", severityFilter);
    if (tenantFilter !== "all") params.set("tenantId", tenantFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return params.toString();
  };

  const { data: reports = [], isLoading } = useQuery<CompanyReport[]>({
    queryKey: ["/api/reports", statusFilter, categoryFilter, severityFilter, tenantFilter, dateFrom, dateTo],
    queryFn: async () => {
      const qs = buildQuery();
      const res = await fetch(`/api/reports${qs ? `?${qs}` : ""}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch reports");
      return res.json();
    },
  });

  const { data: stats } = useQuery<ReportStats>({
    queryKey: ["/api/reports/stats"],
    queryFn: async () => {
      const res = await fetch("/api/reports/stats", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
  });

  const { data: tenants = [] } = useQuery<Tenant[]>({
    queryKey: ["/api/tenants"],
    queryFn: async () => {
      const res = await fetch("/api/tenants", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tenants");
      return res.json();
    },
  });

  const { data: engineers = [] } = useQuery<Engineer[]>({
    queryKey: ["/api/engineers"],
    queryFn: async () => {
      const res = await fetch("/api/engineers", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch engineers");
      return res.json();
    },
  });

  const filteredReports = reports.filter(r => {
    return r.title.toLowerCase().includes(search.toLowerCase()) ||
           r.problemDescription.toLowerCase().includes(search.toLowerCase());
  });

  const getTenantName = (id: string) => {
    const t = tenants.find(t => t.id === id);
    return t?.name || id;
  };

  const getEngineerName = (id: string) => {
    const e = engineers.find(e => e.id === id);
    return e?.name || id;
  };

  return (
    <DashboardLayout isAdmin>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-heading font-bold text-foreground">Company Reports</h1>
          <p className="text-muted-foreground mt-1">Browse and monitor all engineering reports across companies</p>
        </div>

        {/* Statistics Panel */}
        {stats && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card data-testid="stat-total-reports">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Total Reports</p>
                      <p className="text-3xl font-bold">{stats.totalReports}</p>
                    </div>
                    <FileText className="h-8 w-8 text-blue-500 opacity-70" />
                  </div>
                </CardContent>
              </Card>
              <Card data-testid="stat-published-reports">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Published</p>
                      <p className="text-3xl font-bold text-emerald-600">
                        {reports.filter(r => r.status === "published").length}
                      </p>
                    </div>
                    <TrendingUp className="h-8 w-8 text-emerald-500 opacity-70" />
                  </div>
                </CardContent>
              </Card>
              <Card data-testid="stat-critical-reports">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Critical Severity</p>
                      <p className="text-3xl font-bold text-red-600">
                        {(stats.bySeverity.find(s => s.severity === "critical")?.count || 0)}
                      </p>
                    </div>
                    <AlertTriangle className="h-8 w-8 text-red-500 opacity-70" />
                  </div>
                </CardContent>
              </Card>
              <Card data-testid="stat-companies-count">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Companies</p>
                      <p className="text-3xl font-bold">{stats.byCompany.length}</p>
                    </div>
                    <BarChart3 className="h-8 w-8 text-purple-500 opacity-70" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {/* By Category */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">By Category</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {stats.byCategory.map((c, i) => (
                      <div key={c.category} className="flex items-center justify-between">
                        <span className="text-sm capitalize">{c.category}</span>
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${stats.totalReports > 0 ? (c.count / stats.totalReports) * 100 : 0}%`,
                                backgroundColor: CHART_COLORS[i % CHART_COLORS.length]
                              }}
                            />
                          </div>
                          <span className="text-sm font-medium w-6 text-right">{c.count}</span>
                        </div>
                      </div>
                    ))}
                    {stats.byCategory.length === 0 && <p className="text-sm text-muted-foreground">No data</p>}
                  </div>
                </CardContent>
              </Card>

              {/* By Severity */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">By Severity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {["critical", "high", "medium", "low"].map(sev => {
                      const item = stats.bySeverity.find(s => s.severity === sev);
                      if (!item) return null;
                      return (
                        <div key={sev} className="flex items-center justify-between">
                          <Badge variant="outline" className={severityColors[sev]}>{sev}</Badge>
                          <span className="text-sm font-medium">{item.count}</span>
                        </div>
                      );
                    })}
                    {stats.bySeverity.length === 0 && <p className="text-sm text-muted-foreground">No data</p>}
                  </div>
                </CardContent>
              </Card>

              {/* Monthly Trend */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Monthly Trend</CardTitle>
                </CardHeader>
                <CardContent className="h-[120px] p-0 px-2 pb-2">
                  {stats.monthlyTrend.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.monthlyTrend} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                        <XAxis dataKey="month" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                        <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                        <Tooltip formatter={(val) => [val, "Reports"]} labelFormatter={(l) => l} />
                        <Bar dataKey="count" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex items-center justify-center h-full text-sm text-muted-foreground">No trend data</div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Per-Company Report Totals */}
            {stats.byCompany.length > 0 && (
              <Card data-testid="stats-by-company">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Reports per Company</CardTitle>
                  <CardDescription className="text-xs">Total reports documented for each client company</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Company</TableHead>
                        <TableHead className="text-right">Reports</TableHead>
                        <TableHead className="text-right w-[120px]">Share</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.byCompany
                        .sort((a, b) => b.count - a.count)
                        .map((item) => (
                          <TableRow key={item.tenantId} data-testid={`stat-company-row-${item.tenantId}`}>
                            <TableCell className="font-medium">{item.tenantName}</TableCell>
                            <TableCell className="text-right font-bold">{item.count}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center gap-2 justify-end">
                                <div className="w-16 h-2 rounded-full bg-muted overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-blue-500"
                                    style={{ width: `${stats.totalReports > 0 ? (item.count / stats.totalReports) * 100 : 0}%` }}
                                  />
                                </div>
                                <span className="text-xs text-muted-foreground w-8 text-right">
                                  {stats.totalReports > 0 ? Math.round((item.count / stats.totalReports) * 100) : 0}%
                                </span>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Filters */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search reports..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  data-testid="input-search-admin-reports"
                />
              </div>
              <Select value={tenantFilter} onValueChange={setTenantFilter}>
                <SelectTrigger className="w-[160px]" data-testid="select-filter-tenant">
                  <SelectValue placeholder="All Companies" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {tenants.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[140px]" data-testid="select-filter-category">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="network">Network</SelectItem>
                  <SelectItem value="hardware">Hardware</SelectItem>
                  <SelectItem value="software">Software</SelectItem>
                  <SelectItem value="security">Security</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger className="w-[140px]" data-testid="select-filter-severity">
                  <SelectValue placeholder="All Severities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Severities</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[130px]" data-testid="select-filter-report-status">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2 items-center">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">From:</Label>
                <Input
                  type="date"
                  className="w-[140px]"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  data-testid="input-date-from"
                />
              </div>
              <div className="flex gap-2 items-center">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">To:</Label>
                <Input
                  type="date"
                  className="w-[140px]"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  data-testid="input-date-to"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Reports Table */}
        <Card>
          <CardContent className="pt-4">
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>No reports found</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Engineer</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReports.map((report) => (
                    <TableRow
                      key={report.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setViewingReport(report)}
                      data-testid={`admin-report-row-${report.id}`}
                    >
                      <TableCell className="font-medium max-w-[200px] truncate">{report.title}</TableCell>
                      <TableCell className="text-muted-foreground">{getTenantName(report.tenantId)}</TableCell>
                      <TableCell className="text-muted-foreground">{getEngineerName(report.engineerId)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={categoryColors[report.category]}>{report.category}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={severityColors[report.severity]}>{report.severity}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={report.status === "published" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-gray-100 text-gray-700 border-gray-200"}>
                          {report.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(report.createdAt), "MMM d, yyyy")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* View Report Dialog */}
      <Dialog open={!!viewingReport} onOpenChange={(open) => !open && setViewingReport(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          {viewingReport && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <FileText className="h-6 w-6 text-blue-500 mt-1 flex-shrink-0" />
                  <div>
                    <DialogTitle className="text-left">{viewingReport.title}</DialogTitle>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className={categoryColors[viewingReport.category]}>{viewingReport.category}</Badge>
                      <Badge variant="outline" className={severityColors[viewingReport.severity]}>{viewingReport.severity}</Badge>
                      <Badge variant="outline" className={viewingReport.status === "published" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-gray-100 text-gray-700 border-gray-200"}>
                        {viewingReport.status}
                      </Badge>
                    </div>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap gap-4 text-muted-foreground">
                  <span><strong>Company:</strong> {getTenantName(viewingReport.tenantId)}</span>
                  <span><strong>Engineer:</strong> {getEngineerName(viewingReport.engineerId)}</span>
                  <span><strong>Date:</strong> {format(new Date(viewingReport.createdAt), "MMMM d, yyyy")}</span>
                </div>
                <Separator />
                <div className="space-y-1">
                  <p className="font-semibold">Problem Description</p>
                  <p className="text-muted-foreground whitespace-pre-wrap">{viewingReport.problemDescription}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold">Root Cause</p>
                  <p className="text-muted-foreground whitespace-pre-wrap">{viewingReport.rootCause}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold">Solution Applied</p>
                  <p className="text-muted-foreground whitespace-pre-wrap">{viewingReport.solution}</p>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="font-semibold text-amber-800">Recommendations</p>
                  <p className="text-amber-700 whitespace-pre-wrap mt-1">{viewingReport.recommendations}</p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
