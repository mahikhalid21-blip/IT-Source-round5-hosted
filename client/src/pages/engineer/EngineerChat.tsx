import EngineerLayout from "@/components/layout/EngineerLayout";
import ChatInbox from "@/pages/ChatInbox";

function EngineerLayoutWrapper({ children }: { children: React.ReactNode }) {
  return <EngineerLayout>{children}</EngineerLayout>;
}

export default function EngineerChat() {
  return <ChatInbox Layout={EngineerLayoutWrapper} />;
}
