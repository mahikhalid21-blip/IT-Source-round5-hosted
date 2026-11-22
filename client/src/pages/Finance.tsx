import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DollarSign, TrendingUp, Receipt, CreditCard, Loader2 } from "lucide-react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useState } from "react";

type Ticket = {
  id: string;
  title: string;
  status: string;
  priority: string;
  tenantId: string;
  totalCost: string | null;
  createdAt: string;
  updatedAt: string;
};

type SparePart = {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  costPrice: string;
  sellingPrice: string;
};

export default function Finance() {
  const [location] = useLocation();
  const isAdmin = location.startsWith("/admin");
  const currentUser = useCurrentUser();
  const [selectedTenantId, setSelectedTenantId] = useState("");

  const { data: tenants = [] } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
    enabled: isAdmin,
  });

  const tenantIdForData = isAdmin ? (selectedTenantId || undefined) : (currentUser?.tenantId || undefined);

  const { data: tickets = [], isLoading: ticketsLoading } = useQuery<Ticket[]>({
    queryKey: ["/api/tickets", tenantIdForData || "all"],
    queryFn: async () => {
      if (isAdmin && !tenantIdForData) {
        const allTenants = await api.tenants.getAll();
        const allTickets: Ticket[] = [];
        for (const t of allTenants) {
          const tenantTickets = await api.tickets.getAll(t.id);
          allTickets.push(...tenantTickets);
        }
        return allTickets;
      }
      return tenantIdForData ? api.tickets.getAll(tenantIdForData) : [];
    },
    enabled: isAdmin || !!tenantIdForData,
  });

  const { data: spareParts = [], isLoading: partsLoading } = useQuery<SparePart[]>({
    queryKey: ["/api/spare-parts"],
    queryFn: () => api.spareParts.getAll(),
  });

  const ticketsWithCost = tickets.filter(t => t.totalCost && parseFloat(t.totalCost) > 0);
  const totalRevenue = ticketsWithCost.reduce((sum, t) => sum + parseFloat(t.totalCost || "0"), 0);
  const avgTicketCost = ticketsWithCost.length > 0 ? totalRevenue / ticketsWithCost.length : 0;
  const inventoryValue = spareParts.reduce((sum, p) => sum + (p.quantity * parseFloat(p.costPrice)), 0);
  const potentialRevenue = spareParts.reduce((sum, p) => sum + (p.quantity * parseFloat(p.sellingPrice)), 0);
  const potentialProfit = potentialRevenue - inventoryValue;

  const recentBilledTickets = ticketsWithCost
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 10);

  return (
    <DashboardLayout isAdmin={isAdmin}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-heading font-bold text-foreground">Finance</h1>
          <p className="text-muted-foreground mt-1">
            {isAdmin ? "Track revenue, costs, and financial performance." : "View your service costs and billing history."}
          </p>
        </div>

        {isAdmin && tenants.length > 0 && (
          <Select value={selectedTenantId || "__all__"} onValueChange={(v) => setSelectedTenantId(v === "__all__" ? "" : v)}>
            <SelectTrigger className="w-[200px]" data-testid="select-tenant-filter">
              <SelectValue placeholder="All Companies" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Companies</SelectItem>
              {tenants.map((tenant: any) => (
                <SelectItem key={tenant.id} value={tenant.id}>{tenant.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <Card className="bg-green-50 border-green-100">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-green-700">
              <DollarSign size={18} /> Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-800">${totalRevenue.toFixed(2)}</div>
            <p className="text-green-600/80 text-sm mt-1">From {ticketsWithCost.length} billed tickets</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Receipt size={18} /> Avg. Ticket Cost
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">${avgTicketCost.toFixed(2)}</div>
            <p className="text-muted-foreground text-sm mt-1">Per resolved ticket</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <CreditCard size={18} /> Inventory Value
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">${inventoryValue.toFixed(2)}</div>
            <p className="text-muted-foreground text-sm mt-1">Current stock cost</p>
          </CardContent>
        </Card>

        <Card className="bg-blue-50 border-blue-100">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-blue-700">
              <TrendingUp size={18} /> Potential Profit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-800">${potentialProfit.toFixed(2)}</div>
            <p className="text-blue-600/80 text-sm mt-1">From inventory markup</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="billing" className="space-y-6">
        <TabsList>
          <TabsTrigger value="billing" data-testid="tab-billing">Billing History</TabsTrigger>
          <TabsTrigger value="inventory" data-testid="tab-inventory-costs">Inventory Costs</TabsTrigger>
        </TabsList>

        <TabsContent value="billing">
          <Card>
            <CardHeader>
              <CardTitle>Recent Billed Tickets</CardTitle>
              <CardDescription>Tickets with associated costs</CardDescription>
            </CardHeader>
            <CardContent>
              {ticketsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ticket ID</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead className="text-right">Cost</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentBilledTickets.map((ticket) => (
                      <TableRow key={ticket.id} data-testid={`row-billing-${ticket.id}`}>
                        <TableCell className="font-mono text-xs">{ticket.id.slice(0, 8)}</TableCell>
                        <TableCell className="font-medium max-w-[200px] truncate">{ticket.title}</TableCell>
                        <TableCell>
                          <Badge variant={ticket.status === "closed" ? "default" : "secondary"} className="capitalize">
                            {ticket.status.replace("_", " ")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={
                            ticket.priority === "critical" ? "destructive" :
                            ticket.priority === "high" ? "default" : "outline"
                          } className="capitalize">
                            {ticket.priority}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium text-green-700">
                          ${parseFloat(ticket.totalCost || "0").toFixed(2)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {new Date(ticket.updatedAt).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                    {recentBilledTickets.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          No billed tickets found
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inventory">
          <Card>
            <CardHeader>
              <CardTitle>Inventory Cost Analysis</CardTitle>
              <CardDescription>Parts cost vs selling price breakdown</CardDescription>
            </CardHeader>
            <CardContent>
              {partsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Part Name</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Cost Price</TableHead>
                      <TableHead className="text-right">Sell Price</TableHead>
                      <TableHead className="text-right">Total Cost</TableHead>
                      <TableHead className="text-right">Potential Revenue</TableHead>
                      <TableHead className="text-right">Margin</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {spareParts.map((part) => {
                      const cost = parseFloat(part.costPrice);
                      const sell = parseFloat(part.sellingPrice);
                      const totalCost = part.quantity * cost;
                      const totalRevenue = part.quantity * sell;
                      const margin = sell > 0 ? ((sell - cost) / sell * 100) : 0;
                      return (
                        <TableRow key={part.id} data-testid={`row-cost-${part.id}`}>
                          <TableCell className="font-medium">{part.name}</TableCell>
                          <TableCell className="font-mono text-xs">{part.sku}</TableCell>
                          <TableCell className="text-right">{part.quantity}</TableCell>
                          <TableCell className="text-right">${cost.toFixed(2)}</TableCell>
                          <TableCell className="text-right">${sell.toFixed(2)}</TableCell>
                          <TableCell className="text-right">${totalCost.toFixed(2)}</TableCell>
                          <TableCell className="text-right text-green-700">${totalRevenue.toFixed(2)}</TableCell>
                          <TableCell className="text-right">
                            <Badge variant={margin > 30 ? "default" : margin > 10 ? "secondary" : "destructive"}>
                              {margin.toFixed(1)}%
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {spareParts.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                          No parts in inventory
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
}
