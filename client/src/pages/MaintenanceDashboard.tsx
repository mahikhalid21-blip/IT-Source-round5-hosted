import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users, Clock, AlertTriangle, Timer, Star, CheckCircle,
  Loader2, Download, CalendarDays, UserCheck, Ticket
} from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface DashboardSummary {
  totalTechnicians: number;
  checkedInToday: number;
  openTickets: number;
  overdueTickets: number;
  avgResolutionHours: number;
  avgRating: number;
}

interface AttendanceRow {
  technicianId: string;
  technicianName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  workingHours: number | null;
  status: "present" | "absent" | "active";
}

interface PerformanceRow {
  technicianId: string;
  technicianName: string;
  assignedTickets: number;
  openTickets: number;
  closedThisMonth: number;
  avgResolutionHours: number;
  avgRating: number;
  totalRatings: number;
  attendancePercentage: number;
}

interface TechnicianTickets {
  technicianId: string;
  technicianName: string;
  tickets: {
    ticketId: string;
    title: string;
    company: string;
    status: string;
    priority: string;
    createdAt: string;
    updatedAt: string;
  }[];
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    present: "bg-green-100 text-green-800 border-green-200",
    active: "bg-blue-100 text-blue-800 border-blue-200",
    absent: "bg-red-100 text-red-800 border-red-200",
    open: "bg-yellow-100 text-yellow-800 border-yellow-200",
    in_progress: "bg-blue-100 text-blue-800 border-blue-200",
    waiting: "bg-orange-100 text-orange-800 border-orange-200",
    resolved: "bg-green-100 text-green-800 border-green-200",
    closed: "bg-gray-100 text-gray-800 border-gray-200",
  };
  return map[status] || "bg-gray-100 text-gray-800";
}

function priorityBadge(priority: string) {
  const map: Record<string, string> = {
    low: "bg-gray-100 text-gray-700",
    medium: "bg-blue-100 text-blue-700",
    high: "bg-orange-100 text-orange-700",
    critical: "bg-red-100 text-red-700",
  };
  return map[priority] || "bg-gray-100 text-gray-700";
}

function downloadCSV(data: Record<string, any>[], filename: string) {
  if (data.length === 0) return;
  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(","),
    ...data.map(row =>
      headers.map(h => {
        const val = row[h];
        if (val === null || val === undefined) return "";
        const str = String(val);
        return str.includes(",") || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
      }).join(",")
    ),
  ].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function MaintenanceDashboard() {
  const currentUser = useCurrentUser();

  const { data: serverUser } = useQuery({
    queryKey: ["/api/auth/me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (!res.ok) return null;
      const data = await res.json();
      return data.user;
    },
    staleTime: 60 * 1000,
  });

  const user = currentUser || serverUser;
  const isAdmin = user?.isSystemAdmin || user?.role === "admin" || user?.role === "manager" || user?.role === "maintenance_manager";
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [techFilter, setTechFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState("attendance");

  const { data: summary, isLoading: loadingSummary } = useQuery<DashboardSummary>({
    queryKey: ["/api/maintenance-dashboard/summary"],
    queryFn: async () => {
      const res = await fetch("/api/maintenance-dashboard/summary", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch summary");
      return res.json();
    },
    enabled: !!isAdmin,
  });

  const { data: attendance = [], isLoading: loadingAttendance } = useQuery<AttendanceRow[]>({
    queryKey: ["/api/maintenance-dashboard/attendance", selectedDate, techFilter],
    queryFn: async () => {
      let url = `/api/maintenance-dashboard/attendance?date=${selectedDate}`;
      if (techFilter && techFilter !== "all") url += `&technicianId=${techFilter}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch attendance");
      return res.json();
    },
    enabled: !!isAdmin,
  });

  const { data: performance = [], isLoading: loadingPerformance } = useQuery<PerformanceRow[]>({
    queryKey: ["/api/maintenance-dashboard/performance"],
    queryFn: async () => {
      const res = await fetch("/api/maintenance-dashboard/performance", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch performance");
      return res.json();
    },
    enabled: !!isAdmin,
  });

  const { data: ticketsByTech = [], isLoading: loadingTickets } = useQuery<TechnicianTickets[]>({
    queryKey: ["/api/maintenance-dashboard/tickets", techFilter],
    queryFn: async () => {
      let url = "/api/maintenance-dashboard/tickets";
      if (techFilter && techFilter !== "all") url += `?technicianId=${techFilter}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tickets");
      return res.json();
    },
    enabled: !!isAdmin,
  });

  const allTechnicians = performance.map(p => ({ id: p.technicianId, name: p.technicianName }));

  if (!isAdmin) {
    return (
      <DashboardLayout isAdmin>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Access denied. Admin or Manager role required.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout isAdmin>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#1B2A4A]" data-testid="text-page-title">
              Maintenance Manager Dashboard
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Monitor technician performance, attendance, and ticket management
            </p>
          </div>
        </div>

        {loadingSummary ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-[#1B2A4A]" />
          </div>
        ) : summary ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <Card className="border shadow-sm" data-testid="card-total-technicians">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#1B2A4A]/10">
                    <Users className="w-5 h-5 text-[#1B2A4A]" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total Technicians</p>
                    <p className="text-2xl font-bold text-[#1B2A4A]" data-testid="text-total-technicians">{summary.totalTechnicians}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm" data-testid="card-checked-in">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-green-100">
                    <UserCheck className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Checked In Today</p>
                    <p className="text-2xl font-bold text-green-600" data-testid="text-checked-in">{summary.checkedInToday}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm" data-testid="card-open-tickets">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-yellow-100">
                    <Ticket className="w-5 h-5 text-yellow-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Open Tickets</p>
                    <p className="text-2xl font-bold text-yellow-600" data-testid="text-open-tickets">{summary.openTickets}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm" data-testid="card-overdue-tickets">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-red-100">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Overdue Tickets</p>
                    <p className="text-2xl font-bold text-red-600" data-testid="text-overdue-tickets">{summary.overdueTickets}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm" data-testid="card-avg-resolution">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-blue-100">
                    <Timer className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Avg Resolution</p>
                    <p className="text-2xl font-bold text-blue-600" data-testid="text-avg-resolution">{summary.avgResolutionHours}h</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm" data-testid="card-avg-rating">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-amber-100">
                    <Star className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Avg Rating</p>
                    <p className="text-2xl font-bold text-amber-600" data-testid="text-avg-rating">{summary.avgRating || "N/A"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-[#1B2A4A]/5">
            <TabsTrigger value="attendance" data-testid="tab-attendance">
              <Clock className="w-4 h-4 mr-1" /> Attendance
            </TabsTrigger>
            <TabsTrigger value="performance" data-testid="tab-performance">
              <CheckCircle className="w-4 h-4 mr-1" /> Performance
            </TabsTrigger>
            <TabsTrigger value="tickets" data-testid="tab-tickets">
              <Ticket className="w-4 h-4 mr-1" /> Tickets Overview
            </TabsTrigger>
          </TabsList>

          <TabsContent value="attendance">
            <Card className="border shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <CardTitle className="text-lg text-[#1B2A4A]">Attendance Records</CardTitle>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-muted-foreground" />
                      <Input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-40"
                        data-testid="input-date-filter"
                      />
                    </div>
                    <Select value={techFilter} onValueChange={setTechFilter}>
                      <SelectTrigger className="w-48" data-testid="select-tech-filter">
                        <SelectValue placeholder="All Technicians" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Technicians</SelectItem>
                        {allTechnicians.map(t => (
                          <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="button-export-attendance"
                      onClick={() => downloadCSV(attendance.map(a => ({
                        Technician: a.technicianName,
                        "Check In": a.checkInTime ? format(new Date(a.checkInTime), "HH:mm:ss") : "-",
                        "Check Out": a.checkOutTime ? format(new Date(a.checkOutTime), "HH:mm:ss") : "-",
                        "Working Hours": a.workingHours != null ? a.workingHours.toFixed(2) : "-",
                        Status: a.status,
                      })), `attendance_${selectedDate}.csv`)}
                    >
                      <Download className="w-4 h-4 mr-1" /> CSV
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {loadingAttendance ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : attendance.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No attendance records found</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Technician</TableHead>
                          <TableHead>Check-in</TableHead>
                          <TableHead>Check-out</TableHead>
                          <TableHead>Working Hours</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {attendance.map((row) => (
                          <TableRow key={row.technicianId} data-testid={`row-attendance-${row.technicianId}`}>
                            <TableCell className="font-medium">{row.technicianName}</TableCell>
                            <TableCell>
                              {row.checkInTime ? format(new Date(row.checkInTime), "hh:mm a") : "-"}
                            </TableCell>
                            <TableCell>
                              {row.checkOutTime ? format(new Date(row.checkOutTime), "hh:mm a") : "-"}
                            </TableCell>
                            <TableCell>
                              {row.workingHours != null ? `${row.workingHours.toFixed(2)} hrs` : "-"}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={cn("text-xs", statusBadge(row.status))}>
                                {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="performance">
            <Card className="border shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <CardTitle className="text-lg text-[#1B2A4A]">Technician Performance</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="button-export-performance"
                    onClick={() => downloadCSV(performance.map(p => ({
                      Technician: p.technicianName,
                      "Assigned Tickets": p.assignedTickets,
                      "Open Tickets": p.openTickets,
                      "Closed This Month": p.closedThisMonth,
                      "Avg Resolution (hrs)": p.avgResolutionHours,
                      "Avg Rating": p.avgRating || "N/A",
                      "Total Ratings": p.totalRatings,
                      "Attendance %": p.attendancePercentage,
                    })), "technician_performance.csv")}
                  >
                    <Download className="w-4 h-4 mr-1" /> CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {loadingPerformance ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : performance.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No technician data available</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Technician</TableHead>
                          <TableHead className="text-center">Assigned</TableHead>
                          <TableHead className="text-center">Open</TableHead>
                          <TableHead className="text-center">Closed (Month)</TableHead>
                          <TableHead className="text-center">Avg Resolution</TableHead>
                          <TableHead className="text-center">Avg Rating</TableHead>
                          <TableHead className="text-center">Attendance %</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {performance.map((row) => (
                          <TableRow key={row.technicianId} data-testid={`row-performance-${row.technicianId}`}>
                            <TableCell className="font-medium">{row.technicianName}</TableCell>
                            <TableCell className="text-center">{row.assignedTickets}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant="outline" className={cn("text-xs", row.openTickets > 0 ? "bg-yellow-100 text-yellow-800" : "bg-green-100 text-green-800")}>
                                {row.openTickets}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center">{row.closedThisMonth}</TableCell>
                            <TableCell className="text-center">{row.avgResolutionHours}h</TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-1">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                <span>{row.avgRating > 0 ? row.avgRating.toFixed(1) : "N/A"}</span>
                                {row.totalRatings > 0 && (
                                  <span className="text-xs text-muted-foreground">({row.totalRatings})</span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                                  <div
                                    className={cn("h-full rounded-full", row.attendancePercentage >= 80 ? "bg-green-500" : row.attendancePercentage >= 50 ? "bg-yellow-500" : "bg-red-500")}
                                    style={{ width: `${row.attendancePercentage}%` }}
                                  />
                                </div>
                                <span className="text-sm">{row.attendancePercentage}%</span>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tickets">
            <Card className="border shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <CardTitle className="text-lg text-[#1B2A4A]">Ticket Overview by Technician</CardTitle>
                  <Select value={techFilter} onValueChange={setTechFilter}>
                    <SelectTrigger className="w-48" data-testid="select-tech-filter-tickets">
                      <SelectValue placeholder="All Technicians" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Technicians</SelectItem>
                      {allTechnicians.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {loadingTickets ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : ticketsByTech.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No ticket data available</p>
                ) : (
                  <div className="space-y-6">
                    {ticketsByTech.map((group) => (
                      <div key={group.technicianId} data-testid={`group-tickets-${group.technicianId}`}>
                        <h3 className="font-semibold text-[#1B2A4A] mb-2 flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          {group.technicianName}
                          <Badge variant="outline" className="text-xs">{group.tickets.length} tickets</Badge>
                        </h3>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Ticket #</TableHead>
                                <TableHead>Title</TableHead>
                                <TableHead>Company</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Priority</TableHead>
                                <TableHead>Created</TableHead>
                                <TableHead>Last Update</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {group.tickets.map((ticket) => (
                                <TableRow key={ticket.ticketId}>
                                  <TableCell className="font-mono text-xs">{ticket.ticketId.slice(0, 12)}...</TableCell>
                                  <TableCell className="font-medium max-w-[200px] truncate">{ticket.title}</TableCell>
                                  <TableCell>{ticket.company}</TableCell>
                                  <TableCell>
                                    <Badge variant="outline" className={cn("text-xs", statusBadge(ticket.status))}>
                                      {ticket.status.replace("_", " ")}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant="outline" className={cn("text-xs", priorityBadge(ticket.priority))}>
                                      {ticket.priority}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {format(new Date(ticket.createdAt), "MMM dd, yyyy")}
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {format(new Date(ticket.updatedAt), "MMM dd, yyyy")}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
