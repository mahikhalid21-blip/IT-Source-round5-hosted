import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { format } from "date-fns";
import { FileText, Search, Loader2, CheckCircle, Network, HardDrive, Shield, Monitor } from "lucide-react";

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

const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  network: Network,
  hardware: HardDrive,
  software: Monitor,
  security: Shield,
  other: FileText,
};

type UserRecord = { id: string; name: string };

export default function TenantReports() {
  const currentUser = useCurrentUser();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [viewingReport, setViewingReport] = useState<CompanyReport | null>(null);

  const { data: reports = [], isLoading } = useQuery<CompanyReport[]>({
    queryKey: ["/api/reports", "tenant"],
    queryFn: async () => {
      const res = await fetch("/api/reports", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch reports");
      return res.json();
    },
    enabled: !!currentUser,
  });

  const { data: engineers = [] } = useQuery<UserRecord[]>({
    queryKey: ["/api/users"],
    queryFn: async () => {
      const res = await fetch("/api/users", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!currentUser,
  });

  const filteredReports = reports.filter(r => {
    const matchesSearch = r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.recommendations.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = categoryFilter === "all" || r.category === categoryFilter;
    const matchesSeverity = severityFilter === "all" || r.severity === severityFilter;
    return matchesSearch && matchesCategory && matchesSeverity;
  });

  const getEngineerName = (id: string) => {
    const e = engineers.find(e => e.id === id);
    return e?.name || "IT Engineer";
  };

  return (
    <DashboardLayout isAdmin={false}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl lg:text-3xl font-heading font-bold text-foreground" data-testid="text-tenant-reports-title">
            IT Reports
          </h1>
          <p className="text-muted-foreground mt-1">View reports from your IT team with recommendations to prevent future issues</p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search reports..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="input-search-tenant-reports"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-[150px]" data-testid="select-tenant-category">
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
            <SelectTrigger className="w-[150px]" data-testid="select-tenant-severity">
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
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredReports.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No reports available</p>
              <p className="text-sm mt-1">Your IT team hasn't published any reports yet</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredReports.map((report) => {
              const CategoryIcon = categoryIcons[report.category] || FileText;
              return (
                <Card
                  key={report.id}
                  className="cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
                  onClick={() => setViewingReport(report)}
                  data-testid={`tenant-report-card-${report.id}`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <CategoryIcon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base leading-snug">{report.title}</CardTitle>
                        <CardDescription className="mt-1 text-xs">
                          {getEngineerName(report.engineerId)} · {format(new Date(report.createdAt), "MMM d, yyyy")}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className={categoryColors[report.category]}>{report.category}</Badge>
                      <Badge variant="outline" className={severityColors[report.severity]}>{report.severity}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-2">{report.problemDescription}</p>
                    {/* Recommendations highlight */}
                    <div className="mt-auto p-3 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="flex items-center gap-1.5 mb-1">
                        <CheckCircle className="h-3.5 w-3.5 text-amber-600" />
                        <span className="text-xs font-semibold text-amber-800">Recommendation</span>
                      </div>
                      <p className="text-xs text-amber-700 line-clamp-3">{report.recommendations}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* View Report Dialog */}
      <Dialog open={!!viewingReport} onOpenChange={(open) => !open && setViewingReport(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          {viewingReport && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10">
                    {(() => {
                      const Icon = categoryIcons[viewingReport.category] || FileText;
                      return <Icon className="h-5 w-5 text-primary" />;
                    })()}
                  </div>
                  <div>
                    <DialogTitle className="text-left">{viewingReport.title}</DialogTitle>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className={categoryColors[viewingReport.category]}>{viewingReport.category}</Badge>
                      <Badge variant="outline" className={severityColors[viewingReport.severity]}>{viewingReport.severity}</Badge>
                    </div>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-4 text-sm">
                <div className="text-muted-foreground">
                  <strong>Engineer:</strong> {getEngineerName(viewingReport.engineerId)} ·{" "}
                  <strong>Date:</strong> {format(new Date(viewingReport.createdAt), "MMMM d, yyyy")}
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
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="h-4 w-4 text-amber-600" />
                    <p className="font-semibold text-amber-800">Recommendations to Prevent Recurrence</p>
                  </div>
                  <p className="text-amber-700 whitespace-pre-wrap">{viewingReport.recommendations}</p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
