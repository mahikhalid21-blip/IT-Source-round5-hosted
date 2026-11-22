import DashboardLayout from "@/components/layout/DashboardLayout";
import ChatInbox from "./ChatInbox";
import { useLocation } from "wouter";

export default function AdminChat() {
  const [location] = useLocation();
  const isAdmin = location.startsWith("/admin") || location.startsWith("/app");
  return <ChatInbox Layout={DashboardLayout} isAdmin={isAdmin} />;
}
