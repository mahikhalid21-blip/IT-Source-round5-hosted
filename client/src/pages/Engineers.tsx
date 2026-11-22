import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { Plus, Star, Wrench, User } from "lucide-react";

export default function Engineers() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    name: "",
    email: "",
    role: "engineer",
    status: "active",
    isEngineer: true,
    isSystemAdmin: false,
  });

  const { data: engineers = [], isLoading } = useQuery({
    queryKey: ["engineers"],
    queryFn: api.engineers.getAll,
  });

  const createEngineer = useMutation({
    mutationFn: (data: typeof formData) => api.users.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["engineers"] });
      toast({ title: "IT Representative created successfully" });
      setIsCreateDialogOpen(false);
      setFormData({
        username: "",
        password: "",
        name: "",
        email: "",
        role: "engineer",
        status: "active",
        isEngineer: true,
        isSystemAdmin: false,
      });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateEngineer = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.users.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["engineers"] });
      toast({ title: "IT Representative updated successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleCreate = () => {
    createEngineer.mutate(formData);
  };

  return (
    <DashboardLayout isAdmin>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">IT Representatives</h1>
            <p className="text-gray-500">Manage ITS representatives</p>
          </div>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-engineer">
                <Plus className="mr-2 h-4 w-4" />
                Add IT Representative
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Add New IT Representative</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    data-testid="input-name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Enter full name"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    data-testid="input-email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Enter email"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    data-testid="input-username"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    placeholder="Enter username"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    data-testid="input-password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Enter password"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger data-testid="select-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleCreate} 
                  disabled={createEngineer.isPending}
                  data-testid="button-save-engineer"
                >
                  {createEngineer.isPending ? "Creating..." : "Create Engineer"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-gray-500">Loading engineers...</div>
        ) : engineers.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Wrench className="h-12 w-12 text-gray-400 mb-4" />
              <h3 className="text-lg font-medium text-gray-900">No engineers yet</h3>
              <p className="text-gray-500 mb-4">Add your first engineer to get started</p>
              <Button onClick={() => setIsCreateDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add IT Representative
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {engineers.map((engineer: any) => (
              <EngineerCard
                key={engineer.id}
                engineer={engineer}
                onStatusChange={(status) => updateEngineer.mutate({ id: engineer.id, data: { status } })}
              />
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function EngineerCard({ 
  engineer, 
  onStatusChange 
}: { 
  engineer: any; 
  onStatusChange: (status: string) => void;
}) {
  const { data: stats } = useQuery({
    queryKey: ["engineer-stats", engineer.id],
    queryFn: () => api.engineers.getStats(engineer.id),
  });

  return (
    <Card data-testid={`card-engineer-${engineer.id}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
              <User className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <CardTitle className="text-base">{engineer.name}</CardTitle>
              <p className="text-sm text-gray-500">{engineer.email}</p>
            </div>
          </div>
          <Badge 
            variant={engineer.status === "active" ? "default" : "secondary"}
            className={engineer.status === "active" ? "bg-green-100 text-green-700" : ""}
          >
            {engineer.status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-1 text-yellow-600">
            <Star className="h-4 w-4 fill-yellow-400" />
            <span className="font-medium">{stats?.averageRating || 0}</span>
            <span className="text-gray-500">({stats?.totalRatings || 0} ratings)</span>
          </div>
          <Select
            value={engineer.status}
            onValueChange={onStatusChange}
          >
            <SelectTrigger className="w-[100px] h-8" data-testid={`select-status-${engineer.id}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
