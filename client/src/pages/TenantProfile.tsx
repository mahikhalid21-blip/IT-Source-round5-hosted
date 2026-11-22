import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Building, Globe, MapPin, Mail, Phone, CreditCard } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function TenantProfile() {
  const { toast } = useToast();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    toast({
      title: "Profile Updated",
      description: "Company information has been successfully saved.",
    });
  };

  return (
    <DashboardLayout isAdmin={false}>
      <div className="mb-8">
        <h1 className="text-3xl font-heading font-bold text-foreground">Company Profile</h1>
        <p className="text-muted-foreground mt-1">Manage your organization details and settings.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Info Form */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Organization Details</CardTitle>
              <CardDescription>
                Public information about your company visible to your employees.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form id="profile-form" onSubmit={handleSave} className="space-y-6">
                <div className="flex flex-col gap-6 md:flex-row">
                   <div className="flex-1 space-y-2">
                     <Label>Company Logo</Label>
                     <div className="flex items-center gap-4">
                       <div className="w-20 h-20 rounded-lg bg-primary/10 border-2 border-dashed border-primary/20 flex items-center justify-center text-primary font-bold text-2xl">
                         AC
                       </div>
                       <Button variant="outline" size="sm" type="button">Upload New</Button>
                     </div>
                   </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Company Name</Label>
                    <div className="relative">
                      <Building className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input id="name" defaultValue="Acme Corp" className="pl-9" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="website">Website</Label>
                    <div className="relative">
                      <Globe className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input id="website" defaultValue="https://acme.com" className="pl-9" />
                    </div>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Contact Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input id="email" defaultValue="admin@acme.com" className="pl-9" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <div className="relative">
                      <Phone className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input id="phone" defaultValue="+1 (555) 000-0000" className="pl-9" />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <div className="relative">
                    <MapPin className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input id="address" defaultValue="123 Innovation Dr, Tech City, TC 90210" className="pl-9" />
                  </div>
                </div>
              </form>
            </CardContent>
            <CardFooter className="flex justify-between border-t px-6 py-4 bg-muted/20">
              <span className="text-xs text-muted-foreground">Last updated: 2 days ago</span>
              <Button form="profile-form" type="submit">Save Changes</Button>
            </CardFooter>
          </Card>

          <Card>
             <CardHeader>
               <CardTitle className="text-red-600">Danger Zone</CardTitle>
               <CardDescription>Destructive actions for your organization.</CardDescription>
             </CardHeader>
             <CardContent>
               <div className="flex items-center justify-between">
                 <div>
                   <p className="font-medium">Delete Organization</p>
                   <p className="text-sm text-muted-foreground">Permanently delete your company account and all data.</p>
                 </div>
                 <Button variant="destructive">Delete Account</Button>
               </div>
             </CardContent>
          </Card>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-6">
           <Card className="bg-primary/5 border-primary/20">
             <CardHeader>
               <CardTitle className="flex items-center gap-2">
                 <CreditCard className="h-5 w-5 text-primary" />
                 Service Status
               </CardTitle>
             </CardHeader>
             <CardContent className="space-y-4">
               <div>
                 <p className="text-sm text-muted-foreground">IT Support Status</p>
                 <p className="text-xl font-bold text-primary">Active</p>
               </div>
               <div className="space-y-2">
                 <div className="flex justify-between text-sm">
                   <span>Storage Used</span>
                   <span className="font-medium">45%</span>
                 </div>
                 <div className="h-2 bg-background rounded-full overflow-hidden">
                   <div className="h-full bg-primary w-[45%]" />
                 </div>
               </div>
               <div className="pt-2">
                 <Button variant="outline" className="w-full">View Service Details</Button>
               </div>
             </CardContent>
           </Card>

           <Card>
             <CardHeader>
               <CardTitle>Technical Details</CardTitle>
             </CardHeader>
             <CardContent className="space-y-4">
               <div>
                 <p className="text-sm font-medium">Company ID</p>
                 <code className="text-xs bg-muted px-1.5 py-0.5 rounded">t1_acme_prod</code>
               </div>
               <div>
                 <p className="text-sm font-medium">Region</p>
                 <p className="text-sm text-muted-foreground">US East (N. Virginia)</p>
               </div>
               <div>
                 <p className="text-sm font-medium">API Access</p>
                 <p className="text-sm text-muted-foreground flex items-center gap-2">
                   <span className="w-2 h-2 rounded-full bg-emerald-500" />
                   Enabled
                 </p>
               </div>
             </CardContent>
           </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
