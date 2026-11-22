import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetFooter, SheetClose } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, MoreVertical, Filter, Users, Mail, Plus, Loader2, Building2, Trash2, AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { format } from "date-fns";

type Tenant = {
  id: string;
  name: string;
  status: string;
  logo: string | null;
  website: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  joinedAt: string;
};

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  tenantId: string | null;
};

export default function AdminTenants() {
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Form states for editing
  const [editName, setEditName] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editContactPerson, setEditContactPerson] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editStatus, setEditStatus] = useState("");

  // Form states for creating
  const [newName, setNewName] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newContactPerson, setNewContactPerson] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newBranches, setNewBranches] = useState<{ name: string; address: string; phone: string }[]>([
    { name: "", address: "", phone: "" }
  ]);

  // Fetch tenants
  const { data: tenants = [], isLoading } = useQuery<Tenant[]>({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
  });

  // Fetch users for selected tenant
  const { data: tenantUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/users", selectedTenant?.id],
    queryFn: () => api.users.getAll(selectedTenant?.id),
    enabled: !!selectedTenant,
  });

  // Fetch authorized IT Representatives for selected tenant
  const { data: authorizedEngineers = [] } = useQuery<any[]>({
    queryKey: ["/api/companies/authorized-engineers", selectedTenant?.id],
    queryFn: () => api.engineers.getAuthorizedForCompany(selectedTenant?.id as string),
    enabled: !!selectedTenant,
  });

  // Fetch all IT Representatives for adding new ones
  const { data: allEngineers = [] } = useQuery<any[]>({
    queryKey: ["/api/engineers"],
    queryFn: () => api.engineers.getAll(),
    enabled: !!selectedTenant,
  });

  // Assign engineer to company mutation
  const assignEngineerMutation = useMutation({
    mutationFn: ({ engineerId, companyId }: { engineerId: string; companyId: string }) => 
      api.engineers.assignToCompany(engineerId, companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies/authorized-engineers", selectedTenant?.id] });
      toast({
        title: "IT Representative Assigned",
        description: "IT Representative has been added to this company.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to assign IT Representative",
        variant: "destructive",
      });
    },
  });

  // Remove engineer from company mutation
  const removeEngineerMutation = useMutation({
    mutationFn: ({ engineerId, companyId }: { engineerId: string; companyId: string }) => 
      api.engineers.removeFromCompany(engineerId, companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/companies/authorized-engineers", selectedTenant?.id] });
      toast({
        title: "IT Representative Removed",
        description: "IT Representative has been removed from this company.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove IT Representative",
        variant: "destructive",
      });
    },
  });

  // Filter engineers that aren't already assigned to this company
  const availableEngineers = allEngineers.filter(
    (eng: any) => !authorizedEngineers.some((ae: any) => ae.id === eng.id)
  );

  // Create tenant mutation
  const createMutation = useMutation({
    mutationFn: (data: { name: string; website?: string; contactPerson?: string; phone?: string; email?: string; status: string; branches?: { name: string; address?: string; phone?: string }[] }) => 
      api.tenants.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenants"] });
      setIsCreateOpen(false);
      setNewName("");
      setNewWebsite("");
      setNewContactPerson("");
      setNewPhone("");
      setNewEmail("");
      setNewBranches([{ name: "", address: "", phone: "" }]);
      toast({
        title: "Company Created",
        description: "New company has been successfully added.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create company",
        variant: "destructive",
      });
    },
  });

  // Update tenant mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Tenant> }) => 
      api.tenants.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenants"] });
      setIsSheetOpen(false);
      toast({
        title: "Company Updated",
        description: "Company details have been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update company",
        variant: "destructive",
      });
    },
  });

  // Delete tenant mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.tenants.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenants"] });
      setIsSheetOpen(false);
      setSelectedTenant(null);
      toast({
        title: "Company Deleted",
        description: "Company has been permanently removed.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete company",
        variant: "destructive",
      });
    },
  });

  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const handleDeleteTenant = () => {
    if (!selectedTenant) return;
    deleteMutation.mutate(selectedTenant.id);
    setIsDeleteConfirmOpen(false);
  };

  const filteredTenants = tenants.filter(tenant => {
    const matchesStatus = filterStatus === "all" || tenant.status === filterStatus;
    const matchesSearch = tenant.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (tenant.website?.toLowerCase() || "").includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handleOpenSheet = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setEditName(tenant.name);
    setEditWebsite(tenant.website || "");
    setEditContactPerson(tenant.contactPerson || "");
    setEditPhone(tenant.phone || "");
    setEditEmail(tenant.email || "");
    setEditStatus(tenant.status);
    setIsSheetOpen(true);
  };

  const handleSaveTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    
    updateMutation.mutate({
      id: selectedTenant.id,
      data: {
        name: editName,
        website: editWebsite || null,
        contactPerson: editContactPerson || null,
        phone: editPhone || null,
        email: editEmail || null,
        status: editStatus,
      },
    });
  };

  const handleCreateTenant = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Filter out empty branches and validate unique names
    const validBranches = newBranches.filter(b => b.name.trim().length > 0);
    const branchNames = validBranches.map(b => b.name.trim().toLowerCase());
    const uniqueNames = new Set(branchNames);
    
    if (uniqueNames.size !== branchNames.length) {
      toast({
        title: "Validation Error",
        description: "Branch names must be unique within the company",
        variant: "destructive",
      });
      return;
    }
    
    createMutation.mutate({
      name: newName,
      website: newWebsite || undefined,
      contactPerson: newContactPerson || undefined,
      phone: newPhone || undefined,
      email: newEmail || undefined,
      status: "active",
      branches: validBranches.length > 0 ? validBranches : undefined,
    });
  };
  
  const addBranch = () => {
    setNewBranches([...newBranches, { name: "", address: "", phone: "" }]);
  };

  const removeBranch = (index: number) => {
    if (newBranches.length > 1) {
      setNewBranches(newBranches.filter((_, i) => i !== index));
    }
  };

  const updateBranch = (index: number, field: keyof { name: string; address: string; phone: string }, value: string) => {
    const updated = [...newBranches];
    updated[index] = { ...updated[index], [field]: value };
    setNewBranches(updated);
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case "active": return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100">Active</Badge>;
      case "pending": return <Badge className="bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100">Pending</Badge>;
      case "expired": return <Badge variant="destructive" className="bg-red-50 text-red-700 border-red-200 hover:bg-red-100">Expired</Badge>;
      case "inactive": return <Badge variant="secondary">Inactive</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <DashboardLayout isAdmin>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-heading font-bold text-foreground">Companies</h1>
          <p className="text-muted-foreground mt-1">Manage client companies and their service status.</p>
        </div>
        
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2" data-testid="button-new-tenant">
              <Plus size={16} /> New Company
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[550px] max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create New Company</DialogTitle>
              <DialogDescription>
                Add a new client company with branches.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateTenant} className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="new-name">Company Name</Label>
                <Input 
                  id="new-name" 
                  data-testid="input-new-company-name"
                  placeholder="Acme Inc." 
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required 
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="new-website">Website</Label>
                <Input 
                  id="new-website" 
                  data-testid="input-new-website"
                  placeholder="https://acme.com" 
                  value={newWebsite}
                  onChange={(e) => setNewWebsite(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="new-contact">Contact Person</Label>
                <Input 
                  id="new-contact" 
                  data-testid="input-new-contact-person"
                  placeholder="John Smith" 
                  value={newContactPerson}
                  onChange={(e) => setNewContactPerson(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="new-phone">Phone</Label>
                  <Input 
                    id="new-phone" 
                    data-testid="input-new-phone"
                    placeholder="+1 555-123-4567" 
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="new-email">Email</Label>
                  <Input 
                    id="new-email" 
                    type="email"
                    data-testid="input-new-email"
                    placeholder="contact@acme.com" 
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </div>
              </div>
              
              <Separator className="my-2" />
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 size={18} className="text-muted-foreground" />
                    <Label className="text-base font-medium">Branches</Label>
                  </div>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    onClick={addBranch}
                    data-testid="button-add-branch"
                  >
                    <Plus size={14} className="mr-1" /> Add Branch
                  </Button>
                </div>
                
                <div className="space-y-3">
                  {newBranches.map((branch, index) => (
                    <div 
                      key={index} 
                      className="border rounded-lg p-3 bg-muted/30 space-y-2"
                      data-testid={`branch-form-${index}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-muted-foreground">
                          Branch {index + 1}
                        </span>
                        {newBranches.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeBranch(index)}
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            data-testid={`button-remove-branch-${index}`}
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                      <div className="grid gap-2">
                        <Input
                          placeholder="Branch name (e.g., Main Office)"
                          value={branch.name}
                          onChange={(e) => updateBranch(index, "name", e.target.value)}
                          data-testid={`input-branch-name-${index}`}
                        />
                        <Input
                          placeholder="Address"
                          value={branch.address}
                          onChange={(e) => updateBranch(index, "address", e.target.value)}
                          data-testid={`input-branch-address-${index}`}
                        />
                        <Input
                          placeholder="Phone"
                          value={branch.phone}
                          onChange={(e) => updateBranch(index, "phone", e.target.value)}
                          data-testid={`input-branch-phone-${index}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Add branches for multi-location companies. At least one branch with a name is recommended.
                </p>
              </div>
              
              <DialogFooter>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-create-tenant">
                  {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Company
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center space-y-0">
          <div className="flex items-center gap-2 flex-1 w-full md:w-auto">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search companies..." 
                className="pl-9" 
                data-testid="input-search-companies"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[140px]" data-testid="select-filter-status">
                <Filter className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTenants.map((tenant) => (
                  <TableRow 
                    key={tenant.id} 
                    className="cursor-pointer hover:bg-muted/50" 
                    onClick={() => handleOpenSheet(tenant)}
                    data-testid={`row-tenant-${tenant.id}`}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="w-10 h-10 rounded-lg">
                          {tenant.logo && <AvatarImage src={tenant.logo} alt={tenant.name} />}
                          <AvatarFallback className="rounded-lg bg-primary/10 text-primary font-bold">
                            {tenant.name.substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium">{tenant.name}</p>
                          <p className="text-xs text-muted-foreground">{tenant.website || "No website"}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {getStatusBadge(tenant.status)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(tenant.joinedAt), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredTenants.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      No companies found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Manage Company</SheetTitle>
            <SheetDescription>
              Update details or manage users for {selectedTenant?.name}.
            </SheetDescription>
          </SheetHeader>
          
          {selectedTenant && (
            <Tabs defaultValue="details" className="mt-6">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="users">Users ({tenantUsers.length})</TabsTrigger>
                <TabsTrigger value="technicians">IT Reps ({authorizedEngineers.length})</TabsTrigger>
              </TabsList>
              
              <TabsContent value="details" className="space-y-6 mt-4">
                <form onSubmit={handleSaveTenant} className="space-y-6">
                  <div className="space-y-4">
                    <div className="grid gap-2">
                      <Label htmlFor="company-name">Company Name</Label>
                      <Input 
                        id="company-name" 
                        data-testid="input-edit-company-name"
                        value={editName} 
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                    
                    <div className="grid gap-2">
                      <Label htmlFor="edit-website">Website</Label>
                      <Input 
                        id="edit-website" 
                        data-testid="input-edit-website"
                        placeholder="https://acme.com"
                        value={editWebsite} 
                        onChange={(e) => setEditWebsite(e.target.value)}
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="contact-person">Contact Person</Label>
                      <Input 
                        id="contact-person" 
                        data-testid="input-edit-contact-person"
                        placeholder="John Smith"
                        value={editContactPerson} 
                        onChange={(e) => setEditContactPerson(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="edit-phone">Phone</Label>
                        <Input 
                          id="edit-phone" 
                          data-testid="input-edit-phone"
                          placeholder="+1 555-123-4567"
                          value={editPhone} 
                          onChange={(e) => setEditPhone(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="edit-email">Email</Label>
                        <Input 
                          id="edit-email" 
                          type="email"
                          data-testid="input-edit-email"
                          placeholder="contact@company.com"
                          value={editEmail} 
                          onChange={(e) => setEditEmail(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="status">Account Status</Label>
                      <Select value={editStatus} onValueChange={setEditStatus}>
                        <SelectTrigger data-testid="select-edit-status">
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                  </div>

                  <div className="border-t pt-4">
                    <h4 className="text-sm font-medium mb-3">Usage Statistics</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-muted/50 p-3 rounded-md">
                          <div className="text-xs text-muted-foreground">Total Users</div>
                          <div className="text-lg font-bold">{tenantUsers.length}</div>
                      </div>
                      <div className="bg-muted/50 p-3 rounded-md">
                          <div className="text-xs text-muted-foreground">Joined</div>
                          <div className="text-lg font-bold">
                            {format(new Date(selectedTenant.joinedAt), "MMM yyyy")}
                          </div>
                      </div>
                    </div>
                  </div>

                  <SheetFooter className="flex justify-between">
                    <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
                      <AlertDialogTrigger asChild>
                        <Button 
                          type="button" 
                          variant="destructive" 
                          className="gap-2"
                          data-testid="button-delete-tenant"
                        >
                          <Trash2 size={14} /> Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-destructive" />
                            Delete Company
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete <strong>{selectedTenant?.name}</strong>? 
                            This action cannot be undone and will permanently remove all associated data 
                            including users, devices, tickets, and branches.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction 
                            onClick={handleDeleteTenant}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            data-testid="button-confirm-delete"
                          >
                            {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Delete Company
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <div className="flex gap-2">
                      <SheetClose asChild>
                        <Button variant="outline" type="button">Cancel</Button>
                      </SheetClose>
                      <Button type="submit" disabled={updateMutation.isPending} data-testid="button-save-tenant">
                        {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Save Changes
                      </Button>
                    </div>
                  </SheetFooter>
                </form>
              </TabsContent>

              <TabsContent value="users" className="space-y-4 mt-4">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-medium">Active Users</h4>
                  <Button size="sm" variant="outline" className="h-8 gap-2">
                    <Mail size={14} /> Invite User
                  </Button>
                </div>
                
                <div className="space-y-3">
                  {tenantUsers.length > 0 ? (
                    tenantUsers.map(user => (
                      <div key={user.id} className="flex items-center justify-between p-3 rounded-lg border bg-card">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">
                              {user.name.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium">{user.name}</p>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs font-normal">
                            {user.role}
                          </Badge>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground text-sm border border-dashed rounded-lg">
                      No users found for this company.
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="technicians" className="space-y-4 mt-4">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-medium">Authorized IT Representatives</h4>
                </div>

                {availableEngineers.length > 0 && (
                  <div className="flex items-center gap-2 mb-4">
                    <Select
                      onValueChange={(engineerId) => {
                        if (selectedTenant) {
                          assignEngineerMutation.mutate({ 
                            engineerId, 
                            companyId: selectedTenant.id 
                          });
                        }
                      }}
                    >
                      <SelectTrigger className="flex-1" data-testid="select-add-engineer">
                        <SelectValue placeholder="Add IT Representative..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableEngineers.map((eng: any) => (
                          <SelectItem key={eng.id} value={eng.id}>
                            {eng.name} ({eng.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                
                <div className="space-y-3">
                  {authorizedEngineers.length > 0 ? (
                    authorizedEngineers.map((engineer: any) => (
                      <div key={engineer.id} className="flex items-center justify-between p-3 rounded-lg border bg-card" data-testid={`row-engineer-${engineer.id}`}>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                              {engineer.name?.charAt(0) || 'E'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium">{engineer.name}</p>
                            <p className="text-xs text-muted-foreground">{engineer.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {engineer.hourlyRate && (
                            <Badge variant="outline" className="text-xs font-normal">
                              {engineer.hourlyRate} {engineer.currency || 'SAR'}/hr
                            </Badge>
                          )}
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" data-testid={`button-remove-engineer-${engineer.id}`}>
                                <Trash2 size={14} />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove IT Representative?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to remove <strong>{engineer.name}</strong> from this company? 
                                  They will no longer be able to be assigned to tickets for this company.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => {
                                    if (selectedTenant) {
                                      removeEngineerMutation.mutate({ 
                                        engineerId: engineer.id, 
                                        companyId: selectedTenant.id 
                                      });
                                    }
                                  }}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Remove
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground text-sm border border-dashed rounded-lg">
                      No IT Representatives assigned to this company.
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          )}
        </SheetContent>
      </Sheet>
    </DashboardLayout>
  );
}
