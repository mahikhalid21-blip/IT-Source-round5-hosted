import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft, FolderKanban, Calendar, User, Save, CheckCircle2,
  TrendingUp, PauseCircle, Clock, StickyNote, Plus, Trash2, ListChecks
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ProjectStatus } from "@/lib/projectsStore";

interface Milestone {
  id: string;
  title: string;
  completed: boolean;
}

interface ApiProject {
  id: string;
  name: string;
  clientId: string | null;
  status: ProjectStatus;
  progress: number;
  startDate: string;
  endDate: string;
  description: string;
  engineerIds: string[];
  milestones: Milestone[];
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

interface ProjectNote {
  id: string;
  text: string;
  createdAt: string;
}

const NOTES_KEY_PREFIX = "project_notes_";

function loadNotes(projectId: string): ProjectNote[] {
  try {
    const stored = localStorage.getItem(NOTES_KEY_PREFIX + projectId);
    if (stored) return JSON.parse(stored);
  } catch {
    // ignore
  }
  return [];
}

function saveNotes(projectId: string, notes: ProjectNote[]): void {
  localStorage.setItem(NOTES_KEY_PREFIX + projectId, JSON.stringify(notes));
}

function StatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useTranslation();
  const label = t(`projects.statuses.${status}`);
  if (status === "active") {
    return <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800 font-medium" data-testid="badge-detail-status-active">{label}</Badge>;
  }
  if (status === "completed") {
    return <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800 font-medium" data-testid="badge-detail-status-completed">{label}</Badge>;
  }
  return <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800 font-medium" data-testid="badge-detail-status-on-hold">{label}</Badge>;
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { t } = useTranslation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<ProjectStatus>("active");
  const [progress, setProgress] = useState(0);
  const [progressInput, setProgressInput] = useState("0");
  const [description, setDescription] = useState("");
  const [engineers, setEngineers] = useState<string[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");

  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [newNote, setNewNote] = useState("");

  const [isDirty, setIsDirty] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const { data: projectList, isLoading, isError } = useQuery<ApiProject[]>({
    queryKey: ["/api/projects"],
    queryFn: async () => {
      const res = await fetch("/api/projects");
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
  });

  const { data: tenantsData } = useQuery<{ id: string; name: string }[]>({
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

  const project = projectList?.find(p => p.id === id) ?? null;
  const notFound = !isLoading && !isError && projectList !== undefined && project === null;

  useEffect(() => {
    if (project && !initialized) {
      setStatus(project.status);
      setProgress(project.progress);
      setProgressInput(String(project.progress));
      setDescription(project.description);
      setEngineers(project.engineerIds);
      setMilestones(Array.isArray(project.milestones) ? project.milestones : []);
      if (id) setNotes(loadNotes(id));
      setInitialized(true);
    }
  }, [project, initialized, id]);

  const updateMutation = useMutation({
    mutationFn: async (data: { status: ProjectStatus; progress: number; description: string; engineerIds: string[]; milestones: Milestone[] }) => {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update project");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      setIsDirty(false);
      toast({ title: t("projects.detail.saved"), description: t("projects.detail.savedDesc") });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save changes", variant: "destructive" });
    },
  });

  const calcProgressFromMilestones = (ms: Milestone[]): number => {
    if (ms.length === 0) return progress;
    return Math.round((ms.filter(m => m.completed).length / ms.length) * 100);
  };

  const handleAddMilestone = () => {
    if (!newMilestoneTitle.trim()) return;
    const updated: Milestone[] = [
      ...milestones,
      { id: `ms_${Date.now()}`, title: newMilestoneTitle.trim(), completed: false },
    ];
    const newProgress = calcProgressFromMilestones(updated);
    setMilestones(updated);
    setProgress(newProgress);
    setProgressInput(String(newProgress));
    setNewMilestoneTitle("");
    markDirty();
  };

  const handleToggleMilestone = (msId: string) => {
    const updated = milestones.map(m =>
      m.id === msId ? { ...m, completed: !m.completed } : m
    );
    const newProgress = calcProgressFromMilestones(updated);
    setMilestones(updated);
    setProgress(newProgress);
    setProgressInput(String(newProgress));
    markDirty();
  };

  const handleDeleteMilestone = (msId: string) => {
    const updated = milestones.filter(m => m.id !== msId);
    const newProgress = calcProgressFromMilestones(updated);
    setMilestones(updated);
    setProgress(newProgress);
    setProgressInput(String(newProgress));
    markDirty();
  };

  const markDirty = () => setIsDirty(true);

  const handleStatusChange = (val: string) => {
    setStatus(val as ProjectStatus);
    markDirty();
  };

  const handleProgressSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setProgress(val);
    setProgressInput(String(val));
    markDirty();
  };

  const handleProgressInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setProgressInput(raw);
    const parsed = Math.min(100, Math.max(0, Number(raw)));
    if (!isNaN(parsed)) {
      setProgress(parsed);
      markDirty();
    }
  };

  const handleProgressInputBlur = () => {
    const parsed = Math.min(100, Math.max(0, Number(progressInput)));
    setProgress(isNaN(parsed) ? progress : parsed);
    setProgressInput(String(isNaN(parsed) ? progress : parsed));
  };

  const toggleEngineer = (eng: string) => {
    setEngineers(prev =>
      prev.includes(eng) ? prev.filter(e => e !== eng) : [...prev, eng]
    );
    markDirty();
  };

  const handleSave = () => {
    if (!project || !id) return;
    updateMutation.mutate({ status, progress, description, engineerIds: engineers, milestones });
  };

  const handleAddNote = () => {
    if (!newNote.trim() || !id) return;
    const note: ProjectNote = {
      id: String(Date.now()),
      text: newNote.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated = [note, ...notes];
    setNotes(updated);
    saveNotes(id, updated);
    setNewNote("");
  };

  const handleDeleteNote = (noteId: string) => {
    if (!id) return;
    const updated = notes.filter(n => n.id !== noteId);
    setNotes(updated);
    saveNotes(id, updated);
  };

  if (isLoading) {
    return (
      <DashboardLayout isAdmin>
        <div className="flex items-center justify-center py-24" data-testid="text-project-loading">
          <p className="text-slate-400 text-sm">{t("projects.detail.loading")}</p>
        </div>
      </DashboardLayout>
    );
  }

  if (notFound || isError) {
    return (
      <DashboardLayout isAdmin>
        <div className="flex flex-col items-center justify-center py-24 text-slate-400" data-testid="text-project-not-found">
          <FolderKanban size={48} className="mb-4 opacity-30" />
          <p className="text-sm">{t("projects.detail.notFound")}</p>
          <Button variant="outline" className="mt-4 rounded-lg" onClick={() => setLocation("/admin/projects")} data-testid="button-back-not-found">
            {t("projects.detail.backToProjects")}
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  if (!project) {
    return (
      <DashboardLayout isAdmin>
        <div className="flex items-center justify-center py-24" data-testid="text-project-loading">
          <p className="text-slate-400 text-sm">{t("projects.detail.loading")}</p>
        </div>
      </DashboardLayout>
    );
  }

  const isOverdue = status !== "completed" && new Date(project.endDate) < new Date();
  const progressColor = progress === 100 ? "bg-blue-500" : status === "on_hold" ? "bg-amber-400" : "bg-green-500";
  const clientName = project.clientId
    ? (tenants.find(t => t.id === project.clientId)?.name ?? project.clientId)
    : "—";

  return (
    <DashboardLayout isAdmin>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-xl h-9 w-9 shrink-0"
          onClick={() => setLocation("/admin/projects")}
          data-testid="button-back-to-projects"
        >
          <ArrowLeft size={18} />
        </Button>
        <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
          <FolderKanban size={18} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100 truncate" data-testid="text-project-detail-name">
            {project.name}
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500" data-testid="text-project-detail-client">
            {clientName}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge status={status} />
          {isOverdue && (
            <Badge className="bg-red-100 text-red-600 border-red-200 font-medium" data-testid="badge-overdue">
              {t("projects.overdue")}
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left column: main info & controls */}
        <div className="xl:col-span-2 space-y-5">

          {/* Status & Progress Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-5" data-testid="card-status-progress">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
              <TrendingUp size={16} className="text-blue-500" />
              {t("projects.detail.statusAndProgress")}
            </h2>

            {/* Status selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t("projects.fields.status")}
              </Label>
              <div className="flex gap-2 flex-wrap" data-testid="status-controls">
                {(["active", "completed", "on_hold"] as ProjectStatus[]).map(s => {
                  const icons = {
                    active: TrendingUp,
                    completed: CheckCircle2,
                    on_hold: PauseCircle,
                  };
                  const Icon = icons[s];
                  const activeStyle = {
                    active: "border-green-500 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400",
                    completed: "border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400",
                    on_hold: "border-amber-500 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400",
                  };
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleStatusChange(s)}
                      data-testid={`button-status-${s}`}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                        status === s
                          ? activeStyle[s]
                          : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600"
                      )}
                    >
                      <Icon size={13} />
                      {t(`projects.statuses.${s}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            {/* Progress editor */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className={cn("text-xs font-medium", milestones.length > 0 ? "text-slate-400 dark:text-slate-500" : "text-slate-600 dark:text-slate-400")}>
                  {t("projects.progress")}
                  {milestones.length > 0 && (
                    <span className="ml-1.5 font-normal italic text-slate-400 dark:text-slate-500">
                      ({t("projects.detail.milestoneDriven")})
                    </span>
                  )}
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={progressInput}
                    onChange={handleProgressInput}
                    onBlur={handleProgressInputBlur}
                    disabled={milestones.length > 0}
                    className={cn("w-16 h-7 text-xs text-center rounded-lg px-2", milestones.length > 0 && "opacity-50 cursor-not-allowed")}
                    data-testid="input-progress-value"
                  />
                  <span className="text-xs text-slate-500">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={progress}
                onChange={handleProgressSlider}
                disabled={milestones.length > 0}
                className={cn("w-full h-2 rounded-full appearance-none accent-blue-600", milestones.length > 0 ? "opacity-50 cursor-not-allowed" : "cursor-pointer")}
                data-testid="slider-progress"
              />
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden" data-testid="progress-bar-detail">
                <div
                  className={cn("h-full rounded-full transition-all", progressColor)}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Description Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-3" data-testid="card-description">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
              <FolderKanban size={16} className="text-blue-500" />
              {t("projects.fields.description")}
            </h2>
            <Textarea
              value={description}
              onChange={e => { setDescription(e.target.value); markDirty(); }}
              className="rounded-lg text-sm resize-none"
              rows={4}
              placeholder={t("projects.fields.descriptionPlaceholder")}
              data-testid="textarea-description"
            />
          </div>

          {/* Milestones Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-4" data-testid="card-milestones">
            <div>
              <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
                <ListChecks size={16} className="text-blue-500" />
                {t("projects.detail.milestones")}
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{t("projects.detail.milestonesDesc")}</p>
            </div>

            {/* Progress summary */}
            {milestones.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all", progressColor)}
                    style={{ width: `${progress}%` }}
                    data-testid="milestones-progress-bar"
                  />
                </div>
                <span className="text-xs text-slate-500 whitespace-nowrap" data-testid="text-milestones-summary">
                  {t("projects.detail.milestonesCompleted", {
                    done: milestones.filter(m => m.completed).length,
                    total: milestones.length,
                  })}
                </span>
              </div>
            )}

            {/* Add milestone input */}
            <div className="flex gap-2">
              <Input
                value={newMilestoneTitle}
                onChange={e => setNewMilestoneTitle(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddMilestone(); } }}
                placeholder={t("projects.detail.addMilestonePlaceholder")}
                className="rounded-lg text-sm h-9 flex-1"
                data-testid="input-new-milestone"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddMilestone}
                disabled={!newMilestoneTitle.trim()}
                className="rounded-lg shrink-0 h-9"
                data-testid="button-add-milestone"
              >
                <Plus size={14} className="mr-1" />
                {t("projects.detail.addMilestone")}
              </Button>
            </div>

            {/* Milestones list */}
            {milestones.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-3" data-testid="text-no-milestones">
                {t("projects.detail.noMilestones")}
              </p>
            ) : (
              <div className="space-y-1.5" data-testid="milestones-list">
                {milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="group flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-200 dark:hover:border-slate-600 transition-colors"
                    data-testid={`milestone-item-${ms.id}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleMilestone(ms.id)}
                      data-testid={`milestone-checkbox-${ms.id}`}
                      className={cn(
                        "w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors",
                        ms.completed
                          ? "bg-green-500 border-green-500"
                          : "border-slate-300 dark:border-slate-600 hover:border-green-400"
                      )}
                      aria-label={ms.completed ? "Mark incomplete" : "Mark complete"}
                    >
                      {ms.completed && <CheckCircle2 size={10} className="text-white" />}
                    </button>
                    <span
                      className={cn(
                        "flex-1 text-sm",
                        ms.completed
                          ? "line-through text-slate-400 dark:text-slate-500"
                          : "text-slate-700 dark:text-slate-200"
                      )}
                      data-testid={`milestone-title-${ms.id}`}
                    >
                      {ms.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteMilestone(ms.id)}
                      className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 transition-opacity shrink-0"
                      data-testid={`button-delete-milestone-${ms.id}`}
                      aria-label={t("projects.detail.deleteMilestone")}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Engineers Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-3" data-testid="card-engineers">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
              <User size={16} className="text-blue-500" />
              {t("projects.fields.engineers")}
            </h2>
            <div className="flex flex-wrap gap-1.5" data-testid="engineer-toggles">
              {ENGINEER_OPTIONS.map(eng => (
                <button
                  key={eng}
                  type="button"
                  onClick={() => toggleEngineer(eng)}
                  data-testid={`engineer-toggle-${eng.replace(/\s/g, "-").toLowerCase()}`}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                    engineers.includes(eng)
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                  )}
                >
                  {eng}
                </button>
              ))}
            </div>
            {engineers.length === 0 && (
              <p className="text-xs text-slate-400" data-testid="text-no-engineers">{t("projects.detail.noEngineers")}</p>
            )}
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <Button
              onClick={handleSave}
              disabled={!isDirty || updateMutation.isPending}
              className="rounded-xl gap-2"
              data-testid="button-save-changes"
            >
              <Save size={15} />
              {t("projects.detail.saveChanges")}
            </Button>
          </div>
        </div>

        {/* Right column: info + notes */}
        <div className="space-y-5">

          {/* Project Info Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-4" data-testid="card-project-info">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
              <Clock size={16} className="text-blue-500" />
              {t("projects.detail.projectInfo")}
            </h2>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t("projects.fields.client")}</span>
                <span className="font-medium text-slate-700 dark:text-slate-200 text-right" data-testid="text-info-client">{clientName}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t("projects.fields.startDate")}</span>
                <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1" data-testid="text-info-start-date">
                  <Calendar size={11} />
                  {new Date(project.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t("projects.fields.endDate")}</span>
                <span className={cn("font-medium flex items-center gap-1", isOverdue ? "text-red-500" : "text-slate-700 dark:text-slate-200")} data-testid="text-info-end-date">
                  <Calendar size={11} />
                  {new Date(project.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t("projects.detail.engineers")}</span>
                <span className="font-medium text-slate-700 dark:text-slate-200" data-testid="text-info-engineers-count">{engineers.length}</span>
              </div>
            </div>
          </div>

          {/* Notes / Timeline Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 p-5 space-y-4" data-testid="card-notes">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2">
              <StickyNote size={16} className="text-blue-500" />
              {t("projects.detail.notes")}
            </h2>

            {/* Add note */}
            <div className="flex gap-2">
              <Textarea
                value={newNote}
                onChange={e => setNewNote(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleAddNote(); } }}
                placeholder={t("projects.detail.addNotePlaceholder")}
                className="rounded-lg text-xs resize-none flex-1"
                rows={2}
                data-testid="textarea-new-note"
              />
              <Button
                size="icon"
                variant="outline"
                onClick={handleAddNote}
                disabled={!newNote.trim()}
                className="rounded-lg h-auto self-end shrink-0"
                data-testid="button-add-note"
              >
                <Plus size={15} />
              </Button>
            </div>

            {/* Notes list */}
            {notes.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-3" data-testid="text-no-notes">{t("projects.detail.noNotes")}</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto" data-testid="notes-list">
                {notes.map(note => (
                  <div
                    key={note.id}
                    className="group relative bg-slate-50 dark:bg-slate-800/50 rounded-lg px-3 py-2.5 text-xs text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700"
                    data-testid={`note-item-${note.id}`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{note.text}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-slate-400 text-[10px]">
                        {new Date(note.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 transition-opacity"
                        data-testid={`button-delete-note-${note.id}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
