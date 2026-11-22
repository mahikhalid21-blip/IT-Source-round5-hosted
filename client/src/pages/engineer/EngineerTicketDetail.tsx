import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Clock, Building2, User, Loader2, Send, MessageSquare, FileText } from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { format, formatDistanceToNow } from "date-fns";
import { TicketMessageThread } from "@/components/TicketMessageThread";

export default function EngineerTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const currentUser = useCurrentUser();
  const userId = currentUser?.id || "";
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [newNote, setNewNote] = useState("");
  const [newStatus, setNewStatus] = useState("");

  const { data: ticket, isLoading } = useQuery({
    queryKey: ["/api/engineer/tickets", userId, id],
    queryFn: () => api.engineer.getTicket(userId, id!),
    enabled: !!userId && !!id,
  });

  const { data: messages = [] } = useQuery({
    queryKey: ["/api/tickets", id, "messages"],
    queryFn: () => api.ticketMessages.getAll(id!),
    enabled: !!id,
  });

  const addNoteMutation = useMutation({
    mutationFn: (content: string) => api.engineer.addNote(userId, id!, { content }),
    onMutate: async (content) => {
      if (!currentUser) return;
      await queryClient.cancelQueries({ queryKey: ["/api/tickets", id, "messages"] });
      const prev = queryClient.getQueryData(["/api/tickets", id, "messages"]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ticketId: id!,
        senderId: currentUser.id,
        senderName: currentUser.name,
        text: content,
        content,
        isInternalNote: true,
        isInternal: true,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(["/api/tickets", id, "messages"], (old: any[] = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", id, "messages"] });
      setNewNote("");
      toast({
        title: "Note Added",
        description: "Your note has been added to the ticket.",
      });
    },
    onError: (error: any, _vars, context: any) => {
      if (context?.prev) {
        queryClient.setQueryData(["/api/tickets", id, "messages"], context.prev);
      }
      toast({
        title: "Error",
        description: error.message || "Failed to add note",
        variant: "destructive",
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (status: string) => api.engineer.updateTicketStatus(userId, id!, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/engineer/tickets"] });
      toast({
        title: "Status Updated",
        description: "Ticket status has been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update status",
        variant: "destructive",
      });
    },
  });

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    addNoteMutation.mutate(newNote);
  };

  const handleStatusChange = (status: string) => {
    setNewStatus(status);
    updateStatusMutation.mutate(status);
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
      case "open": return "bg-blue-100 text-blue-800";
      case "in_progress": return "bg-amber-100 text-amber-800";
      case "resolved": return "bg-emerald-100 text-emerald-800";
      case "closed": return "bg-gray-100 text-gray-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  if (isLoading) {
    return (
      <EngineerLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </EngineerLayout>
    );
  }

  if (!ticket) {
    return (
      <EngineerLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Ticket not found</p>
          <Link href="/engineer/tickets">
            <Button variant="link" className="mt-4">Back to Tickets</Button>
          </Link>
        </div>
      </EngineerLayout>
    );
  }

  return (
    <EngineerLayout>
      <div className="mb-6">
        <Link href="/engineer/tickets">
          <Button variant="ghost" size="sm" className="gap-2 mb-4" data-testid="button-back">
            <ArrowLeft size={16} />
            Back to Tickets
          </Button>
        </Link>
        
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-foreground" data-testid="ticket-title">{ticket.title}</h1>
              <Badge className={getStatusColor(ticket.status)} data-testid="ticket-status">
                {ticket.status?.replace("_", " ").toUpperCase()}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-1 font-mono text-sm">#{ticket.id?.slice(0, 8).toUpperCase()}</p>
          </div>
          
          <div className="flex items-center gap-2">
            <Select value={newStatus || ticket.status} onValueChange={handleStatusChange}>
              <SelectTrigger className="w-[160px]" data-testid="select-status">
                <SelectValue placeholder="Update Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="card-odoo">
            <CardHeader>
              <CardTitle className="text-lg">Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground whitespace-pre-wrap" data-testid="ticket-description">
                {ticket.description || "No description provided."}
              </p>
            </CardContent>
          </Card>

          <Card className="card-odoo">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <MessageSquare size={18} />
                Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TicketMessageThread
                messages={messages}
                currentUserId={currentUser?.id}
                showInternalBadge={true}
                emptyText="No messages or notes yet"
              />

              <Separator className="my-6" />

              <form onSubmit={handleAddNote} className="space-y-3">
                <Textarea
                  placeholder="Add a note or update..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  className="min-h-[100px]"
                  data-testid="input-note"
                />
                <div className="flex justify-end">
                  <Button 
                    type="submit" 
                    disabled={!newNote.trim() || addNoteMutation.isPending}
                    className="gap-2"
                    data-testid="button-add-note"
                  >
                    {addNoteMutation.isPending ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}
                    Add Note
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="card-odoo">
            <CardHeader>
              <CardTitle className="text-lg">Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <Link href={`/engineer/reports?ticketId=${ticket.id}&tenantId=${ticket.tenantId}`}>
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  data-testid="button-create-report"
                >
                  <FileText size={16} />
                  Create Report from Ticket
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="card-odoo">
            <CardHeader>
              <CardTitle className="text-lg">Ticket Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Priority</span>
                <Badge variant="outline" className={getPriorityColor(ticket.priority)} data-testid="ticket-priority">
                  {ticket.priority}
                </Badge>
              </div>
              
              <Separator />
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground flex items-center gap-2">
                  <Building2 size={14} />
                  Company
                </span>
                <span className="text-sm font-medium" data-testid="ticket-company">{ticket.tenantName || "—"}</span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground flex items-center gap-2">
                  <User size={14} />
                  Created By
                </span>
                <span className="text-sm font-medium" data-testid="ticket-creator">{ticket.createdByName || "—"}</span>
              </div>
              
              <Separator />
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground flex items-center gap-2">
                  <Clock size={14} />
                  Created
                </span>
                <span className="text-sm" data-testid="ticket-created-date">
                  {format(new Date(ticket.createdAt), "MMM d, yyyy h:mm a")}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground flex items-center gap-2">
                  <Clock size={14} />
                  Updated
                </span>
                <span className="text-sm" data-testid="ticket-updated-date">
                  {formatDistanceToNow(new Date(ticket.updatedAt || ticket.createdAt), { addSuffix: true })}
                </span>
              </div>

              {ticket.slaStatus && (
                <>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">SLA Status</span>
                    <Badge 
                      variant="outline" 
                      className={ticket.slaStatus === "breached" ? "text-red-600 bg-red-50" : "text-green-600 bg-green-50"}
                      data-testid="ticket-sla"
                    >
                      {ticket.slaStatus}
                    </Badge>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </EngineerLayout>
  );
}
