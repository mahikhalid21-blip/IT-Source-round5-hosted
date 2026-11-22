import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  ArrowLeft, Clock, Building2, User, Loader2, Send, MessageSquare,
  PlusCircle, RefreshCw, UserCheck, CheckCircle, Star,
  AlertTriangle, Monitor, Tag, Calendar
} from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { TicketMessageThread } from "@/components/TicketMessageThread";

export default function PortalTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const currentUser = useCurrentUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [newMessage, setNewMessage] = useState("");
  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(0);
  const [ratingComment, setRatingComment] = useState("");

  const { data: ticket, isLoading } = useQuery({
    queryKey: ["/api/tickets", id],
    queryFn: () => api.tickets.getOne(id!),
    enabled: !!id,
  });

  const { data: messages = [] } = useQuery({
    queryKey: ["/api/tickets", id, "messages"],
    queryFn: () => api.ticketMessages.getAll(id!),
    enabled: !!id,
  });

  const { data: events = [] } = useQuery({
    queryKey: ["/api/tickets", id, "events"],
    queryFn: () => api.ticketEvents.getByTicketId(id!),
    enabled: !!id,
  });

  const { data: rating } = useQuery({
    queryKey: ["/api/tickets", id, "rating"],
    queryFn: () => api.ticketRatings.getByTicketId(id!),
    enabled: !!id && (ticket?.status === "resolved" || ticket?.status === "closed"),
  });

  const { data: users = [] } = useQuery({
    queryKey: ["/api/users"],
    queryFn: () => api.users.getAll(),
  });

  const { data: tenants = [] } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
  });

  const getUserName = (userId: string | null | undefined) => {
    if (!userId) return "—";
    const user = users.find((u: any) => u.id === userId);
    return user?.name || userId;
  };

  const getTenantName = (tenantId: string | null | undefined) => {
    if (!tenantId) return "—";
    const tenant = tenants.find((t: any) => t.id === tenantId);
    return tenant?.name || tenantId;
  };

  const addMessageMutation = useMutation({
    mutationFn: (data: { text: string; isInternalNote: boolean; senderId: string }) =>
      api.ticketMessages.create(id!, data),
    onMutate: async (data) => {
      if (!currentUser) return;
      await queryClient.cancelQueries({ queryKey: ["/api/tickets", id, "messages"] });
      const prev = queryClient.getQueryData(["/api/tickets", id, "messages"]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ticketId: id!,
        senderId: currentUser.id,
        senderName: currentUser.name,
        text: data.text,
        isInternalNote: false,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(["/api/tickets", id, "messages"], (old: any[] = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", id, "messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", id, "events"] });
      setNewMessage("");
      toast({ title: "Reply Sent", description: "Your reply has been posted." });
    },
    onError: (error: any, _vars, context: any) => {
      if (context?.prev) {
        queryClient.setQueryData(["/api/tickets", id, "messages"], context.prev);
      }
      toast({ title: "Error", description: error.message || "Failed to send reply", variant: "destructive" });
    },
  });

  const submitRatingMutation = useMutation({
    mutationFn: (data: { ratingOverall: number; comment?: string }) =>
      api.ticketRatings.create(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", id, "rating"] });
      setRatingOpen(false);
      setRatingValue(0);
      setRatingComment("");
      toast({ title: "Rating Submitted", description: "Thank you for your feedback!" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to submit rating", variant: "destructive" });
    },
  });

  const handleAddMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    addMessageMutation.mutate({
      text: newMessage,
      isInternalNote: false,
      senderId: currentUser?.id || "",
    });
  };

  const handleSubmitRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (ratingValue === 0) {
      toast({ title: "Rating Required", description: "Please select a star rating.", variant: "destructive" });
      return;
    }
    submitRatingMutation.mutate({ ratingOverall: ratingValue, comment: ratingComment || undefined });
  };

  const publicMessages = messages.filter((m: any) => !m.isInternalNote);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical": return "text-red-600 bg-red-50 border-red-200";
      case "high": return "text-orange-600 bg-orange-50 border-orange-200";
      case "medium": return "text-blue-600 bg-blue-50 border-blue-200";
      default: return "text-gray-600 bg-gray-50 border-gray-200";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "open": return "bg-blue-100 text-blue-800";
      case "in_progress": return "bg-amber-100 text-amber-800";
      case "waiting": return "bg-purple-100 text-purple-800";
      case "resolved": return "bg-emerald-100 text-emerald-800";
      case "closed": return "bg-gray-100 text-gray-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  const getEventIcon = (type: string) => {
    switch (type) {
      case "CREATED": return <PlusCircle size={16} className="text-blue-500" />;
      case "STATUS_CHANGED": return <RefreshCw size={16} className="text-purple-500" />;
      case "ASSIGNED": return <UserCheck size={16} className="text-green-500" />;
      case "PUBLIC_REPLY": return <MessageSquare size={16} className="text-blue-500" />;
      case "CLOSED": return <CheckCircle size={16} className="text-gray-500" />;
      default: return <Clock size={16} className="text-gray-400" />;
    }
  };

  const getEventColor = (type: string) => {
    switch (type) {
      case "CREATED": return "border-blue-300 bg-blue-50";
      case "STATUS_CHANGED": return "border-purple-300 bg-purple-50";
      case "ASSIGNED": return "border-green-300 bg-green-50";
      case "PUBLIC_REPLY": return "border-blue-300 bg-blue-50";
      case "CLOSED": return "border-gray-300 bg-gray-50";
      default: return "border-gray-300 bg-gray-50";
    }
  };

  const canRate = (ticket?.status === "resolved" || ticket?.status === "closed") && !rating;

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!ticket) {
    return (
      <DashboardLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Ticket not found</p>
          <Link href="/portal/dashboard">
            <Button variant="link" className="mt-4" data-testid="button-back-not-found">Back to Portal</Button>
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <Link href="/portal/dashboard">
          <Button variant="ghost" size="sm" className="gap-2 mb-4" data-testid="button-back">
            <ArrowLeft size={16} />
            Back to Portal
          </Button>
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-foreground" data-testid="ticket-title">{ticket.title}</h1>
              <Badge className={getStatusColor(ticket.status)} data-testid="ticket-status">
                {ticket.status?.replace(/_/g, " ").toUpperCase()}
              </Badge>
              <Badge variant="outline" className={getPriorityColor(ticket.priority)} data-testid="ticket-priority">
                {ticket.priority}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-1 font-mono text-sm" data-testid="ticket-id">#{ticket.id?.slice(0, 8).toUpperCase()}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Tag size={18} />
                Ticket Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground flex items-center gap-2"><Building2 size={14} /> Company</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-company">{getTenantName(ticket.tenantId)}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground flex items-center gap-2"><User size={14} /> Created By</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-creator">{getUserName(ticket.createdByUserId)}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground flex items-center gap-2"><Monitor size={14} /> Device</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-device">{ticket.deviceId || "—"}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Category</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-category">{ticket.category || "—"}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground flex items-center gap-2"><Calendar size={14} /> Created</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-created-date">
                    {format(new Date(ticket.createdAt), "MMM d, yyyy h:mm a")}
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground flex items-center gap-2"><Calendar size={14} /> Updated</span>
                  <p className="text-sm font-medium mt-1" data-testid="ticket-updated-date">
                    {formatDistanceToNow(new Date(ticket.updatedAt || ticket.createdAt), { addSuffix: true })}
                  </p>
                </div>
              </div>

              {ticket.description && (
                <>
                  <Separator />
                  <div>
                    <span className="text-sm text-muted-foreground">Description</span>
                    <p className="text-sm mt-1 whitespace-pre-wrap" data-testid="ticket-description">{ticket.description}</p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <MessageSquare size={18} />
                Messages
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TicketMessageThread
                messages={publicMessages}
                currentUserId={currentUser?.id}
                getUserName={getUserName}
                showInternalBadge={false}
                emptyText="No messages yet"
              />

              <Separator className="my-6" />

              <form onSubmit={handleAddMessage} className="space-y-3">
                <Textarea
                  placeholder="Type your reply..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  className="min-h-[100px]"
                  data-testid="input-message"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={!newMessage.trim() || addMessageMutation.isPending}
                    className="gap-2"
                    data-testid="button-send-message"
                  >
                    {addMessageMutation.isPending ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}
                    Reply
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {(ticket.status === "resolved" || ticket.status === "closed") && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Star size={18} />
                  Rating
                </CardTitle>
              </CardHeader>
              <CardContent>
                {rating ? (
                  <div data-testid="rating-display">
                    <div className="flex items-center gap-3">
                      <div className="flex">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={20}
                            className={rating.ratingOverall >= star ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/30"}
                          />
                        ))}
                      </div>
                      <span className="text-sm font-medium">{rating.ratingOverall}/5</span>
                    </div>
                    {rating.comment && (
                      <p className="text-sm text-muted-foreground mt-2" data-testid="rating-comment">"{rating.comment}"</p>
                    )}
                  </div>
                ) : canRate ? (
                  <Dialog open={ratingOpen} onOpenChange={setRatingOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="gap-2" data-testid="button-rate-ticket">
                        <Star size={16} /> Rate This Ticket
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                      <DialogHeader>
                        <DialogTitle>Rate Your Experience</DialogTitle>
                        <DialogDescription>How satisfied are you with the resolution of this ticket?</DialogDescription>
                      </DialogHeader>
                      <form onSubmit={handleSubmitRating} className="grid gap-6 py-4">
                        <div className="flex flex-col items-center gap-2">
                          <Label className="text-muted-foreground mb-2">Select a Rating</Label>
                          <div className="flex gap-2">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setRatingValue(star)}
                                data-testid={`button-star-${star}`}
                                className={cn(
                                  "p-2 rounded-full transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary",
                                  ratingValue >= star ? "text-yellow-400" : "text-muted-foreground/30 hover:text-yellow-400/50"
                                )}
                              >
                                <Star size={32} fill={ratingValue >= star ? "currentColor" : "none"} />
                              </button>
                            ))}
                          </div>
                          <p className="text-sm font-medium text-muted-foreground h-5">
                            {ratingValue === 1 && "Very Dissatisfied"}
                            {ratingValue === 2 && "Dissatisfied"}
                            {ratingValue === 3 && "Neutral"}
                            {ratingValue === 4 && "Satisfied"}
                            {ratingValue === 5 && "Very Satisfied"}
                          </p>
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="rating-comment">Additional Feedback (Optional)</Label>
                          <Textarea
                            id="rating-comment"
                            placeholder="Tell us what went well or how we can improve..."
                            value={ratingComment}
                            onChange={(e) => setRatingComment(e.target.value)}
                            className="min-h-[100px]"
                            data-testid="input-rating-comment"
                          />
                        </div>
                        <DialogFooter>
                          <Button type="submit" disabled={submitRatingMutation.isPending} data-testid="button-submit-rating">
                            {submitRatingMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Submit Rating
                          </Button>
                        </DialogFooter>
                      </form>
                    </DialogContent>
                  </Dialog>
                ) : (
                  <p className="text-sm text-muted-foreground">Rating will be available once the ticket is resolved.</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Clock size={18} />
                SLA Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-sm text-muted-foreground">Response Due</span>
                {ticket.firstResponseAt ? (
                  <p className="text-sm font-medium text-green-600 mt-1" data-testid="sla-response-done">
                    <CheckCircle size={14} className="inline mr-1" />
                    First responded {formatDistanceToNow(new Date(ticket.firstResponseAt), { addSuffix: true })}
                  </p>
                ) : ticket.slaResponseDueAt ? (
                  <p className={`text-sm font-medium mt-1 ${new Date(ticket.slaResponseDueAt) < new Date() ? "text-red-600" : "text-foreground"}`} data-testid="sla-response-due">
                    {new Date(ticket.slaResponseDueAt) < new Date() && <AlertTriangle size={14} className="inline mr-1" />}
                    {format(new Date(ticket.slaResponseDueAt), "MMM d, yyyy h:mm a")}
                    <span className="block text-xs">
                      {new Date(ticket.slaResponseDueAt) < new Date() ? "Overdue " : ""}
                      {formatDistanceToNow(new Date(ticket.slaResponseDueAt), { addSuffix: true })}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground mt-1" data-testid="sla-response-na">Not set</p>
                )}
              </div>

              <Separator />

              <div>
                <span className="text-sm text-muted-foreground">Resolve Due</span>
                {ticket.resolvedAt ? (
                  <p className="text-sm font-medium text-green-600 mt-1" data-testid="sla-resolve-done">
                    <CheckCircle size={14} className="inline mr-1" />
                    Resolved {formatDistanceToNow(new Date(ticket.resolvedAt), { addSuffix: true })}
                  </p>
                ) : ticket.slaResolveDueAt ? (
                  <p className={`text-sm font-medium mt-1 ${new Date(ticket.slaResolveDueAt) < new Date() ? "text-red-600" : "text-foreground"}`} data-testid="sla-resolve-due">
                    {new Date(ticket.slaResolveDueAt) < new Date() && <AlertTriangle size={14} className="inline mr-1" />}
                    {format(new Date(ticket.slaResolveDueAt), "MMM d, yyyy h:mm a")}
                    <span className="block text-xs">
                      {new Date(ticket.slaResolveDueAt) < new Date() ? "Overdue " : ""}
                      {formatDistanceToNow(new Date(ticket.slaResolveDueAt), { addSuffix: true })}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground mt-1" data-testid="sla-resolve-na">Not set</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Clock size={18} />
                Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground" data-testid="empty-timeline">
                  <p className="text-sm">No events recorded</p>
                </div>
              ) : (
                <div className="relative space-y-0">
                  <div className="absolute left-[15px] top-3 bottom-3 w-px bg-border" />
                  {events.map((event: any) => {
                    const meta = event.meta as any;
                    return (
                      <div key={event.id} className="relative flex gap-3 pb-4" data-testid={`event-${event.id}`}>
                        <div className={`relative z-10 w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${getEventColor(event.type)}`}>
                          {getEventIcon(event.type)}
                        </div>
                        <div className="flex-1 pt-1">
                          <p className="text-sm font-medium">
                            {event.type.replace(/_/g, " ")}
                          </p>
                          {meta?.oldStatus && meta?.newStatus && (
                            <p className="text-xs text-muted-foreground">
                              {meta.oldStatus.replace(/_/g, " ")} → {meta.newStatus.replace(/_/g, " ")}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-muted-foreground">
                              {getUserName(event.createdByUserId)}
                            </span>
                            <span className="text-xs text-muted-foreground">·</span>
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
