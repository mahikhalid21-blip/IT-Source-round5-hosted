import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { FolderKanban, Plus, Calendar, TrendingUp, CheckCircle2, Clock, AlertCircle, Search, X } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import type { ProjectStatus } from "@/lib/projectsStore";

export type { ProjectStatus };

export interface ApiProject {
  id: string;
  name: string;
  clientId: string | null;
  status: ProjectStatus;
  progress: number;
  startDate: string;
  endDate: string;
  description: string;
  engineerIds: string[];
  createdAt: string;
}

const ENGINEER_OPTIONS = [
  "Ahmed Hassan",
  "Sara Ali",
  "Mohamed Khaled",
  "Youssef Ibrahim",
  "Nour Ahmed",
  "Omar Fathy",
  "Hana Mahmoud",
];

function StatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useTranslation();
  const label = t(`projects.statuses.${status}`);
  if (status === "active") {
    return <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800 font-medium" data-testid="badge-status-active">{label}</Badge>;
  }
  if (status === "completed") {
    return <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800 font-medium" data-testid="badge-status-completed">{label}</Badge>;
  }
  return <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800 font-medium" data-testid="badge-status-on-hold">{label}</Badge>;
}

function AvatarStack({ names }: { names: string[] }) {
  const colors = ["bg-blue-500", "bg-purple-500", "bg-green-500", "bg-orange-500", "bg-rose-500"];
  const shown = names.slice(0, 3);
  const extra = names.length - 3;
  return (
    <div className="flex -space-x-2" data-testid="avatar-stack">
      {shown.map((name, i) => (
        <div
          key={name}
          className={cn("w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-semibold border-2 border-white dark:border-slate-800 shrink-0", colors[i % colors.length])}
          title={name}
        >
          {name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
        </div>
      ))}
      {extra > 0 && (
        <div className="w-7 h-7 rounded-full flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-semibold border-2 border-white dark:border-slate-800">
          +{extra}
        </div>
      )}
    </div>
  );
}

function ProjectCard({ project, tenants }: { project: ApiProject; tenants: { id: string; name: string }[] }) {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const isOverdue = project.status !== "completed" && new Date(project.endDate) < new Date();
  const clientName = project.clientId
    ? (tenants.find(t => t.id === project.clientId)?.name ?? project.clientId)
    : "—";
  return (
    <div
      data-testid={`card-project-${project.id}`}
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 flex flex-col gap-3 hover:shadow-md transition-shadow"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-800 dark:text-slate-100 text-sm leading-snug" data-testid={`text-project-name-${project.id}`}>
          {project.name}
        </h3>
        <StatusBadge status={project.status} />
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
        <FolderKanban size={12} />
        <span data-testid={`text-client-name-${project.id}`}>{clientName}</span>
        {isOverdue && (
          <span className="ml-auto flex items-center gap-1 text-red-500 font-medium">
            <AlertCircle size={11} /> {t("projects.overdue")}
          </span>
        )}
      </div>

      {/* Progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 dark:text-slate-500">{t("projects.progress")}</span>
          <span className="font-medium text-slate-700 dark:text-slate-300" data-testid={`text-progress-${project.id}`}>{project.progress}%</span>
        </div>
        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden" data-testid={`progress-bar-${project.id}`}>
          <div
            className={cn(
              "h-full rounded-full transition-all",
              project.progress === 100 ? "bg-blue-500" : project.status === "on_hold" ? "bg-amber-400" : "bg-green-500"
            )}
            style={{ width: `${project.progress}%` }}
          />
        </div>
      </div>

      {/* Date range */}
      <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
        <Calendar size={12} />
        <span data-testid={`text-dates-${project.id}`}>
          {new Date(project.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
          {" → "}
          {new Date(project.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
        </span>
      </div>

      {/* Engineers + View */}
      <div className="flex items-center justify-between mt-auto pt-1">
        <AvatarStack names={project.engineerIds} />
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs rounded-lg"
          onClick={() => setLocation(`/admin/projects/${project.id}`)}
          data-testid={`button-view-project-${project.id}`}
        >
          {t("projects.view")}
        </Button>
      </div>
    </div>
  );
}

function NewProjectModal({ open, onClose, onSave, tenants }: {
  open: boolean;
  onClose: () => void;
  onSave: (project: { name: string; clientId: string | null; status: ProjectStatus; startDate: string; endDate: string; description: string; engineerIds: string[] }) => void;
  tenants: { id: string; name: string }[];
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");
  const [selectedEngineers, setSelectedEngineers] = useState<string[]>([]);

  const reset = () => {
    setName("");
    setClientId("");
    setStartDate("");
    setEndDate("");
    setDescription("");
    setSelectedEngineers([]);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = () => {
    if (!name.trim() || !startDate || !endDate) return;
    onSave({
      name: name.trim(),
      clientId: clientId || null,
      status: "active",
      startDate,
      endDate,
      description: description.trim(),
      engineerIds: selectedEngineers,
    });
    reset();
    onClose();
  };

  const toggleEngineer = (eng: string) => {
    setSelectedEngineers(prev =>
      prev.includes(eng) ? prev.filter(e => e !== eng) : [...prev, eng]
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg rounded-2xl" data-testid="modal-new-project">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FolderKanban size={18} className="text-blue-600" />
            {t("projects.modal.title")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="project-name" className="text-xs font-medium">{t("projects.fields.name")} *</Label>
            <Input
              id="project-name"
              placeholder={t("projects.fields.namePlaceholder")}
              value={name}
              onChange={e => setName(e.target.value)}
              className="rounded-lg text-sm"
              data-testid="input-project-name"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">{t("projects.fields.client")}</Label>
            {tenants.length > 0 ? (
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger className="rounded-lg text-sm" data-testid="select-client">
                  <SelectValue placeholder={t("projects.fields.selectClient")} />
                </SelectTrigger>
                <SelectContent>
                  {tenants.map(item => (
                    <SelectItem key={item.id} value={item.id} data-testid={`select-option-tenant-${item.id}`}>{item.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic px-1">
                {t("projects.fields.noClientsAvailable", "No client companies available")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="start-date" className="text-xs font-medium">{t("projects.fields.startDate")} *</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="rounded-lg text-sm"
                data-testid="input-start-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end-date" className="text-xs font-medium">{t("projects.fields.endDate")} *</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="rounded-lg text-sm"
                data-testid="input-end-date"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-medium">{t("projects.fields.description")}</Label>
            <Textarea
              id="description"
              placeholder={t("projects.fields.descriptionPlaceholder")}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="rounded-lg text-sm resize-none"
              rows={3}
              data-testid="input-description"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">{t("projects.fields.engineers")}</Label>
            <div className="flex flex-wrap gap-1.5" data-testid="engineer-multiselect">
              {ENGINEER_OPTIONS.map(eng => (
                <button
                  key={eng}
                  type="button"
                  onClick={() => toggleEngineer(eng)}
                  data-testid={`engineer-option-${eng.replace(/\s/g, "-").toLowerCase()}`}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                    selectedEngineers.includes(eng)
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                  )}
                >
                  {eng}
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClose} className="rounded-lg" data-testid="button-cancel-project">
            {t("projects.modal.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!name.trim() || !startDate || !endDate}
            className="rounded-lg"
            data-testid="button-save-project"
          >
            <Plus size={15} className="mr-1.5" />
            {t("projects.modal.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type StatusFilter = "all" | ProjectStatus;

export default function Projects() {
  const { t } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const queryClient = useQueryClient();

  const { data: projectsData = [], isLoading } = useQuery<ApiProject[]>({
    queryKey: ["/api/projects"],
    queryFn: async () => {
      const res = await fetch("/api/projects", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 30 * 1000,
  });

  const { data: tenantsData } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: async () => {
      const res = await fetch("/api/tenants", { credentials: "include" });
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.tenants ?? data ?? []).map((item: { id: string | number; name: string }) => ({ id: String(item.id), name: item.name }));
    },
    staleTime: 5 * 60 * 1000,
  });

  const tenants: { id: string; name: string }[] = tenantsData ?? [];

  const createMutation = useMutation({
    mutationFn: async (projectData: { name: string; clientId: string | null; status: ProjectStatus; startDate: string; endDate: string; description: string; engineerIds: string[] }) => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(projectData),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create project");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
    },
  });

  const projects = projectsData;

  const stats = {
    total: projects.length,
    active: projects.filter(p => p.status === "active").length,
    completed: projects.filter(p => p.status === "completed").length,
    overdue: projects.filter(p => p.status !== "completed" && new Date(p.endDate) < new Date()).length,
  };

  const statusCounts: Record<StatusFilter, number> = useMemo(() => ({
    all: projects.length,
    active: projects.filter(p => p.status === "active").length,
    completed: projects.filter(p => p.status === "completed").length,
    on_hold: projects.filter(p => p.status === "on_hold").length,
  }), [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      const matchesSearch = searchQuery.trim() === "" || p.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || p.status === statusFilter;
      const matchesClient = clientFilter === "all" || p.clientId === clientFilter;
      return matchesSearch && matchesStatus && matchesClient;
    });
  }, [projects, searchQuery, statusFilter, clientFilter]);

  const STATUS_TABS: { key: StatusFilter; label: string }[] = [
    { key: "all", label: t("projects.filter.all") },
    { key: "active", label: t("projects.statuses.active") },
    { key: "completed", label: t("projects.statuses.completed") },
    { key: "on_hold", label: t("projects.statuses.on_hold") },
  ];

  const hasActiveFilters = searchQuery.trim() !== "" || statusFilter !== "all" || clientFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setClientFilter("all");
  };

  const handleSave = (projectData: { name: string; clientId: string | null; status: ProjectStatus; startDate: string; endDate: string; description: string; engineerIds: string[] }) => {
    createMutation.mutate(projectData);
  };

  const statCards = [
    { label: t("projects.stats.total"), value: stats.total, icon: FolderKanban, color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950", testId: "total" },
    { label: t("projects.stats.active"), value: stats.active, icon: TrendingUp, color: "text-green-600", bg: "bg-green-50 dark:bg-green-950", testId: "active" },
    { label: t("projects.stats.completed"), value: stats.completed, icon: CheckCircle2, color: "text-indigo-600", bg: "bg-indigo-50 dark:bg-indigo-950", testId: "completed" },
    { label: t("projects.stats.overdue"), value: stats.overdue, icon: Clock, color: "text-red-600", bg: "bg-red-50 dark:bg-red-950", testId: "overdue" },
  ];

  return (
    <DashboardLayout isAdmin>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <FolderKanban size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100" data-testid="text-projects-title">
              {t("projects.title")}
            </h1>
            <p className="text-xs text-slate-400 dark:text-slate-500">{t("projects.subtitle")}</p>
          </div>
        </div>
        <Button
          onClick={() => setModalOpen(true)}
          className="rounded-xl gap-2"
          data-testid="button-new-project"
        >
          <Plus size={16} />
          {t("projects.newProject")}
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.testId}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-4"
              data-testid={`stat-card-${stat.testId}`}
            >
              <div className="flex items-center gap-3">
                <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", stat.bg)}>
                  <Icon size={18} className={stat.color} />
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-800 dark:text-slate-100" data-testid={`stat-value-${stat.testId}`}>
                    {stat.value}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">{stat.label}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search + Filter Bar */}
      <div className="flex flex-col gap-3 mb-5">
        {/* Search + Client Filter row */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t("projects.filter.searchPlaceholder")}
              className="pl-9 rounded-xl text-sm h-9"
              data-testid="input-search-projects"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                data-testid="button-clear-search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {tenants.length > 0 && (
            <div className="sm:w-52">
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="rounded-xl text-sm h-9" data-testid="select-client-filter">
                  <SelectValue placeholder={t("projects.filter.allClients")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("projects.filter.allClients")}</SelectItem>
                  {tenants.map(tenant => (
                    <SelectItem key={tenant.id} value={tenant.id} data-testid={`select-client-option-${tenant.id}`}>
                      {tenant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="text-xs h-9 px-3 rounded-xl text-slate-500 hover:text-slate-700"
              data-testid="button-clear-filters"
            >
              <X size={13} className="mr-1" />
              {t("projects.filter.clearFilters")}
            </Button>
          )}
        </div>

        {/* Status filter tabs */}
        <div className="flex flex-wrap gap-1.5" data-testid="filter-status-tabs">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              data-testid={`filter-tab-${tab.key}`}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium border transition-colors flex items-center gap-1.5",
                statusFilter === tab.key
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:text-blue-600"
              )}
            >
              {tab.label}
              <span className={cn(
                "inline-flex items-center justify-center rounded-full text-[10px] font-semibold min-w-[18px] h-[18px] px-1",
                statusFilter === tab.key
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
              )}>
                {statusCounts[tab.key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Project Cards */}
      {isLoading ? (
        <div className="text-center py-16 text-slate-400" data-testid="text-loading-projects">
          <FolderKanban size={40} className="mx-auto mb-3 opacity-30 animate-pulse" />
          <p className="text-sm">Loading projects…</p>
        </div>
      ) : projects.length === 0 ? (
        <div className="text-center py-16 text-slate-400" data-testid="text-no-projects">
          <FolderKanban size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">{t("projects.noProjects")}</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="text-center py-16 text-slate-400" data-testid="text-no-filtered-projects">
          <Search size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">{t("projects.filter.noResults")}</p>
          <Button variant="link" className="text-xs mt-2" onClick={clearFilters} data-testid="button-clear-filters-empty">
            {t("projects.filter.clearFilters")}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="projects-grid">
          {filteredProjects.map(project => (
            <ProjectCard key={project.id} project={project} tenants={tenants} />
          ))}
        </div>
      )}

      <NewProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        tenants={tenants}
      />
    </DashboardLayout>
  );
}
