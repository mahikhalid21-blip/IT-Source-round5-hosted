import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Ticket,
  Server,
  Users,
  DollarSign,
  Bot,
  Building2,
  LogIn,
} from "lucide-react";
import logo from "@/assets/logo-on-dark.png";

const SLIDE_DURATION = 4000;

const slides = [
  {
    icon: <Server className="w-16 h-16 text-violet-400" />,
    headline: "IT Pulse Management System",
    caption: "A unified platform to manage every aspect of your organization's IT operations",
    gradient: "from-violet-900/60 via-slate-900 to-slate-950",
    accent: "violet",
  },
  {
    icon: <Ticket className="w-16 h-16 text-sky-400" />,
    headline: "Ticket & Request Management",
    caption: "Track and manage support tickets from receipt to resolution with ease",
    gradient: "from-sky-900/60 via-slate-900 to-slate-950",
    accent: "sky",
  },
  {
    icon: <Building2 className="w-16 h-16 text-emerald-400" />,
    headline: "Asset & Inventory Control",
    caption: "Track devices and equipment, manage inventory across all locations and clients",
    gradient: "from-emerald-900/60 via-slate-900 to-slate-950",
    accent: "emerald",
  },
  {
    icon: <DollarSign className="w-16 h-16 text-amber-400" />,
    headline: "Payroll & Engineer Management",
    caption: "Automatically calculate payroll and monitor field engineer performance and attendance",
    gradient: "from-amber-900/60 via-slate-900 to-slate-950",
    accent: "amber",
  },
  {
    icon: <Bot className="w-16 h-16 text-pink-400" />,
    headline: "AI Secretary Assistant",
    caption: "An integrated AI assistant to help you make decisions and summarize data",
    gradient: "from-pink-900/60 via-slate-900 to-slate-950",
    accent: "pink",
  },
  {
    icon: <Users className="w-16 h-16 text-indigo-400" />,
    headline: "Multi-Role & Multi-Tenant Access",
    caption: "Custom roles for admin, engineer, client and employee — everyone sees exactly what they need",
    gradient: "from-indigo-900/60 via-slate-900 to-slate-950",
    accent: "indigo",
  },
  {
    icon: <LogIn className="w-16 h-16 text-violet-400" />,
    headline: "Get Started Now",
    caption: "Log in and start managing your operations professionally",
    gradient: "from-violet-900/60 via-slate-900 to-slate-950",
    accent: "violet",
    isCta: true,
  },
];

const accentColors: Record<string, string> = {
  violet: "bg-violet-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  pink: "bg-pink-500",
  indigo: "bg-indigo-500",
};

interface OnboardingIntroProps {
  onDone?: () => void;
}

export default function OnboardingIntro({ onDone }: OnboardingIntroProps = {}) {
  const [, setLocation] = useLocation();
  const [current, setCurrent] = useState(0);
  const [progress, setProgress] = useState(0);

  const finishIntro = useCallback(() => {
    localStorage.setItem("onboarding_seen", "true");
    if (onDone) {
      onDone();
    } else {
      setLocation("/");
    }
  }, [setLocation, onDone]);

  useEffect(() => {
    setProgress(0);
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min((elapsed / SLIDE_DURATION) * 100, 100);
      setProgress(pct);
    }, 30);

    const timer = setTimeout(() => {
      clearInterval(interval);
      if (current < slides.length - 1) {
        setCurrent((c) => c + 1);
      } else {
        finishIntro();
      }
    }, SLIDE_DURATION);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [current, finishIntro]);

  const slide = slides[current];

  return (
    <div
      className={`min-h-screen bg-gradient-to-br ${slide.gradient} flex flex-col items-center justify-center relative overflow-hidden transition-all duration-700`}
      data-testid="onboarding-intro"
    >
      {/* Skip button */}
      <button
        className="absolute top-5 right-6 z-20 text-sm text-slate-400 hover:text-white transition-colors px-4 py-2 rounded-lg border border-slate-700/60 bg-slate-800/50 backdrop-blur-sm"
        onClick={() => finishIntro()}
        data-testid="button-skip-intro"
      >
        Skip
      </button>

      {/* Logo */}
      <motion.div
        key="logo"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="absolute top-5 left-6 z-20 flex items-center gap-2"
      >
        <img src={logo} alt="IT Pulse" className="w-9 h-9 rounded-lg" />
        <span className="text-sm font-semibold text-slate-300 hidden sm:block">IT Pulse</span>
      </motion.div>

      {/* Slide content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.97 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          className="flex flex-col items-center gap-8 text-center px-6 max-w-xl z-10"
          data-testid={`slide-${current}`}
        >
          {/* Icon */}
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.45, type: "spring", stiffness: 220, damping: 18 }}
            className="w-28 h-28 rounded-3xl bg-slate-800/70 border border-slate-700/60 shadow-2xl flex items-center justify-center backdrop-blur-sm"
          >
            {slide.icon}
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.4 }}
            className="text-3xl sm:text-4xl font-extrabold text-white leading-tight tracking-tight"
            data-testid="slide-headline"
          >
            {slide.headline}
          </motion.h1>

          {/* Caption */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.38, duration: 0.4 }}
            className="text-base sm:text-lg text-slate-400 leading-relaxed"
            data-testid="slide-caption"
          >
            {slide.caption}
          </motion.p>

          {/* CTA button on last slide */}
          {slide.isCta && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5, duration: 0.4 }}
            >
              <Button
                size="lg"
                className="px-10 py-3 text-base font-semibold bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-900/40 transition-all"
                onClick={() => finishIntro()}
                data-testid="button-go-to-login"
              >
                Login
              </Button>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Progress dots + bar */}
      <div className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-3 z-10">
        {/* Dots */}
        <div className="flex gap-2" data-testid="progress-dots">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              data-testid={`dot-${i}`}
              className={`rounded-full transition-all duration-300 ${
                i === current
                  ? `w-6 h-2.5 ${accentColors[slide.accent]}`
                  : "w-2.5 h-2.5 bg-slate-600 hover:bg-slate-500"
              }`}
            />
          ))}
        </div>

        {/* Thin progress bar */}
        <div className="w-48 h-0.5 rounded-full bg-slate-700/60 overflow-hidden">
          <div
            className={`h-full ${accentColors[slide.accent]} transition-none rounded-full`}
            style={{ width: `${progress}%` }}
            data-testid="progress-bar"
          />
        </div>
      </div>

      {/* Ambient blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-500/5 rounded-full blur-3xl" />
      </div>
    </div>
  );
}
