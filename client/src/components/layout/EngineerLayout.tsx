import DemoNotice from "@/components/DemoNotice";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  LogOut, 
  Menu, 
  Ticket,
  Star,
  DollarSign,
  Building2,
  Clock,
  FileText,
  Wifi,
  BookOpen
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { NotificationPopover } from "@/components/NotificationPopover";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import logoImage from "@/assets/logo.png";

type NavLink = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

export default function EngineerLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentUser = useCurrentUser();
  const { t } = useTranslation();

  useEffect(() => {
    document.documentElement.classList.add('dark');
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, []);

  const links = [
    { href: "/engineer", label: "Dashboard", icon: LayoutDashboard },
    { href: "/engineer/tickets", label: "Tickets", icon: Ticket },
    { href: "/engineer/attendance", label: "Attendance", icon: Clock },
    { href: "/engineer/rating", label: "Rating", icon: Star },
    { href: "/engineer/payroll", label: "Payroll", icon: DollarSign },
    { href: "/engineer/companies", label: "Companies", icon: Building2 },
    { href: "/engineer/reports", label: "Reports", icon: FileText },
    { href: "/engineer/network-test", label: "Network Test", icon: Wifi },
    { href: "/guide", label: t("guide.navLabel"), icon: BookOpen },
  ];

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    localStorage.removeItem("currentUser");
    window.location.href = "/";
  };

  const NavContent = () => (
    <div className="flex flex-col h-full futuristic-panel">
      <div className="h-14 flex items-center border-b border-cyan-500/20 px-4 gap-3">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center">
          <span className="text-white font-bold text-lg">IT</span>
        </div>
        <div className="flex-1">
          <div className="font-bold text-base text-cyan-100">IT Source</div>
          <span className="text-[10px] text-cyan-400/70">IT Representative Portal</span>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto py-4">
        <div className="space-y-1 px-3">
          {links.map((link: NavLink) => {
            const Icon = link.icon;
            const isActive = location === link.href || 
              (link.href !== "/engineer" && location.startsWith(link.href));
            
            return (
              <Link key={link.href} href={link.href}>
                <div 
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer",
                    isActive 
                      ? "bg-gradient-to-r from-cyan-500/20 to-blue-600/20 text-cyan-300 border border-cyan-500/30 shadow-[0_0_15px_rgba(6,182,212,0.2)]" 
                      : "text-slate-400 hover:bg-slate-800/50 hover:text-cyan-300"
                  )}
                  data-testid={`nav-${link.label.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon size={18} className={isActive ? "text-cyan-400" : ""} />
                  <span className="flex-1">{link.label}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="border-t border-cyan-500/20 p-3 space-y-2">
        <Button 
          variant="ghost" 
          className="w-full justify-start gap-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10"
          onClick={handleLogout}
          data-testid="button-logout"
        >
          <LogOut size={16} />
          Logout
        </Button>
      </div>
    </div>
  );

  const bottomNavHrefs = ["/engineer", "/engineer/tickets", "/engineer/attendance", "/engineer/rating", "/engineer/network-test"];
  const bottomNavLinks = links.filter(l => bottomNavHrefs.includes(l.href));

  return (
    <div className="min-h-screen futuristic-bg">
      <header className="fixed top-0 left-0 right-0 z-30 h-16 flex items-center justify-between px-4 md:px-6 safe-area-top futuristic-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center neon-glow">
            <span className="text-white font-bold text-sm">IT</span>
          </div>
          <h1 className="text-base font-medium text-cyan-100">IT Representative</h1>
        </div>
        
        <div className="flex items-center gap-2">
          <NotificationPopover />
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button size="icon" variant="ghost" className="w-10 h-10 rounded-xl text-cyan-300 hover:bg-cyan-500/10 hover:text-cyan-200" data-testid="button-mobile-menu">
                <Menu size={22} />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0 w-[280px] safe-area-right border-0 bg-transparent">
              <NavContent />
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <nav className="bottom-nav-futuristic safe-area-bottom" data-testid="mobile-bottom-nav">
        {bottomNavLinks.map((link) => {
          const Icon = link.icon;
          const isActive = location === link.href || 
            (link.href !== "/engineer" && location.startsWith(link.href));
          return (
            <Link key={link.href} href={link.href}>
              <div 
                className={cn("bottom-nav-item-futuristic haptic-press", isActive && "active")}
                data-testid={`mobile-nav-${link.label.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <Icon size={22} />
                <span>{link.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>

      <main className="pt-16 min-h-screen transition-all duration-300 pb-20">
<DemoNotice />
        <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
