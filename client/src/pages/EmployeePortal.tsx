import DemoNotice from "@/components/DemoNotice";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { 
  Laptop, 
  Printer, 
  Monitor, 
  Wifi, 
  Phone, 
  Tablet, 
  Server, 
  HardDrive,
  Plus,
  MessageSquare,
  Clock,
  CheckCircle,
  AlertCircle,
  Loader2,
  LogOut,
  User,
  Star,
  Paperclip,
  X,
  FileText,
  ImageIcon,
  Send,
  ArrowLeft,
  ChevronRight,
  DollarSign,
  Award,
  Wallet
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser, refreshCurrentUser } from "@/hooks/useCurrentUser";
import { useUpload } from "@/hooks/use-upload";
import logoImage from "@/assets/logo.png";

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB

const deviceIcons: Record<string, any> = {
  laptop: Laptop,
  desktop: Monitor,
  printer: Printer,
  router: Wifi,
  phone: Phone,
  tablet: Tablet,
  server: Server,
  network: Wifi,
  monitor: Monitor,
  ups: HardDrive,
  scanner: Printer,
  peripheral: HardDrive,
  other: HardDrive,
};

const ticketTypeLabels: Record<string, string> = {
  issue: "Technical Issue",
  request: "New Device Request",
  inquiry: "General Inquiry",
};

const categoryLabels: Record<string, string> = {
  hardware: "Hardware",
  software: "Software",
  network: "Network",
  printer: "Printer",
  email: "Email",
  security: "Security",
  other: "Other",
};

const statusColors: Record<string, string> = {
  open: "bg-blue-500",
  in_progress: "bg-yellow-500",
  waiting: "bg-orange-500",
  resolved: "bg-green-500",
  closed: "bg-gray-500",
};

export default function EmployeePortal() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [, setLocation] = useLocation();
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [ratingDialogOpen, setRatingDialogOpen] = useState(false);
  const [ratingTicket, setRatingTicket] = useState<any>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [csatDialogOpen, setCsatDialogOpen] = useState(false);
  const [csatTicket, setCsatTicket] = useState<any>(null);
  const [csatValue, setCsatValue] = useState(0);
  const [csatComment, setCsatComment] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [newComment, setNewComment] = useState("");

  // Role-based access guard: redirect non-employees to appropriate portal
  useEffect(() => {
    if (currentUser === null) {
      // Not logged in - redirect to login
      setLocation("/login");
    } else if (currentUser) {
      if (currentUser.isEngineer || currentUser.role === "engineer") {
        setLocation("/engineer");
      } else if (currentUser.isSystemAdmin) {
        setLocation("/admin");
      } else if (currentUser.role === "admin" || currentUser.role === "manager" || currentUser.role === "maintenance_manager") {
        setLocation("/tenant/dashboard");
      } else if (currentUser.role === "client_viewer") {
        setLocation("/portal/dashboard");
      }
    }
  }, [currentUser, setLocation]);
  
  const [ticketForm, setTicketForm] = useState({
    title: "",
    description: "",
    ticketType: "issue",
    category: "other",
    priority: "medium",
    deviceId: "",
  });
  const [attachments, setAttachments] = useState<{ name: string; path: string; type: string }[]>([]);
  
  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      setAttachments(prev => [...prev, { 
        name: response.metadata.name, 
        path: response.objectPath,
        type: response.metadata.contentType 
      }]);
    },
    onError: (error) => {
      toast({
        title: "Upload Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const { data: devices = [], isLoading: devicesLoading } = useQuery({
    queryKey: ["/api/employee/devices"],
    queryFn: async () => {
      const res = await fetch("/api/employee/devices", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch devices");
      return res.json();
    },
  });

  const { data: tickets = [], isLoading: ticketsLoading } = useQuery({
    queryKey: ["/api/employee/tickets"],
    queryFn: async () => {
      const res = await fetch("/api/employee/tickets", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tickets");
      return res.json();
    },
  });

  const [selectedPayrollId, setSelectedPayrollId] = useState<string>("");

  const { data: payrollSlips = [] } = useQuery({
    queryKey: ["/api/employee/payroll"],
    queryFn: async () => {
      const res = await fetch("/api/employee/payroll", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const effectivePayrollId = selectedPayrollId || (payrollSlips.length > 0 ? payrollSlips[0].id : "");

  const { data: payrollDetail } = useQuery({
    queryKey: ["/api/employee/payroll", effectivePayrollId],
    queryFn: async () => {
      const res = await fetch(`/api/employee/payroll/${effectivePayrollId}`, { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!effectivePayrollId,
  });

  const { data: myEvaluations = [] } = useQuery({
    queryKey: ["/api/employee/evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/employee/evaluations", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const createTicketMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch("/api/employee/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create ticket");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employee/tickets"] });
      setIsNewTicketOpen(false);
      setTicketForm({
        title: "",
        description: "",
        ticketType: "issue",
        category: "other",
        priority: "medium",
        deviceId: "",
      });
      setAttachments([]);
      toast({
        title: "Ticket Created",
        description: "Your support request has been submitted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create ticket",
        variant: "destructive",
      });
    },
  });

  const rateEngineerMutation = useMutation({
    mutationFn: async ({ ticketId, data }: { ticketId: string; data: any }) => {
      const res = await fetch(`/api/tickets/${ticketId}/engineer-rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to submit rating");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employee/tickets"] });
      setRatingDialogOpen(false);
      setRatingTicket(null);
      setRatingValue(5);
      setRatingComment("");
      toast({
        title: "Rating Submitted",
        description: "Thank you for rating our IT representative!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to submit rating",
        variant: "destructive",
      });
    },
  });

  const handleSubmitRating = () => {
    if (!ratingTicket) return;
    rateEngineerMutation.mutate({
      ticketId: ratingTicket.id,
      data: {
        engineerId: ratingTicket.assignedToEngineerId,
        tenantId: currentUser?.tenantId,
        submittedByUserId: currentUser?.id,
        rating: ratingValue,
        comment: ratingComment || null,
      },
    });
  };

  const rateTicketMutation = useMutation({
    mutationFn: async ({ ticketId, data }: { ticketId: string; data: any }) => {
      const res = await fetch(`/api/tickets/${ticketId}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to submit rating");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employee/tickets"] });
      setCsatDialogOpen(false);
      setCsatTicket(null);
      setCsatValue(0);
      setCsatComment("");
      toast({
        title: "Rating Submitted",
        description: "Thank you for rating this ticket!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to submit rating",
        variant: "destructive",
      });
    },
  });

  const openCsatDialog = (ticket: any) => {
    setCsatTicket(ticket);
    setCsatValue(0);
    setCsatComment("");
    setCsatDialogOpen(true);
  };

  const handleSubmitCsat = () => {
    if (!csatTicket) return;
    if (csatValue === 0) {
      toast({ title: "Rating Required", description: "Please select a star rating.", variant: "destructive" });
      return;
    }
    rateTicketMutation.mutate({
      ticketId: csatTicket.id,
      data: {
        ratingOverall: csatValue,
        comment: csatComment || undefined,
      },
    });
  };

  const openRatingDialog = (ticket: any) => {
    setRatingTicket(ticket);
    setRatingValue(5);
    setRatingComment("");
    setRatingDialogOpen(true);
  };

  const { data: ticketMessages = [], isLoading: messagesLoading } = useQuery({
    queryKey: ["/api/employee/tickets", selectedTicketId, "messages"],
    queryFn: async () => {
      const res = await fetch(`/api/employee/tickets/${selectedTicketId}/messages`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch messages");
      return res.json();
    },
    enabled: !!selectedTicketId,
  });

  const addCommentMutation = useMutation({
    mutationFn: async ({ ticketId, content }: { ticketId: string; content: string }) => {
      const res = await fetch(`/api/employee/tickets/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error("Failed to add comment");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employee/tickets", selectedTicketId, "messages"] });
      setNewComment("");
      toast({
        title: "Comment Added",
        description: "Your message has been sent to the IT team.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add comment",
        variant: "destructive",
      });
    },
  });

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !selectedTicketId) return;
    addCommentMutation.mutate({ ticketId: selectedTicketId, content: newComment.trim() });
  };

  const selectedTicket = tickets.find((t: any) => t.id === selectedTicketId);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > MAX_FILE_SIZE) {
          toast({
            title: "File Too Large",
            description: `${file.name} exceeds 2MB limit. Please select a smaller file.`,
            variant: "destructive",
          });
          continue;
        }
        await uploadFile(file);
      }
    }
    e.target.value = '';
  };
  
  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    createTicketMutation.mutate({
      ...ticketForm,
      deviceId: ticketForm.deviceId === "__none__" ? null : ticketForm.deviceId || null,
      ...(attachments.length > 0 ? { attachments: attachments.map(a => a.path) } : {}),
    });
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    localStorage.removeItem("currentUser");
    refreshCurrentUser();
    window.location.href = "/";
  };

  const activeTickets = tickets.filter((t: any) => !["resolved", "closed"].includes(t.status));
  const pastTickets = tickets.filter((t: any) => ["resolved", "closed"].includes(t.status));

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-card border-b blur-header safe-area-top">
        <div className="container mx-auto px-4 h-14 md:h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={logoImage} alt="IT Source" className="w-9 h-9 md:w-10 md:h-10 rounded-lg" />
            <div>
              <h1 className="font-bold text-base md:text-lg">IT Source</h1>
              <p className="text-[10px] md:text-xs text-muted-foreground">Employee Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-4">
            <div className="hidden sm:flex items-center gap-2 text-sm">
              <User className="h-4 w-4" />
              <span className="font-medium">{currentUser.name}</span>
            </div>
            <Button variant="outline" size="sm" onClick={handleLogout} data-testid="button-logout" className="haptic-press">
              <LogOut className="h-4 w-4 md:mr-2" />
              <span className="hidden md:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 md:py-8 safe-area-bottom">
<DemoNotice />
        <div className="mb-8">
          <h2 className="text-2xl font-bold mb-2">Welcome, {currentUser.name}</h2>
          <p className="text-muted-foreground">Manage your devices and support requests</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-4">
                <div>
                  <CardTitle className="text-lg">My Devices</CardTitle>
                  <CardDescription>Devices assigned to you</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {devicesLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : devices.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <HardDrive className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p>No devices assigned to you</p>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {devices.map((device: any) => {
                      const Icon = deviceIcons[device.type] || HardDrive;
                      return (
                        <div
                          key={device.id}
                          className="flex items-start gap-4 p-4 rounded-lg border bg-muted/30"
                          data-testid={`device-card-${device.id}`}
                        >
                          <div className="p-2 rounded-lg bg-primary/10">
                            <Icon className="h-6 w-6 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium truncate">{device.name}</h4>
                            <p className="text-sm text-muted-foreground">{device.model}</p>
                            {device.manufacturer && (
                              <p className="text-xs text-muted-foreground">{device.manufacturer}</p>
                            )}
                            <div className="flex items-center gap-2 mt-2">
                              <Badge variant="outline" className="text-xs">
                                {device.type}
                              </Badge>
                              <Badge 
                                variant="outline" 
                                className={cn(
                                  "text-xs",
                                  device.status === "active" ? "text-green-600" : "text-yellow-600"
                                )}
                              >
                                {device.status}
                              </Badge>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Tabs defaultValue="active" className="w-full">
              <div className="flex items-center justify-between mb-4">
                <TabsList>
                  <TabsTrigger value="active" data-testid="tab-active-tickets">
                    Active ({activeTickets.length})
                  </TabsTrigger>
                  <TabsTrigger value="past" data-testid="tab-past-tickets">
                    Past ({pastTickets.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="active">
                <Card>
                  <CardContent className="pt-6">
                    {ticketsLoading ? (
                      <div className="flex justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin" />
                      </div>
                    ) : activeTickets.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <CheckCircle className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p>No active tickets</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeTickets.map((ticket: any) => (
                          <div
                            key={ticket.id}
                            className="flex items-start gap-4 p-4 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer group"
                            data-testid={`ticket-card-${ticket.id}`}
                            onClick={() => setSelectedTicketId(ticket.id)}
                          >
                            <div className={cn("w-2 h-2 rounded-full mt-2", statusColors[ticket.status])} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="font-medium group-hover:text-primary transition-colors">{ticket.title}</h4>
                                <Badge variant="outline" className="shrink-0">
                                  {ticketTypeLabels[ticket.ticketType] || ticket.ticketType}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                                {ticket.description}
                              </p>
                              <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatDistanceToNow(new Date(ticket.createdAt))} ago
                                </span>
                                <Badge variant="secondary" className="text-xs">
                                  {categoryLabels[ticket.category] || ticket.category}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="past">
                <Card>
                  <CardContent className="pt-6">
                    {pastTickets.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p>No past tickets</p>
                      </div>
                    ) : (
                      <ScrollArea className="h-[400px]">
                        <div className="space-y-3">
                          {pastTickets.map((ticket: any) => (
                            <div
                              key={ticket.id}
                              className="flex items-start gap-4 p-4 rounded-lg border hover:opacity-100 opacity-80 transition-opacity cursor-pointer group"
                              data-testid={`past-ticket-card-${ticket.id}`}
                              onClick={() => setSelectedTicketId(ticket.id)}
                            >
                              <div className={cn("w-2 h-2 rounded-full mt-2", statusColors[ticket.status])} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="font-medium group-hover:text-primary transition-colors">{ticket.title}</h4>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {['resolved', 'closed'].includes(ticket.status) && !ticket.ticketRating && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={(e) => { e.stopPropagation(); openCsatDialog(ticket); }}
                                        className="text-yellow-600 border-yellow-300 hover:bg-yellow-50"
                                        data-testid={`button-rate-ticket-${ticket.id}`}
                                      >
                                        <Star className="h-4 w-4 mr-1" />
                                        Rate Ticket
                                      </Button>
                                    )}
                                    {ticket.ticketRating && (
                                      <div className="flex items-center gap-1 text-yellow-500">
                                        <Star className="h-4 w-4 fill-yellow-400" />
                                        <span className="text-xs font-medium">{ticket.ticketRating.ratingOverall}/5</span>
                                      </div>
                                    )}
                                    {ticket.assignedToEngineerId && !ticket.engineerRating && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={(e) => { e.stopPropagation(); openRatingDialog(ticket); }}
                                        className="text-yellow-600 border-yellow-300 hover:bg-yellow-50"
                                        data-testid={`button-rate-engineer-${ticket.id}`}
                                      >
                                        <Star className="h-4 w-4 mr-1" />
                                        Rate IT Rep
                                      </Button>
                                    )}
                                    {ticket.engineerRating && (
                                      <div className="flex items-center gap-1 text-yellow-500">
                                        <Star className="h-4 w-4 fill-yellow-400" />
                                        <span className="text-xs font-medium">{ticket.engineerRating.rating}/5</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <p className="text-sm text-muted-foreground line-clamp-1 mt-1">
                                  {ticket.description}
                                </p>
                                <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                                  <Clock className="h-3 w-3" />
                                  {formatDistanceToNow(new Date(ticket.createdAt))} ago
                                  <Badge variant="outline" className="ml-2">
                                    {ticket.status}
                                  </Badge>
                                  {ticket.assignedEngineerName && (
                                    <span className="text-primary">
                                      IT Rep: {ticket.assignedEngineerName}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Wallet size={18} /> My Payroll
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {payrollSlips.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                      <DollarSign className="h-10 w-10 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">No payroll records yet</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <Select value={selectedPayrollId || payrollSlips[0]?.id}
                        onValueChange={setSelectedPayrollId}>
                        <SelectTrigger data-testid="select-payroll-month">
                          <SelectValue placeholder="Select month" />
                        </SelectTrigger>
                        <SelectContent>
                          {payrollSlips.map((s: any) => (
                            <SelectItem key={s.id} value={s.id}>{s.periodYearMonth}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {(() => {
                        const slip = payrollDetail || payrollSlips[0];
                        if (!slip) return null;
                        return (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg">
                              <span className="text-sm">Base Salary</span>
                              <span className="font-medium" data-testid="emp-base-salary">
                                {parseFloat(slip.baseSalary || 0).toLocaleString()} {slip.currency || "EGP"}
                              </span>
                            </div>

                            {slip.allowancesList && slip.allowancesList.length > 0 && (
                              <>
                                {slip.allowancesList.map((a: any, i: number) => (
                                  <div key={a.id || i} className="flex items-center justify-between py-2 px-3 bg-green-50 rounded-lg">
                                    <span className="text-sm">{a.name}</span>
                                    <span className="font-medium text-green-600">
                                      +{parseFloat(a.amount).toLocaleString()} {slip.currency || "EGP"}
                                    </span>
                                  </div>
                                ))}
                              </>
                            )}

                            {(!slip.allowancesList || slip.allowancesList.length === 0) && parseFloat(slip.allowances) > 0 && (
                              <div className="flex items-center justify-between py-2 px-3 bg-green-50 rounded-lg">
                                <span className="text-sm">Allowances</span>
                                <span className="font-medium text-green-600">
                                  +{parseFloat(slip.allowances).toLocaleString()} {slip.currency || "EGP"}
                                </span>
                              </div>
                            )}

                            {slip.deductions && slip.deductions.length > 0 && (
                              <>
                                {slip.deductions.map((d: any, i: number) => (
                                  <div key={d.id || i} className="flex items-center justify-between py-2 px-3 bg-red-50 rounded-lg">
                                    <span className="text-sm">{d.reason}</span>
                                    <span className="font-medium text-red-600">
                                      -{parseFloat(d.amount).toLocaleString()} {slip.currency || "EGP"}
                                    </span>
                                  </div>
                                ))}
                              </>
                            )}

                            {(!slip.deductions || slip.deductions.length === 0) && parseFloat(slip.deductionsTotal) > 0 && (
                              <div className="flex items-center justify-between py-2 px-3 bg-red-50 rounded-lg">
                                <span className="text-sm">Deductions</span>
                                <span className="font-medium text-red-600">
                                  -{parseFloat(slip.deductionsTotal).toLocaleString()} {slip.currency || "EGP"}
                                </span>
                              </div>
                            )}

                            <Separator />
                            <div className="flex items-center justify-between py-3 px-4 bg-primary/5 rounded-lg border border-primary/20">
                              <span className="font-medium">Net Salary</span>
                              <span className="text-lg font-bold text-primary" data-testid="emp-net-salary">
                                {parseFloat(slip.netSalary || 0).toLocaleString()} {slip.currency || "EGP"}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Award size={18} /> My Evaluations
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {myEvaluations.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                      <Star className="h-10 w-10 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">No evaluations yet</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {myEvaluations.map((ev: any) => {
                        const perfColors: Record<string, string> = {
                          excellent: "bg-green-100 text-green-800",
                          good: "bg-blue-100 text-blue-800",
                          average: "bg-yellow-100 text-yellow-800",
                          needs_improvement: "bg-orange-100 text-orange-800",
                          poor: "bg-red-100 text-red-800",
                        };
                        const perfLabels: Record<string, string> = {
                          excellent: "Excellent",
                          good: "Good",
                          average: "Average",
                          needs_improvement: "Needs Improvement",
                          poor: "Poor",
                        };
                        const criteriaList = [
                          { key: "criteriaCommitment", label: "Commitment", icon: "⏰", color: "blue" },
                          { key: "criteriaSocialIntelligence", label: "Social Intelligence", icon: "🤝", color: "purple" },
                          { key: "criteriaLearning", label: "Learning & Development", icon: "📚", color: "green" },
                          { key: "criteriaInnovation", label: "Innovation & Initiative", icon: "💡", color: "yellow" },
                          { key: "criteriaPerformanceQuality", label: "Performance Quality", icon: "📈", color: "red" },
                        ];
                        const calcImpact = (score: number) => (score - 50) * 10;
                        const hasCriteria = ev.criteriaCommitment != null;
                        return (
                          <div key={ev.id} className="p-3 rounded-lg border space-y-2" data-testid={`eval-${ev.id}`}>
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">{ev.periodYearMonth}</span>
                              <Badge className={perfColors[ev.performance] || ""}>
                                {perfLabels[ev.performance] || ev.performance}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: 10 }, (_, i) => (
                                <Star key={i} size={12}
                                  className={i < ev.rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"} />
                              ))}
                              <span className="text-xs ml-1 text-muted-foreground">{ev.rating}/10</span>
                            </div>
                            {ev.strengths && (
                              <p className="text-xs text-green-700"><strong>Strengths:</strong> {ev.strengths}</p>
                            )}
                            {ev.areasForImprovement && (
                              <p className="text-xs text-orange-700"><strong>Improve:</strong> {ev.areasForImprovement}</p>
                            )}
                            {ev.comments && (
                              <p className="text-xs text-muted-foreground">{ev.comments}</p>
                            )}
                            {hasCriteria && (
                              <div className="mt-2 space-y-1.5 pt-2 border-t">
                                <p className="text-xs font-semibold text-muted-foreground mb-1">Evaluation Criteria</p>
                                {criteriaList.map((c) => {
                                  const score = ev[c.key] as number | null;
                                  if (score == null) return null;
                                  const impact = calcImpact(score);
                                  return (
                                    <div key={c.key} className="space-y-0.5">
                                      <div className="flex items-center justify-between text-xs">
                                        <span>{c.icon} {c.label}</span>
                                        <div className="flex items-center gap-2">
                                          <span className="font-bold">{score}%</span>
                                          <span className={`${impact >= 0 ? "text-green-600" : "text-red-600"}`}>
                                            {impact >= 0 ? "+" : ""}{impact} EGP
                                          </span>
                                        </div>
                                      </div>
                                      <div className="w-full h-1.5 bg-gray-200 rounded overflow-hidden">
                                        <div className={`h-full rounded ${score >= 50 ? "bg-green-500" : "bg-red-500"}`} style={{ width: `${score}%` }} />
                                      </div>
                                    </div>
                                  );
                                })}
                                <div className="flex justify-between items-center pt-1 border-t text-xs font-semibold">
                                  <span>Total Financial Impact</span>
                                  {(() => {
                                    const total = criteriaList.reduce((s, c) => s + (ev[c.key] != null ? calcImpact(ev[c.key]) : 0), 0);
                                    return <span className={total >= 0 ? "text-green-600" : "text-red-600"}>{total >= 0 ? "+" : ""}{total} EGP</span>;
                                  })()}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <div>
            <Card className="sticky top-24">
              <CardHeader>
                <CardTitle className="text-lg">Need Help?</CardTitle>
                <CardDescription>Create a new support ticket</CardDescription>
              </CardHeader>
              <CardContent>
                <Dialog open={isNewTicketOpen} onOpenChange={setIsNewTicketOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full" size="lg" data-testid="button-new-ticket">
                      <Plus className="h-5 w-5 mr-2" />
                      New Support Ticket
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Create Support Ticket</DialogTitle>
                      <DialogDescription>
                        Describe your issue and we'll help you resolve it
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCreateTicket} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="ticketType">Request Type</Label>
                          <Select
                            value={ticketForm.ticketType}
                            onValueChange={(v) => setTicketForm({ ...ticketForm, ticketType: v })}
                          >
                            <SelectTrigger data-testid="select-ticket-type">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="issue">Technical Issue</SelectItem>
                              <SelectItem value="request">New Device Request</SelectItem>
                              <SelectItem value="inquiry">General Inquiry</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="category">Category</Label>
                          <Select
                            value={ticketForm.category}
                            onValueChange={(v) => setTicketForm({ ...ticketForm, category: v })}
                          >
                            <SelectTrigger data-testid="select-category">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="hardware">Hardware</SelectItem>
                              <SelectItem value="software">Software</SelectItem>
                              <SelectItem value="network">Network</SelectItem>
                              <SelectItem value="printer">Printer</SelectItem>
                              <SelectItem value="email">Email</SelectItem>
                              <SelectItem value="security">Security</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="device">Related Device (optional)</Label>
                        <Select
                          value={ticketForm.deviceId || "__none__"}
                          onValueChange={(v) => setTicketForm({ ...ticketForm, deviceId: v })}
                        >
                          <SelectTrigger data-testid="select-device">
                            <SelectValue placeholder="Select a device" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Not device-related</SelectItem>
                            {devices.map((device: any) => (
                              <SelectItem key={device.id} value={device.id}>
                                {device.name} ({device.type})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="priority">Priority</Label>
                        <Select
                          value={ticketForm.priority}
                          onValueChange={(v) => setTicketForm({ ...ticketForm, priority: v })}
                        >
                          <SelectTrigger data-testid="select-priority">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                            <SelectItem value="critical">Critical</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="title">Subject</Label>
                        <Input
                          id="title"
                          value={ticketForm.title}
                          onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
                          placeholder="Brief description of the issue"
                          required
                          data-testid="input-ticket-title"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea
                          id="description"
                          value={ticketForm.description}
                          onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                          placeholder="Provide details about your issue or request..."
                          rows={4}
                          required
                          data-testid="input-ticket-description"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Attachments (optional, max 2MB per file)</Label>
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer">
                            <input
                              type="file"
                              className="hidden"
                              accept="image/*,.pdf,.doc,.docx,.txt"
                              multiple
                              onChange={handleFileSelect}
                              disabled={isUploading}
                              data-testid="input-ticket-attachments"
                            />
                            <div className={cn(
                              "flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors",
                              isUploading 
                                ? "bg-muted text-muted-foreground cursor-wait" 
                                : "hover:bg-accent hover:text-accent-foreground"
                            )}>
                              {isUploading ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  <span className="text-sm">Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <Paperclip className="h-4 w-4" />
                                  <span className="text-sm">Attach Files</span>
                                </>
                              )}
                            </div>
                          </label>
                        </div>
                        {attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {attachments.map((file, index) => (
                              <div 
                                key={index} 
                                className="flex items-center gap-2 bg-muted px-3 py-1.5 rounded-md text-sm"
                              >
                                {file.type?.startsWith('image/') ? (
                                  <ImageIcon className="h-4 w-4 text-blue-500" />
                                ) : (
                                  <FileText className="h-4 w-4 text-orange-500" />
                                )}
                                <span className="max-w-[150px] truncate">{file.name}</span>
                                <button 
                                  type="button"
                                  onClick={() => removeAttachment(index)}
                                  className="text-muted-foreground hover:text-destructive"
                                  data-testid={`btn-remove-attachment-${index}`}
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setIsNewTicketOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" disabled={createTicketMutation.isPending} data-testid="button-submit-ticket">
                          {createTicketMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Submit Ticket
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>

                <div className="mt-6 space-y-4 text-sm text-muted-foreground">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-primary shrink-0" />
                    <p>For urgent issues, please mark the priority as High or Critical</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <MessageSquare className="h-5 w-5 text-primary shrink-0" />
                    <p>Our support team typically responds within 4 business hours</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Dialog open={ratingDialogOpen} onOpenChange={setRatingDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rate Your IT Representative</DialogTitle>
            <DialogDescription>
              How was your experience with our IT support representative?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingValue(star)}
                  className="focus:outline-none transition-transform hover:scale-110"
                  data-testid={`star-rating-${star}`}
                >
                  <Star
                    className={cn(
                      "h-10 w-10 transition-colors",
                      star <= ratingValue
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-gray-300 hover:text-yellow-200"
                    )}
                  />
                </button>
              ))}
            </div>
            <div className="text-center text-sm text-muted-foreground">
              {ratingValue === 1 && "Poor"}
              {ratingValue === 2 && "Below Average"}
              {ratingValue === 3 && "Average"}
              {ratingValue === 4 && "Good"}
              {ratingValue === 5 && "Excellent"}
            </div>
            <div className="space-y-2">
              <Label htmlFor="rating-comment">Comment (optional)</Label>
              <Textarea
                id="rating-comment"
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                placeholder="Share your feedback about the service..."
                rows={3}
                data-testid="input-rating-comment"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRatingDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitRating}
              disabled={rateEngineerMutation.isPending}
              data-testid="button-submit-rating"
            >
              {rateEngineerMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Rating
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={csatDialogOpen} onOpenChange={setCsatDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rate This Ticket</DialogTitle>
            <DialogDescription>
              How satisfied are you with the resolution of this ticket?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setCsatValue(star)}
                  className="focus:outline-none transition-transform hover:scale-110"
                  data-testid={`csat-star-rating-${star}`}
                >
                  <Star
                    className={cn(
                      "h-10 w-10 transition-colors",
                      star <= csatValue
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-gray-300 hover:text-yellow-200"
                    )}
                  />
                </button>
              ))}
            </div>
            <div className="text-center text-sm text-muted-foreground">
              {csatValue === 1 && "Very Dissatisfied"}
              {csatValue === 2 && "Dissatisfied"}
              {csatValue === 3 && "Neutral"}
              {csatValue === 4 && "Satisfied"}
              {csatValue === 5 && "Very Satisfied"}
            </div>
            <div className="space-y-2">
              <Label htmlFor="csat-comment">Comment (optional)</Label>
              <Textarea
                id="csat-comment"
                value={csatComment}
                onChange={(e) => setCsatComment(e.target.value)}
                placeholder="Share your feedback about the service..."
                rows={3}
                data-testid="input-csat-comment"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCsatDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitCsat}
              disabled={rateTicketMutation.isPending || csatValue === 0}
              data-testid="button-submit-csat"
            >
              {rateTicketMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Rating
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedTicketId} onOpenChange={(open) => !open && setSelectedTicketId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          {selectedTicket && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <span>Ticket #{selectedTicket.id.slice(-6)}</span>
                  <span>•</span>
                  <span>{formatDistanceToNow(new Date(selectedTicket.createdAt))} ago</span>
                </div>
                <DialogTitle className="text-xl">{selectedTicket.title}</DialogTitle>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline">
                    {ticketTypeLabels[selectedTicket.ticketType] || selectedTicket.ticketType}
                  </Badge>
                  <Badge variant="outline">
                    {categoryLabels[selectedTicket.category] || selectedTicket.category}
                  </Badge>
                  <Badge className={cn(
                    "capitalize",
                    selectedTicket.status === "open" && "bg-blue-100 text-blue-800",
                    selectedTicket.status === "in_progress" && "bg-yellow-100 text-yellow-800",
                    selectedTicket.status === "resolved" && "bg-green-100 text-green-800",
                    selectedTicket.status === "closed" && "bg-gray-100 text-gray-800"
                  )}>
                    {selectedTicket.status.replace("_", " ")}
                  </Badge>
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-hidden">
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium mb-2">Description</h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap bg-muted/50 p-3 rounded-lg">
                      {selectedTicket.description}
                    </p>
                  </div>

                  {selectedTicket.assignedEngineerName && (
                    <div className="flex items-center gap-2 text-sm">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">Assigned to:</span>
                      <span className="font-medium text-primary">{selectedTicket.assignedEngineerName}</span>
                    </div>
                  )}

                  <Separator />

                  <div>
                    <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      Conversation ({ticketMessages.length})
                    </h4>
                    
                    <ScrollArea className="h-[200px] pr-4">
                      {messagesLoading ? (
                        <div className="flex justify-center py-8">
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </div>
                      ) : ticketMessages.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground text-sm">
                          <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-30" />
                          <p>No messages yet. Add a comment below.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {ticketMessages.map((msg: any) => (
                            <div
                              key={msg.id}
                              className={cn(
                                "p-3 rounded-lg text-sm",
                                msg.senderRole === "employee"
                                  ? "bg-primary/10 ml-8"
                                  : "bg-muted mr-8"
                              )}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-medium text-xs">
                                  {msg.senderName}
                                  {msg.senderRole !== "employee" && (
                                    <Badge variant="outline" className="ml-2 text-[10px] py-0">
                                      IT Team
                                    </Badge>
                                  )}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {formatDistanceToNow(new Date(msg.createdAt))} ago
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap">{msg.text}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </div>

                  {!["resolved", "closed"].includes(selectedTicket.status) && (
                    <form onSubmit={handleAddComment} className="flex gap-2">
                      <Textarea
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Type your message..."
                        rows={2}
                        className="flex-1 resize-none"
                        data-testid="input-ticket-comment"
                      />
                      <Button
                        type="submit"
                        size="icon"
                        disabled={!newComment.trim() || addCommentMutation.isPending}
                        className="h-auto"
                        data-testid="button-send-comment"
                      >
                        {addCommentMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </form>
                  )}

                  {["resolved", "closed"].includes(selectedTicket.status) && (
                    <div className="text-center py-3 text-sm text-muted-foreground bg-muted/50 rounded-lg">
                      <CheckCircle className="h-5 w-5 mx-auto mb-1 text-green-500" />
                      This ticket is {selectedTicket.status}. Comments are disabled.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
