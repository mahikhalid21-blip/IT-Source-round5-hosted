import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Wifi,
  WifiOff,
  Clock,
  Trash2,
  Plus,
  RefreshCw,
  Server,
  Printer,
  Router,
  Network,
  HelpCircle,
  Loader2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

type DeviceType = "server" | "printer" | "modem" | "switch" | "other";
type PingStatus = "online" | "offline" | "timeout" | "unknown";

interface NetworkPingTarget {
  id: string;
  engineerId: string;
  label: string;
  ipAddress: string;
  deviceType: DeviceType;
  lastStatus: PingStatus;
  lastResponseMs: number | null;
  lastCheckedAt: string | null;
  createdAt: string;
}

const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  server: "Server",
  printer: "Printer",
  modem: "Modem/Router",
  switch: "Switch",
  other: "Other",
};

function DeviceIcon({ type, size = 20 }: { type: DeviceType; size?: number }) {
  switch (type) {
    case "server":
      return <Server size={size} />;
    case "printer":
      return <Printer size={size} />;
    case "modem":
      return <Router size={size} />;
    case "switch":
      return <Network size={size} />;
    default:
      return <HelpCircle size={size} />;
  }
}

function StatusBadge({ status, responseMs }: { status: PingStatus; responseMs: number | null }) {
  switch (status) {
    case "online":
      return (
        <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 gap-1.5" data-testid="status-online">
          <Wifi size={12} />
          Online {responseMs !== null ? `· ${responseMs}ms` : ""}
        </Badge>
      );
    case "offline":
      return (
        <Badge className="bg-red-500/20 text-red-400 border border-red-500/40 gap-1.5" data-testid="status-offline">
          <WifiOff size={12} />
          Offline
        </Badge>
      );
    case "timeout":
      return (
        <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/40 gap-1.5" data-testid="status-timeout">
          <Clock size={12} />
          Timeout
        </Badge>
      );
    default:
      return (
        <Badge className="bg-slate-500/20 text-slate-400 border border-slate-500/40 gap-1.5" data-testid="status-unknown">
          <HelpCircle size={12} />
          Unknown
        </Badge>
      );
  }
}

export default function EngineerNetworkTest() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [pingingIds, setPingingIds] = useState<Set<string>>(new Set());

  const [form, setForm] = useState({
    label: "",
    ipAddress: "",
    deviceType: "other" as DeviceType,
  });

  const { data: targets = [], isLoading } = useQuery<NetworkPingTarget[]>({
    queryKey: ["/api/network-targets"],
    queryFn: async () => {
      const res = await fetch("/api/network-targets", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch targets");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: { label: string; ipAddress: string; deviceType: DeviceType }) => {
      const res = await fetch("/api/network-targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create target");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/network-targets"] });
      setForm({ label: "", ipAddress: "", deviceType: "other" });
      toast({ title: "Device added", description: "Network device has been added to your list." });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/network-targets/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete target");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/network-targets"] });
      toast({ title: "Device removed", description: "Network device has been removed." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to remove device.", variant: "destructive" });
    },
  });

  const probeFromBrowser = async (ipAddress: string): Promise<{ status: PingStatus; responseMs: number | null }> => {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      await fetch(`http://${ipAddress}`, {
        mode: "no-cors",
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      return { status: "online", responseMs: Date.now() - start };
    } catch (err: unknown) {
      clearTimeout(timer);
      if (err instanceof DOMException && err.name === "AbortError") {
        return { status: "timeout", responseMs: null };
      }
      const elapsed = Date.now() - start;
      if (elapsed < 1000) {
        return { status: "online", responseMs: elapsed };
      }
      return { status: "offline", responseMs: null };
    }
  };

  const ping = async (id: string) => {
    const target = targets.find(t => t.id === id);
    if (!target) return;

    setPingingIds(prev => new Set(prev).add(id));
    try {
      const result = await probeFromBrowser(target.ipAddress);
      const res = await fetch(`/api/network-targets/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: result.status, responseMs: result.responseMs }),
      });
      if (!res.ok) throw new Error("Failed to save ping result");
      queryClient.invalidateQueries({ queryKey: ["/api/network-targets"] });
    } catch {
      toast({ title: "Error", description: "Failed to perform ping.", variant: "destructive" });
    } finally {
      setPingingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim() || !form.ipAddress.trim()) {
      toast({ title: "Validation error", description: "Label and IP address are required.", variant: "destructive" });
      return;
    }
    createMutation.mutate(form);
  };

  return (
    <EngineerLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Network Test</h1>
        <p className="text-muted-foreground mt-1">Check connectivity to network devices in the field.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <Card className="border-cyan-500/20 bg-slate-900/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-cyan-100 text-lg">Add Device</CardTitle>
              <CardDescription className="text-slate-400">Register a new network target to monitor.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="label" className="text-slate-300">Label</Label>
                  <Input
                    id="label"
                    placeholder="e.g. Reception Printer"
                    value={form.label}
                    onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500"
                    data-testid="input-label"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ipAddress" className="text-slate-300">IP Address</Label>
                  <Input
                    id="ipAddress"
                    placeholder="e.g. 192.168.1.1"
                    value={form.ipAddress}
                    onChange={e => setForm(f => ({ ...f, ipAddress: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500"
                    data-testid="input-ip-address"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Device Type</Label>
                  <Select
                    value={form.deviceType}
                    onValueChange={val => setForm(f => ({ ...f, deviceType: val as DeviceType }))}
                  >
                    <SelectTrigger className="bg-slate-800 border-slate-700 text-slate-100" data-testid="select-device-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-700">
                      {(Object.entries(DEVICE_TYPE_LABELS) as [DeviceType, string][]).map(([value, label]) => (
                        <SelectItem key={value} value={value} className="text-slate-100 focus:bg-slate-700">
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="submit"
                  className="w-full bg-cyan-600 hover:bg-cyan-500 text-white gap-2"
                  disabled={createMutation.isPending}
                  data-testid="button-add-device"
                >
                  {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                  Add Device
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="border-cyan-500/20 bg-slate-900/60">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-cyan-100 text-lg">Device List</CardTitle>
                  <CardDescription className="text-slate-400">
                    {targets.length} device{targets.length !== 1 ? "s" : ""} registered
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center h-40" data-testid="loading-targets">
                  <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
                </div>
              ) : targets.length === 0 ? (
                <div className="text-center py-12 text-slate-500" data-testid="empty-targets">
                  <Wifi className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>No devices added yet.</p>
                  <p className="text-sm mt-1">Add a device using the form on the left.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {targets.map((target) => (
                    <div
                      key={target.id}
                      className="flex items-center gap-3 p-4 rounded-xl border border-slate-700/60 bg-slate-800/40 hover:bg-slate-800/70 transition-colors"
                      data-testid={`device-card-${target.id}`}
                    >
                      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                        <DeviceIcon type={target.deviceType} size={20} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-slate-100 text-sm" data-testid={`text-label-${target.id}`}>
                            {target.label}
                          </span>
                          <span className="text-xs text-slate-500 bg-slate-700/50 px-1.5 py-0.5 rounded font-mono">
                            {target.ipAddress}
                          </span>
                          <span className="text-xs text-slate-600">
                            {DEVICE_TYPE_LABELS[target.deviceType]}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                          <StatusBadge status={target.lastStatus} responseMs={target.lastResponseMs} />
                          {target.lastCheckedAt && (
                            <span className="text-xs text-slate-500" data-testid={`text-last-checked-${target.id}`}>
                              Last checked {formatDistanceToNow(new Date(target.lastCheckedAt), { addSuffix: true })}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 hover:text-cyan-300 hover:border-cyan-500/50"
                          onClick={() => ping(target.id)}
                          disabled={pingingIds.has(target.id)}
                          data-testid={`button-ping-${target.id}`}
                        >
                          {pingingIds.has(target.id) ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <RefreshCw size={14} />
                          )}
                          Ping
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                          onClick={() => deleteMutation.mutate(target.id)}
                          disabled={deleteMutation.isPending}
                          data-testid={`button-delete-${target.id}`}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </EngineerLayout>
  );
}
