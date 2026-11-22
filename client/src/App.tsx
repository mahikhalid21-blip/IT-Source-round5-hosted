import React from "react";
import DemoNotice from "@/components/DemoNotice";
import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import NotFound from "@/pages/not-found";
import LandingPage from "@/pages/LandingPage";
import LoginPage from "@/pages/LoginPage";
import AdminDashboard from "@/pages/AdminDashboard";
import AdminTenants from "@/pages/AdminTenants";
import TenantDashboard from "@/pages/TenantDashboard";
import TenantProfile from "@/pages/TenantProfile";
import TicketSystem from "@/pages/TicketSystem";
import Inventory from "@/pages/Inventory";
import AdminSettings from "@/pages/AdminSettings";
import SlaSettings from "@/pages/SlaSettings";
import Engineers from "@/pages/Engineers";
import UserManagement from "@/pages/UserManagement";
import EngineerDashboard from "@/pages/engineer/EngineerDashboard";
import EngineerTickets from "@/pages/engineer/EngineerTickets";
import EngineerTicketDetail from "@/pages/engineer/EngineerTicketDetail";
import EngineerRating from "@/pages/engineer/EngineerRating";
import EngineerPayroll from "@/pages/engineer/EngineerPayroll";
import EngineerCompanies from "@/pages/engineer/EngineerCompanies";
import EngineerAttendance from "@/pages/engineer/EngineerAttendance";
import EmployeePortal from "@/pages/EmployeePortal";
import PortalDashboard from "@/pages/PortalDashboard";
import AdminMainDashboard from "@/pages/AdminMainDashboard";
import UserProfile from "@/pages/UserProfile";
import SetupPage from "@/pages/SetupPage";
import LauncherIcons from "@/pages/LauncherIcons";
import Ratings from "@/pages/Ratings";
import MaintenanceDashboard from "@/pages/MaintenanceDashboard";
import AdminTicketDetail from "@/pages/AdminTicketDetail";
import PortalTicketDetail from "@/pages/PortalTicketDetail";
import ReportGenerator from "@/pages/ReportGenerator";
import AdminPayroll from "@/pages/AdminPayroll";
import MyPayroll from "@/pages/MyPayroll";
import MarketingPage from "@/pages/MarketingPage";
import OnboardingIntro from "@/pages/OnboardingIntro";
import AdminCompanyReports from "@/pages/AdminCompanyReports";
import TenantReports from "@/pages/TenantReports";
import Projects from "@/pages/Projects";
import ProjectDetail from "@/pages/ProjectDetail";
import EngineerReports from "@/pages/engineer/EngineerReports";
import EngineerNetworkTest from "@/pages/engineer/EngineerNetworkTest";
import UserGuidePage from "@/pages/UserGuidePage";
import { LanguageProvider } from "@/contexts/LanguageContext";

function ProtectedRoute({
  component: Component,
  allowedRoles,
  requireAdmin,
}: {
  component: React.ComponentType;
  allowedRoles?: string[];
  requireAdmin?: boolean;
}) {
  const user = useCurrentUser();
  if (!user) return <Redirect to="/login" />;
  if (requireAdmin && !user.isSystemAdmin) return <Redirect to="/login" />;
  if (allowedRoles && !user.isSystemAdmin && !allowedRoles.includes(user.role)) return <Redirect to="/login" />;
  return <Component />;
}

function RootRoute() {
  const [, setLocation] = useLocation();
  const seen = !!localStorage.getItem("onboarding_seen");

  React.useEffect(() => {
    if (!seen) {
      setLocation("/intro");
    }
  }, [seen, setLocation]);

  if (!seen) return null;
  return <LandingPage />;
}

function Router() {
  return (
    <Switch>
      <Route path="/home" component={MarketingPage} />
      <Route path="/intro"><OnboardingIntro /></Route>
      <Route path="/"><Redirect to="/login" /></Route>
      <Route path="/login" component={LoginPage} />
      <Route path="/setup" component={SetupPage} />
      
      {/* Admin Routes */}
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/app/dashboard" component={AdminMainDashboard} />
      <Route path="/app/launcher-icons" component={LauncherIcons} />
      <Route path="/app/ratings" component={Ratings} />
      <Route path="/app/maintenance-dashboard" component={MaintenanceDashboard} />
      <Route path="/admin/tenants" component={AdminTenants} />
      <Route path="/admin/users" component={UserManagement} />
      <Route path="/admin/users/:id" component={UserProfile} />
      <Route path="/admin/inventory" component={Inventory} />
      <Route path="/admin/tickets/:id" component={AdminTicketDetail} />
      <Route path="/admin/tickets" component={TicketSystem} />
      <Route path="/admin/engineers" component={Engineers} />
      <Route path="/admin/sla" component={SlaSettings} />
      <Route path="/admin/settings" component={AdminSettings} />
      <Route path="/admin/reports">{() => <ProtectedRoute component={AdminCompanyReports} allowedRoles={["manager", "maintenance_manager"]} />}</Route>
      <Route path="/admin/report-generator" component={ReportGenerator} />
      <Route path="/admin/payroll" component={AdminPayroll} />
      <Route path="/admin/projects/:id" component={ProjectDetail} />
      <Route path="/admin/projects" component={Projects} />
      <Route path="/admin/:subpage*" component={AdminDashboard} />
      
      {/* Devices Inventory - merged into main Inventory page */}
      <Route path="/dashboard/inventory" component={Inventory} />
      
      {/* Tenant Routes */}
      <Route path="/tenant/dashboard" component={TenantDashboard} />
      <Route path="/tenant/inventory" component={Inventory} />
      <Route path="/tenant/tickets/:id" component={AdminTicketDetail} />
      <Route path="/tenant/tickets" component={TicketSystem} />
      <Route path="/tenant/reports">{() => <ProtectedRoute component={TenantReports} allowedRoles={["client_viewer", "manager"]} />}</Route>
      <Route path="/tenant/settings" component={TenantProfile} />
      <Route path="/tenant/:subpage*" component={TenantDashboard} />
      
      {/* Employee Portal */}
      <Route path="/employee" component={EmployeePortal} />
      
      {/* Client Portal (Client Viewer) */}
      <Route path="/portal/tickets/:id" component={PortalTicketDetail} />
      <Route path="/portal/dashboard" component={PortalDashboard} />
      
      {/* Self-Service Payroll (maintenance managers) */}
      <Route path="/my/payroll" component={MyPayroll} />

      {/* Engineer Routes */}
      <Route path="/engineer" component={EngineerDashboard} />
      <Route path="/engineer/tickets/:id" component={EngineerTicketDetail} />
      <Route path="/engineer/tickets" component={EngineerTickets} />
      <Route path="/engineer/rating" component={EngineerRating} />
      <Route path="/engineer/payroll" component={EngineerPayroll} />
      <Route path="/engineer/companies" component={EngineerCompanies} />
      <Route path="/engineer/attendance" component={EngineerAttendance} />
      <Route path="/engineer/reports">{() => <ProtectedRoute component={EngineerReports} allowedRoles={["engineer"]} />}</Route>
      <Route path="/engineer/network-test" component={EngineerNetworkTest} />

      {/* User Guide */}
      <Route path="/guide" component={UserGuidePage} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function PublicDemoNotice(){const [location]=useLocation();return ["/login","/setup","/"].includes(location)?<DemoNotice />:null;}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <TooltipProvider>
          <PublicDemoNotice />
          <Toaster />
          <Router />
        </TooltipProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
