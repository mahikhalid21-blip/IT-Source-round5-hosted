import DemoNotice from "@/components/DemoNotice";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Building2, 
  Users, 
  Settings, 
  LogOut, 
  Menu, 
  Package,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  BarChart3,
  ChevronDown,
  Star,
  FileText,
  Wallet,
  BookOpen,
  FolderKanban,
  HardHat
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { NotificationPopover } from "@/components/NotificationPopover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useQuery } from "@tanstack/react-query";
import logoImage from "@/assets/logo.png";


type NavLink = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  badge?: number | string;
};

type SectionColor = {
  activeBg: string;
  activeText: string;
  activeBorder: string;
  iconBg: string;
};

type NavGroup = {
  label: string;
  color: SectionColor;
  links: NavLink[];
};

const SECTION_COLORS: Record<string, SectionColor> = {
  MAIN: {
    activeBg: "bg-blue-50 dark:bg-blue-950",
    activeText: "text-blue-600 dark:text-blue-400",
    activeBorder: "border-blue-100 dark:border-blue-900",
    iconBg: "bg-blue-50 dark:bg-blue-950",
  },
  PEOPLE: {
    activeBg: "bg-violet-50 dark:bg-violet-950",
    activeText: "text-violet-600 dark:text-violet-400",
    activeBorder: "border-violet-100 dark:border-violet-900",
    iconBg: "bg-violet-50 dark:bg-violet-950",
  },
  OPERATIONS: {
    activeBg: "bg-orange-50 dark:bg-orange-950",
    activeText: "text-orange-600 dark:text-orange-400",
    activeBorder: "border-orange-100 dark:border-orange-900",
    iconBg: "bg-orange-50 dark:bg-orange-950",
  },
  SETTINGS: {
    activeBg: "bg-slate-100 dark:bg-slate-800",
    activeText: "text-slate-700 dark:text-slate-200",
    activeBorder: "border-slate-200 dark:border-slate-700",
    iconBg: "bg-slate-100 dark:bg-slate-800",
  },
};

export default function DashboardLayout({ children, isAdmin = false }: { children: React.ReactNode, isAdmin?: boolean }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const currentUser = useCurrentUser();
  const { t } = useTranslation();

  const { data: companyInfo } = useQuery({
    queryKey: ["/api/tenants/current"],
    queryFn: async () => {
      const res = await fetch("/api/tenants/current", { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !isAdmin && !!currentUser?.tenantId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: openTicketCount } = useQuery({
    queryKey: ["/api/tickets/open-count"],
    queryFn: async () => {
      const res = await fetch("/api/tickets/open-count", { credentials: "include" });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.count ?? null;
    },
    enabled: isAdmin,
    staleTime: 60 * 1000,
  });

  const { data: projectsData } = useQuery<{ status: string }[]>({
    queryKey: ["/api/projects"],
    queryFn: async () => {
      const res = await fetch("/api/projects", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isAdmin,
    staleTime: 60 * 1000,
  });
  const activeProjectsCount = projectsData ? projectsData.filter(p => p.status === "active").length || undefined : undefined;

  const adminNavGroups: NavGroup[] = [
    {
      label: "MAIN",
      color: SECTION_COLORS.MAIN,
      links: [
        { href: "/app/dashboard", label: "Dashboard", icon: BarChart3 },
        { href: "/app/maintenance-dashboard", label: "Maintenance", icon: ShieldCheck },
        { href: "/admin/tenants", label: "Companies", icon: Building2 },
      ],
    },
    {
      label: "PEOPLE",
      color: SECTION_COLORS.PEOPLE,
      links: [
        { href: "/admin/users", label: "Users", icon: Users },
        { href: "/admin/engineers", label: "Engineers", icon: HardHat },
      ],
    },
    {
      label: "OPERATIONS",
      color: SECTION_COLORS.OPERATIONS,
      links: [
        { href: "/admin/inventory", label: "Inventory", icon: Package },
        { href: "/admin/tickets", label: "Tickets", icon: MessageSquare, badge: openTicketCount ?? undefined },
        { href: "/admin/payroll", label: "Payroll", icon: Wallet },
        { href: "/admin/reports", label: "AI Reports", icon: FileText },
        { href: "/admin/projects", label: t("projects.navLabel"), icon: FolderKanban, badge: activeProjectsCount ?? undefined },
      ],
    },
    {
      label: "SETTINGS",
      color: SECTION_COLORS.SETTINGS,
      links: [
        { href: "/guide", label: t("guide.navLabel"), icon: BookOpen },
        { href: "/admin/settings", label: "Settings", icon: Settings },
        { href: "/admin/sla", label: "SLA Settings", icon: Settings },
      ],
    },
  ];

  const tenantNavGroups: NavGroup[] = [
    {
      label: "MAIN",
      color: SECTION_COLORS.MAIN,
      links: [
        { href: "/tenant/dashboard", label: "Overview", icon: LayoutDashboard },
      ],
    },
    {
      label: "OPERATIONS",
      color: SECTION_COLORS.OPERATIONS,
      links: [
        { href: "/tenant/inventory", label: "Inventory", icon: Package },
        { href: "/tenant/tickets", label: "Tickets", icon: MessageSquare },
        { href: "/tenant/reports", label: "Reports", icon: FileText },
        { href: "/app/ratings", label: "Satisfaction", icon: Star },
      ],
    },
    {
      label: "SETTINGS",
      color: SECTION_COLORS.SETTINGS,
      links: [
        { href: "/tenant/settings", label: "Settings", icon: Settings },
        { href: "/guide", label: t("guide.navLabel"), icon: BookOpen },
      ],
    },
  ];

  const maintenanceManagerNavGroups: NavGroup[] = [
    {
      label: "MAIN",
      color: SECTION_COLORS.MAIN,
      links: [
        { href: "/app/maintenance-dashboard", label: "Maintenance", icon: ShieldCheck },
        { href: "/admin/tenants", label: "Companies", icon: Building2 },
      ],
    },
    {
      label: "OPERATIONS",
      color: SECTION_COLORS.OPERATIONS,
      links: [
        { href: "/tenant/tickets", label: "Tickets", icon: MessageSquare },
        { href: "/app/ratings", label: "Satisfaction", icon: Star },
        { href: "/admin/reports", label: "Reports", icon: FileText },
        { href: "/my/payroll", label: "Payroll", icon: Wallet },
      ],
    },
    {
      label: "SETTINGS",
      color: SECTION_COLORS.SETTINGS,
      links: [
        { href: "/guide", label: t("guide.navLabel"), icon: BookOpen },
      ],
    },
  ];

  const getNavGroups = (): NavGroup[] => {
    if (currentUser?.role === 'maintenance_manager') return maintenanceManagerNavGroups;
    return isAdmin ? adminNavGroups : tenantNavGroups;
  };

  const navGroups = getNavGroups();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    localStorage.removeItem("currentUser");
    window.location.href = "/";
  };

  const getUserInitials = () => {
    if (currentUser?.name) {
      return currentUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    }
    return isAdmin ? 'A' : 'U';
  };

  const getRoleLabel = () => {
    if (currentUser?.isSystemAdmin) return "System Admin";
    if (currentUser?.isEngineer) return "Engineer";
    if (currentUser?.role) {
      return currentUser.role.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
    }
    return isAdmin ? "Admin" : "User";
  };

  const NavContent = ({ isCollapsed = false }: { isCollapsed?: boolean }) => (
    <TooltipProvider delayDuration={0}>
      <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800">
        {/* Logo */}
        <div className={cn(
          "h-14 flex items-center px-4 border-b border-slate-100 dark:border-slate-800",
          isCollapsed ? "justify-center" : "gap-3"
        )}>
          <img src={logoImage} alt="IT Source" className="w-8 h-8 rounded-lg object-contain shrink-0" />
          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">IT Source</div>
              {isAdmin && <span className="text-[11px] text-slate-400 font-normal">Admin Panel</span>}
            </div>
          )}
        </div>

        {/* Nav Groups */}
        <div className="flex-1 overflow-y-auto py-3">
          <div className={cn(isCollapsed ? "px-2" : "px-3")}>
            {navGroups.map((group) => {
              const { activeBg, activeText, activeBorder } = group.color;
              return (
                <div key={group.label} className="mb-3">
                  {!isCollapsed && (
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-1 mb-1.5">
                      {group.label}
                    </p>
                  )}
                  <div className="space-y-0.5">
                    {group.links.map((link) => {
                      const Icon = link.icon;
                      const isActive = location === link.href ||
                        (link.href !== "/admin" && link.href !== "/tenant/dashboard" && location.startsWith(link.href));
                      const testId = `nav-link-${link.href.replace(/\//g, '-').replace(/^-/, '')}`;

                      if (isCollapsed) {
                        return (
                          <Tooltip key={link.href}>
                            <TooltipTrigger asChild>
                              <Link href={link.href}>
                                <div
                                  data-testid={testId}
                                  className={cn(
                                    "relative flex items-center justify-center w-10 h-10 mx-auto rounded-lg transition-colors cursor-pointer",
                                    isActive
                                      ? cn(activeBg, activeText)
                                      : "text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"
                                  )}
                                >
                                  <Icon size={18} strokeWidth={isActive ? 2 : 1.5} />
                                  {link.badge !== undefined && link.badge !== null && Number(link.badge) > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-0.5 flex items-center justify-center rounded-full bg-orange-500 text-white text-[9px] font-bold">
                                      {Number(link.badge) > 99 ? "99+" : link.badge}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-xs font-medium">
                              {link.label}
                              {link.badge !== undefined && link.badge !== null && Number(link.badge) > 0 && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-orange-500 text-white text-[9px] font-bold">
                                  {link.badge}
                                </span>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        );
                      }

                      return (
                        <Link key={link.href} href={link.href}>
                          <div
                            data-testid={testId}
                            className={cn(
                              "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer border",
                              isActive
                                ? cn(activeBg, activeText, activeBorder, "font-medium")
                                : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 font-normal border-transparent"
                            )}
                          >
                            <Icon size={17} strokeWidth={isActive ? 2 : 1.5} />
                            <span className="flex-1 truncate">{link.label}</span>
                            {link.badge !== undefined && link.badge !== null && Number(link.badge) > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 flex items-center justify-center rounded-full bg-orange-500 text-white text-[10px] font-bold">
                                {Number(link.badge) > 99 ? "99+" : link.badge}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Logout */}
        <div className="border-t border-slate-100 dark:border-slate-800 p-3">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-10 h-10 mx-auto rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950"
                  onClick={handleLogout}
                  data-testid="button-logout-collapsed"
                >
                  <LogOut size={17} strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" className="text-xs">Logout</TooltipContent>
            </Tooltip>
          ) : (
            <button
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
              onClick={handleLogout}
              data-testid="button-logout"
            >
              <LogOut size={17} strokeWidth={1.5} />
              <span>Logout</span>
            </button>
          )}
        </div>
      </div>
    </TooltipProvider>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Top Bar */}
      <header
        className={cn(
          "fixed top-0 right-0 z-30 h-14 flex items-center justify-between px-4 md:px-5 transition-all duration-300 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800",
          "left-0 md:left-[240px]",
          collapsed && "md:left-[56px]"
        )}
      >
        <div className="flex items-center gap-3">
          {/* Mobile Menu */}
          <div className="md:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="w-9 h-9 rounded-lg text-slate-500"
                  data-testid="button-mobile-menu"
                >
                  <Menu size={19} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-[260px] border-0">
                <NavContent isCollapsed={false} />
              </SheetContent>
            </Sheet>
          </div>

          {/* Company / Page Title */}
          {!isAdmin && companyInfo ? (
            <div className="flex items-center gap-2.5">
              <Avatar className="h-8 w-8 rounded-lg">
                {companyInfo.logo ? (
                  <AvatarImage src={companyInfo.logo} alt={companyInfo.name} className="object-cover" />
                ) : null}
                <AvatarFallback className="rounded-lg bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-semibold text-xs">
                  {companyInfo.name?.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="hidden md:block text-sm font-medium text-slate-700 dark:text-slate-200" data-testid="text-company-name">
                {companyInfo.name}
              </span>
            </div>
          ) : (
            <span className="hidden md:block text-sm font-medium text-slate-600 dark:text-slate-300">
              {isAdmin ? "Admin Panel" : "Dashboard"}
            </span>
          )}
        </div>

        {/* Header Right */}
        <div className="flex items-center gap-1.5">
          <NotificationPopover />

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="flex items-center gap-2 px-2 py-1.5 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                data-testid="button-user-menu"
              >
                <Avatar className="h-7 w-7 rounded-lg">
                  <AvatarFallback className="rounded-lg bg-blue-600 text-white text-xs font-medium">
                    {getUserInitials()}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:flex flex-col items-start">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[120px]">
                    {currentUser?.name || (isAdmin ? 'Admin' : 'User')}
                  </span>
                  <span className="text-[10px] text-slate-400">{getRoleLabel()}</span>
                </div>
                <ChevronDown size={14} className="text-slate-400 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
              <div className="px-3 py-2 border-b mb-1">
                <p className="font-medium text-sm">{currentUser?.name || (isAdmin ? 'Admin' : 'User')}</p>
                <p className="text-xs text-muted-foreground">{currentUser?.email || ''}</p>
              </div>
              <DropdownMenuItem
                onClick={() => window.location.href = isAdmin ? '/tenant/dashboard' : '/admin'}
                className="cursor-pointer rounded-lg px-3 py-2 text-sm"
                data-testid="menu-item-switch-view"
              >
                <ShieldCheck size={15} className="mr-2.5" />
                {isAdmin ? 'View Client' : 'View Admin'}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuItem
                onClick={handleLogout}
                className="cursor-pointer text-red-500 focus:text-red-500 rounded-lg px-3 py-2 text-sm"
                data-testid="menu-item-logout"
              >
                <LogOut size={15} className="mr-2.5" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 bottom-0 z-40 hidden md:flex flex-col transition-all duration-200",
          collapsed ? "w-[56px]" : "w-[240px]"
        )}
      >
        <NavContent isCollapsed={collapsed} />

        {/* Collapse Toggle */}
        <Button
          variant="ghost"
          size="icon"
          className="absolute -right-3 top-16 h-6 w-6 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm hover:bg-slate-50 z-10"
          onClick={() => setCollapsed(!collapsed)}
          data-testid="button-collapse-sidebar"
        >
          {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
        </Button>
      </aside>

      {/* Main Content */}
      <main
        className={cn(
          "pt-14 min-h-screen transition-all duration-200",
          "md:ml-[240px]",
          collapsed && "md:ml-[56px]"
        )}
      >
<DemoNotice />
        <div className="p-4 md:p-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
