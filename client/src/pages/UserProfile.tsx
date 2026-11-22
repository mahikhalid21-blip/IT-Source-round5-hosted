import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ArrowLeft, User, Building2, MapPin, Laptop, Plus, Trash2, Eye, Loader2, AlertCircle, Package } from "lucide-react";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface UserData {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  status: string;
  tenantId: string | null;
  isSystemAdmin: boolean;
  isEngineer: boolean;
  lastActive: string;
}

interface Device {
  id: string;
  name: string;
  type: string;
  serialNumber: string;
  model: string;
  manufacturer: string | null;
  status: string;
  branchId: string | null;
  tenantId: string;
  location: string;
}

interface Branch {
  id: string;
  name: string;
}

interface Tenant {
  id: string;
  name: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  manager: "Manager",
  employee: "Employee",
  engineer: "Engineer",
  client_viewer: "Client Viewer"
};

const DEVICE_TYPE_ICONS: Record<string, string> = {
  laptop: "💻",
  desktop: "🖥️",
  server: "🖧",
  network: "🌐",
  peripheral: "🔌",
  printer: "🖨️",
  router: "📡",
  phone: "📱",
  tablet: "📲",
  monitor: "🖵",
  ups: "🔋",
  scanner: "📷",
  other: "📦"
};

export default function UserProfile() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [currentSession, setCurrentSession] = useState<any>(null);

  useEffect(() => {
    const sessionStr = localStorage.getItem("session");
    if (sessionStr) {
      setCurrentSession(JSON.parse(sessionStr));
    }
  }, []);

  const canManageDevices = currentSession?.isSystemAdmin || 
    currentSession?.role === 'admin' || 
    currentSession?.role === 'manager';

  const { data: user, isLoading: userLoading, error: userError } = useQuery<UserData>({
    queryKey: ["/api/users", id],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/users/${id}`);
      return res.json();
    },
    enabled: !!id
  });

  const { data: assignedDevices, isLoading: devicesLoading } = useQuery<Device[]>({
    queryKey: ["/api/users", id, "assigned-devices"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/users/${id}/assigned-devices`);
      return res.json();
    },
    enabled: !!id
  });

  const { data: availableDevices } = useQuery<Device[]>({
    queryKey: ["/api/users", id, "available-devices"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/users/${id}/available-devices`);
      return res.json();
    },
    enabled: !!id && canManageDevices
  });

  const { data: tenant } = useQuery<Tenant>({
    queryKey: ["/api/tenants", user?.tenantId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/tenants/${user?.tenantId}`);
      return res.json();
    },
    enabled: !!user?.tenantId
  });

  const { data: branches } = useQuery<Branch[]>({
    queryKey: ["/api/branches", user?.tenantId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/branches?tenantId=${user?.tenantId}`);
      return res.json();
    },
    enabled: !!user?.tenantId
  });

  const assignDeviceMutation = useMutation({
    mutationFn: async (deviceId: string) => {
      const res = await apiRequest("POST", `/api/users/${id}/assign-device`, { deviceId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", id, "assigned-devices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", id, "available-devices"] });
      setIsAssignDialogOpen(false);
      setSelectedDeviceId("");
      toast({
        title: "Device Assigned",
        description: "Device has been successfully assigned to this user."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Assignment Failed",
        description: error.message || "Failed to assign device",
        variant: "destructive"
      });
    }
  });

  const unassignDeviceMutation = useMutation({
    mutationFn: async (deviceId: string) => {
      const res = await apiRequest("POST", `/api/users/${id}/unassign-device`, { deviceId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", id, "assigned-devices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", id, "available-devices"] });
      toast({
        title: "Device Unassigned",
        description: "Device has been successfully unassigned from this user."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Unassignment Failed",
        description: error.message || "Failed to unassign device",
        variant: "destructive"
      });
    }
  });

  const getBranchName = (branchId: string | null) => {
    if (!branchId || !branches) return "—";
    const branch = branches.find(b => b.id === branchId);
    return branch?.name || "—";
  };

  if (userLoading) {
    return (
      <DashboardLayout isAdmin={true}>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  if (userError || !user) {
    return (
      <DashboardLayout isAdmin={true}>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <AlertCircle className="h-12 w-12 text-destructive" />
          <p className="text-lg text-muted-foreground">User not found or access denied</p>
          <Button variant="outline" onClick={() => setLocation("/admin/users")}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Users
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout isAdmin={true}>
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/admin/users")} data-testid="button-back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-heading font-bold" data-testid="text-user-name">{user.name}</h1>
          <p className="text-muted-foreground">User Profile</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card className="card-odoo">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16 border-2">
                  <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
                    {user.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-xl" data-testid="text-profile-name">{user.name}</CardTitle>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant={user.status === 'active' ? 'default' : 'secondary'} data-testid="badge-status">
                      {user.status === 'active' ? 'Active' : 'Inactive'}
                    </Badge>
                    <Badge variant="outline" data-testid="badge-role">
                      {ROLE_LABELS[user.role] || user.role}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <User className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Username</p>
                  <p className="font-medium" data-testid="text-username">{user.username}</p>
                </div>
              </div>
              {user.email && (
                <div className="flex items-center gap-3">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Email</p>
                    <p className="font-medium" data-testid="text-email">{user.email}</p>
                  </div>
                </div>
              )}
              {tenant && (
                <div className="flex items-center gap-3">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Company</p>
                    <p className="font-medium" data-testid="text-company">{tenant.name}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="card-odoo">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Laptop className="h-5 w-5" />
                  Assigned Devices
                </CardTitle>
                <CardDescription>
                  Devices currently assigned to this user
                </CardDescription>
              </div>
              {canManageDevices && (
                <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" data-testid="button-assign-device">
                      <Plus className="h-4 w-4 mr-2" /> Assign Device
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Assign Device</DialogTitle>
                      <DialogDescription>
                        Select a device to assign to {user.name}
                      </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                      <Label htmlFor="device-select">Select Device</Label>
                      <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId}>
                        <SelectTrigger id="device-select" className="mt-2" data-testid="select-device">
                          <SelectValue placeholder="Choose a device..." />
                        </SelectTrigger>
                        <SelectContent>
                          {availableDevices?.length === 0 ? (
                            <div className="p-2 text-sm text-muted-foreground text-center">
                              No available devices
                            </div>
                          ) : (
                            availableDevices?.map(device => (
                              <SelectItem key={device.id} value={device.id}>
                                <span className="mr-2">{DEVICE_TYPE_ICONS[device.type] || "📦"}</span>
                                {device.name} ({device.serialNumber})
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button 
                        onClick={() => selectedDeviceId && assignDeviceMutation.mutate(selectedDeviceId)}
                        disabled={!selectedDeviceId || assignDeviceMutation.isPending}
                        data-testid="button-confirm-assign"
                      >
                        {assignDeviceMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : null}
                        Assign
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </CardHeader>
            <CardContent>
              {devicesLoading ? (
                <div className="flex items-center justify-center h-32">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : assignedDevices?.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-muted-foreground">
                  <Package className="h-10 w-10 mb-2 opacity-50" />
                  <p>No devices assigned to this user.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Serial Number</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignedDevices?.map(device => (
                      <TableRow key={device.id} data-testid={`row-device-${device.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span>{DEVICE_TYPE_ICONS[device.type] || "📦"}</span>
                            <div>
                              <p className="font-medium">{device.name}</p>
                              <p className="text-xs text-muted-foreground">{device.model}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="capitalize">{device.type}</TableCell>
                        <TableCell className="font-mono text-sm">{device.serialNumber}</TableCell>
                        <TableCell>
                          <Badge 
                            variant={device.status === 'active' ? 'default' : device.status === 'maintenance' ? 'secondary' : 'outline'}
                          >
                            {device.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{getBranchName(device.branchId)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button 
                              variant="ghost" 
                              size="icon"
                              onClick={() => setLocation(`/admin/inventory?device=${device.id}`)}
                              data-testid={`button-view-device-${device.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {canManageDevices && (
                              <Button 
                                variant="ghost" 
                                size="icon"
                                className="text-destructive hover:text-destructive"
                                onClick={() => {
                                  if (confirm("Are you sure you want to unassign this device?")) {
                                    unassignDeviceMutation.mutate(device.id);
                                  }
                                }}
                                disabled={unassignDeviceMutation.isPending}
                                data-testid={`button-unassign-${device.id}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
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
      </div>
    </DashboardLayout>
  );
}
