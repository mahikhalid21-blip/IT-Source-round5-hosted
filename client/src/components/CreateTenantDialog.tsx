import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, Trash2, Building2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Separator } from "@/components/ui/separator";

interface BranchInput {
  name: string;
  address: string;
  phone: string;
}

export function CreateTenantDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [branches, setBranches] = useState<BranchInput[]>([{ name: "", address: "", phone: "" }]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const createTenantMutation = useMutation({
    mutationFn: async (data: { name: string; domain: string; adminEmail: string; branches: BranchInput[] }) => {
      const validBranches = data.branches.filter(b => b.name.trim().length > 0);
      
      const response = await fetch("/api/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: data.name,
          domain: data.domain,
          adminEmail: data.adminEmail,
          planId: "starter",
          branches: validBranches.length > 0 ? validBranches : undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create company");
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenants"] });
      toast({
        title: "Company Created",
        description: "New organization has been successfully provisioned.",
      });
      resetForm();
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setName("");
    setDomain("");
    setAdminEmail("");
    setBranches([{ name: "", address: "", phone: "" }]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const branchNames = branches
      .filter(b => b.name.trim().length > 0)
      .map(b => b.name.trim().toLowerCase());
    const uniqueNames = new Set(branchNames);
    
    if (uniqueNames.size !== branchNames.length) {
      toast({
        title: "Validation Error",
        description: "Branch names must be unique within the company",
        variant: "destructive",
      });
      return;
    }
    
    createTenantMutation.mutate({ name, domain, adminEmail, branches });
  };

  const addBranch = () => {
    setBranches([...branches, { name: "", address: "", phone: "" }]);
  };

  const removeBranch = (index: number) => {
    if (branches.length > 1) {
      setBranches(branches.filter((_, i) => i !== index));
    }
  };

  const updateBranch = (index: number, field: keyof BranchInput, value: string) => {
    const updated = [...branches];
    updated[index] = { ...updated[index], [field]: value };
    setBranches(updated);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (!isOpen) resetForm();
    }}>
      <DialogTrigger asChild>
        <Button className="gap-2" data-testid="button-new-company">
          <Plus size={16} /> New Company
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[550px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Company</DialogTitle>
          <DialogDescription>
            Provision a new company environment with branches.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="name" className="text-right">
              Company
            </Label>
            <Input 
              id="name" 
              placeholder="Acme Inc." 
              className="col-span-3" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              required 
              data-testid="input-company-name"
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="domain" className="text-right">
              Domain
            </Label>
            <Input 
              id="domain" 
              placeholder="acme.com" 
              className="col-span-3" 
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              required 
              data-testid="input-company-domain"
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="admin" className="text-right">
              Admin Email
            </Label>
            <Input 
              id="admin" 
              type="email" 
              placeholder="admin@acme.com" 
              className="col-span-3" 
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              required 
              data-testid="input-admin-email"
            />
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
              {branches.map((branch, index) => (
                <div 
                  key={index} 
                  className="border rounded-lg p-3 bg-muted/30 space-y-2"
                  data-testid={`branch-form-${index}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Branch {index + 1}
                    </span>
                    {branches.length > 1 && (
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
          
          <DialogFooter className="mt-4">
            <Button 
              type="submit" 
              disabled={createTenantMutation.isPending}
              data-testid="button-provision-company"
            >
              {createTenantMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Provision Company
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
