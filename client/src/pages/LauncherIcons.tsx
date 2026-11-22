import IconTile from "@/components/IconTile";
import {
  SubscriptionsIcon,
  ToolsIcon,
  CrmIcon,
  SignatureIcon,
  KnowledgeIcon,
  AccountingIcon,
  InventoryIcon,
  ProjectIcon
} from "@/components/icons/AppIcons";
import { useLocation } from "wouter";

const apps = [
  { id: "subscriptions", icon: <SubscriptionsIcon />, href: "/admin/tenants" },
  { id: "tools", icon: <ToolsIcon />, href: "/admin/settings" },
  { id: "crm", icon: <CrmIcon />, href: "/admin/users" },
  { id: "signature", icon: <SignatureIcon />, href: "/admin/tickets" },
  { id: "knowledge", icon: <KnowledgeIcon />, href: "/app/dashboard" },
  { id: "accounting", icon: <AccountingIcon />, href: "/admin/inventory" },
  { id: "inventory", icon: <InventoryIcon />, href: "/admin/inventory" },
  { id: "project", icon: <ProjectIcon />, href: "/admin/tickets" },
];

export default function LauncherIcons() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-[#f5f5f5] p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        <div 
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-6 justify-items-center"
          data-testid="launcher-grid"
        >
          {apps.map((app) => (
            <IconTile
              key={app.id}
              icon={app.icon}
              onClick={() => setLocation(app.href)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
