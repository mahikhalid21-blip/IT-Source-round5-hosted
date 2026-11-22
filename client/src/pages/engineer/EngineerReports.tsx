import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { format } from "date-fns";
import {
  Plus, Loader2, FileText, Search, Edit, Trash2, Eye, AlertTriangle,
  Network, HardDrive, Monitor, Shield, MoreHorizontal
} from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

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

type Tenant = { id: string; name: string };
type Ticket = { id: string; title: string; tenantId: string };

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

const emptyForm = {
  tenantId: "",
  ticketId: "",
  title: "",
  category: "other",
  severity: "medium",
  problemDescription: "",
  rootCause: "",
  solution: "",
  recommendations: "",
  status: "draft",
  attachments: "",
};

export default function EngineerReports() {
  const currentUser = useCurrentUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [location] = useLocation();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<CompanyReport | null>(null);
  const [viewingReport, setViewingReport] = useState<CompanyReport | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ticketId = params.get("ticketId");
    const tenantId = params.get("tenantId");
    if (ticketId || tenantId) {
      setForm(prev => ({
        ...prev,
        ticketId: ticketId || "",
        tenantId: tenantId || "",
      }));
      setEditingReport(null);
      setIsFormOpen(true);
    }
  }, [location]);

  const { data: reports = [], isLoading } = useQuery<CompanyReport[]>({
    queryKey: ["/api/reports"],
    queryFn: async () => {
      const res = await fetch("/api/reports", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch reports");
      return res.json();
    },
    enabled: !!currentUser,
  });

  const { data: companies = [] } = useQuery<Tenant[]>({
    queryKey: ["/api/engineer/companies"],
    queryFn: async () => {
      const res = await fetch("/api/engineer/companies", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch companies");
      const data: (Tenant | { company: Tenant })[] = await res.json();
      return data.map((d) => ("company" in d && d.company ? d.company : d as Tenant));
    },
    enabled: !!currentUser,
  });

  const { data: tickets = [] } = useQuery<Ticket[]>({
    queryKey: ["/api/engineer/tickets", currentUser?.id],
    queryFn: async () => {
      const res = await fetch(`/api/engineer/tickets/${currentUser?.id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tickets");
      return res.json();
    },
    enabled: !!currentUser?.id,
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof emptyForm) => {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...data,
          ticketId: data.ticketId || null,
          attachments: data.attachments
            ? data.attachments.split(",").map((s: string) => s.trim()).filter(Boolean)
            : null,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create report");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reports"] });
      setIsFormOpen(false);
      setForm({ ...emptyForm });
      toast({ title: "Report Created", description: "Your report has been saved." });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: typeof emptyForm }) => {
      const res = await fetch(`/api/reports/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...data,
          ticketId: data.ticketId || null,
          attachments: data.attachments
            ? data.attachments.split(",").map((s: string) => s.trim()).filter(Boolean)
            : null,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update report");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reports"] });
      setIsFormOpen(false);
      setEditingReport(null);
      setForm({ ...emptyForm });
      toast({ title: "Report Updated", description: "Your report has been updated." });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/reports/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete report");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reports"] });
      toast({ title: "Report Deleted" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleOpenCreate = () => {
    setEditingReport(null);
    setForm({ ...emptyForm });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (report: CompanyReport) => {
    setEditingReport(report);
    setForm({
      tenantId: report.tenantId,
      ticketId: report.ticketId || "",
      title: report.title,
      category: report.category,
      severity: report.severity,
      problemDescription: report.problemDescription,
      rootCause: report.rootCause,
      solution: report.solution,
      recommendations: report.recommendations,
      status: report.status,
      attachments: Array.isArray(report.attachments) ? report.attachments.join(", ") : "",
    });
    setIsFormOpen(true);
  };

  const handleOpenView = (report: CompanyReport) => {
    setViewingReport(report);
    setIsViewOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tenantId) {
      toast({ title: "Validation Error", description: "Please select a company", variant: "destructive" });
      return;
    }
    if (editingReport) {
      updateMutation.mutate({ id: editingReport.id, data: form });
    } else {
      createMutation.mutate(form);
    }
  };

  const filteredReports = reports.filter(r => {
    const matchesSearch = r.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getCompanyName = (tenantId: string) => {
    const c = companies.find(c => c.id === tenantId);
    return c?.name || tenantId;
  };

  return (
    <EngineerLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-cyan-100">My Reports</h1>
            <p className="text-slate-400 mt-1">Document problems you solved at client companies</p>
          </div>
          <Button onClick={handleOpenCreate} className="gap-2 bg-cyan-500 hover:bg-cyan-600 text-white" data-testid="button-new-report">
            <Plus size={16} /> New Report
          </Button>
        </div>

        <Card className="bg-slate-900/50 border-cyan-500/20">
          <CardHeader className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center space-y-0 pb-4">
            <div className="flex items-center gap-2 flex-1 w-full">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search reports..."
                  className="pl-9 bg-slate-800 border-slate-700 text-slate-200"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  data-testid="input-search-reports"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[130px] bg-slate-800 border-slate-700 text-slate-200" data-testid="select-filter-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="font-medium">No reports found</p>
                <p className="text-sm mt-1">Create your first report to document solved problems</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-700">
                    <TableHead className="text-slate-400">Title</TableHead>
                    <TableHead className="text-slate-400">Company</TableHead>
                    <TableHead className="text-slate-400">Category</TableHead>
                    <TableHead className="text-slate-400">Severity</TableHead>
                    <TableHead className="text-slate-400">Status</TableHead>
                    <TableHead className="text-slate-400">Date</TableHead>
                    <TableHead className="text-slate-400 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReports.map((report) => (
                    <TableRow key={report.id} className="border-slate-700 hover:bg-slate-800/50" data-testid={`report-row-${report.id}`}>
                      <TableCell className="text-slate-200 font-medium">{report.title}</TableCell>
                      <TableCell className="text-slate-400">{getCompanyName(report.tenantId)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={categoryColors[report.category]}>
                          {report.category}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={severityColors[report.severity]}>
                          {report.severity}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={report.status === "published" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-700 border-slate-200"}>
                          {report.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-slate-400 text-sm">
                        {format(new Date(report.createdAt), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-1 justify-end">
                          <Button variant="ghost" size="icon" onClick={() => handleOpenView(report)} data-testid={`button-view-report-${report.id}`}>
                            <Eye size={16} className="text-slate-400" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleOpenEdit(report)} data-testid={`button-edit-report-${report.id}`}>
                            <Edit size={16} className="text-slate-400" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" data-testid={`button-delete-report-${report.id}`}>
                                <Trash2 size={16} className="text-red-400" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Report</AlertDialogTitle>
                                <AlertDialogDescription>Are you sure you want to delete this report? This action cannot be undone.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteMutation.mutate(report.id)} className="bg-destructive text-destructive-foreground">
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create/Edit Report Dialog */}
      <Dialog open={isFormOpen} onOpenChange={(open) => { setIsFormOpen(open); if (!open) { setEditingReport(null); setForm({ ...emptyForm }); } }}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingReport ? "Edit Report" : "New Report"}</DialogTitle>
            <DialogDescription>Document a problem you solved at a client company</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="report-company">Company *</Label>
                <Select value={form.tenantId} onValueChange={(v) => setForm({ ...form, tenantId: v })}>
                  <SelectTrigger id="report-company" data-testid="select-report-company">
                    <SelectValue placeholder="Select company..." />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-ticket">Linked Ticket (optional)</Label>
                <Select value={form.ticketId || "none"} onValueChange={(v) => setForm({ ...form, ticketId: v === "none" ? "" : v })}>
                  <SelectTrigger id="report-ticket" data-testid="select-report-ticket">
                    <SelectValue placeholder="No ticket linked" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No ticket linked</SelectItem>
                    {tickets.filter(t => !form.tenantId || t.tenantId === form.tenantId).map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-title">Title *</Label>
              <Input
                id="report-title"
                placeholder="Brief description of the problem resolved"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                data-testid="input-report-title"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Category *</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger data-testid="select-report-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="network">Network</SelectItem>
                    <SelectItem value="hardware">Hardware</SelectItem>
                    <SelectItem value="software">Software</SelectItem>
                    <SelectItem value="security">Security</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Severity *</Label>
                <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                  <SelectTrigger data-testid="select-report-severity">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger data-testid="select-report-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-problem">Problem Description *</Label>
              <Textarea
                id="report-problem"
                placeholder="Describe the problem that was observed..."
                value={form.problemDescription}
                onChange={(e) => setForm({ ...form, problemDescription: e.target.value })}
                required
                rows={3}
                data-testid="textarea-report-problem"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-rootcause">Root Cause Analysis *</Label>
              <Textarea
                id="report-rootcause"
                placeholder="What caused this problem?"
                value={form.rootCause}
                onChange={(e) => setForm({ ...form, rootCause: e.target.value })}
                required
                rows={3}
                data-testid="textarea-report-rootcause"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-solution">Solution Applied *</Label>
              <Textarea
                id="report-solution"
                placeholder="What steps were taken to resolve the problem?"
                value={form.solution}
                onChange={(e) => setForm({ ...form, solution: e.target.value })}
                required
                rows={3}
                data-testid="textarea-report-solution"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-recommendations">Recommendations *</Label>
              <Textarea
                id="report-recommendations"
                placeholder="What can the client do to prevent this from happening again?"
                value={form.recommendations}
                onChange={(e) => setForm({ ...form, recommendations: e.target.value })}
                required
                rows={3}
                data-testid="textarea-report-recommendations"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-attachments">Attachments (URLs, comma-separated)</Label>
              <Input
                id="report-attachments"
                placeholder="https://example.com/file1.pdf, https://example.com/file2.png"
                value={form.attachments}
                onChange={(e) => setForm({ ...form, attachments: e.target.value })}
                data-testid="input-report-attachments"
              />
              <p className="text-xs text-muted-foreground">Enter URLs separated by commas</p>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => { setIsFormOpen(false); setEditingReport(null); setForm({ ...emptyForm }); }}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-report">
                {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingReport ? "Update Report" : "Create Report"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Report Dialog */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          {viewingReport && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <FileText className="h-6 w-6 text-cyan-400 mt-1 flex-shrink-0" />
                  <div>
                    <DialogTitle className="text-left">{viewingReport.title}</DialogTitle>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className={categoryColors[viewingReport.category]}>{viewingReport.category}</Badge>
                      <Badge variant="outline" className={severityColors[viewingReport.severity]}>{viewingReport.severity}</Badge>
                      <Badge variant="outline" className={viewingReport.status === "published" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-700 border-slate-200"}>
                        {viewingReport.status}
                      </Badge>
                    </div>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-4 text-sm">
                <div className="text-muted-foreground">
                  {getCompanyName(viewingReport.tenantId)} · {format(new Date(viewingReport.createdAt), "MMMM d, yyyy")}
                </div>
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
                <div className="space-y-1 p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="font-semibold text-amber-800">Recommendations</p>
                  <p className="text-amber-700 whitespace-pre-wrap">{viewingReport.recommendations}</p>
                </div>
                {viewingReport.attachments && viewingReport.attachments.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold">Attachments</p>
                    <ul className="space-y-1">
                      {viewingReport.attachments.map((url, i) => (
                        <li key={i}>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-sm break-all">
                            {url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </EngineerLayout>
  );
}
