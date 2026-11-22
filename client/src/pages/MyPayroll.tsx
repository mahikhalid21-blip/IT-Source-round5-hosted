import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { DollarSign, Loader2, Plus, Minus, Calendar, FileText, Star, Award } from "lucide-react";
import { format } from "date-fns";

export default function MyPayroll() {
  const [selectedPayrollId, setSelectedPayrollId] = useState<string>("");

  const { data: payrollList = [], isLoading } = useQuery({
    queryKey: ["/api/my/payroll"],
    queryFn: async () => {
      const res = await fetch("/api/my/payroll", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const effectivePayrollId = selectedPayrollId || (payrollList.length > 0 ? payrollList[0].id : "");

  const { data: payrollDetail } = useQuery({
    queryKey: ["/api/my/payroll", effectivePayrollId],
    queryFn: async () => {
      const res = await fetch(`/api/my/payroll/${effectivePayrollId}`, { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!effectivePayrollId,
  });

  const { data: evaluations = [] } = useQuery({
    queryKey: ["/api/my/evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/my/evaluations", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const currentPayroll = payrollDetail || (payrollList.length > 0 ? payrollList[0] : null);

  const criteriaList = [
    { key: "criteriaCommitment", label: "Commitment (Discipline & Punctuality)", icon: "⏰" },
    { key: "criteriaSocialIntelligence", label: "Social Intelligence", icon: "🤝" },
    { key: "criteriaLearning", label: "Learning & Development", icon: "📚" },
    { key: "criteriaInnovation", label: "Innovation & Initiative", icon: "💡" },
    { key: "criteriaPerformanceQuality", label: "Performance Quality", icon: "📈" },
  ];
  const calcImpact = (score: number) => (score - 50) * 10;

  const perfColors: Record<string, string> = {
    excellent: "bg-green-100 text-green-800",
    good: "bg-blue-100 text-blue-800",
    average: "bg-yellow-100 text-yellow-800",
    needs_improvement: "bg-orange-100 text-orange-800",
    poor: "bg-red-100 text-red-800",
  };
  const perfLabels: Record<string, string> = {
    excellent: "Excellent", good: "Good", average: "Average",
    needs_improvement: "Needs Improvement", poor: "Poor",
  };

  const formatCurrency = (amount: number | string | undefined) => {
    const numValue = typeof amount === "string" ? parseFloat(amount) : (amount || 0);
    return new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" }).format(numValue || 0);
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Payroll & Evaluations</h1>
          <p className="text-muted-foreground mt-1">View your salary, payment details, and performance evaluations</p>
        </div>
        {payrollList.length > 0 && (
          <Select value={effectivePayrollId} onValueChange={setSelectedPayrollId}>
            <SelectTrigger className="w-[200px]" data-testid="select-month">
              <SelectValue placeholder="Select month" />
            </SelectTrigger>
            <SelectContent>
              {payrollList.map((p: any) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.month ? format(new Date(p.month), "MMMM yyyy") : p.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {!currentPayroll ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center text-muted-foreground" data-testid="empty-payroll">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No payroll records found</p>
              <p className="text-sm">Your payroll information will appear here</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Calendar size={18} /> Payslip Details
              </CardTitle>
              <CardDescription>
                {currentPayroll.month ? format(new Date(currentPayroll.month), "MMMM yyyy") : "Current Period"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <Plus size={14} className="text-green-600" /> Earnings
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                    <span className="text-sm">Base Salary</span>
                    <span className="font-medium" data-testid="base-salary">{formatCurrency(currentPayroll.baseSalary)}</span>
                  </div>
                  {currentPayroll.allowancesList?.map((a: any, i: number) => (
                    <div key={i} className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                      <span className="text-sm">{a.name}</span>
                      <span className="font-medium text-green-600">+{formatCurrency(a.amount)}</span>
                    </div>
                  ))}
                  {!currentPayroll.allowancesList?.length && currentPayroll.allowances && (
                    <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                      <span className="text-sm">Allowances</span>
                      <span className="font-medium text-green-600">+{formatCurrency(currentPayroll.allowances)}</span>
                    </div>
                  )}
                </div>
              </div>
              <Separator />
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <Minus size={14} className="text-red-600" /> Deductions
                </h3>
                {currentPayroll.deductions?.length > 0 ? (
                  <div className="space-y-2">
                    {currentPayroll.deductions.map((d: any, i: number) => (
                      <div key={i} className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                        <span className="text-sm">{d.reason || "Deduction"}</span>
                        <span className="font-medium text-red-600">-{formatCurrency(d.amount)}</span>
                      </div>
                    ))}
                  </div>
                ) : currentPayroll.deductionsTotal ? (
                  <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                    <span className="text-sm">Deductions</span>
                    <span className="font-medium text-red-600">-{formatCurrency(currentPayroll.deductionsTotal)}</span>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-2 px-3">No deductions</p>
                )}
              </div>
              <Separator />
              <div className="flex items-center justify-between py-3 px-4 bg-primary/5 rounded-lg border border-primary/20">
                <span className="font-medium">Net Salary</span>
                <span className="text-xl font-bold text-primary" data-testid="net-salary">{formatCurrency(currentPayroll.netSalary)}</span>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-summary">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <DollarSign size={18} /> Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Earnings</span>
                <span className="font-medium text-green-600">
                  {formatCurrency((parseFloat(currentPayroll.baseSalary) || 0) + (parseFloat(currentPayroll.allowances) || 0))}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Deductions</span>
                <span className="font-medium text-red-600">{formatCurrency(currentPayroll.deductionsTotal)}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-medium">Net Pay</span>
                <span className="font-bold text-primary">{formatCurrency(currentPayroll.netSalary)}</span>
              </div>
              {currentPayroll.status && (
                <>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <span className={`text-sm font-medium ${currentPayroll.status === "paid" ? "text-green-600" : "text-amber-600"}`}>
                      {currentPayroll.status || "Pending"}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Award size={18} /> Evaluations
          </CardTitle>
          <CardDescription>Your performance evaluations and criteria scores</CardDescription>
        </CardHeader>
        <CardContent>
          {evaluations.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground" data-testid="empty-evaluations">
              <Star className="h-10 w-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No evaluations yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              {evaluations.map((ev: any) => {
                const hasCriteria = ev.criteriaCommitment != null;
                return (
                  <div key={ev.id} className="p-4 rounded-lg border space-y-3" data-testid={`eval-${ev.id}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{ev.periodYearMonth}</span>
                      <Badge className={perfColors[ev.performance] || ""}>
                        {perfLabels[ev.performance] || ev.performance}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 10 }, (_, i) => (
                        <Star key={i} size={14}
                          className={i < ev.rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"} />
                      ))}
                      <span className="text-xs ml-1 text-muted-foreground">{ev.rating}/10</span>
                    </div>
                    {ev.strengths && <p className="text-xs text-green-700"><strong>Strengths:</strong> {ev.strengths}</p>}
                    {ev.areasForImprovement && <p className="text-xs text-orange-700"><strong>Improve:</strong> {ev.areasForImprovement}</p>}
                    {ev.comments && <p className="text-xs text-muted-foreground">{ev.comments}</p>}
                    {hasCriteria && (
                      <div className="mt-2 space-y-2 pt-2 border-t">
                        <p className="text-xs font-semibold text-muted-foreground">Evaluation Criteria</p>
                        {criteriaList.map((c) => {
                          const score = ev[c.key] as number | null;
                          if (score == null) return null;
                          const impact = calcImpact(score);
                          return (
                            <div key={c.key} className="space-y-0.5">
                              <div className="flex items-center justify-between text-xs">
                                <span>{c.icon} {c.label}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold">{score}%</span>
                                  <span className={impact >= 0 ? "text-green-600" : "text-red-600"}>
                                    {impact >= 0 ? "+" : ""}{impact} EGP
                                  </span>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-gray-200 rounded overflow-hidden">
                                <div className={`h-full rounded ${score >= 50 ? "bg-green-500" : "bg-red-500"}`} style={{ width: `${score}%` }} />
                              </div>
                            </div>
                          );
                        })}
                        <div className="flex justify-between items-center pt-1 border-t text-xs font-semibold">
                          <span>Total Financial Impact</span>
                          {(() => {
                            const total = criteriaList.reduce((s, c) => s + (ev[c.key] != null ? calcImpact(ev[c.key]) : 0), 0);
                            return <span className={total >= 0 ? "text-green-600" : "text-red-600"}>{total >= 0 ? "+" : ""}{total} EGP</span>;
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
