import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import jsPDF from "jspdf";
import DashboardLayout from "@/components/layout/DashboardLayout";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, ShieldCheck, Building2, Wrench, User, ChevronRight, BookOpen, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/useCurrentUser";

type Step = string;

interface Topic {
  id: string;
  title: string;
  steps: Step[];
}

interface RoleSection {
  id: string;
  role: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  activeColor: string;
  topics: Topic[];
}

function getRoleSections(t: (key: string) => string): RoleSection[] {
  return [
    {
      id: "system-admin",
      role: t("guide.roles.systemAdmin"),
      icon: ShieldCheck,
      color: "text-purple-600",
      activeColor: "bg-purple-50 text-purple-700 border-purple-200",
      topics: [
        {
          id: "tenant-management",
          title: t("guide.topics.tenantManagement"),
          steps: [
            t("guide.steps.admin.tenant1"),
            t("guide.steps.admin.tenant2"),
            t("guide.steps.admin.tenant3"),
            t("guide.steps.admin.tenant4"),
          ],
        },
        {
          id: "user-management",
          title: t("guide.topics.userManagement"),
          steps: [
            t("guide.steps.admin.user1"),
            t("guide.steps.admin.user2"),
            t("guide.steps.admin.user3"),
            t("guide.steps.admin.user4"),
          ],
        },
        {
          id: "inventory-management",
          title: t("guide.topics.inventoryManagement"),
          steps: [
            t("guide.steps.admin.inv1"),
            t("guide.steps.admin.inv2"),
            t("guide.steps.admin.inv3"),
            t("guide.steps.admin.inv4"),
          ],
        },
        {
          id: "ticket-management",
          title: t("guide.topics.ticketManagement"),
          steps: [
            t("guide.steps.admin.ticket1"),
            t("guide.steps.admin.ticket2"),
            t("guide.steps.admin.ticket3"),
            t("guide.steps.admin.ticket4"),
          ],
        },
        {
          id: "reports-payroll",
          title: t("guide.topics.reportsPayroll"),
          steps: [
            t("guide.steps.admin.report1"),
            t("guide.steps.admin.report2"),
            t("guide.steps.admin.report3"),
          ],
        },
      ],
    },
    {
      id: "tenant-manager",
      role: t("guide.roles.tenantManager"),
      icon: Building2,
      color: "text-blue-600",
      activeColor: "bg-blue-50 text-blue-700 border-blue-200",
      topics: [
        {
          id: "ticket-oversight",
          title: t("guide.topics.ticketOversight"),
          steps: [
            t("guide.steps.tenant.ticket1"),
            t("guide.steps.tenant.ticket2"),
            t("guide.steps.tenant.ticket3"),
            t("guide.steps.tenant.ticket4"),
          ],
        },
        {
          id: "device-tracking",
          title: t("guide.topics.deviceTracking"),
          steps: [
            t("guide.steps.tenant.device1"),
            t("guide.steps.tenant.device2"),
            t("guide.steps.tenant.device3"),
          ],
        },
        {
          id: "csat-reports",
          title: t("guide.topics.csatReports"),
          steps: [
            t("guide.steps.tenant.csat1"),
            t("guide.steps.tenant.csat2"),
            t("guide.steps.tenant.csat3"),
          ],
        },
      ],
    },
    {
      id: "it-engineer",
      role: t("guide.roles.itEngineer"),
      icon: Wrench,
      color: "text-green-600",
      activeColor: "bg-green-50 text-green-700 border-green-200",
      topics: [
        {
          id: "managing-tickets",
          title: t("guide.topics.managingTickets"),
          steps: [
            t("guide.steps.engineer.ticket1"),
            t("guide.steps.engineer.ticket2"),
            t("guide.steps.engineer.ticket3"),
            t("guide.steps.engineer.ticket4"),
          ],
        },
        {
          id: "attendance",
          title: t("guide.topics.attendance"),
          steps: [
            t("guide.steps.engineer.attendance1"),
            t("guide.steps.engineer.attendance2"),
            t("guide.steps.engineer.attendance3"),
          ],
        },
        {
          id: "payroll",
          title: t("guide.topics.payroll"),
          steps: [
            t("guide.steps.engineer.payroll1"),
            t("guide.steps.engineer.payroll2"),
          ],
        },
        {
          id: "network-test",
          title: t("guide.topics.networkTest"),
          steps: [
            t("guide.steps.engineer.network1"),
            t("guide.steps.engineer.network2"),
            t("guide.steps.engineer.network3"),
          ],
        },
      ],
    },
    {
      id: "employee",
      role: t("guide.roles.employee"),
      icon: User,
      color: "text-orange-600",
      activeColor: "bg-orange-50 text-orange-700 border-orange-200",
      topics: [
        {
          id: "submit-request",
          title: t("guide.topics.submitRequest"),
          steps: [
            t("guide.steps.employee.submit1"),
            t("guide.steps.employee.submit2"),
            t("guide.steps.employee.submit3"),
            t("guide.steps.employee.submit4"),
          ],
        },
        {
          id: "track-request",
          title: t("guide.topics.trackRequest"),
          steps: [
            t("guide.steps.employee.track1"),
            t("guide.steps.employee.track2"),
            t("guide.steps.employee.track3"),
          ],
        },
        {
          id: "ratings-feedback",
          title: t("guide.topics.ratingsAndFeedback"),
          steps: [
            t("guide.steps.employee.rate1"),
            t("guide.steps.employee.rate2"),
            t("guide.steps.employee.rate3"),
          ],
        },
      ],
    },
  ];
}

const ROLE_COLORS: Record<string, [number, number, number]> = {
  "system-admin": [109, 40, 217],
  "tenant-manager": [37, 99, 235],
  "it-engineer": [22, 163, 74],
  "employee": [234, 88, 12],
};

function downloadPdf(section: RoleSection): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentW = pageW - margin * 2;
  const [r, g, b] = ROLE_COLORS[section.id] ?? [37, 99, 235];

  let y = 0;
  let pageNum = 1;

  const addFooter = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(160, 160, 160);
    doc.text("IT Source — User Guide", margin, pageH - 8);
    doc.text(`Page ${pageNum}`, pageW - margin, pageH - 8, { align: "right" });
    doc.setTextColor(0, 0, 0);
  };

  const checkBreak = (needed: number) => {
    if (y + needed > pageH - 18) {
      addFooter();
      doc.addPage();
      pageNum += 1;
      y = margin;
    }
  };

  // --- Cover page ---
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageW, 80, "F");

  // Decorative accent strip
  const lr = Math.min(r + 40, 255);
  const lg = Math.min(g + 40, 255);
  const lb = Math.min(b + 40, 255);
  doc.setFillColor(lr, lg, lb);
  doc.rect(0, 74, pageW, 6, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text("IT Source", margin, 32);

  doc.setFontSize(13);
  doc.setFont("helvetica", "normal");
  doc.text("Management System", margin, 42);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const roleLines = doc.splitTextToSize(section.role, contentW);
  doc.text(roleLines, margin, 60);

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("User Guide & Step-by-Step Instructions", margin, 94);

  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.4);
  doc.line(margin, 98, pageW - margin, 98);

  // Table of contents
  y = 108;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(60, 60, 60);
  doc.text("Contents", margin, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  section.topics.forEach((topic, i) => {
    doc.setTextColor(r, g, b);
    doc.text(`${i + 1}.`, margin, y);
    doc.setTextColor(50, 50, 50);
    doc.text(topic.title, margin + 7, y);
    y += 6;
  });

  addFooter();

  // --- Content pages ---
  doc.addPage();
  pageNum += 1;
  y = margin;

  section.topics.forEach((topic) => {
    checkBreak(22);

    // Topic header band
    doc.setFillColor(r, g, b);
    doc.roundedRect(margin - 2, y - 4, contentW + 4, 13, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(topic.title, margin + 2, y + 4.5);
    y += 16;

    doc.setTextColor(40, 40, 40);

    topic.steps.forEach((step, si) => {
      const label = `${si + 1}.`;
      const wrapped = doc.splitTextToSize(step, contentW - 12);
      const blockH = wrapped.length * 5.5 + 5;
      checkBreak(blockH);

      // Step number circle background
      doc.setFillColor(r, g, b);
      doc.circle(margin + 3, y + 2, 3.2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text(label, margin + 3, y + 3, { align: "center" });

      doc.setTextColor(50, 50, 50);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(wrapped, margin + 9, y + 2);
      y += blockH;
    });

    y += 6;
  });

  addFooter();

  doc.save(`IT-Source-Guide-${section.id}.pdf`);
}

interface GuideContentProps {
  isEngineer?: boolean;
}

function GuideContent({ isEngineer = false }: GuideContentProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("system-admin");
  const [selectedTopicId, setSelectedTopicId] = useState<string>("tenant-management");

  const sections = useMemo(() => getRoleSections(t), [t]);

  const filteredSections = useMemo(() => {
    if (!search) return sections;
    const q = search.toLowerCase();
    return sections
      .map((s) => ({
        ...s,
        topics: s.topics.filter(
          (tp) =>
            tp.title.toLowerCase().includes(q) ||
            tp.steps.some((st) => st.toLowerCase().includes(q)) ||
            s.role.toLowerCase().includes(q)
        ),
      }))
      .filter((s) => s.topics.length > 0);
  }, [sections, search]);

  const selectedSection = filteredSections.find((s) => s.id === selectedRoleId) ?? filteredSections[0];
  const selectedTopic =
    selectedSection?.topics.find((tp) => tp.id === selectedTopicId) ?? selectedSection?.topics[0];

  const handleRoleSelect = (roleId: string) => {
    setSelectedRoleId(roleId);
    const section = filteredSections.find((s) => s.id === roleId);
    if (section && section.topics.length > 0) {
      setSelectedTopicId(section.topics[0].id);
    }
  };

  const handleTopicSelect = (topicId: string) => {
    setSelectedTopicId(topicId);
  };

  const hasResults = filteredSections.length > 0;

  return (
    <div className={cn("flex flex-col", isEngineer ? "h-[calc(100vh-8rem)]" : "h-[calc(100vh-7rem)]")}>
      {/* Header */}
      <div className="mb-4 flex-shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <BookOpen size={20} className="text-blue-600" />
            <h1 className="text-xl font-bold text-slate-800" data-testid="guide-page-title">
              {t("guide.title")}
            </h1>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            disabled={!selectedSection}
            onClick={() => {
              const fullSection = sections.find(s => s.id === selectedSection?.id);
              if (fullSection) downloadPdf(fullSection);
            }}
            data-testid="button-download-pdf"
          >
            <FileDown size={15} />
            Download PDF
          </Button>
        </div>
        <p className="text-slate-500 text-sm">{t("guide.subtitle")}</p>
      </div>

      {/* Search */}
      <div className="relative mb-4 flex-shrink-0">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder={t("guide.searchPlaceholder")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (e.target.value) {
              const first = filteredSections[0];
              if (first) {
                setSelectedRoleId(first.id);
                if (first.topics[0]) setSelectedTopicId(first.topics[0].id);
              }
            }
          }}
          className="pl-9 h-9 text-sm"
          data-testid="input-guide-search"
        />
      </div>

      {!hasResults ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 text-sm" data-testid="guide-no-results">
          {t("guide.noResults")}
        </div>
      ) : (
        <div className="flex flex-1 gap-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm min-h-0">
          {/* Left sidebar: role + topic nav */}
          <div className="w-56 flex-shrink-0 border-r border-slate-100 flex flex-col overflow-hidden">
            <ScrollArea className="flex-1">
              <div className="py-2">
                {filteredSections.map((section) => {
                  const Icon = section.icon;
                  const isRoleActive = selectedRoleId === section.id || selectedSection?.id === section.id;
                  return (
                    <div key={section.id} data-testid={`guide-role-section-${section.id}`}>
                      {/* Role header */}
                      <button
                        className={cn(
                          "w-full flex items-center gap-2 px-3 py-2 text-left text-sm font-semibold transition-colors",
                          isRoleActive
                            ? section.activeColor + " border-l-2"
                            : "text-slate-600 hover:bg-slate-50 border-l-2 border-transparent"
                        )}
                        onClick={() => handleRoleSelect(section.id)}
                        data-testid={`guide-role-btn-${section.id}`}
                      >
                        <Icon size={15} className={isRoleActive ? "" : section.color} />
                        <span className="flex-1 truncate">{section.role}</span>
                        <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">
                          {section.topics.length}
                        </Badge>
                      </button>

                      {/* Topics under this role (only when role selected) */}
                      {isRoleActive && (
                        <div className="ml-4 border-l border-slate-100 mt-0.5 mb-1">
                          {section.topics.map((topic) => {
                            const isTopicActive = selectedTopicId === topic.id || selectedTopic?.id === topic.id;
                            return (
                              <button
                                key={topic.id}
                                className={cn(
                                  "w-full flex items-center gap-1.5 px-3 py-1.5 text-left text-xs transition-colors rounded-r",
                                  isTopicActive
                                    ? "text-blue-600 font-medium bg-blue-50"
                                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                                )}
                                onClick={() => handleTopicSelect(topic.id)}
                                data-testid={`guide-topic-btn-${topic.id}`}
                              >
                                <ChevronRight size={11} className={isTopicActive ? "text-blue-500" : "text-slate-300"} />
                                <span className="flex-1 text-left leading-snug">{topic.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>

          {/* Right main content */}
          <div className="flex-1 overflow-hidden flex flex-col">
            {selectedTopic ? (
              <ScrollArea className="flex-1">
                <div className="p-6">
                  <div className="mb-5">
                    <div className="flex items-center gap-2 mb-1">
                      {selectedSection && (
                        <>
                          {(() => {
                            const Icon = selectedSection.icon;
                            return <Icon size={16} className={selectedSection.color} />;
                          })()}
                          <span className={cn("text-xs font-medium", selectedSection.color)}>
                            {selectedSection.role}
                          </span>
                        </>
                      )}
                    </div>
                    <h2
                      className="text-lg font-bold text-slate-800"
                      data-testid="guide-topic-title"
                    >
                      {selectedTopic.title}
                    </h2>
                  </div>

                  <ol className="space-y-4" data-testid="guide-steps-list">
                    {selectedTopic.steps.map((step, i) => (
                      <li
                        key={i}
                        className="flex gap-4"
                        data-testid={`guide-step-${i}`}
                      >
                        <span className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                          {i + 1}
                        </span>
                        <div className="flex-1 pt-0.5">
                          <p className="text-sm text-slate-700 leading-relaxed">{step}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </ScrollArea>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                {t("guide.selectTopic")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function UserGuidePage() {
  const currentUser = useCurrentUser();
  const isEngineer = !!currentUser?.isEngineer || currentUser?.role === "engineer";

  if (isEngineer) {
    return (
      <EngineerLayout>
        <GuideContent isEngineer />
      </EngineerLayout>
    );
  }

  const isAdmin = !!currentUser?.isSystemAdmin || currentUser?.role === "maintenance_manager";

  return (
    <DashboardLayout isAdmin={isAdmin}>
      <GuideContent />
    </DashboardLayout>
  );
}
