import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bell, CheckCircle2, AlertTriangle, Info, AlertCircle, Settings, Ticket, MessageSquare } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { Link } from "wouter";
import { PushNotificationToggle } from "./PushNotificationToggle";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  link?: string;
}

export function NotificationPopover() {
  const queryClient = useQueryClient();
  
  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    queryFn: async () => {
      const res = await fetch("/api/notifications", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 1000 * 30,
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/notifications/mark-all-read", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to mark all as read");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to mark as read");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const getIcon = (type: string, title: string) => {
    // Check if it's a ticket-related notification
    if (title.toLowerCase().includes('ticket')) {
      if (title.toLowerCase().includes('comment')) {
        return <MessageSquare className="h-4 w-4 text-blue-500" />;
      }
      return <Ticket className="h-4 w-4 text-orange-500" />;
    }
    
    switch (type) {
      case "success": return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      case "warning": return <AlertTriangle className="h-4 w-4 text-amber-500" />;
      case "error": return <AlertCircle className="h-4 w-4 text-red-500" />;
      default: return <Info className="h-4 w-4 text-blue-500" />;
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" data-testid="btn-notifications">
          <Bell className="h-5 w-5 text-muted-foreground" />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-red-500 border border-background" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <Tabs defaultValue="notifications" className="w-full">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <TabsList className="grid w-full grid-cols-2 h-8">
              <TabsTrigger value="notifications" className="text-xs" data-testid="tab-notifications">
                <Bell className="h-3 w-3 mr-1" />
                Notifications
              </TabsTrigger>
              <TabsTrigger value="settings" className="text-xs" data-testid="tab-notification-settings">
                <Settings className="h-3 w-3 mr-1" />
                Settings
              </TabsTrigger>
            </TabsList>
          </div>
          
          <TabsContent value="notifications" className="mt-0">
            <div className="flex items-center justify-end px-4 pb-2">
              {unreadCount > 0 && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => markAllReadMutation.mutate()} 
                  className="text-xs h-auto py-1"
                  disabled={markAllReadMutation.isPending}
                  data-testid="btn-mark-all-read"
                >
                  Mark all read
                </Button>
              )}
            </div>
            <ScrollArea className="h-[280px]">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
                  <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full mb-2" />
                  <p className="text-sm">Loading...</p>
                </div>
              ) : notifications.length > 0 ? (
                <div className="flex flex-col">
                  {notifications.map((notification) => (
                    <div 
                      key={notification.id} 
                      className={cn(
                        "flex gap-3 p-4 hover:bg-muted/50 transition-colors border-b last:border-0 cursor-pointer",
                        !notification.isRead && "bg-muted/20"
                      )}
                      onClick={() => {
                        if (!notification.isRead) {
                          markReadMutation.mutate(notification.id);
                        }
                      }}
                      data-testid={`notification-item-${notification.id}`}
                    >
                      <div className="mt-1 flex-shrink-0">
                        {getIcon(notification.type, notification.title)}
                      </div>
                      <div className="space-y-1 flex-1">
                        <p className={cn("text-sm leading-none", !notification.isRead && "font-medium")}>
                          {notification.title}
                        </p>
                        <p className="text-xs text-muted-foreground leading-snug">
                          {notification.message}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-[10px] text-muted-foreground">
                            {formatDistanceToNow(new Date(notification.createdAt))} ago
                          </span>
                          {notification.link && (
                            <Link href={notification.link} className="text-[10px] font-medium text-primary hover:underline">
                              View details
                            </Link>
                          )}
                        </div>
                      </div>
                      {!notification.isRead && (
                        <div className="mt-2 h-1.5 w-1.5 rounded-full bg-primary flex-shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
                  <Bell className="h-8 w-8 mb-2 opacity-20" />
                  <p className="text-sm">No notifications</p>
                </div>
              )}
            </ScrollArea>
          </TabsContent>
          
          <TabsContent value="settings" className="mt-0 p-4">
            <div className="space-y-4">
              <PushNotificationToggle showTestButton={true} />
            </div>
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
