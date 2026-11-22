import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Users, Shield, Wrench, Building2, Edit2, Trash2, Loader2, Eye } from "lucide-react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

type User = {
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
};

type Tenant = {
  id: string;
  name: string;
};

export default function UserManagement() {
  const [, setLocation] = useLocation();
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const isAdmin = currentUser?.isSystemAdmin || currentUser?.role === "admin";
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("admins");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("__all__");

  const getRoleDisplay = (user: User) => {
    if (user.isEngineer) return t('users.roles.engineer');
    const roleKey = user.role.replace(/_([a-z])/g, (_: string, c: string) => c.toUpperCase());
    return t(`users.roles.${roleKey}`, user.role);
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const [formData, setFormData] = useState({
    username: "",
    password: "",
    name: "",
    email: "",
    role: "employee",
    tenantId: "__none__",
    isSystemAdmin: false,
    isEngineer: false,
  });

  const { data: allUsers = [], isLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => api.users.getAll(),
  });

  const { data: tenants = [] } = useQuery<Tenant[]>({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => api.users.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/engineers"] });
      setIsAddDialogOpen(false);
      resetForm();
      toast({ title: "User Created", description: "New user has been added successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create user", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.users.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/engineers"] });
      setEditingUser(null);
      resetForm();
      toast({ title: "User Updated", description: "User has been updated successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update user", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.users.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/engineers"] });
      toast({ title: "User Deleted", description: "User has been removed." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete user", variant: "destructive" });
    },
  });

  const resetForm = () => {
    setFormData({
      username: "",
      password: "",
      name: "",
      email: "",
      role: "employee",
      tenantId: "__none__",
      isSystemAdmin: false,
      isEngineer: false,
    });
  };

  const openEditDialog = (user: User) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      password: "",
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId || "__none__",
      isSystemAdmin: user.isSystemAdmin,
      isEngineer: user.isEngineer,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...formData,
      tenantId: formData.tenantId === "__none__" ? null : formData.tenantId,
    };

    if (editingUser) {
      const updatePayload = { ...payload };
      if (!updatePayload.password) delete (updatePayload as any).password;
      updateMutation.mutate({ id: editingUser.id, data: updatePayload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const companyFilteredUsers = selectedCompanyId === "__all__"
    ? allUsers
    : selectedCompanyId === "__none__"
      ? allUsers.filter(u => !u.tenantId)
      : allUsers.filter(u => u.tenantId === selectedCompanyId);

  const systemAdmins = companyFilteredUsers.filter(u => u.isSystemAdmin);
  const engineers = companyFilteredUsers.filter(u => (u.isEngineer || u.role === 'engineer') && !u.isSystemAdmin);
  const clientUsers = companyFilteredUsers.filter(u => u.tenantId && !u.isSystemAdmin && !u.isEngineer && u.role !== 'engineer');
  const managers = clientUsers.filter(u => u.role === 'manager' || u.role === 'admin' || u.role === 'maintenance_manager');
  const employees = clientUsers.filter(u => u.role === 'employee');

  const filterUsers = (users: User[]) => {
    if (!searchQuery) return users;
    const q = searchQuery.toLowerCase();
    return users.filter(u => 
      u.name.toLowerCase().includes(q) || 
      u.username.toLowerCase().includes(q) || 
      u.email.toLowerCase().includes(q)
    );
  };

  const getTenantName = (tenantId: string | null) => {
    if (!tenantId) return "—";
    const tenant = tenants.find(t => t.id === tenantId);
    return tenant?.name || tenantId;
  };

  const UserTable = ({ users, showTenant = false }: { users: User[]; showTenant?: boolean }) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Username</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          {showTenant && <TableHead>Company</TableHead>}
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.length === 0 ? (
          <TableRow>
            <TableCell colSpan={showTenant ? 7 : 6} className="text-center py-8 text-muted-foreground">
              No users found
            </TableCell>
          </TableRow>
        ) : (
          users.map((user) => (
            <TableRow key={user.id} data-testid={`user-row-${user.id}`}>
              <TableCell className="font-medium">{user.name}</TableCell>
              <TableCell>{user.username}</TableCell>
              <TableCell>{user.email || "—"}</TableCell>
              <TableCell>
                <Badge variant="outline">{getRoleDisplay(user)}</Badge>
              </TableCell>
              {showTenant && (
                <TableCell>{getTenantName(user.tenantId)}</TableCell>
              )}
              <TableCell>
                <Badge className={user.status === "active" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>
                  {user.status}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="icon" onClick={() => setLocation(`/admin/users/${user.id}`)} data-testid={`view-user-${user.id}`}>
                    <Eye size={16} />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEditDialog(user)} data-testid={`edit-user-${user.id}`}>
                    <Edit2 size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-red-600 hover:text-red-700"
                    onClick={() => {
                      if (confirm("Are you sure you want to delete this user?")) {
                        deleteMutation.mutate(user.id);
                      }
                    }}
                    disabled={user.id === currentUser?.id}
                    data-testid={`delete-user-${user.id}`}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (!currentUser) {
    return (
      <DashboardLayout isAdmin={true}>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isAdmin) {
    return (
      <DashboardLayout isAdmin={true}>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">You don't have permission to access this page.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout isAdmin={true}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground mt-1">Manage all system users, engineers, and client accounts.</p>
        </div>

        <Dialog open={isAddDialogOpen || !!editingUser} onOpenChange={(open) => { if (!open) { setIsAddDialogOpen(false); setEditingUser(null); resetForm(); } }}>
          <DialogTrigger asChild>
            <Button onClick={() => setIsAddDialogOpen(true)} data-testid="button-add-user">
              <Plus className="mr-2 h-4 w-4" /> Add User
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingUser ? "Edit User" : "Add New User"}</DialogTitle>
              <DialogDescription>
                {editingUser ? "Update user details below." : "Create a new user account."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    data-testid="input-user-name"
                    value={formData.name}
                    onChange={(e) => handleInputChange("name", e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    data-testid="input-user-username"
                    value={formData.username}
                    onChange={(e) => handleInputChange("username", e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    data-testid="input-user-email"
                    value={formData.email}
                    onChange={(e) => handleInputChange("email", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">{editingUser ? "New Password (leave blank to keep)" : "Password"}</Label>
                  <Input
                    id="password"
                    type="password"
                    data-testid="input-user-password"
                    value={formData.password}
                    onChange={(e) => handleInputChange("password", e.target.value)}
                    required={!editingUser}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="role">Role</Label>
                  <Select value={formData.role} onValueChange={(v) => handleInputChange("role", v)}>
                    <SelectTrigger data-testid="select-user-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="employee">Employee</SelectItem>
                      <SelectItem value="engineer">IT Representative</SelectItem>
                      <SelectItem value="client_viewer">Client Viewer</SelectItem>
                      <SelectItem value="maintenance_manager">Maintenance Manager</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tenant">Company</Label>
                  <Select value={formData.tenantId} onValueChange={(v) => handleInputChange("tenantId", v)}>
                    <SelectTrigger data-testid="select-user-tenant">
                      <SelectValue placeholder="No company (ITS staff)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No company (ITS staff)</SelectItem>
                      {tenants.map((tenant) => (
                        <SelectItem key={tenant.id} value={tenant.id}>{tenant.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { setIsAddDialogOpen(false); setEditingUser(null); resetForm(); }}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-user">
                  {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingUser ? "Update User" : "Create User"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search users..."
            className="pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="input-search-users"
          />
        </div>
        <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
          <SelectTrigger className="w-[220px]" data-testid="select-company-filter">
            <Building2 size={16} className="mr-2 text-muted-foreground" />
            <SelectValue placeholder="Filter by company" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Companies</SelectItem>
            <SelectItem value="__none__">No Company</SelectItem>
            {tenants.map((tenant) => (
              <SelectItem key={tenant.id} value={tenant.id}>
                {tenant.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
              <Users size={16} /> Total Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyFilteredUsers.length}</div>
          </CardContent>
        </Card>
        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
              <Shield size={16} /> System Admins
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{systemAdmins.length}</div>
          </CardContent>
        </Card>
        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
              <Wrench size={16} /> IT Reps
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{engineers.length}</div>
          </CardContent>
        </Card>
        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
              <Shield size={16} /> Managers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{managers.length}</div>
          </CardContent>
        </Card>
        <Card className="card-odoo">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
              <Building2 size={16} /> Employees
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{employees.length}</div>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 flex-wrap">
            <TabsTrigger value="admins" className="flex items-center gap-2" data-testid="tab-admins">
              <Shield size={16} /> System Admins ({systemAdmins.length})
            </TabsTrigger>
            <TabsTrigger value="engineers" className="flex items-center gap-2" data-testid="tab-engineers">
              <Wrench size={16} /> IT Reps ({engineers.length})
            </TabsTrigger>
            <TabsTrigger value="managers" className="flex items-center gap-2" data-testid="tab-managers">
              <Shield size={16} /> Managers ({managers.length})
            </TabsTrigger>
            <TabsTrigger value="employees" className="flex items-center gap-2" data-testid="tab-employees">
              <Building2 size={16} /> Employees ({employees.length})
            </TabsTrigger>
            <TabsTrigger value="all" className="flex items-center gap-2" data-testid="tab-all">
              <Users size={16} /> All Users ({companyFilteredUsers.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="admins">
            <Card className="card-odoo">
              <CardHeader>
                <CardTitle>ITS Administrators</CardTitle>
              </CardHeader>
              <CardContent>
                <UserTable users={filterUsers(systemAdmins)} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="engineers">
            <Card className="card-odoo">
              <CardHeader>
                <CardTitle>IT Representatives</CardTitle>
              </CardHeader>
              <CardContent>
                <UserTable users={filterUsers(engineers)} showTenant />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="managers">
            <Card className="card-odoo">
              <CardHeader>
                <CardTitle>Company Managers</CardTitle>
              </CardHeader>
              <CardContent>
                <UserTable users={filterUsers(managers)} showTenant />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="employees">
            <Card className="card-odoo">
              <CardHeader>
                <CardTitle>Company Employees</CardTitle>
              </CardHeader>
              <CardContent>
                <UserTable users={filterUsers(employees)} showTenant />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="all">
            <Card className="card-odoo">
              <CardHeader>
                <CardTitle>All System Users</CardTitle>
              </CardHeader>
              <CardContent>
                <UserTable users={filterUsers(companyFilteredUsers)} showTenant />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </DashboardLayout>
  );
}
