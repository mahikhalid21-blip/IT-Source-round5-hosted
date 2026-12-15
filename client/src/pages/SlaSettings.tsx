import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Redirect } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SlaRule } from "@shared/schema";

const priorities = ["critical", "high", "medium", "low"] as const;
const defaults = { critical: [1, 4], high: [4, 8], medium: [8, 24], low: [24, 72] };

function BreachCheck() {
  const { toast } = useToast();
  const run = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/admin/sla-sweep")).json(),
    onSuccess: (sweep: { ticketsBreached?: number; tenantsScanned?: number }) => {
      const breached = sweep?.ticketsBreached ?? 0;
      toast({
        title: "Breach check finished",
        description: breached
          ? `${breached} ticket(s) marked breached and the responsible people notified.`
          : "No new breaches. Every open ticket is still inside its deadline.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
    onError: (e: Error) => toast({ title: "Breach check failed", description: e.message, variant: "destructive" }),
  });
  return <Card>
    <CardHeader><CardTitle>Automatic breach check</CardTitle>
      <CardDescription>Runs by itself every few minutes: any open ticket past its response or resolution deadline is marked breached, added to its timeline, and the company admins and the assigned engineer are notified. You can also run it now.</CardDescription></CardHeader>
    <CardContent className="space-y-3">
      <Button type="button" onClick={() => run.mutate()} disabled={run.isPending}>
        {run.isPending ? "Checking..." : "Run breach check now"}
      </Button>
      <p className="text-sm text-muted-foreground">A ticket is marked once. Running the check again does not create a second event or a second notification.</p>
    </CardContent>
  </Card>;
}
function RuleEditor({ priority, rule }: { priority: typeof priorities[number]; rule?: SlaRule }) {
  const { toast } = useToast();
  const [name, setName] = useState(rule?.name || `${priority[0].toUpperCase() + priority.slice(1)} priority`);
  const [response, setResponse] = useState(String(rule?.responseTimeHours ?? defaults[priority][0]));
  const [resolution, setResolution] = useState(String(rule?.resolutionTimeHours ?? defaults[priority][1]));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const responseTimeHours = Number(response), resolutionTimeHours = Number(resolution);
      if (!name.trim() || !Number.isInteger(responseTimeHours) || !Number.isInteger(resolutionTimeHours)
        || responseTimeHours < 1 || resolutionTimeHours < responseTimeHours || resolutionTimeHours > 8760) {
        throw new Error("Use a name and whole hours from 1 to 8760. Resolution must be at least response time.");
      }
      await apiRequest(rule ? "PATCH" : "POST", rule ? `/api/sla-rules/${rule.id}` : "/api/sla-rules", {
        name: name.trim(), priority, responseTimeHours, resolutionTimeHours,
      });
    },
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["/api/sla-rules"] });
      toast({ title: "SLA rule saved", description: "New tickets will use these hours. Existing deadlines are unchanged." });
    },
    onError: (e: Error) => setError(e.message),
  });
  return <Card data-testid={`sla-${priority}`}>
    <CardHeader><CardTitle className="capitalize">{priority}</CardTitle>
      <CardDescription>{rule ? "Stored rule" : "Using built-in defaults. Save to create a stored rule."}</CardDescription></CardHeader>
    <CardContent><form className="space-y-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <div><Label htmlFor={`${priority}-name`}>Rule name</Label><Input id={`${priority}-name`} maxLength={120} required value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div><Label htmlFor={`${priority}-response`}>Response (hours)</Label><Input id={`${priority}-response`} type="number" min="1" max="8760" step="1" required value={response} onChange={e => setResponse(e.target.value)} /></div>
        <div><Label htmlFor={`${priority}-resolution`}>Resolution (hours)</Label><Input id={`${priority}-resolution`} type="number" min="1" max="8760" step="1" required value={resolution} onChange={e => setResolution(e.target.value)} /></div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
      <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving..." : `Save ${priority} rule`}</Button>
    </form></CardContent>
  </Card>;
}
export default function SlaSettings() {
  const user = useCurrentUser();
  const allowed = !!user && (user.isSystemAdmin || user.role === "admin");
  const { data, isLoading, error, refetch } = useQuery<SlaRule[]>({ queryKey: ["/api/sla-rules"], enabled: allowed });
  if (!user) return <Redirect to="/login" />;
  if (!allowed) return <DashboardLayout><h1 className="text-2xl font-bold">Admin access required</h1><p>SLA settings can only be changed by a system administrator.</p></DashboardLayout>;
  return <DashboardLayout isAdmin>
    <div className="mb-6"><h1 className="text-3xl font-heading font-bold">SLA Settings</h1>
      <p className="text-muted-foreground mt-2">Set response and resolution deadlines for each ticket priority.</p>
      <p className="mt-3 text-sm border rounded-md p-3 bg-muted/30">Changes apply to new tickets only. Hours are elapsed clock hours, not business hours. Existing ticket deadlines do not change.</p></div>
    {user.isSystemAdmin && <div className="mb-6"><BreachCheck /></div>}
    {isLoading && <p role="status">Loading SLA rules...</p>}
    {error && <div role="alert"><p>Could not load SLA rules. No rules have been changed.</p><Button onClick={() => refetch()}>Retry</Button></div>}
    {data && <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">{priorities.map(p => {
      const rule = data.find(r => r.priority === p);
      return <RuleEditor key={`${p}-${rule?.id || "default"}-${rule?.responseTimeHours}-${rule?.resolutionTimeHours}-${rule?.name}`} priority={p} rule={rule} />;
    })}</div>}
  </DashboardLayout>;
}
