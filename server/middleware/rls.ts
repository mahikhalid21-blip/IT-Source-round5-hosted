import type { Request, Response, NextFunction } from "express";
import { sql } from "drizzle-orm";
import { rawDb } from "../db";
import { requestDatabase } from "../databaseContext";

// Every authenticated API request uses ONE checked-out connection and ONE
// transaction. SET LOCAL is lost at commit/rollback, including on pooled reuse.
// The login/setup paths before authentication retain the existing owner path.
// This is a defense against missing tenant filters, not a compromised server.
export async function rlsMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    const publicPath = req.path === "/auth/login" || req.path === "/auth/logout" ||
      req.path === "/setup/check" || req.path === "/setup/init-admin" ||
      req.path === "/public/tenants" || /^\/public\/tenants\/[^/]+\/user-count$/.test(req.path) ||
      req.path === "/public/register" || req.path === "/push/vapid-public-key";
    if (publicPath) return next();
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const originalEnd = res.end.bind(res);
  let endArgs: any[] | undefined;
  let routeRejected = false;
  try {
    // Re-read authority each time: deactivated users and role/assignment changes
    // must not retain an old session's privileges.
    const current = await rawDb.execute(sql`select id, role, tenant_id, is_system_admin, is_engineer, status from users where id = ${req.session.userId}`);
    const user = current.rows[0] as any;
    if (!user || user.status !== "active") {
      req.session.destroy(() => {});
      res.status(401).json({ error: "Account is not active" });
      return;
    }
    Object.assign(req.session, { role: user.role, tenantId: user.tenant_id,
      isSystemAdmin: user.is_system_admin, isEngineer: user.is_engineer || user.role === "engineer" });
    await rawDb.transaction(async (tx) => {
      await tx.execute(sql`set local role itsource_app`);
      const s = req.session;
      const staff = !!s.isSystemAdmin || (!s.tenantId && (s.role === "admin" || s.role === "maintenance_manager"));
      await tx.execute(sql`select set_config('app.user_id', ${s.userId}, true),
        set_config('app.tenant_id', ${s.tenantId || ""}, true),
        set_config('app.is_staff', ${staff ? "true" : "false"}, true),
        set_config('app.is_engineer', ${s.isEngineer || s.role === "engineer" ? "true" : "false"}, true)`);
      await new Promise<void>((resolve, reject) => {
        const aborted = () => reject(new Error("Request closed before completion"));
        res.once("close", aborted);
        res.end = ((...args: any[]) => {
          endArgs = args;
          res.removeListener("close", aborted);
          if (res.statusCode >= 400) { routeRejected = true; reject(new Error("Request rejected")); }
          else resolve();
          return res;
        }) as any;
        requestDatabase.run(tx, next);
      });
      // A caught SQL failure still aborts PostgreSQL transactions. Never return
      // a success response for a transaction that cannot commit.
      await tx.execute(sql`select 1`);
    });
  } catch (error) {
    // An expected 4xx/5xx rolls back but preserves the route's response.
    if (!routeRejected && !res.destroyed) {
      console.error("Database request context failed:", error);
      if (res.headersSent) { res.destroy(); return; }
      res.removeHeader("Content-Length");
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      endArgs = [JSON.stringify({ error: "Database isolation unavailable" })];
    }
  } finally {
    res.end = originalEnd as any;
    if (endArgs && !res.destroyed) originalEnd(...endArgs as [any]);
  }
}
