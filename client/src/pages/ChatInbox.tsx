import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { MessageSquare, Send, Search, Plus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTranslation } from "react-i18next";

interface Conversation {
  id: string;
  participantAId: string;
  participantBId: string;
  lastMessageAt: string;
  createdAt: string;
  otherUser: { id: string; name: string; email: string; role: string };
  lastMessage: { id: string; text: string; senderId: string; createdAt: string } | null;
  unreadCount: number;
}

interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  isRead: boolean;
  createdAt: string;
}

interface ChatInboxProps {
  Layout: React.ComponentType<{ children: React.ReactNode; isAdmin?: boolean }>;
  isAdmin?: boolean;
}

async function fetchJson(url: string, options?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...options });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export default function ChatInbox({ Layout, isAdmin }: ChatInboxProps) {
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const queryClient = useQueryClient();
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [newMsgDialogOpen, setNewMsgDialogOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: conversations = [], isLoading: convsLoading } = useQuery<Conversation[]>({
    queryKey: ["/api/chat/conversations"],
    queryFn: () => fetchJson("/api/chat/conversations"),
    refetchInterval: 5000,
    enabled: !!currentUser,
  });

  const selectedConv = conversations.find((c) => c.id === selectedConvId);

  const { data: messages = [], isLoading: msgsLoading } = useQuery<DirectMessage[]>({
    queryKey: ["/api/chat/conversations", selectedConvId, "messages"],
    queryFn: () => fetchJson(`/api/chat/conversations/${selectedConvId}/messages`),
    enabled: !!selectedConvId,
    refetchInterval: 3000,
  });

  const { data: allUsers = [] } = useQuery<{ id: string; name: string; email: string; role: string }[]>({
    queryKey: ["/api/chat/recipients"],
    queryFn: () => fetchJson("/api/chat/recipients"),
    enabled: newMsgDialogOpen,
  });

  const sendMessageMutation = useMutation({
    mutationFn: (text: string) =>
      fetchJson(`/api/chat/conversations/${selectedConvId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }),
    onMutate: async (text: string) => {
      if (!selectedConvId || !currentUser) return;
      const optimistic: DirectMessage = {
        id: `optimistic-${Date.now()}`,
        conversationId: selectedConvId,
        senderId: currentUser.id,
        text,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(
        ["/api/chat/conversations", selectedConvId, "messages"],
        (old: DirectMessage[] = []) => [...old, optimistic]
      );
      return { optimistic };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat/conversations", selectedConvId, "messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/chat/conversations"] });
      setMessageText("");
    },
    onError: (_err, _text, context) => {
      if (context?.optimistic) {
        queryClient.setQueryData(
          ["/api/chat/conversations", selectedConvId, "messages"],
          (old: DirectMessage[] = []) => old.filter((m) => m.id !== context.optimistic.id)
        );
      }
    },
  });

  const createConvMutation = useMutation({
    mutationFn: (otherUserId: string) =>
      fetchJson("/api/chat/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otherUserId }),
      }),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat/conversations"] });
      setSelectedConvId(conv.id);
      setNewMsgDialogOpen(false);
    },
  });

  useEffect(() => {
    if (selectedConvId) {
      fetch(`/api/chat/conversations/${selectedConvId}/read`, {
        method: "POST",
        credentials: "include",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/chat/conversations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/chat/unread-count"] });
    }
  }, [selectedConvId, messages.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedConvId) return;
    sendMessageMutation.mutate(messageText.trim());
  };

  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const filteredUsers = allUsers.filter(
    (u) =>
      u.id !== currentUser?.id &&
      (u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.email.toLowerCase().includes(userSearch.toLowerCase()))
  );

  const existingConvUserIds = new Set(conversations.map((c) => c.otherUser.id));

  return (
    <Layout isAdmin={isAdmin}>
      <div className="flex h-[calc(100vh-8rem)] rounded-xl overflow-hidden border border-border bg-card shadow-sm">
        {/* Left Panel - Conversation List */}
        <div className="w-80 flex-shrink-0 border-r border-border flex flex-col">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <MessageSquare size={18} />
              {t("chat.inbox", "Chat")}
            </h2>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-lg"
              onClick={() => setNewMsgDialogOpen(true)}
              data-testid="button-new-message"
            >
              <Plus size={16} />
            </Button>
          </div>

          <ScrollArea className="flex-1">
            {convsLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="animate-spin text-muted-foreground" size={24} />
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-12 px-4">
                <MessageSquare className="mx-auto mb-3 text-muted-foreground/40" size={40} />
                <p className="text-sm text-muted-foreground">{t("chat.noConversations", "No conversations yet")}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setNewMsgDialogOpen(true)}
                  data-testid="button-start-conversation"
                >
                  {t("chat.startConversation", "Start a conversation")}
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    className={cn(
                      "w-full text-left p-4 flex items-start gap-3 transition-colors hover:bg-muted/50",
                      selectedConvId === conv.id && "bg-primary/8 border-r-2 border-r-primary"
                    )}
                    onClick={() => setSelectedConvId(conv.id)}
                    data-testid={`conversation-${conv.id}`}
                  >
                    <Avatar className="h-10 w-10 flex-shrink-0">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                        {getInitials(conv.otherUser.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-medium text-sm text-foreground truncate">
                          {conv.otherUser.name}
                        </span>
                        {conv.lastMessage && (
                          <span className="text-xs text-muted-foreground flex-shrink-0">
                            {formatDistanceToNow(new Date(conv.lastMessage.createdAt), { addSuffix: false })}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {conv.lastMessage
                          ? `${conv.lastMessage.senderId === currentUser?.id ? "You: " : ""}${conv.lastMessage.text}`
                          : t("chat.noMessagesYet", "No messages yet")}
                      </p>
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="flex-shrink-0 bg-primary text-primary-foreground text-xs font-bold rounded-full h-5 min-w-5 flex items-center justify-center px-1" data-testid={`unread-badge-${conv.id}`}>
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Right Panel - Message Thread */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selectedConvId ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <MessageSquare className="mx-auto mb-3 text-muted-foreground/30" size={48} />
                <p className="text-muted-foreground text-sm">{t("chat.selectConversation", "Select a conversation to start messaging")}</p>
              </div>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="px-6 py-4 border-b border-border flex items-center gap-3">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                    {selectedConv ? getInitials(selectedConv.otherUser.name) : "?"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold text-sm text-foreground">{selectedConv?.otherUser.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">{selectedConv?.otherUser.role?.replace(/_/g, " ")}</p>
                </div>
              </div>

              {/* Messages */}
              <ScrollArea className="flex-1 px-6 py-4">
                {msgsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="animate-spin text-muted-foreground" size={24} />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm" data-testid="empty-messages">
                    {t("chat.noMessages", "No messages yet. Say hello!")}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg) => {
                      const isOwn = msg.senderId === currentUser?.id;
                      const isOptimistic = msg.id.startsWith("optimistic-");
                      return (
                        <div
                          key={msg.id}
                          className={cn("flex gap-2", isOwn ? "flex-row-reverse" : "flex-row")}
                          data-testid={`message-${msg.id}`}
                        >
                          {!isOwn && (
                            <Avatar className="h-7 w-7 flex-shrink-0 mt-1">
                              <AvatarFallback className="bg-muted text-muted-foreground text-xs font-medium">
                                {selectedConv ? getInitials(selectedConv.otherUser.name) : "?"}
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <div className={cn("max-w-[70%]", isOwn ? "items-end" : "items-start", "flex flex-col")}>
                            <div
                              className={cn(
                                "px-4 py-2.5 rounded-2xl text-sm leading-relaxed",
                                isOwn
                                  ? "bg-primary text-primary-foreground rounded-br-sm"
                                  : "bg-muted text-foreground rounded-bl-sm",
                                isOptimistic && "opacity-70"
                              )}
                            >
                              {msg.text}
                            </div>
                            <span className="text-xs text-muted-foreground mt-1 px-1">
                              {formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}
                              {isOptimistic && " · Sending..."}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </ScrollArea>

              {/* Message Input */}
              <div className="px-6 py-4 border-t border-border">
                <form onSubmit={handleSend} className="flex items-center gap-2">
                  <Input
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={t("chat.typePlaceholder", "Type a message...")}
                    className="flex-1 rounded-xl"
                    data-testid="input-message"
                    autoComplete="off"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!messageText.trim() || sendMessageMutation.isPending}
                    className="rounded-xl h-10 w-10"
                    data-testid="button-send"
                  >
                    {sendMessageMutation.isPending ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}
                  </Button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      {/* New Message Dialog */}
      <Dialog open={newMsgDialogOpen} onOpenChange={setNewMsgDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("chat.newMessage", "New Message")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={t("chat.searchUsers", "Search users...")}
                className="pl-9"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                data-testid="input-user-search"
              />
              {userSearch && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setUserSearch("")}
                >
                  <X size={14} />
                </Button>
              )}
            </div>
            <ScrollArea className="h-64">
              <div className="space-y-1">
                {filteredUsers.map((u) => {
                  const hasExisting = existingConvUserIds.has(u.id);
                  return (
                    <button
                      key={u.id}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted text-left transition-colors"
                      onClick={() => createConvMutation.mutate(u.id)}
                      disabled={createConvMutation.isPending}
                      data-testid={`user-item-${u.id}`}
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">
                          {getInitials(u.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{u.name}</p>
                        <p className="text-xs text-muted-foreground truncate capitalize">{u.role?.replace(/_/g, " ")}</p>
                      </div>
                      {hasExisting && (
                        <span className="text-xs text-muted-foreground">{t("chat.existing", "Existing")}</span>
                      )}
                    </button>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <p className="text-center text-sm text-muted-foreground py-6" data-testid="no-users-found">
                    {t("chat.noUsersFound", "No users found")}
                  </p>
                )}
              </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
