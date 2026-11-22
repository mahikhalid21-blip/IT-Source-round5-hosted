import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import DOMPurify from "dompurify";
import jsPDF from "jspdf";
import DashboardLayout from "@/components/layout/DashboardLayout";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  FileText,
  Plus,
  Trash2,
  Loader2,
  Download,
  RotateCcw,
  Sparkles,
  Copy,
  Check,
} from "lucide-react";

type Tenant = { id: string; name: string };

function ReportPreview({
  report,
  metadata,
  isLoading,
}: {
  report: string;
  metadata: any;
  isLoading: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const renderMarkdown = (text: string): string => {
    return text
      .replace(/^### (.*$)/gim, '<h3 class="text-lg font-semibold mt-6 mb-2">$1</h3>')
      .replace(/^## (.*$)/gim, '<h2 class="text-xl font-bold mt-8 mb-3 text-primary">$1</h2>')
      .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold mt-8 mb-4">$1</h1>')
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/^- (.*$)/gim, '<li class="ml-4 mb-1 list-disc">$1</li>')
      .replace(/^\d+\. (.*$)/gim, '<li class="ml-4 mb-1 list-decimal">$1</li>')
      .replace(/^---$/gim, '<hr class="my-4 border-border" />')
      .replace(/\n\n/g, '</p><p class="mb-3 leading-relaxed">')
      .replace(/\n/g, "<br />");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      toast({ title: "Copied", description: "Report copied to clipboard." });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Error", description: "Failed to copy.", variant: "destructive" });
    }
  };

  const handleDownload = () => {
    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      const addPage = () => {
        doc.addPage();
        y = margin;
      };

      const checkPageBreak = (needed: number) => {
        if (y + needed > pageHeight - margin) {
          addPage();
        }
      };

      const lines = report.split("\n");
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          y += 4;
          continue;
        }

        if (trimmed.startsWith("# ")) {
          checkPageBreak(14);
          doc.setFontSize(18);
          doc.setFont("helvetica", "bold");
          const wrapped = doc.splitTextToSize(trimmed.replace(/^# /, ""), contentWidth);
          doc.text(wrapped, margin, y);
          y += wrapped.length * 8 + 4;
        } else if (trimmed.startsWith("## ")) {
          checkPageBreak(12);
          doc.setFontSize(14);
          doc.setFont("helvetica", "bold");
          const wrapped = doc.splitTextToSize(trimmed.replace(/^## /, ""), contentWidth);
          doc.text(wrapped, margin, y);
          y += wrapped.length * 7 + 3;
        } else if (trimmed.startsWith("### ")) {
          checkPageBreak(10);
          doc.setFontSize(12);
          doc.setFont("helvetica", "bold");
          const wrapped = doc.splitTextToSize(trimmed.replace(/^### /, ""), contentWidth);
          doc.text(wrapped, margin, y);
          y += wrapped.length * 6 + 2;
        } else if (trimmed === "---") {
          checkPageBreak(6);
          doc.setDrawColor(200, 200, 200);
          doc.line(margin, y, pageWidth - margin, y);
          y += 6;
        } else if (trimmed.startsWith("- ") || trimmed.match(/^\d+\.\s/)) {
          checkPageBreak(8);
          doc.setFontSize(11);
          doc.setFont("helvetica", "normal");
          const bullet = trimmed.startsWith("- ") ? "\u2022 " : "";
          const text = trimmed.replace(/^[-]\s/, "").replace(/^\d+\.\s/, "");
          const prefix = trimmed.match(/^\d+\.\s/) ? trimmed.match(/^\d+\.\s/)![0] : bullet;
          const wrapped = doc.splitTextToSize(prefix + text, contentWidth - 6);
          doc.text(wrapped, margin + 6, y);
          y += wrapped.length * 5.5 + 1.5;
        } else {
          checkPageBreak(8);
          doc.setFontSize(11);
          const clean = trimmed.replace(/\*\*(.*?)\*\*/g, "$1").replace(/\*(.*?)\*/g, "$1");
          const hasBold = trimmed.includes("**");

          if (hasBold && trimmed.match(/^\*\*[^*]+\*\*:/)) {
            const parts = trimmed.match(/^\*\*([^*]+)\*\*:\s*(.*)/);
            if (parts) {
              doc.setFont("helvetica", "bold");
              const labelWidth = doc.getTextWidth(parts[1] + ": ");
              doc.text(parts[1] + ": ", margin, y);
              doc.setFont("helvetica", "normal");
              const remaining = doc.splitTextToSize(parts[2], contentWidth - labelWidth);
              doc.text(remaining, margin + labelWidth, y);
              y += remaining.length * 5.5 + 1.5;
            } else {
              doc.setFont("helvetica", "normal");
              const wrapped = doc.splitTextToSize(clean, contentWidth);
              doc.text(wrapped, margin, y);
              y += wrapped.length * 5.5 + 1.5;
            }
          } else {
            doc.setFont("helvetica", "normal");
            const wrapped = doc.splitTextToSize(clean, contentWidth);
            doc.text(wrapped, margin, y);
            y += wrapped.length * 5.5 + 1.5;
          }
        }
      }

      const fileName = `Report_${metadata?.clientName || "Report"}_${metadata?.visitDate || "date"}.pdf`;
      doc.save(fileName);
      toast({ title: "Downloaded", description: "Report saved as PDF." });
    } catch {
      toast({ title: "Error", description: "Failed to generate PDF.", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <Card className="h-full min-h-[400px] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
          <div>
            <p className="font-medium">Generating report...</p>
            <p className="text-sm text-muted-foreground">AI is writing a professional report from your notes.</p>
          </div>
        </div>
      </Card>
    );
  }

  if (!report) {
    return (
      <Card className="h-full min-h-[400px] flex items-center justify-center">
        <div className="text-center space-y-3 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto opacity-30" />
          <div>
            <p className="font-medium">Report Preview</p>
            <p className="text-sm">Fill in the form and click "Generate Report" to see your professional report here.</p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <CardTitle className="text-lg">Generated Report</CardTitle>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy} data-testid="button-copy-report">
            {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownload} data-testid="button-download-report">
            <Download className="h-4 w-4 mr-1" /> PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {metadata && (
          <div className="bg-muted/50 rounded-lg p-3 mb-4 text-sm grid grid-cols-2 gap-2">
            <div><span className="text-muted-foreground">Client:</span> <strong>{metadata.clientName}</strong></div>
            <div><span className="text-muted-foreground">Project:</span> <strong>{metadata.projectName}</strong></div>
            <div><span className="text-muted-foreground">Engineer:</span> <strong>{metadata.engineerName}</strong></div>
            <div><span className="text-muted-foreground">Date:</span> <strong>{metadata.visitDate}</strong></div>
          </div>
        )}
        <div
          className="prose prose-sm max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(renderMarkdown(report)) }}
          data-testid="text-report-content"
        />
      </CardContent>
    </Card>
  );
}

export default function ReportGenerator() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const isAdmin = currentUser?.isSystemAdmin || currentUser?.role === "admin";
  const isEngineer = currentUser?.isEngineer || currentUser?.role === "engineer";

  const [clientName, setClientName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [engineerName, setEngineerName] = useState(currentUser?.name || "");
  const [visitDate, setVisitDate] = useState(new Date().toISOString().split("T")[0]);
  const [visitType, setVisitType] = useState("maintenance");
  const [summary, setSummary] = useState("");
  const [keyPoints, setKeyPoints] = useState([""]);
  const [recommendations, setRecommendations] = useState([""]);
  const [generatedReport, setGeneratedReport] = useState("");
  const [reportMetadata, setReportMetadata] = useState<any>(null);

  const { data: tenants = [] } = useQuery<Tenant[]>({
    queryKey: ["/api/tenants"],
    queryFn: async () => {
      const res = await fetch("/api/tenants", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isAdmin,
  });

  const generateMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch("/api/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to generate report");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setGeneratedReport(data.report);
      setReportMetadata(data.metadata);
      toast({ title: "Report Generated", description: "Your professional report is ready." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !projectName || !engineerName || !summary) {
      toast({ title: "Missing Fields", description: "Please fill in all required fields.", variant: "destructive" });
      return;
    }
    generateMutation.mutate({
      clientName,
      projectName,
      engineerName,
      visitDate,
      visitType,
      summary,
      keyPoints: keyPoints.filter((k) => k.trim()),
      recommendations: recommendations.filter((r) => r.trim()),
    });
  };

  const addKeyPoint = () => setKeyPoints([...keyPoints, ""]);
  const removeKeyPoint = (i: number) => setKeyPoints(keyPoints.filter((_, idx) => idx !== i));
  const updateKeyPoint = (i: number, v: string) => setKeyPoints(keyPoints.map((k, idx) => (idx === i ? v : k)));

  const addRecommendation = () => setRecommendations([...recommendations, ""]);
  const removeRecommendation = (i: number) => setRecommendations(recommendations.filter((_, idx) => idx !== i));
  const updateRecommendation = (i: number, v: string) => setRecommendations(recommendations.map((r, idx) => (idx === i ? v : r)));

  const resetForm = () => {
    setClientName("");
    setProjectName("");
    setEngineerName(currentUser?.name || "");
    setVisitDate(new Date().toISOString().split("T")[0]);
    setVisitType("maintenance");
    setSummary("");
    setKeyPoints([""]);
    setRecommendations([""]);
    setGeneratedReport("");
    setReportMetadata(null);
  };

  const content = (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary/10 rounded-lg">
          <FileText className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">AI Report Generator</h1>
          <p className="text-muted-foreground">Generate professional technical visit reports with AI</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Visit Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="clientName">Client / Company *</Label>
                  {isAdmin && tenants.length > 0 ? (
                    <Select value={clientName} onValueChange={setClientName}>
                      <SelectTrigger data-testid="select-client-name">
                        <SelectValue placeholder="Select company" />
                      </SelectTrigger>
                      <SelectContent>
                        {tenants.map((t) => (
                          <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="clientName"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Company name"
                      data-testid="input-client-name"
                    />
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="projectName">Project / Subject *</Label>
                  <Input
                    id="projectName"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Network Maintenance"
                    data-testid="input-project-name"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="engineerName">Engineer Name *</Label>
                  <Input
                    id="engineerName"
                    value={engineerName}
                    onChange={(e) => setEngineerName(e.target.value)}
                    placeholder="Your name"
                    data-testid="input-engineer-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="visitDate">Visit Date *</Label>
                  <Input
                    id="visitDate"
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    data-testid="input-visit-date"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Visit Type</Label>
                <Select value={visitType} onValueChange={setVisitType}>
                  <SelectTrigger data-testid="select-visit-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="maintenance">Preventive Maintenance</SelectItem>
                    <SelectItem value="installation">Installation</SelectItem>
                    <SelectItem value="repair">Repair</SelectItem>
                    <SelectItem value="inspection">Inspection</SelectItem>
                    <SelectItem value="consultation">Consultation</SelectItem>
                    <SelectItem value="training">Training</SelectItem>
                    <SelectItem value="emergency">Emergency Response</SelectItem>
                    <SelectItem value="followup">Follow-up</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="summary">Summary of Work *</Label>
                <Textarea
                  id="summary"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe what was done. Short notes are fine — AI will expand them."
                  rows={4}
                  data-testid="input-summary"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Key Points / Findings</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addKeyPoint} data-testid="button-add-keypoint">
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>
                {keyPoints.map((kp, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      value={kp}
                      onChange={(e) => updateKeyPoint(i, e.target.value)}
                      placeholder={`Finding ${i + 1}`}
                      data-testid={`input-keypoint-${i}`}
                    />
                    {keyPoints.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeKeyPoint(i)} className="text-red-500 shrink-0" data-testid={`button-remove-keypoint-${i}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Recommendations</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addRecommendation} data-testid="button-add-recommendation">
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>
                {recommendations.map((rec, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      value={rec}
                      onChange={(e) => updateRecommendation(i, e.target.value)}
                      placeholder={`Recommendation ${i + 1}`}
                      data-testid={`input-recommendation-${i}`}
                    />
                    {recommendations.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeRecommendation(i)} className="text-red-500 shrink-0" data-testid={`button-remove-recommendation-${i}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={generateMutation.isPending} className="flex-1" data-testid="button-generate-report">
                  {generateMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Generating...</>
                  ) : (
                    <><Sparkles className="h-4 w-4 mr-2" /> Generate Report</>
                  )}
                </Button>
                <Button type="button" variant="outline" onClick={resetForm} data-testid="button-reset-form">
                  <RotateCcw className="h-4 w-4 mr-2" /> Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <ReportPreview report={generatedReport} metadata={reportMetadata} isLoading={generateMutation.isPending} />
      </div>
    </div>
  );

  if (isEngineer && !isAdmin) {
    return <EngineerLayout>{content}</EngineerLayout>;
  }

  return <DashboardLayout isAdmin={isAdmin}>{content}</DashboardLayout>;
}
