import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  DollarSign, Plus, Trash2, Loader2, Users, Calendar, Star, Send, FileText,
  TrendingUp, TrendingDown, Award, ChevronLeft, ChevronRight, Edit2, Check, X,
  Building2, Ticket, BarChart3
} from "lucide-react";

const fetchOptions = () => ({ credentials: "include" as const });
const API = "/api";

function formatCurrency(amount: string | number, currency = "EGP") {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  return new Intl.NumberFormat("en-EG", { style: "currency", currency }).format(num || 0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function getYearMonthLabel(ym: string) {
  const [y, m] = ym.split("-");
  return `${MONTHS[parseInt(m) - 1]} ${y}`;
}

const performanceLabels: Record<string, { label: string; color: string }> = {
  excellent: { label: "Excellent", color: "bg-green-100 text-green-800" },
  good: { label: "Good", color: "bg-blue-100 text-blue-800" },
  average: { label: "Average", color: "bg-yellow-100 text-yellow-800" },
  needs_improvement: { label: "Needs Improvement", color: "bg-orange-100 text-orange-800" },
  poor: { label: "Poor", color: "bg-red-100 text-red-800" },
};

const CRITERIA_CONFIG = [
  { key: "criteriaCommitment", label: "Commitment", icon: "⏰" },
  { key: "criteriaSocialIntelligence", label: "Social Intelligence", icon: "🤝" },
  { key: "criteriaLearning", label: "Learning", icon: "📚" },
  { key: "criteriaInnovation", label: "Innovation", icon: "💡" },
  { key: "criteriaPerformanceQuality", label: "Performance Quality", icon: "📈" },
] as const;

function calcFinancialImpact(score: number) { return (score - 50) * 10; }

function totalFinancialImpact(ev: any) {
  return CRITERIA_CONFIG.reduce((sum, c) => {
    const score = ev[c.key];
    return sum + (score != null ? calcFinancialImpact(score) : 0);
  }, 0);
}

interface InlineEditFieldProps {
  label: string;
  value: string;
  onSave: (val: string) => void;
  type?: string;
  prefix?: string;
}

function InlineEditField({ label, value, onSave, type = "number", prefix }: InlineEditFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing) {
    return (
      <div className="flex items-center gap-1 group">
        <span>{prefix}{formatCurrency(value)}</span>
        <button
          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
          onClick={() => { setDraft(value); setEditing(true); }}
          data-testid={`btn-edit-${label.toLowerCase().replace(/\s+/g, "-")}`}
        >
          <Edit2 size={12} />
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <Input
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="h-7 w-28 text-sm"
        autoFocus
        data-testid={`input-inline-${label.toLowerCase().replace(/\s+/g, "-")}`}
      />
      <button className="text-green-600" onClick={() => { onSave(draft); setEditing(false); }}>
        <Check size={14} />
      </button>
      <button className="text-red-400" onClick={() => setEditing(false)}>
        <X size={14} />
      </button>
    </div>
  );
}

export default function AdminPayroll() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedSlipId, setSelectedSlipId] = useState("");
  const [viewMode, setViewMode] = useState<"monthly" | "annual">("monthly");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const [showCreateSlip, setShowCreateSlip] = useState(false);
  const [showAddAllowance, setShowAddAllowance] = useState(false);
  const [showAddDeduction, setShowAddDeduction] = useState(false);
  const [showAddEvaluation, setShowAddEvaluation] = useState(false);
  const [editingAllowanceId, setEditingAllowanceId] = useState<string | null>(null);
  const [editingDeductionId, setEditingDeductionId] = useState<string | null>(null);

  const [slipForm, setSlipForm] = useState({
    periodYearMonth: new Date().toISOString().slice(0, 7),
    baseSalary: "",
    allowances: "0",
    deductionsTotal: "0",
    netSalary: "",
    currency: "EGP",
  });

  const [allowanceForm, setAllowanceForm] = useState({ name: "", amount: "" });
  const [deductionForm, setDeductionForm] = useState({ amount: "", reason: "", referenceType: "other" });
  const [editAllowanceDraft, setEditAllowanceDraft] = useState({ name: "", amount: "" });
  const [editDeductionDraft, setEditDeductionDraft] = useState({ amount: "", reason: "" });
  const [absentDays, setAbsentDays] = useState("");

  const [evalForm, setEvalForm] = useState({
    periodYearMonth: new Date().toISOString().slice(0, 7),
    rating: "5",
    performance: "good",
    strengths: "",
    areasForImprovement: "",
    comments: "",
    criteriaCommitment: "50",
    criteriaSocialIntelligence: "50",
    criteriaLearning: "50",
    criteriaInnovation: "50",
    criteriaPerformanceQuality: "50",
  });

  const { data: users = [] } = useQuery({
    queryKey: ["/api/users"],
    queryFn: async () => {
      const res = await fetch(`${API}/users`, fetchOptions());
      if (!res.ok) throw new Error("Failed to fetch users");
      return res.json();
    },
  });

  const employees = users.filter((u: any) => u.role === "engineer" || u.role === "maintenance_manager");

  const { data: payrollSlips = [], isLoading: slipsLoading } = useQuery({
    queryKey: ["/api/admin/payroll-slips", selectedUserId],
    queryFn: async () => {
      const url = selectedUserId
        ? `${API}/admin/payroll-slips?engineerId=${selectedUserId}`
        : `${API}/admin/payroll-slips`;
      const res = await fetch(url, fetchOptions());
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const { data: slipDetail, isLoading: slipDetailLoading } = useQuery({
    queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"],
    queryFn: async () => {
      const [dedsRes, allowsRes] = await Promise.all([
        fetch(`${API}/admin/payroll-slips/${selectedSlipId}/deductions`, fetchOptions()),
        fetch(`${API}/admin/payroll-slips/${selectedSlipId}/allowances`, fetchOptions()),
      ]);
      const deductions = dedsRes.ok ? await dedsRes.json() : [];
      const allowances = allowsRes.ok ? await allowsRes.json() : [];
      return { deductions, allowances };
    },
    enabled: !!selectedSlipId,
  });

  const { data: evaluations = [] } = useQuery({
    queryKey: ["/api/admin/evaluations", selectedUserId],
    queryFn: async () => {
      if (!selectedUserId) return [];
      const res = await fetch(`${API}/admin/evaluations?userId=${selectedUserId}`, fetchOptions());
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedUserId,
  });

  const currentSlip = payrollSlips.find((s: any) => s.id === selectedSlipId);

  const { data: clientPerformance = [], isLoading: clientPerfLoading } = useQuery({
    queryKey: ["/api/admin/payroll-client-performance", selectedUserId, currentSlip?.periodYearMonth],
    queryFn: async () => {
      if (!selectedUserId || !currentSlip?.periodYearMonth) return [];
      const res = await fetch(
        `${API}/admin/payroll-client-performance?engineerId=${selectedUserId}&periodYearMonth=${currentSlip.periodYearMonth}`,
        fetchOptions()
      );
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedUserId && !!currentSlip?.periodYearMonth,
  });

  const { data: annualClientPerformance = [], isLoading: annualClientPerfLoading } = useQuery({
    queryKey: ["/api/admin/payroll-client-performance-annual", selectedUserId, selectedYear],
    queryFn: async () => {
      if (!selectedUserId) return [];
      const res = await fetch(
        `${API}/admin/payroll-client-performance-annual?engineerId=${selectedUserId}&year=${selectedYear}`,
        fetchOptions()
      );
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedUserId && viewMode === "annual",
  });

  const filteredSlips = useMemo(() =>
    payrollSlips.filter((s: any) => !selectedUserId || s.engineerId === selectedUserId),
    [payrollSlips, selectedUserId]
  );

  const sortedSlips = useMemo(() =>
    [...filteredSlips].sort((a: any, b: any) => b.periodYearMonth.localeCompare(a.periodYearMonth)),
    [filteredSlips]
  );

  const annualSlips = useMemo(() =>
    sortedSlips.filter((s: any) => s.periodYearMonth.startsWith(String(selectedYear))),
    [sortedSlips, selectedYear]
  );

  const annualTotals = useMemo(() => {
    const count = annualSlips.length;
    const base = annualSlips.reduce((s: number, sl: any) => s + (parseFloat(sl.baseSalary) || 0), 0);
    const allow = annualSlips.reduce((s: number, sl: any) => s + (parseFloat(sl.allowances) || 0), 0);
    const deduct = annualSlips.reduce((s: number, sl: any) => s + (parseFloat(sl.deductionsTotal) || 0), 0);
    const net = annualSlips.reduce((s: number, sl: any) => s + (parseFloat(sl.netSalary) || 0), 0);
    return {
      base, allow, deduct, net, count,
      avgBase: count > 0 ? base / count : 0,
      avgAllow: count > 0 ? allow / count : 0,
      avgDeduct: count > 0 ? deduct / count : 0,
      avgNet: count > 0 ? net / count : 0,
    };
  }, [annualSlips]);

  const selectedUser = employees.find((u: any) => u.id === selectedUserId);

  const availableYears = useMemo(() => {
    const yearsArr: number[] = filteredSlips.map((s: any) => parseInt(s.periodYearMonth.split("-")[0]));
    const currentYear = new Date().getFullYear();
    yearsArr.push(currentYear);
    return Array.from(new Set(yearsArr)).sort((a, b) => b - a);
  }, [filteredSlips]);

  const createSlipMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`${API}/admin/payroll-slips`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setShowCreateSlip(false);
      setSlipForm({ periodYearMonth: new Date().toISOString().slice(0, 7), baseSalary: "", allowances: "0", deductionsTotal: "0", netSalary: "", currency: "EGP" });
      toast({ title: "Payroll slip created" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateSlipMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await fetch(`${API}/admin/payroll-slips/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      toast({ title: "Payslip updated" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteSlipMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${API}/admin/payroll-slips/${id}`, { method: "DELETE", ...fetchOptions() });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setSelectedSlipId("");
      toast({ title: "Payroll slip deleted" });
    },
  });

  const addAllowanceMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`${API}/admin/payroll-slips/${selectedSlipId}/allowances`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setShowAddAllowance(false);
      setAllowanceForm({ name: "", amount: "" });
      toast({ title: "Allowance added" });
    },
  });

  const updateAllowanceMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await fetch(`${API}/admin/payroll-allowances/${id}?slipId=${selectedSlipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setEditingAllowanceId(null);
      toast({ title: "Allowance updated" });
    },
  });

  const deleteAllowanceMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`${API}/admin/payroll-allowances/${id}?slipId=${selectedSlipId}`, { method: "DELETE", ...fetchOptions() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
    },
  });

  const addDeductionMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`${API}/admin/payroll-slips/${selectedSlipId}/deductions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setShowAddDeduction(false);
      setDeductionForm({ amount: "", reason: "", referenceType: "other" });
      toast({ title: "Deduction added" });
    },
  });

  const updateDeductionMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await fetch(`${API}/admin/payroll-deductions/${id}?slipId=${selectedSlipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
      setEditingDeductionId(null);
      toast({ title: "Deduction updated" });
    },
  });

  const deleteDeductionMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`${API}/admin/payroll-deductions/${id}?slipId=${selectedSlipId}`, { method: "DELETE", ...fetchOptions() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips", selectedSlipId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/payroll-slips"] });
    },
  });

  const createEvaluationMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`${API}/admin/evaluations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...fetchOptions(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/evaluations"] });
      setShowAddEvaluation(false);
      toast({ title: "Evaluation submitted" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteEvaluationMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`${API}/admin/evaluations/${id}`, { method: "DELETE", ...fetchOptions() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/evaluations"] }),
  });

  const handleCreateSlip = () => {
    if (!selectedUserId || !slipForm.baseSalary) {
      toast({ title: "Please select an employee and enter base salary", variant: "destructive" });
      return;
    }
    const base = parseFloat(slipForm.baseSalary) || 0;
    const allowances = parseFloat(slipForm.allowances) || 0;
    const deductions = parseFloat(slipForm.deductionsTotal) || 0;
    createSlipMutation.mutate({
      engineerId: selectedUserId,
      periodYearMonth: slipForm.periodYearMonth,
      baseSalary: slipForm.baseSalary,
      allowances: slipForm.allowances || "0",
      deductionsTotal: slipForm.deductionsTotal || "0",
      netSalary: (base + allowances - deductions).toFixed(2),
      currency: slipForm.currency,
    });
  };

  const handleUpdateBaseSalary = (slip: any, newBase: string) => {
    const base = parseFloat(newBase) || 0;
    const allowances = parseFloat(slip.allowances) || 0;
    const deductions = parseFloat(slip.deductionsTotal) || 0;
    updateSlipMutation.mutate({
      id: slip.id,
      data: {
        baseSalary: newBase,
        netSalary: (base + allowances - deductions).toFixed(2),
      },
    });
  };

  const handleCreateEvaluation = () => {
    if (!selectedUserId) return;
    createEvaluationMutation.mutate({
      userId: selectedUserId,
      ...evalForm,
      rating: parseInt(evalForm.rating),
      criteriaCommitment: parseInt(evalForm.criteriaCommitment),
      criteriaSocialIntelligence: parseInt(evalForm.criteriaSocialIntelligence),
      criteriaLearning: parseInt(evalForm.criteriaLearning),
      criteriaInnovation: parseInt(evalForm.criteriaInnovation),
      criteriaPerformanceQuality: parseInt(evalForm.criteriaPerformanceQuality),
    });
  };

  return (
    <DashboardLayout isAdmin>
      <div className="h-full flex flex-col gap-0">
        <div className="flex items-center justify-between px-1 pb-4">
          <div>
            <h1 className="text-2xl font-bold" data-testid="page-title">Payroll & Evaluations</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Manage salaries, allowances, deductions, and performance reviews</p>
          </div>
        </div>

        <div className="flex gap-6 h-full min-h-0">
          {/* ── Sidebar ── */}
          <aside className="w-64 shrink-0 flex flex-col gap-3">
            <Card className="flex-1 overflow-hidden flex flex-col">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground font-medium uppercase tracking-wide">
                  <Users size={14} /> Employees
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2 overflow-y-auto flex-1">
                {employees.length === 0 ? (
                  <p className="text-xs text-center text-muted-foreground py-4">No employees found</p>
                ) : (
                  <div className="space-y-1">
                    {employees.map((u: any) => (
                      <button
                        key={u.id}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedUserId === u.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                        onClick={() => { setSelectedUserId(u.id); setSelectedSlipId(""); }}
                        data-testid={`btn-select-employee-${u.id}`}
                      >
                        <p className="font-medium truncate">{u.name}</p>
                        <p className={`text-xs truncate ${selectedUserId === u.id ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                          {u.role === "engineer" ? "IT Rep" : "Maint. Mgr"}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </aside>

          {/* ── Main content ── */}
          <div className="flex-1 min-w-0 flex flex-col gap-4 overflow-y-auto pb-8">
            {!selectedUserId ? (
              <Card>
                <CardContent className="py-16">
                  <div className="text-center text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Select an employee from the sidebar</p>
                    <p className="text-sm mt-1">Choose an IT representative or maintenance manager to view payroll</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Header row with employee name and mode switcher */}
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">{selectedUser?.name}</h2>
                    <p className="text-xs text-muted-foreground capitalize">{selectedUser?.role?.replace("_", " ")}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border bg-muted/30 p-1 gap-1">
                      <button
                        className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${viewMode === "monthly" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        onClick={() => setViewMode("monthly")}
                        data-testid="btn-view-monthly"
                      >
                        Monthly
                      </button>
                      <button
                        className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${viewMode === "annual" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        onClick={() => setViewMode("annual")}
                        data-testid="btn-view-annual"
                      >
                        Year Overview
                      </button>
                    </div>
                    <Dialog open={showCreateSlip} onOpenChange={setShowCreateSlip}>
                      <DialogTrigger asChild>
                        <Button size="sm" data-testid="btn-create-slip">
                          <Plus size={14} className="mr-1" /> New Payslip
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Create Payslip — {selectedUser?.name}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label>Period (Year-Month)</Label>
                            <Input type="month" value={slipForm.periodYearMonth}
                              onChange={(e) => setSlipForm({ ...slipForm, periodYearMonth: e.target.value })}
                              data-testid="input-period" />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Base Salary</Label>
                              <Input type="number" placeholder="5000" value={slipForm.baseSalary}
                                onChange={(e) => setSlipForm({ ...slipForm, baseSalary: e.target.value })}
                                data-testid="input-base-salary" />
                            </div>
                            <div>
                              <Label>Currency</Label>
                              <Select value={slipForm.currency} onValueChange={(v) => setSlipForm({ ...slipForm, currency: v })}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="EGP">EGP</SelectItem>
                                  <SelectItem value="USD">USD</SelectItem>
                                  <SelectItem value="SAR">SAR</SelectItem>
                                  <SelectItem value="AED">AED</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Total Allowances</Label>
                              <Input type="number" placeholder="0" value={slipForm.allowances}
                                onChange={(e) => setSlipForm({ ...slipForm, allowances: e.target.value })}
                                data-testid="input-allowances" />
                            </div>
                            <div>
                              <Label>Total Deductions</Label>
                              <Input type="number" placeholder="0" value={slipForm.deductionsTotal}
                                onChange={(e) => setSlipForm({ ...slipForm, deductionsTotal: e.target.value })}
                                data-testid="input-deductions" />
                            </div>
                          </div>
                          <div className="p-3 bg-primary/5 rounded-lg border">
                            <div className="flex justify-between font-medium">
                              <span>Net Salary</span>
                              <span className="text-primary">
                                {formatCurrency(
                                  ((parseFloat(slipForm.baseSalary) || 0) +
                                    (parseFloat(slipForm.allowances) || 0) -
                                    (parseFloat(slipForm.deductionsTotal) || 0)).toFixed(2)
                                )}
                              </span>
                            </div>
                          </div>
                          <Button className="w-full" onClick={handleCreateSlip} disabled={createSlipMutation.isPending}
                            data-testid="btn-submit-slip">
                            {createSlipMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send size={16} className="mr-2" />}
                            Create Payslip
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>

                {/* ── ANNUAL VIEW ── */}
                {viewMode === "annual" && (
                  <>
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <BarChart3 size={16} /> Year Overview
                        </CardTitle>
                        <div className="flex items-center gap-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7"
                            onClick={() => setSelectedYear(y => y - 1)} data-testid="btn-prev-year">
                            <ChevronLeft size={14} />
                          </Button>
                          <span className="text-sm font-semibold w-12 text-center">{selectedYear}</span>
                          <Button size="icon" variant="ghost" className="h-7 w-7"
                            onClick={() => setSelectedYear(y => y + 1)} data-testid="btn-next-year">
                            <ChevronRight size={14} />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {annualSlips.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                          <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                          <p className="text-sm">No payslips for {selectedYear}</p>
                        </div>
                      ) : (
                        <>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Month</TableHead>
                                <TableHead className="text-right">Base</TableHead>
                                <TableHead className="text-right text-green-700">Allowances</TableHead>
                                <TableHead className="text-right text-red-700">Deductions</TableHead>
                                <TableHead className="text-right font-semibold">Net Salary</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {annualSlips.map((slip: any) => (
                                <TableRow
                                  key={slip.id}
                                  className="cursor-pointer hover:bg-muted/40"
                                  onClick={() => { setViewMode("monthly"); setSelectedSlipId(slip.id); }}
                                  data-testid={`annual-row-${slip.id}`}
                                >
                                  <TableCell className="font-medium">{getYearMonthLabel(slip.periodYearMonth)}</TableCell>
                                  <TableCell className="text-right text-sm">{formatCurrency(slip.baseSalary)}</TableCell>
                                  <TableCell className="text-right text-sm text-green-700">+{formatCurrency(slip.allowances)}</TableCell>
                                  <TableCell className="text-right text-sm text-red-700">-{formatCurrency(slip.deductionsTotal)}</TableCell>
                                  <TableCell className="text-right font-semibold text-primary">{formatCurrency(slip.netSalary)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                          <Separator className="my-4" />
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Totals</p>
                              <div className="grid grid-cols-2 gap-2">
                                {[
                                  { label: "Total Base", value: annualTotals.base, cls: "" },
                                  { label: "Total Allowances", value: annualTotals.allow, cls: "text-green-700" },
                                  { label: "Total Deductions", value: annualTotals.deduct, cls: "text-red-700" },
                                  { label: "Total Net", value: annualTotals.net, cls: "text-primary font-bold" },
                                ].map((item) => (
                                  <div key={item.label} className="text-center p-2 bg-muted/30 rounded-lg">
                                    <p className="text-xs text-muted-foreground">{item.label}</p>
                                    <p className={`text-sm font-semibold mt-0.5 ${item.cls}`}>{formatCurrency(item.value)}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Monthly Averages</p>
                              <div className="grid grid-cols-2 gap-2">
                                {[
                                  { label: "Avg Base", value: annualTotals.avgBase, cls: "" },
                                  { label: "Avg Allowances", value: annualTotals.avgAllow, cls: "text-green-700" },
                                  { label: "Avg Deductions", value: annualTotals.avgDeduct, cls: "text-red-700" },
                                  { label: "Avg Net", value: annualTotals.avgNet, cls: "text-primary font-bold" },
                                ].map((item) => (
                                  <div key={item.label} className="text-center p-2 bg-muted/30 rounded-lg">
                                    <p className="text-xs text-muted-foreground">{item.label}</p>
                                    <p className={`text-sm font-semibold mt-0.5 ${item.cls}`}>{formatCurrency(item.value)}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground text-center mt-3">
                            {annualTotals.count} of 12 months — Click a row to view its monthly detail
                          </p>
                        </>
                      )}
                    </CardContent>
                  </Card>

                  {/* Annual Client Performance */}
                  {selectedUserId && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                          <Building2 size={14} /> Client Performance — {selectedYear} Annual Summary
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {annualClientPerfLoading ? (
                          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
                        ) : (annualClientPerformance as any[]).length === 0 ? (
                          <div className="text-center py-6 text-muted-foreground">
                            <Ticket className="h-8 w-8 mx-auto mb-2 opacity-30" />
                            <p className="text-sm">No tickets handled in {selectedYear}</p>
                          </div>
                        ) : (
                          <>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Client</TableHead>
                                  <TableHead className="text-right">Tickets</TableHead>
                                  <TableHead className="text-right">Avg CSAT</TableHead>
                                  <TableHead className="text-right">Billing</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(annualClientPerformance as any[]).map((client: any) => (
                                  <TableRow key={client.tenantId} data-testid={`annual-client-${client.tenantId}`}>
                                    <TableCell>
                                      <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold">
                                          {client.tenantName.charAt(0).toUpperCase()}
                                        </div>
                                        <span className="text-sm font-medium">{client.tenantName}</span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right text-sm">{client.ticketCount}</TableCell>
                                    <TableCell className="text-right text-sm">
                                      {client.avgCsat !== null ? (
                                        <span className="flex items-center justify-end gap-1">
                                          <Star size={10} className="text-yellow-500" />
                                          {client.avgCsat.toFixed(1)}
                                          <span className="text-muted-foreground text-xs">({client.csatCount})</span>
                                        </span>
                                      ) : (
                                        <span className="text-muted-foreground/60 text-xs">—</span>
                                      )}
                                    </TableCell>
                                    <TableCell className="text-right text-sm font-medium">
                                      {parseFloat(client.billingContribution) > 0
                                        ? formatCurrency(client.billingContribution)
                                        : <span className="text-muted-foreground/60">—</span>}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            <div className="mt-3 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                              <span>{(annualClientPerformance as any[]).length} client{(annualClientPerformance as any[]).length !== 1 ? "s" : ""} served in {selectedYear}</span>
                              <span>{(annualClientPerformance as any[]).reduce((s: number, c: any) => s + c.ticketCount, 0)} total tickets</span>
                            </div>
                          </>
                        )}
                      </CardContent>
                    </Card>
                  )}
                  </>
                )}

                {/* ── MONTHLY VIEW ── */}
                {viewMode === "monthly" && (
                  <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                    {/* Month timeline + slip list */}
                    <div className="xl:col-span-2 space-y-3">
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                            <Calendar size={14} /> Payslip History
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-2">
                          {slipsLoading ? (
                            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
                          ) : sortedSlips.length === 0 ? (
                            <div className="text-center py-6 text-muted-foreground" data-testid="empty-payroll">
                              <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                              <p className="text-sm">No payslips yet</p>
                            </div>
                          ) : (
                            <div className="space-y-1 max-h-72 overflow-y-auto">
                              {sortedSlips.map((slip: any) => (
                                <div
                                  key={slip.id}
                                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg border cursor-pointer transition-all ${selectedSlipId === slip.id ? "bg-primary/8 border-primary/40 shadow-sm" : "border-transparent hover:bg-muted/50"}`}
                                  onClick={() => setSelectedSlipId(slip.id)}
                                  data-testid={`slip-${slip.id}`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className={`w-2 h-2 rounded-full ${selectedSlipId === slip.id ? "bg-primary" : "bg-muted-foreground/30"}`} />
                                    <div>
                                      <p className="text-sm font-medium">{getYearMonthLabel(slip.periodYearMonth)}</p>
                                      <p className="text-xs text-muted-foreground">Base {formatCurrency(slip.baseSalary)}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-primary">{formatCurrency(slip.netSalary)}</span>
                                    <Button size="icon" variant="ghost" className="h-6 w-6 text-red-400"
                                      onClick={(e) => { e.stopPropagation(); deleteSlipMutation.mutate(slip.id); }}
                                      data-testid={`btn-delete-slip-${slip.id}`}>
                                      <Trash2 size={12} />
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      {/* Evaluations */}
                      <Card>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between">
                          <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                            <Award size={14} /> Evaluations
                          </CardTitle>
                          <Dialog open={showAddEvaluation} onOpenChange={setShowAddEvaluation}>
                            <DialogTrigger asChild>
                              <Button size="sm" variant="outline" className="h-7 text-xs" data-testid="btn-add-evaluation">
                                <Plus size={12} className="mr-1" /> Evaluate
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-h-[90vh] overflow-y-auto">
                              <DialogHeader>
                                <DialogTitle>Evaluate {selectedUser?.name}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-3">
                                <div>
                                  <Label>Period</Label>
                                  <Input type="month" value={evalForm.periodYearMonth}
                                    onChange={(e) => setEvalForm({ ...evalForm, periodYearMonth: e.target.value })}
                                    data-testid="input-eval-period" />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <Label>Rating (1-10)</Label>
                                    <Input type="number" min="1" max="10" value={evalForm.rating}
                                      onChange={(e) => setEvalForm({ ...evalForm, rating: e.target.value })}
                                      data-testid="input-eval-rating" />
                                  </div>
                                  <div>
                                    <Label>Performance</Label>
                                    <Select value={evalForm.performance} onValueChange={(v) => setEvalForm({ ...evalForm, performance: v })}>
                                      <SelectTrigger data-testid="select-eval-performance"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="excellent">Excellent</SelectItem>
                                        <SelectItem value="good">Good</SelectItem>
                                        <SelectItem value="average">Average</SelectItem>
                                        <SelectItem value="needs_improvement">Needs Improvement</SelectItem>
                                        <SelectItem value="poor">Poor</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                                <div>
                                  <Label>Strengths</Label>
                                  <Textarea placeholder="Employee strengths..." value={evalForm.strengths}
                                    onChange={(e) => setEvalForm({ ...evalForm, strengths: e.target.value })}
                                    data-testid="input-eval-strengths" />
                                </div>
                                <div>
                                  <Label>Areas for Improvement</Label>
                                  <Textarea placeholder="Areas to improve..." value={evalForm.areasForImprovement}
                                    onChange={(e) => setEvalForm({ ...evalForm, areasForImprovement: e.target.value })}
                                    data-testid="input-eval-improvement" />
                                </div>
                                <div>
                                  <Label>Comments</Label>
                                  <Textarea placeholder="Additional comments..." value={evalForm.comments}
                                    onChange={(e) => setEvalForm({ ...evalForm, comments: e.target.value })}
                                    data-testid="input-eval-comments" />
                                </div>
                                <Separator />
                                <div className="space-y-3">
                                  <Label className="text-sm font-semibold">Criteria (0-100%)</Label>
                                  <p className="text-xs text-muted-foreground">50% = breakeven. Below = deduction, above = bonus.</p>
                                  {CRITERIA_CONFIG.map((c) => {
                                    const val = parseInt((evalForm as any)[c.key]) || 0;
                                    const impact = calcFinancialImpact(val);
                                    return (
                                      <div key={c.key} className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <span className="text-xs font-medium">{c.icon} {c.label}</span>
                                          <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold">{val}%</span>
                                            <span className={`text-xs font-medium ${impact >= 0 ? "text-green-600" : "text-red-600"}`}>
                                              {impact >= 0 ? "+" : ""}{impact} EGP
                                            </span>
                                          </div>
                                        </div>
                                        <input type="range" min="0" max="100" value={val}
                                          onChange={(e) => setEvalForm({ ...evalForm, [c.key]: e.target.value })}
                                          className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
                                          data-testid={`slider-${c.key}`} />
                                      </div>
                                    );
                                  })}
                                  <div className="flex justify-between items-center p-2 rounded bg-muted/50 mt-2">
                                    <span className="text-sm font-medium">Total Financial Impact</span>
                                    {(() => {
                                      const total = CRITERIA_CONFIG.reduce((s, c) => s + calcFinancialImpact(parseInt((evalForm as any)[c.key]) || 0), 0);
                                      return (
                                        <span className={`text-sm font-bold ${total >= 0 ? "text-green-600" : "text-red-600"}`} data-testid="text-total-impact">
                                          {total >= 0 ? "+" : ""}{total} EGP
                                        </span>
                                      );
                                    })()}
                                  </div>
                                </div>
                                <Button className="w-full" onClick={handleCreateEvaluation}
                                  disabled={createEvaluationMutation.isPending}
                                  data-testid="btn-submit-evaluation">
                                  {createEvaluationMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Star size={16} className="mr-2" />}
                                  Submit Evaluation
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        </CardHeader>
                        <CardContent className="p-2">
                          {evaluations.length === 0 ? (
                            <div className="text-center py-4 text-muted-foreground">
                              <Star className="h-6 w-6 mx-auto mb-1 opacity-30" />
                              <p className="text-xs">No evaluations yet</p>
                            </div>
                          ) : (
                            <div className="space-y-2 max-h-60 overflow-y-auto">
                              {evaluations.map((ev: any) => (
                                <div key={ev.id} className="px-3 py-2 rounded-lg border text-xs space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="font-medium">{getYearMonthLabel(ev.periodYearMonth)}</span>
                                    <div className="flex items-center gap-1.5">
                                      <Badge className={`text-[10px] px-1.5 py-0 ${performanceLabels[ev.performance]?.color || ""}`}>
                                        {performanceLabels[ev.performance]?.label || ev.performance}
                                      </Badge>
                                      <Button size="icon" variant="ghost" className="h-5 w-5 text-red-400"
                                        onClick={() => deleteEvaluationMutation.mutate(ev.id)}>
                                        <Trash2 size={10} />
                                      </Button>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-0.5">
                                    {Array.from({ length: 10 }, (_, i) => (
                                      <Star key={i} size={9} className={i < ev.rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"} />
                                    ))}
                                    <span className="ml-1 text-muted-foreground">{ev.rating}/10</span>
                                  </div>
                                  {ev.criteriaCommitment != null && (
                                    <div className="pt-1 border-t flex justify-between text-muted-foreground">
                                      <span>Total Impact</span>
                                      {(() => {
                                        const total = totalFinancialImpact(ev);
                                        return <span className={total >= 0 ? "text-green-600 font-medium" : "text-red-600 font-medium"}>{total >= 0 ? "+" : ""}{total} EGP</span>;
                                      })()}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </div>

                    {/* Slip detail panel */}
                    <div className="xl:col-span-3 space-y-3">
                      {!selectedSlipId ? (
                        <Card>
                          <CardContent className="py-16">
                            <div className="text-center text-muted-foreground">
                              <DollarSign className="h-10 w-10 mx-auto mb-2 opacity-30" />
                              <p className="font-medium text-sm">Select a payslip from the timeline</p>
                            </div>
                          </CardContent>
                        </Card>
                      ) : !currentSlip ? null : (
                        <>
                          {/* Payslip detail */}
                          <Card>
                            <CardHeader className="pb-2">
                              <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                  <DollarSign size={16} /> {getYearMonthLabel(currentSlip.periodYearMonth)} Payslip
                                </CardTitle>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400"
                                  onClick={() => deleteSlipMutation.mutate(currentSlip.id)}
                                  data-testid="btn-delete-current-slip">
                                  <Trash2 size={14} />
                                </Button>
                              </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                              {/* Base salary with inline edit */}
                              <div className="p-3 bg-muted/30 rounded-lg flex items-center justify-between">
                                <span className="text-sm text-muted-foreground">Base Salary</span>
                                <InlineEditField
                                  label="base salary"
                                  value={currentSlip.baseSalary}
                                  onSave={(val) => handleUpdateBaseSalary(currentSlip, val)}
                                />
                              </div>

                              <Tabs defaultValue="allowances">
                                <TabsList className="w-full">
                                  <TabsTrigger value="allowances" className="flex-1" data-testid="tab-allowances">
                                    <TrendingUp size={13} className="mr-1 text-green-600" /> Allowances
                                    {slipDetail?.allowances?.length ? (
                                      <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5">{slipDetail.allowances.length}</Badge>
                                    ) : null}
                                  </TabsTrigger>
                                  <TabsTrigger value="deductions" className="flex-1" data-testid="tab-deductions">
                                    <TrendingDown size={13} className="mr-1 text-red-600" /> Deductions
                                    {slipDetail?.deductions?.length ? (
                                      <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5">{slipDetail.deductions.length}</Badge>
                                    ) : null}
                                  </TabsTrigger>
                                </TabsList>

                                <TabsContent value="allowances" className="mt-3">
                                  <div className="flex justify-end mb-2">
                                    <Dialog open={showAddAllowance} onOpenChange={setShowAddAllowance}>
                                      <DialogTrigger asChild>
                                        <Button size="sm" variant="outline" className="h-7 text-xs" data-testid="btn-add-allowance">
                                          <Plus size={12} className="mr-1" /> Add Allowance
                                        </Button>
                                      </DialogTrigger>
                                      <DialogContent>
                                        <DialogHeader><DialogTitle>Add Allowance</DialogTitle></DialogHeader>
                                        <div className="space-y-3">
                                          <div>
                                            <Label>Name</Label>
                                            <Input placeholder="e.g. Transportation, Housing..." value={allowanceForm.name}
                                              onChange={(e) => setAllowanceForm({ ...allowanceForm, name: e.target.value })}
                                              data-testid="input-allowance-name" />
                                          </div>
                                          <div>
                                            <Label>Amount</Label>
                                            <Input type="number" placeholder="500" value={allowanceForm.amount}
                                              onChange={(e) => setAllowanceForm({ ...allowanceForm, amount: e.target.value })}
                                              data-testid="input-allowance-amount" />
                                          </div>
                                          <Button className="w-full" onClick={() => addAllowanceMutation.mutate(allowanceForm)}
                                            disabled={!allowanceForm.name || !allowanceForm.amount}
                                            data-testid="btn-submit-allowance">
                                            Add Allowance
                                          </Button>
                                        </div>
                                      </DialogContent>
                                    </Dialog>
                                  </div>
                                  {slipDetailLoading ? (
                                    <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                                  ) : slipDetail?.allowances?.length === 0 ? (
                                    <p className="text-sm text-center text-muted-foreground py-4">No allowances yet</p>
                                  ) : (
                                    <div className="space-y-1">
                                      {slipDetail?.allowances?.map((a: any) => (
                                        <div key={a.id} className="flex items-center justify-between py-2 px-3 bg-green-50 rounded-lg group">
                                          {editingAllowanceId === a.id ? (
                                            <>
                                              <div className="flex items-center gap-2 flex-1">
                                                <Input
                                                  value={editAllowanceDraft.name}
                                                  onChange={(e) => setEditAllowanceDraft({ ...editAllowanceDraft, name: e.target.value })}
                                                  className="h-7 text-sm flex-1"
                                                  data-testid={`input-edit-allowance-name-${a.id}`}
                                                />
                                                <Input
                                                  type="number"
                                                  value={editAllowanceDraft.amount}
                                                  onChange={(e) => setEditAllowanceDraft({ ...editAllowanceDraft, amount: e.target.value })}
                                                  className="h-7 text-sm w-24"
                                                  data-testid={`input-edit-allowance-amount-${a.id}`}
                                                />
                                              </div>
                                              <div className="flex items-center gap-1 ml-2">
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-green-600"
                                                  onClick={() => updateAllowanceMutation.mutate({ id: a.id, data: editAllowanceDraft })}
                                                  data-testid={`btn-save-allowance-${a.id}`}>
                                                  <Check size={12} />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground"
                                                  onClick={() => setEditingAllowanceId(null)}>
                                                  <X size={12} />
                                                </Button>
                                              </div>
                                            </>
                                          ) : (
                                            <>
                                              <span className="text-sm">{a.name}</span>
                                              <div className="flex items-center gap-1">
                                                <span className="font-medium text-green-700 text-sm">+{formatCurrency(a.amount)}</span>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground"
                                                  onClick={() => { setEditingAllowanceId(a.id); setEditAllowanceDraft({ name: a.name, amount: a.amount }); }}
                                                  data-testid={`btn-edit-allowance-${a.id}`}>
                                                  <Edit2 size={10} />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-red-400"
                                                  onClick={() => deleteAllowanceMutation.mutate(a.id)}
                                                  data-testid={`btn-delete-allowance-${a.id}`}>
                                                  <Trash2 size={10} />
                                                </Button>
                                              </div>
                                            </>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </TabsContent>

                                <TabsContent value="deductions" className="mt-3">
                                  {/* Absence Deduction Quick-Add */}
                                  {currentSlip && (() => {
                                    const baseSal = parseFloat(currentSlip.baseSalary) || 0;
                                    const dailyRate = baseSal / 26;
                                    const days = parseInt(absentDays) || 0;
                                    const total = dailyRate * days;
                                    return (
                                      <div className="mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                        <p className="text-xs font-semibold text-amber-800 mb-2 flex items-center gap-1">
                                          <span>📅</span> Absence Deduction
                                        </p>
                                        <div className="flex items-center gap-2">
                                          <div className="flex-1">
                                            <Label className="text-xs text-muted-foreground">Absent Days (max 26)</Label>
                                            <Input
                                              type="number"
                                              min="1"
                                              max="26"
                                              placeholder="0"
                                              value={absentDays}
                                              onChange={(e) => setAbsentDays(e.target.value)}
                                              className="h-8 text-sm mt-0.5"
                                              data-testid="input-absent-days"
                                            />
                                          </div>
                                          <div className="text-center px-2">
                                            <p className="text-xs text-muted-foreground">Daily Rate</p>
                                            <p className="text-sm font-semibold text-amber-700">{formatCurrency(dailyRate)}</p>
                                          </div>
                                          <div className="text-center px-2">
                                            <p className="text-xs text-muted-foreground">Total Deduction</p>
                                            <p className="text-sm font-bold text-red-600">{formatCurrency(total)}</p>
                                          </div>
                                        </div>
                                        <Button
                                          size="sm"
                                          className="w-full mt-2 h-8 text-xs bg-amber-600 hover:bg-amber-700"
                                          disabled={days < 1 || days > 26 || addDeductionMutation.isPending}
                                          data-testid="btn-apply-absence-deduction"
                                          onClick={() => {
                                            addDeductionMutation.mutate(
                                              {
                                                amount: total.toFixed(2),
                                                reason: `Absence Deduction – ${days} day${days > 1 ? "s" : ""}`,
                                                referenceType: "other",
                                              },
                                              { onSuccess: () => setAbsentDays("") }
                                            );
                                          }}
                                        >
                                          {addDeductionMutation.isPending ? <Loader2 size={12} className="animate-spin mr-1" /> : null}
                                          Apply Absence Deduction
                                        </Button>
                                      </div>
                                    );
                                  })()}

                                  <div className="flex justify-end mb-2">
                                    <Dialog open={showAddDeduction} onOpenChange={setShowAddDeduction}>
                                      <DialogTrigger asChild>
                                        <Button size="sm" variant="outline" className="h-7 text-xs" data-testid="btn-add-deduction">
                                          <Plus size={12} className="mr-1" /> Add Deduction
                                        </Button>
                                      </DialogTrigger>
                                      <DialogContent>
                                        <DialogHeader><DialogTitle>Add Deduction</DialogTitle></DialogHeader>
                                        <div className="space-y-3">
                                          <div>
                                            <Label>Reason</Label>
                                            <Input placeholder="e.g. Tax, Insurance, Late arrival..." value={deductionForm.reason}
                                              onChange={(e) => setDeductionForm({ ...deductionForm, reason: e.target.value })}
                                              data-testid="input-deduction-reason" />
                                          </div>
                                          <div>
                                            <Label>Amount</Label>
                                            <Input type="number" placeholder="200" value={deductionForm.amount}
                                              onChange={(e) => setDeductionForm({ ...deductionForm, amount: e.target.value })}
                                              data-testid="input-deduction-amount" />
                                          </div>
                                          <Button className="w-full" onClick={() => addDeductionMutation.mutate(deductionForm)}
                                            disabled={!deductionForm.reason || !deductionForm.amount}
                                            data-testid="btn-submit-deduction">
                                            Add Deduction
                                          </Button>
                                        </div>
                                      </DialogContent>
                                    </Dialog>
                                  </div>
                                  {slipDetailLoading ? (
                                    <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                                  ) : slipDetail?.deductions?.length === 0 ? (
                                    <p className="text-sm text-center text-muted-foreground py-4">No deductions yet</p>
                                  ) : (
                                    <div className="space-y-1">
                                      {slipDetail?.deductions?.map((d: any) => (
                                        <div key={d.id} className="flex items-center justify-between py-2 px-3 bg-red-50 rounded-lg group">
                                          {editingDeductionId === d.id ? (
                                            <>
                                              <div className="flex items-center gap-2 flex-1">
                                                <Input
                                                  value={editDeductionDraft.reason}
                                                  onChange={(e) => setEditDeductionDraft({ ...editDeductionDraft, reason: e.target.value })}
                                                  className="h-7 text-sm flex-1"
                                                  data-testid={`input-edit-deduction-reason-${d.id}`}
                                                />
                                                <Input
                                                  type="number"
                                                  value={editDeductionDraft.amount}
                                                  onChange={(e) => setEditDeductionDraft({ ...editDeductionDraft, amount: e.target.value })}
                                                  className="h-7 text-sm w-24"
                                                  data-testid={`input-edit-deduction-amount-${d.id}`}
                                                />
                                              </div>
                                              <div className="flex items-center gap-1 ml-2">
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-green-600"
                                                  onClick={() => updateDeductionMutation.mutate({ id: d.id, data: editDeductionDraft })}
                                                  data-testid={`btn-save-deduction-${d.id}`}>
                                                  <Check size={12} />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground"
                                                  onClick={() => setEditingDeductionId(null)}>
                                                  <X size={12} />
                                                </Button>
                                              </div>
                                            </>
                                          ) : (
                                            <>
                                              <span className="text-sm">{d.reason}</span>
                                              <div className="flex items-center gap-1">
                                                <span className="font-medium text-red-700 text-sm">-{formatCurrency(d.amount)}</span>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground"
                                                  onClick={() => { setEditingDeductionId(d.id); setEditDeductionDraft({ reason: d.reason, amount: d.amount }); }}
                                                  data-testid={`btn-edit-deduction-${d.id}`}>
                                                  <Edit2 size={10} />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-red-400"
                                                  onClick={() => deleteDeductionMutation.mutate(d.id)}
                                                  data-testid={`btn-delete-deduction-${d.id}`}>
                                                  <Trash2 size={10} />
                                                </Button>
                                              </div>
                                            </>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </TabsContent>
                              </Tabs>

                              <Separator />

                              {/* Net summary */}
                              <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
                                <div className="grid grid-cols-3 gap-3 text-sm mb-3">
                                  <div className="text-center">
                                    <p className="text-xs text-muted-foreground mb-0.5">Base</p>
                                    <p className="font-semibold">{formatCurrency(currentSlip.baseSalary)}</p>
                                  </div>
                                  <div className="text-center">
                                    <p className="text-xs text-muted-foreground mb-0.5">Allowances</p>
                                    <p className="font-semibold text-green-600">+{formatCurrency(currentSlip.allowances)}</p>
                                  </div>
                                  <div className="text-center">
                                    <p className="text-xs text-muted-foreground mb-0.5">Deductions</p>
                                    <p className="font-semibold text-red-600">-{formatCurrency(currentSlip.deductionsTotal)}</p>
                                  </div>
                                </div>
                                <Separator className="mb-3" />
                                <div className="flex justify-between items-center">
                                  <span className="font-medium text-sm">Net Salary</span>
                                  <span className="text-xl font-bold text-primary" data-testid="text-net-salary">{formatCurrency(currentSlip.netSalary)}</span>
                                </div>
                              </div>
                            </CardContent>
                          </Card>

                          {/* Client Performance Panel */}
                          <Card>
                            <CardHeader className="pb-2">
                              <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                                <Building2 size={14} /> Client Performance — {getYearMonthLabel(currentSlip.periodYearMonth)}
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              {clientPerfLoading ? (
                                <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
                              ) : (clientPerformance as any[]).length === 0 ? (
                                <div className="text-center py-6 text-muted-foreground">
                                  <Ticket className="h-8 w-8 mx-auto mb-2 opacity-30" />
                                  <p className="text-sm">No tickets handled this month</p>
                                  <p className="text-xs mt-1">Ticket assignments will appear here once assigned</p>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {(clientPerformance as any[]).map((client: any) => (
                                    <div key={client.tenantId} className="flex items-center justify-between p-3 border rounded-lg" data-testid={`client-perf-${client.tenantId}`}>
                                      <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                                          {client.tenantName.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                          <p className="text-sm font-medium">{client.tenantName}</p>
                                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                                            <span className="flex items-center gap-1">
                                              <Ticket size={10} /> {client.ticketCount} ticket{client.ticketCount !== 1 ? "s" : ""}
                                            </span>
                                            {client.avgCsat !== null ? (
                                              <span className="flex items-center gap-1">
                                                <Star size={10} className="text-yellow-500" />
                                                {client.avgCsat.toFixed(1)} avg CSAT ({client.csatCount} rated)
                                              </span>
                                            ) : (
                                              <span className="text-muted-foreground/60">No CSAT yet</span>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                      {parseFloat(client.billingContribution) > 0 && (
                                        <div className="text-right">
                                          <p className="text-xs text-muted-foreground">Billing</p>
                                          <p className="text-sm font-semibold text-primary">{formatCurrency(client.billingContribution)}</p>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                  <div className="pt-2 border-t flex items-center justify-between text-xs text-muted-foreground">
                                    <span>{(clientPerformance as any[]).length} client{(clientPerformance as any[]).length !== 1 ? "s" : ""} served</span>
                                    <span>{(clientPerformance as any[]).reduce((s: number, c: any) => s + c.ticketCount, 0)} total tickets</span>
                                  </div>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
