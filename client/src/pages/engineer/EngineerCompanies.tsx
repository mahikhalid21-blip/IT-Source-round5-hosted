import { useQuery } from "@tanstack/react-query";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2, Loader2, Ticket } from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";

export default function EngineerCompanies() {
  const currentUser = useCurrentUser();
  const userId = currentUser?.id || "";

  const { data: companies = [], isLoading } = useQuery({
    queryKey: ["/api/engineer/companies", userId],
    queryFn: async () => {
      const [assignments, tickets] = await Promise.all([
        api.engineer.getCompanies(userId), api.engineer.getTickets(userId),
      ]);
      return assignments.map((entry: any) => {
        const assigned = tickets.filter((ticket: any) => ticket.tenantId === entry.company.id);
        return { ...entry.company, domain: entry.company.website,
          openTicketCount: assigned.filter((ticket: any) => !["resolved", "closed"].includes(ticket.status)).length,
          totalTicketCount: entry.assignedTicketCount };
      });
    },
    enabled: !!userId,
  });

  return (
    <EngineerLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">My Companies</h1>
          <p className="text-muted-foreground mt-1">Companies assigned to you for support</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card className="card-odoo" data-testid="card-total-companies">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">Total Companies</p>
              <div className="w-9 h-9 rounded-lg bg-purple-100 flex items-center justify-center">
                <Building2 className="h-4 w-4 text-purple-600" />
              </div>
            </div>
            <div className="text-2xl font-bold" data-testid="stat-total-companies">{companies.length}</div>
          </CardContent>
        </Card>

        <Card className="card-odoo" data-testid="card-active-tickets">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">My Active Tickets</p>
              <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center">
                <Ticket className="h-4 w-4 text-blue-600" />
              </div>
            </div>
            <div className="text-2xl font-bold" data-testid="stat-active-tickets">
              {companies.reduce((sum: number, c: any) => sum + (c.openTicketCount || 0), 0)}
            </div>
          </CardContent>
        </Card>

        <Card className="card-odoo" data-testid="card-total-tickets">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">My Total Tickets</p>
              <div className="w-9 h-9 rounded-lg bg-green-100 flex items-center justify-center">
                <Ticket className="h-4 w-4 text-green-600" />
              </div>
            </div>
            <div className="text-2xl font-bold" data-testid="stat-total-tickets">
              {companies.reduce((sum: number, c: any) => sum + (c.totalTicketCount || 0), 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="card-odoo">
        <CardHeader>
          <CardTitle className="text-lg">Assigned Companies</CardTitle>
          <CardDescription>List of companies you provide support for</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground" data-testid="empty-companies">
              <Building2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No companies assigned</p>
              <p className="text-sm">Companies will appear here when assigned to you</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company Name</TableHead>
                  <TableHead>Domain</TableHead>
                  <TableHead>My Open Tickets</TableHead>
                  <TableHead>My Total Tickets</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company: any) => (
                  <TableRow key={company.id} data-testid={`company-row-${company.id}`}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                          {company.name?.substring(0, 2).toUpperCase()}
                        </div>
                        <span className="font-medium">{company.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {company.domain || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant="outline" 
                        className={company.openTicketCount > 0 ? "bg-blue-50 text-blue-700" : ""}
                      >
                        {company.openTicketCount || 0}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {company.totalTicketCount || 0}
                    </TableCell>
                    <TableCell>
                      <Badge 
                        className={company.status === "active" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}
                      >
                        {company.status || "active"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </EngineerLayout>
  );
}
