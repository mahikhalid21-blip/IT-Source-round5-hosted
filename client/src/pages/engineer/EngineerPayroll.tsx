import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { DollarSign, Loader2, Plus, Minus, Calendar, FileText, Star, Award } from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { format } from "date-fns";

export default function EngineerPayroll() {
  const currentUser = useCurrentUser();
  const userId = currentUser?.id || "";
  const [selectedPayrollId, setSelectedPayrollId] = useState<string>("");

  const { data: payrollList = [], isLoading: isLoadingList } = useQuery({
    queryKey: ["/api/engineer/payroll", userId],
    queryFn: () => api.engineer.getPayroll(userId),
    enabled: !!userId,
  });

  const { data: payrollDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ["/api/engineer/payroll", userId, selectedPayrollId],
    queryFn: () => api.engineer.getPayrollById(userId, selectedPayrollId),
    enabled: !!userId && !!selectedPayrollId,
  });

  const { data: evaluations = [] } = useQuery({
    queryKey: ["/api/engineer/evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/engineer/evaluations", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!userId,
  });

  const currentPayroll = selectedPayrollId ? payrollDetail : (payrollList.length > 0 ? payrollList[0] : null);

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
    const numValue = typeof amount === 'string' ? parseFloat(amount) : (amount || 0);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(numValue || 0);
  };

  if (isLoadingList) {
    return (
      <EngineerLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </EngineerLayout>
    );
  }

  return (
    <EngineerLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Payroll & Evaluations</h1>
          <p className="text-muted-foreground mt-1">View your salary, payment details, and performance evaluations</p>
        </div>
        <Select value={selectedPayrollId || payrollList[0]?.id} onValueChange={setSelectedPayrollId}>
          <SelectTrigger className="w-[200px]" data-testid="select-month">
            <SelectValue placeholder="Select month" />
          </SelectTrigger>
          <SelectContent>
            {payrollList.length === 0 ? (
              <SelectItem value="none" disabled>No payroll records</SelectItem>
            ) : (
              payrollList.map((payroll: any) => (
                <SelectItem key={payroll.id} value={payroll.id}>
                  {payroll.month ? format(new Date(payroll.month), "MMMM yyyy") : payroll.id}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {!currentPayroll ? (
        <Card className="card-odoo">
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
          <Card className="card-odoo lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Calendar size={18} />
                    Payslip Details
                  </CardTitle>
                  <CardDescription>
                    {currentPayroll.month ? format(new Date(currentPayroll.month), "MMMM yyyy") : "Current Period"}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <Plus size={14} className="text-green-600" />
                  Earnings
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                    <span className="text-sm">Base Salary</span>
                    <span className="font-medium" data-testid="base-salary">
                      {formatCurrency(currentPayroll.baseSalary)}
                    </span>
                  </div>
                  
                  {currentPayroll.allowances && (
                    typeof currentPayroll.allowances === 'string' || typeof currentPayroll.allowances === 'number' ? (
                      <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg" data-testid="allowance-0">
                        <span className="text-sm">Allowances</span>
                        <span className="font-medium text-green-600">
                          +{formatCurrency(currentPayroll.allowances)}
                        </span>
                      </div>
                    ) : Array.isArray(currentPayroll.allowances) && currentPayroll.allowances.length > 0 ? (
                      <>
                        {currentPayroll.allowances.map((allowance: any, index: number) => (
                          <div 
                            key={index} 
                            className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg"
                            data-testid={`allowance-${index}`}
                          >
                            <span className="text-sm">{allowance.name}</span>
                            <span className="font-medium text-green-600">
                              +{formatCurrency(allowance.amount)}
                            </span>
                          </div>
                        ))}
                      </>
                    ) : null
                  )}
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <Minus size={14} className="text-red-600" />
                  Deductions
                </h3>
                {(() => {
                  const deductionValue = currentPayroll.deductions || currentPayroll.deductionsTotal;
                  if (!deductionValue) {
                    return <p className="text-sm text-muted-foreground py-2 px-3">No deductions</p>;
                  }
                  if (typeof deductionValue === 'string' || typeof deductionValue === 'number') {
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg" data-testid="deduction-0">
                          <span className="text-sm">Deductions</span>
                          <span className="font-medium text-red-600">
                            -{formatCurrency(deductionValue)}
                          </span>
                        </div>
                      </div>
                    );
                  }
                  if (Array.isArray(deductionValue) && deductionValue.length > 0) {
                    return (
                      <div className="space-y-2">
                        {deductionValue.map((deduction: any, index: number) => (
                          <div 
                            key={index} 
                            className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg"
                            data-testid={`deduction-${index}`}
                          >
                            <span className="text-sm">{deduction.name}</span>
                            <span className="font-medium text-red-600">
                              -{formatCurrency(deduction.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  return <p className="text-sm text-muted-foreground py-2 px-3">No deductions</p>;
                })()}
              </div>

              <Separator />

              <div className="flex items-center justify-between py-3 px-4 bg-primary/5 rounded-lg border border-primary/20">
                <span className="font-medium">Net Salary</span>
                <span className="text-xl font-bold text-primary" data-testid="net-salary">
                  {formatCurrency(currentPayroll.netSalary)}
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="card-odoo" data-testid="card-summary">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <DollarSign size={18} />
                  Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Earnings</span>
                  <span className="font-medium text-green-600" data-testid="total-earnings">
                    {formatCurrency(
                      (parseFloat(currentPayroll.baseSalary) || 0) + 
                      (parseFloat(currentPayroll.allowances) || 0)
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Deductions</span>
                  <span className="font-medium text-red-600" data-testid="total-deductions">
                    {formatCurrency(parseFloat(currentPayroll.deductionsTotal) || 0)}
                  </span>
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="font-medium">Net Pay</span>
                  <span className="font-bold text-primary" data-testid="summary-net-pay">
                    {formatCurrency(currentPayroll.netSalary)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="card-odoo">
              <CardHeader>
                <CardTitle className="text-lg">Payment Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <span 
                    className={`text-sm font-medium ${
                      currentPayroll.status === "paid" ? "text-green-600" : "text-amber-600"
                    }`}
                    data-testid="payment-status"
                  >
                    {currentPayroll.status || "Pending"}
                  </span>
                </div>
                {currentPayroll.paymentDate && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Payment Date</span>
                    <span className="text-sm" data-testid="payment-date">
                      {format(new Date(currentPayroll.paymentDate), "MMM d, yyyy")}
                    </span>
                  </div>
                )}
                {currentPayroll.paymentMethod && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Method</span>
                    <span className="text-sm capitalize" data-testid="payment-method">
                      {currentPayroll.paymentMethod}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Card className="card-odoo mt-6">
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
                    {ev.strengths && (
                      <p className="text-xs text-green-700"><strong>Strengths:</strong> {ev.strengths}</p>
                    )}
                    {ev.areasForImprovement && (
                      <p className="text-xs text-orange-700"><strong>Improve:</strong> {ev.areasForImprovement}</p>
                    )}
                    {ev.comments && (
                      <p className="text-xs text-muted-foreground">{ev.comments}</p>
                    )}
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
    </EngineerLayout>
  );
}
