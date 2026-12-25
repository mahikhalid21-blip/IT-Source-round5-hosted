import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Search, Plus, MessageSquare, Clock, Loader2, UserCheck, Sparkles, Paperclip, X, FileIcon, ImageIcon, User, Lock, Send } from "lucide-react";
import { useState } from "react";
import { TicketMessageThread } from "@/components/TicketMessageThread";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { TicketAIAssistant } from "@/components/TicketAIAssistant";
import { CSATDialog } from "@/components/CSATDialog";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useUpload } from "@/hooks/use-upload";

type Ticket = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  tenantId: string;
  deviceId: string | null;
  createdByUserId: string;
  assignedToEngineerId: string | null;
  slaStatus: string | null;
  createdAt: string;
  updatedAt: string;
};

export default function TicketSystem() {
  const [location] = useLocation();
  const isAdmin = location.startsWith("/admin");
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();

  // Form states
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [newEngineerId, setNewEngineerId] = useState("");
  const [newCost, setNewCost] = useState("");
  const [newTicketType, setNewTicketType] = useState("issue");
  const [newCategory, setNewCategory] = useState("other");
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

  const isMaintMgr = currentUser?.role === 'maintenance_manager';
  const showTenantSelector = isAdmin || isMaintMgr;

  // Fetch tenants for admin or maintenance manager
  const { data: tenants = [] } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
    enabled: showTenantSelector,
  });

  const [selectedTenantId, setSelectedTenantId] = useState("");
  // Use logged in user's tenant for non-admin; maintenance manager acts like admin (sees all companies)
  const tenantIdForTickets = showTenantSelector ? (selectedTenantId || "") : (currentUser?.tenantId || "");

  // Check if user can manage tickets (assign IT reps)
  const canManageTickets = isAdmin || currentUser?.role === 'admin' || currentUser?.role === 'manager' || currentUser?.role === 'maintenance_manager';

  // Fetch all engineers for ticket assignment (available for admins and managers)
  const { data: engineers = [] } = useQuery({
    queryKey: ["/api/engineers"],
    queryFn: () => api.engineers.getAll(),
    enabled: canManageTickets,
  });

  // Fetch all users so we can resolve ticket creator names
  const { data: allUsers = [] } = useQuery({
    queryKey: ["/api/users"],
    queryFn: () => api.users.getAll(),
    enabled: canManageTickets,
  });

  const getUserName = (userId: string | null | undefined) => {
    if (!userId) return "—";
    const user = (allUsers as any[]).find((u: any) => u.id === userId);
    return user?.name || "—";
  };

  // Fetch tickets - maintenance manager loads all tickets (can filter by company)
  const { data: tickets = [], isLoading } = useQuery<Ticket[]>({
    queryKey: ["/api/tickets", tenantIdForTickets],
    queryFn: () => api.tickets.getAll(tenantIdForTickets),
    enabled: !!currentUser && (showTenantSelector || !!tenantIdForTickets),
  });

  // Create ticket mutation
  const createMutation = useMutation({
    mutationFn: (data: any) => api.tickets.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      setIsNewTicketOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewPriority("medium");
      setNewEngineerId("");
      setNewCost("");
      setAttachments([]);
      toast({
        title: "Ticket Created",
        description: "Support team has been notified.",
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

  // Update ticket mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.tickets.update(id, data),
    onSuccess: (updatedTicket) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      // Update selectedTicket if it's the one being updated
      if (selectedTicket && selectedTicket.id === updatedTicket.id) {
        setSelectedTicket(updatedTicket);
      }
      toast({
        title: "Ticket Updated",
        description: "Ticket has been updated.",
      });
    },
  });

  // Fetch messages for the selected ticket
  const { data: selectedMessages = [] } = useQuery({
    queryKey: ["/api/tickets", selectedTicket?.id, "messages"],
    queryFn: () => api.ticketMessages.getAll(selectedTicket!.id),
    enabled: !!selectedTicket?.id,
  });

  // Add message mutation (optimistic updates)
  // ticketId is captured in variables so callbacks target the correct ticket
  // even if the user switches tickets while a send is in flight.
  const addMessageMutation = useMutation({
    mutationFn: ({ ticketId, text, isInternalNote, senderId }: { ticketId: string; text: string; isInternalNote: boolean; senderId: string }) =>
      api.ticketMessages.create(ticketId, { text, isInternalNote, senderId }),
    onMutate: async ({ ticketId, text, isInternalNote }) => {
      if (!currentUser) return;
      await queryClient.cancelQueries({ queryKey: ["/api/tickets", ticketId, "messages"] });
      const prev = queryClient.getQueryData(["/api/tickets", ticketId, "messages"]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ticketId,
        senderId: currentUser.id,
        senderName: currentUser.name,
        text,
        isInternalNote,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(["/api/tickets", ticketId, "messages"], (old: any[] = []) => [...old, optimistic]);
      return { prev, ticketId };
    },
    onSuccess: (_data, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", ticketId, "messages"] });
      setNewMessage("");
      setIsInternal(false);
      toast({ title: "Message Added", description: "Your message has been posted." });
    },
    onError: (error: any, _vars, context: any) => {
      if (context?.prev && context?.ticketId) {
        queryClient.setQueryData(["/api/tickets", context.ticketId, "messages"], context.prev);
      }
      toast({ title: "Error", description: error.message || "Failed to add message", variant: "destructive" });
    },
  });

  const handleAddMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedTicket) return;
    addMessageMutation.mutate({
      ticketId: selectedTicket.id,
      text: newMessage,
      isInternalNote: isInternal,
      senderId: currentUser?.id || "",
    });
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (showTenantSelector && !selectedTenantId) {
      toast({
        title: "Choose a company first",
        description: "Pick the company in the Select Company filter above, then create the ticket.",
        variant: "destructive",
      });
      return;
    }
    createMutation.mutate({
      title: newTitle,
      description: newDescription,
      ticketType: newTicketType,
      category: newCategory,
      priority: newPriority,
      status: "open",
      tenantId: tenantIdForTickets,
      createdByUserId: currentUser?.id || "",
      assignedToEngineerId: newEngineerId === "__none__" || !newEngineerId ? null : newEngineerId,
      totalCost: newCost || null,
      attachments: attachments.length > 0 ? attachments.map(a => a.path) : null,
    });
  };
  
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        await uploadFile(files[i]);
      }
    }
    e.target.value = '';
  };
  
  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleStatusChange = (ticketId: string, newStatus: string) => {
    updateMutation.mutate({ id: ticketId, data: { status: newStatus } });
  };

  const getPriorityColor = (priority: string) => {
    switch(priority) {
      case "critical": return "text-red-600 bg-red-50 border-red-200";
      case "high": return "text-orange-600 bg-orange-50 border-orange-200";
      case "medium": return "text-blue-600 bg-blue-50 border-blue-200";
      default: return "text-gray-600 bg-gray-50 border-gray-200";
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case "open": return "bg-blue-500";
      case "in_progress": return "bg-amber-500";
      case "resolved": return "bg-emerald-500";
      case "closed": return "bg-gray-500";
      default: return "bg-gray-500";
    }
  };

  const getStatusLabel = (status: string) => {
    switch(status) {
      case "open": return "Open";
      case "in_progress": return "In Progress";
      case "waiting": return "Waiting";
      case "resolved": return "Resolved";
      case "closed": return "Closed";
      default: return status;
    }
  };

  return (
    <DashboardLayout isAdmin={isAdmin}>
      <div className="flex flex-col h-[calc(100vh-theme(spacing.24))]">
        <div className="flex items-center justify-between mb-6 flex-shrink-0">
          <div>
            <h1 className="text-3xl font-heading font-bold text-foreground">Support Tickets</h1>
            <p className="text-muted-foreground mt-1">Manage incidents and service requests.</p>
          </div>
          
          <Dialog open={isNewTicketOpen} onOpenChange={setIsNewTicketOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" data-testid="button-new-ticket">
                <Plus size={16} /> New Ticket
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Submit a Support Request</DialogTitle>
                <DialogDescription>
                  Describe your issue. Our support team will respond shortly.
                </DialogDescription>
                {showTenantSelector && !selectedTenantId && (
                  <p className="text-sm text-amber-600" data-testid="tenant-required-hint">
                    Choose a company in the Select Company filter above before creating a ticket.
                  </p>
                )}
              </DialogHeader>
              <form onSubmit={handleCreateTicket} className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ticketType">Request Type</Label>
                    <Select value={newTicketType} onValueChange={setNewTicketType}>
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
                    <Select value={newCategory} onValueChange={setNewCategory}>
                      <SelectTrigger data-testid="select-ticket-category">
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

                <div className="grid gap-2">
                  <Label htmlFor="title">Subject</Label>
                  <Input 
                    id="title" 
                    data-testid="input-ticket-title"
                    placeholder="Brief summary of the issue" 
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required 
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="priority">Priority</Label>
                  <Select value={newPriority} onValueChange={setNewPriority}>
                    <SelectTrigger data-testid="select-ticket-priority">
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea 
                    id="description" 
                    data-testid="input-ticket-description"
                    placeholder="Please describe the issue in detail..."
                    className="min-h-[120px]"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Attachments (optional)</Label>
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
                            <FileIcon className="h-4 w-4 text-gray-500" />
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

                {canManageTickets && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="engineer">Assign IT Representative</Label>
                      <Select value={newEngineerId} onValueChange={setNewEngineerId}>
                        <SelectTrigger data-testid="select-ticket-engineer">
                          <SelectValue placeholder="Select IT representative" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Unassigned</SelectItem>
                          {engineers.map((eng: any) => (
                            <SelectItem key={eng.id} value={eng.id}>{eng.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {isAdmin && (
                      <div className="space-y-2">
                        <Label htmlFor="cost">Cost ($)</Label>
                        <Input
                          id="cost"
                          data-testid="input-ticket-cost"
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={newCost}
                          onChange={(e) => setNewCost(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
                
                <DialogFooter>
                  <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-ticket">
                    {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Submit Ticket
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {showTenantSelector && tenants.length > 0 && (
          <div className="mb-6">
            <Label className="mb-2 block">Select Company</Label>
            <Select value={selectedTenantId || "all"} onValueChange={(val) => setSelectedTenantId(val === "all" ? "" : val)}>
              <SelectTrigger className="w-[300px]" data-testid="select-tenant-filter">
                <SelectValue placeholder="Select company" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Companies</SelectItem>
                {tenants.map((tenant: any) => (
                  <SelectItem key={tenant.id} value={tenant.id}>{tenant.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-8 flex-1">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-6 flex-1 min-h-0">
            {/* Ticket List */}
            <div className="md:col-span-1 overflow-y-auto border rounded-lg bg-card">
              <div className="p-4 border-b sticky top-0 bg-card z-10">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search tickets..." className="pl-9" data-testid="input-search-tickets" />
                </div>
              </div>
              <div className="divide-y">
                {tickets.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No tickets found</p>
                  </div>
                ) : (
                  tickets.map((ticket) => (
                    <div 
                      key={ticket.id} 
                      className={cn(
                        "p-4 cursor-pointer hover:bg-muted/50 transition-colors",
                        selectedTicket?.id === ticket.id && "bg-muted/50"
                      )}
                      onClick={() => { setSelectedTicket(ticket); setNewMessage(""); setIsInternal(false); }}
                      data-testid={`ticket-item-${ticket.id}`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h4 className="font-medium text-sm line-clamp-1">{ticket.title}</h4>
                        <Badge className={cn("text-[10px] shrink-0", getPriorityColor(ticket.priority))}>
                          {ticket.priority}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{ticket.description}</p>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className={cn("w-2 h-2 rounded-full", getStatusColor(ticket.status))} />
                          <span className="text-muted-foreground">{getStatusLabel(ticket.status)}</span>
                        </div>
                        <span className="text-muted-foreground">
                          {formatDistanceToNow(new Date(ticket.createdAt))} ago
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Ticket Detail */}
            <div className="md:col-span-2 border rounded-lg bg-card flex flex-col">
              {selectedTicket ? (
                <>
                  <div className="p-6 border-b">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h2 className="text-xl font-semibold mb-1">{selectedTicket.title}</h2>
                        <p className="text-sm text-muted-foreground">Ticket #{selectedTicket.id}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant={showAIAssistant ? "default" : "outline"}
                          size="sm"
                          onClick={() => setShowAIAssistant(!showAIAssistant)}
                          data-testid="button-toggle-ai"
                        >
                          <Sparkles className="h-4 w-4 mr-1" />
                          AI Assist
                        </Button>
                        <Badge className={cn("shrink-0", getPriorityColor(selectedTicket.priority))}>
                          {selectedTicket.priority}
                        </Badge>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <div className={cn("w-2.5 h-2.5 rounded-full", getStatusColor(selectedTicket.status))} />
                        <span className="font-medium">{getStatusLabel(selectedTicket.status)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock size={14} />
                        Created {formatDistanceToNow(new Date(selectedTicket.createdAt))} ago
                      </div>
                      {canManageTickets && (
                        <div className="flex items-center gap-2 text-muted-foreground" data-testid="ticket-submitted-by">
                          <User size={14} />
                          <span>Submitted by: <span className="font-medium text-foreground">{getUserName(selectedTicket.createdByUserId)}</span></span>
                        </div>
                      )}
                      <CSATDialog ticketId={selectedTicket.id} ticketStatus={selectedTicket.status} />
                    </div>
                  </div>

                  <div className="flex-1 flex overflow-hidden">
                    {/* Main content column: description + messages + reply form */}
                    <div className={cn("flex flex-col overflow-hidden", showAIAssistant ? "w-1/2 border-r" : "flex-1")}>
                      {/* Scrollable area: description + message thread */}
                      <div className="flex-1 overflow-y-auto p-6 space-y-4">
                        <div>
                          <h3 className="font-medium mb-2">Description</h3>
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                            {selectedTicket.description}
                          </p>
                        </div>

                        <Separator />

                        <div>
                          <h3 className="font-medium mb-3 flex items-center gap-2">
                            <MessageSquare size={16} />
                            Messages
                          </h3>
                          <TicketMessageThread
                            messages={selectedMessages}
                            currentUserId={currentUser?.id}
                            getUserName={getUserName}
                            showInternalBadge={true}
                            emptyText="No messages yet"
                          />
                        </div>
                      </div>

                      {/* Reply form — always visible at bottom of content column */}
                      <div className="border-t p-4 bg-muted/20">
                        <form onSubmit={handleAddMessage} className="space-y-2">
                          <Textarea
                            placeholder="Type a comment..."
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            className="min-h-[72px] resize-none text-sm"
                            data-testid="input-ticket-message"
                          />
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Checkbox
                                id="internal-note-panel"
                                checked={isInternal}
                                onCheckedChange={(checked) => setIsInternal(checked === true)}
                                data-testid="checkbox-internal-note"
                              />
                              <label
                                htmlFor="internal-note-panel"
                                className="text-xs text-muted-foreground cursor-pointer flex items-center gap-1 select-none"
                              >
                                <Lock size={11} />
                                Internal note
                              </label>
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              disabled={!newMessage.trim() || addMessageMutation.isPending}
                              className="gap-1.5"
                              data-testid="button-send-message"
                            >
                              {addMessageMutation.isPending ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Send size={14} />
                              )}
                              Send
                            </Button>
                          </div>
                        </form>
                      </div>
                    </div>

                    {showAIAssistant && (
                      <div className="w-1/2">
                        <TicketAIAssistant 
                          ticketId={selectedTicket.id} 
                          onClose={() => setShowAIAssistant(false)} 
                        />
                      </div>
                    )}
                  </div>

                  {canManageTickets && (
                    <div className="p-4 border-t bg-muted/30">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                          <Label className="shrink-0">Status:</Label>
                          <Select 
                            value={selectedTicket.status} 
                            onValueChange={(value) => handleStatusChange(selectedTicket.id, value)}
                          >
                            <SelectTrigger className="w-[150px]" data-testid="select-update-status">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Open</SelectItem>
                              <SelectItem value="in_progress">In Progress</SelectItem>
                              <SelectItem value="waiting">Waiting</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                              <SelectItem value="closed">Closed</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center gap-2">
                          <Label className="shrink-0 flex items-center gap-1">
                            <UserCheck size={14} /> IT Rep:
                          </Label>
                          <Select 
                            value={selectedTicket.assignedToEngineerId || "__none__"} 
                            onValueChange={(value) => updateMutation.mutate({ 
                              id: selectedTicket.id, 
                              data: { assignedToEngineerId: value === "__none__" ? null : value } 
                            })}
                          >
                            <SelectTrigger className="w-[180px]" data-testid="select-assign-engineer">
                              <SelectValue placeholder="Unassigned" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Unassigned</SelectItem>
                              {engineers.map((eng: any) => (
                                <SelectItem key={eng.id} value={eng.id}>{eng.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground">
                  <div className="text-center">
                    <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-30" />
                    <p>Select a ticket to view details</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
