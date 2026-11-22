import { useRef, useEffect } from "react";
import { formatDistanceToNow } from "date-fns";
import { Lock, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface TicketMessage {
  id: string;
  senderId: string;
  senderName?: string;
  text?: string;
  content?: string;
  isInternalNote?: boolean;
  isInternal?: boolean;
  createdAt: string;
}

interface TicketMessageThreadProps {
  messages: TicketMessage[];
  currentUserId?: string;
  getUserName?: (id: string) => string;
  showInternalBadge?: boolean;
  emptyText?: string;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function TicketMessageThread({
  messages,
  currentUserId,
  getUserName,
  showInternalBadge = true,
  emptyText = "No messages yet",
}: TicketMessageThreadProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (messages.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground" data-testid="empty-messages">
        <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {messages.map((message) => {
        const isInternal = message.isInternalNote || message.isInternal;
        const text = message.text || message.content || "";
        const senderName =
          message.senderName ||
          (getUserName ? getUserName(message.senderId) : null) ||
          "Unknown";
        const isOwn = currentUserId && message.senderId === currentUserId;

        return (
          <div
            key={message.id}
            className={cn(
              "flex gap-3 p-3 rounded-xl",
              isInternal
                ? "bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800/50"
                : isOwn
                ? "bg-primary/5 border border-primary/10"
                : "bg-muted/30"
            )}
            data-testid={`message-${message.id}`}
          >
            <Avatar className="h-8 w-8 flex-shrink-0 mt-0.5">
              <AvatarFallback
                className={cn(
                  "text-xs font-medium",
                  isInternal
                    ? "bg-amber-100 text-amber-700"
                    : isOwn
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {getInitials(senderName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-medium text-sm text-foreground">{senderName}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })}
                </span>
                {isInternal && showInternalBadge && (
                  <Badge
                    variant="outline"
                    className="text-xs text-amber-700 bg-amber-100 border-amber-300 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-700"
                  >
                    <Lock size={10} className="mr-1" />
                    Internal Note
                  </Badge>
                )}
              </div>
              <p className="text-sm text-foreground/80 whitespace-pre-wrap leading-relaxed">{text}</p>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
