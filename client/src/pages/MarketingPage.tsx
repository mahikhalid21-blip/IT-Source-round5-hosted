import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const TEAM_MEMBERS = [
  { id: "tm1", initials: "AJ", name: "Alex", color: "bg-violet-500", ring: "ring-violet-400" },
  { id: "tm2", initials: "SR", name: "Sara", color: "bg-sky-500", ring: "ring-sky-400" },
  { id: "tm3", initials: "MK", name: "Mike", color: "bg-emerald-500", ring: "ring-emerald-400" },
  { id: "tm4", initials: "PL", name: "Priya", color: "bg-amber-500", ring: "ring-amber-400" },
];

const TASKS = [
  { id: "t1", title: "Deploy new firmware update", assigneeIdx: 0 },
  { id: "t2", title: "Review security audit report", assigneeIdx: 1 },
  { id: "t3", title: "Onboard client workspace", assigneeIdx: 2 },
  { id: "t4", title: "Set up VPN for remote team", assigneeIdx: 3 },
];

const STEP_DURATION = 900;
const COMPLETE_DELAY = 400;
const FADE_OUT_DELAY = 600;
const LOOP_RESTART_DELAY = 1000;

interface TaskState {
  visible: boolean;
  assigned: boolean;
  completed: boolean;
}

function CollaborationAnimation() {
  const [taskStates, setTaskStates] = useState<TaskState[]>(
    TASKS.map(() => ({ visible: false, assigned: false, completed: false }))
  );
  const [activeAvatarIdx, setActiveAvatarIdx] = useState<number | null>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const scheduleTimer = (fn: () => void, delay: number) => {
    const id = setTimeout(fn, delay);
    timersRef.current.push(id);
    return id;
  };

  const clearAllTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const runLoop = (isMounted: { current: boolean }) => {
    if (!isMounted.current) return;

    setFadingOut(false);
    setTaskStates(TASKS.map(() => ({ visible: false, assigned: false, completed: false })));
    setActiveAvatarIdx(null);

    TASKS.forEach((task, i) => {
      const enterDelay = i * STEP_DURATION;
      const assignDelay = enterDelay + STEP_DURATION;

      scheduleTimer(() => {
        if (!isMounted.current) return;
        setTaskStates((prev) => {
          const next = [...prev];
          next[i] = { ...next[i], visible: true };
          return next;
        });
      }, enterDelay);

      scheduleTimer(() => {
        if (!isMounted.current) return;
        setTaskStates((prev) => {
          const next = [...prev];
          next[i] = { ...next[i], assigned: true };
          return next;
        });
        setActiveAvatarIdx(task.assigneeIdx);
      }, assignDelay);
    });

    const allAssignedDelay = TASKS.length * STEP_DURATION + STEP_DURATION + COMPLETE_DELAY;

    TASKS.forEach((_, i) => {
      scheduleTimer(() => {
        if (!isMounted.current) return;
        setTaskStates((prev) => {
          const next = [...prev];
          next[i] = { ...next[i], completed: true };
          return next;
        });
      }, allAssignedDelay + i * COMPLETE_DELAY);
    });

    const fadeDelay = allAssignedDelay + TASKS.length * COMPLETE_DELAY + FADE_OUT_DELAY;

    scheduleTimer(() => {
      if (!isMounted.current) return;
      setFadingOut(true);
      setActiveAvatarIdx(null);
    }, fadeDelay);

    scheduleTimer(() => {
      if (!isMounted.current) return;
      clearAllTimers();
      runLoop(isMounted);
    }, fadeDelay + LOOP_RESTART_DELAY);
  };

  useEffect(() => {
    const isMounted = { current: true };
    const startId = setTimeout(() => runLoop(isMounted), 600);
    timersRef.current.push(startId);
    return () => {
      isMounted.current = false;
      clearAllTimers();
    };
  }, []);

  return (
    <div className="relative w-full max-w-2xl mx-auto h-[420px] flex items-center justify-center select-none">
      <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-slate-900/80 to-slate-800/60 border border-slate-700/50 backdrop-blur-sm shadow-2xl" />

      <div className="relative z-10 flex w-full h-full px-8 py-8 gap-8">
        <div className="flex flex-col justify-center gap-4 flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-1">Tasks</p>
          <AnimatePresence>
            {TASKS.map((task, i) => {
              const state = taskStates[i];
              const assignee = TEAM_MEMBERS[task.assigneeIdx];
              if (!state.visible) return null;
              return (
                <motion.div
                  key={`${task.id}-${fadingOut ? "out" : "in"}`}
                  initial={{ opacity: 0, x: -24 }}
                  animate={fadingOut ? { opacity: 0, x: -16 } : { opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.4 }}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-colors ${
                    state.completed
                      ? "bg-emerald-900/30 border-emerald-700/40"
                      : state.assigned
                      ? "bg-slate-700/60 border-slate-500/50"
                      : "bg-slate-800/60 border-slate-600/30"
                  }`}
                  data-testid={`task-card-${task.id}`}
                >
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate transition-colors ${
                        state.completed ? "line-through text-slate-400" : "text-slate-100"
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>
                  {state.assigned && (
                    <motion.div
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      className={`w-6 h-6 rounded-full ${assignee.color} flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0`}
                    >
                      {assignee.initials}
                    </motion.div>
                  )}
                  {state.completed && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 18 }}
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        <div className="flex flex-col justify-center gap-5 w-28 flex-shrink-0">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-1">Team</p>
          {TEAM_MEMBERS.map((member, idx) => {
            const isActive = activeAvatarIdx === idx;
            return (
              <motion.div
                key={member.id}
                animate={isActive ? { scale: 1.12 } : { scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 15 }}
                className="flex items-center gap-2.5"
                data-testid={`avatar-${member.id}`}
              >
                <div
                  className={`w-9 h-9 rounded-full ${member.color} flex items-center justify-center text-white text-sm font-bold flex-shrink-0 transition-all duration-200 ${
                    isActive ? `ring-2 ring-offset-2 ring-offset-slate-800 ${member.ring} shadow-lg` : ""
                  }`}
                >
                  {member.initials}
                </div>
                <span className="text-sm text-slate-300 font-medium leading-tight">{member.name}</span>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function MarketingPage() {
  const [, setLocation] = useLocation();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col items-center justify-center px-4 py-16 overflow-hidden">
      <div className="relative z-10 flex flex-col items-center gap-12 w-full max-w-3xl">
        <div className="text-center space-y-4">
          <motion.h1
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl font-extrabold text-white tracking-tight leading-tight"
            data-testid="hero-headline"
          >
            Your team.{" "}
            <span className="bg-gradient-to-r from-violet-400 to-sky-400 bg-clip-text text-transparent">
              One shared workspace.
            </span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="text-lg text-slate-400 max-w-lg mx-auto"
            data-testid="hero-subheadline"
          >
            Assign tasks, track progress, and keep every engineer in sync — all in one place.
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.3 }}
          className="w-full"
        >
          <CollaborationAnimation />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="flex flex-col sm:flex-row gap-3 items-center"
        >
          <Button
            size="lg"
            className="px-8 py-3 text-base font-semibold bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-900/40 transition-all"
            onClick={() => setLocation("/")}
            data-testid="button-get-started"
          >
            Get Started
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="px-8 py-3 text-base font-semibold border-slate-600 text-slate-300 hover:bg-slate-800 hover:text-white transition-all"
            onClick={() => setLocation("/intro")}
            data-testid="button-watch-intro"
          >
            {t("شاهد العرض التقديمي", "Watch Intro")}
          </Button>
        </motion.div>
      </div>

      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
      </div>
    </div>
  );
}
