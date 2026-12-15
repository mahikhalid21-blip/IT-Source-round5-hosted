import { requireConfiguredSecrets, rejectKnownSeedPasswords } from './demoSafety';
import express, { type Request, Response, NextFunction } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { pool } from "./db";
import { verifyReviewIsolation } from "./verifyIsolation";
import { startSlaBreachScheduler } from "./services/slaSweep";

requireConfiguredSecrets();
export const app = express();

// Security headers middleware
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

declare module "express-session" {
  interface SessionData {
    userId: string;
    isEngineer: boolean;
    isSystemAdmin: boolean;
    role: string;
    tenantId: string | null;
    rememberMe?: boolean;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

// Trust proxy for production (Replit's infrastructure)
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Session configuration
const PgSession = connectPgSimple(session);
app.use(
  session({
    store: new PgSession({
      pool: pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      // LOCAL_DEMO is loopback-only; hosted production keeps HTTPS cookies.
      secure: process.env.NODE_ENV === "production" && process.env.LOCAL_DEMO !== "1",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      sameSite: "lax",
    },
  })
);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (process.env.LOCAL_DEMO === "1" && capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

export const ready = (async () => {
  // Read-only readiness checks may race a sleeping database during cold starts.
  // Retry only connection failures, never a missing/unsafe isolation policy.
  for (let attempt=0; ; attempt++) {
    try { await verifyReviewIsolation(); await rejectKnownSeedPasswords(); break; }
    catch (error: any) {
      if(attempt>=2 || !/connection|timeout|ECONN|57P03|53300/i.test(String(error?.code || "")+" "+String(error?.message || ""))) throw error;
      await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
    }
  }
  await registerRoutes(httpServer, app);

  // Mark overdue tickets as breached and notify the responsible people.
  // Long-running hosts get a timer; serverless hosts trigger the same check
  // through POST /api/admin/sla-sweep. Set SLA_SWEEP_INTERVAL_MINUTES=0 to off.
  startSlaBreachScheduler();

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = status >= 500 ? "Internal Server Error" : "Request rejected";

    res.status(status).json({ message });
    console.error("Request failed:", status);
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    if (process.env.VERCEL !== "1") serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  if (process.env.VERCEL === "1") return;
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: process.env.LOCAL_DEMO === "1" ? "127.0.0.1" : "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();

// Handle an early cold-start rejection even before the first request awaits it.
void ready.catch(() => console.error("Application initialization failed"));
