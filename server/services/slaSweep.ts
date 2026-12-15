import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { notifications, tenants, ticketEvents, tickets, users } from "@shared/schema";
import { rawDb } from "../db";
import { sendPushNotification } from "./pushService";

/**
 * Automatic SLA breach detection.
 *
 * Ticket deadlines were already computed and stored (sla_response_due_at,
 * sla_resolve_due_at) and the first staff reply was already stamped
 * (first_response_at), but nothing ever wrote tickets.sla_status = 'breached'.
 * Every screen, report and dashboard counter that reads that field therefore
 * never had a breach to show. This module is the writer.
 *
 * How a ticket is claimed:
 *   one UPDATE ... RETURNING per company, guarded by
 *   "sla_breach_time IS NULL AND sla_status IS DISTINCT FROM 'breached'".
 *   PostgreSQL row locks make that claim atomic, so two sweeps running at the
 *   same time, or the same sweep running again, cannot mark one ticket twice
 *   or write a second event.
 *
 * What commits together:
 *   One transaction per company. The status change, the SLA_BREACH ticket
 *   event and the notifications are committed together or not at all, so a
 *   failure cannot leave a ticket marked with no timeline entry, and a retry
 *   cannot produce a duplicate event.
 *
 * Why the deadline test and the reason are decided in SQL:
 *   The comparison, the "which deadline was missed" reason and the deadline
 *   value all come back from the same statement that claims the ticket. Nothing
 *   is re-decided in JavaScript from re-read timestamps, so the sweep cannot
 *   claim a ticket and then disagree with itself about why.
 *
 * Why the owner connection:
 *   The sweep is a system process like the seed script, not a request. It has
 *   no session identity, and it has to visit every company, which the
 *   request-scoped RLS role cannot do by design. Isolation therefore comes
 *   from what the sweep controls itself: the company id is read from the
 *   company's own row, every statement is filtered by it, and the people who
 *   get notified are read from that same company. No company id ever arrives
 *   from a request.
 */

// A ticket in one of these states still owes the client an answer.
export const OPEN_TICKET_STATUSES = ["open", "in_progress", "waiting"] as const;

// Who is told when a company's ticket breaches.
const NOTIFIED_ROLES = ["admin", "manager"] as const;

export type SlaBreachReason = "response_time" | "resolution_time";

export interface SlaBreachDetail {
  ticketId: string;
  tenantId: string;
  reason: SlaBreachReason;
  dueAt: string;
}

export interface SlaBreachSweepResult {
  startedAt: string;
  finishedAt: string;
  tenantsScanned: number;
  ticketsBreached: number;
  eventsWritten: number;
  notificationsCreated: number;
  tenantsFailed: number;
  breaches: SlaBreachDetail[];
}

export interface SlaSweepOptions {
  /** Treat this instant as "now". Used by the tests; the scheduler omits it. */
  now?: Date;
  /** Limit the sweep to these companies. Used by the tests and the admin trigger. */
  tenantIds?: string[];
}

interface PendingPush {
  userId: string;
  title: string;
  body: string;
  url: string;
}

// Timestamps in this schema are timestamp-without-time-zone columns read as
// UTC instants (see server/db.ts). Render them the same way, in SQL, so the
// sweep never mixes the database clock with the Node process clock.
function isoText(column: any) {
  return sql<string | null>`to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
}

export async function runSlaBreachSweep(options: SlaSweepOptions = {}): Promise<SlaBreachSweepResult> {
  const now = options.now ?? new Date();
  const startedAt = new Date();

  const tenantIds = options.tenantIds
    ? options.tenantIds.filter((id, index) => options.tenantIds!.indexOf(id) === index)
    : (await rawDb.select({ id: tenants.id }).from(tenants).where(eq(tenants.status, "active")).orderBy(tenants.id))
        .map((row) => row.id);

  const result: SlaBreachSweepResult = {
    startedAt: startedAt.toISOString(),
    finishedAt: startedAt.toISOString(),
    tenantsScanned: tenantIds.length,
    ticketsBreached: 0,
    eventsWritten: 0,
    notificationsCreated: 0,
    tenantsFailed: 0,
    breaches: [],
  };

  // A missed first response is the earlier deadline, so it wins the reason.
  const missedResponse = sql`(${tickets.firstResponseAt} is null and ${tickets.slaResponseDueAt} is not null and ${tickets.slaResponseDueAt} <= ${now})`;
  const missedResolution = sql`(${tickets.slaResolveDueAt} is not null and ${tickets.slaResolveDueAt} <= ${now})`;

  for (const tenantId of tenantIds) {
    let pushes: PendingPush[] = [];
    try {
      const outcome = await rawDb.transaction(async (tx) => {
        // Claim every overdue ticket of this company in one atomic statement.
        const claimed = await tx
          .update(tickets)
          .set({ slaStatus: "breached", slaBreachTime: now, updatedAt: now })
          .where(
            and(
              eq(tickets.tenantId, tenantId),
              inArray(tickets.status, [...OPEN_TICKET_STATUSES]),
              isNull(tickets.slaBreachTime),
              sql`${tickets.slaStatus} is distinct from 'breached'`,
              or(missedResolution, missedResponse),
            ),
          )
          .returning({
            id: tickets.id,
            title: tickets.title,
            priority: tickets.priority,
            status: tickets.status,
            assignedToEngineerId: tickets.assignedToEngineerId,
            reason: sql<SlaBreachReason>`case when ${missedResponse} then 'response_time' else 'resolution_time' end`,
            dueAt: sql<string>`to_char(case when ${missedResponse} then ${tickets.slaResponseDueAt} else ${tickets.slaResolveDueAt} end, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
            slaResponseDueAt: isoText(tickets.slaResponseDueAt),
            slaResolveDueAt: isoText(tickets.slaResolveDueAt),
            firstResponseAt: isoText(tickets.firstResponseAt),
          });

        if (claimed.length === 0) {
          return { breaches: [] as SlaBreachDetail[], events: 0, notificationsCreated: 0, pushes: [] as PendingPush[] };
        }

        // Recipients of this company only: its own admins and managers, plus
        // the engineer the ticket is assigned to.
        const companyStaff = await tx
          .select({ id: users.id })
          .from(users)
          .where(
            and(eq(users.tenantId, tenantId), inArray(users.role, [...NOTIFIED_ROLES]), eq(users.status, "active")),
          );

        const engineerIds: string[] = [];
        for (const ticket of claimed) {
          const engineerId = ticket.assignedToEngineerId;
          if (engineerId && engineerIds.indexOf(engineerId) === -1) engineerIds.push(engineerId);
        }
        const assignedEngineers = engineerIds.length
          ? await tx
              .select({ id: users.id })
              .from(users)
              .where(and(inArray(users.id, engineerIds), eq(users.status, "active")))
          : [];
        const activeEngineerIds = assignedEngineers.map((user) => user.id);

        const breaches: SlaBreachDetail[] = [];
        const queued: PendingPush[] = [];
        let events = 0;
        let notificationsCreated = 0;

        for (const ticket of claimed) {
          const reason = ticket.reason;

          await tx.insert(ticketEvents).values({
            tenantId,
            ticketId: ticket.id,
            type: "SLA_BREACH",
            createdByUserId: null,
            meta: {
              reason,
              dueAt: ticket.dueAt,
              breachedAt: now.toISOString(),
              slaResponseDueAt: ticket.slaResponseDueAt,
              slaResolveDueAt: ticket.slaResolveDueAt,
              firstResponseAt: ticket.firstResponseAt,
              priority: ticket.priority,
              status: ticket.status,
              detectedBy: "sla_breach_sweep",
            },
          });
          events++;

          // One notification per person: company admins and managers see the
          // company ticket page, the assigned engineer sees the engineer page.
          const recipients: { userId: string; link: string }[] = [];
          for (const staff of companyStaff) {
            recipients.push({ userId: staff.id, link: `/tenant/tickets/${ticket.id}` });
          }
          const engineerId = ticket.assignedToEngineerId;
          if (engineerId && activeEngineerIds.indexOf(engineerId) !== -1 && !recipients.some((r) => r.userId === engineerId)) {
            recipients.push({ userId: engineerId, link: `/engineer/tickets/${ticket.id}` });
          }

          const deadline = reason === "response_time" ? "first-response" : "resolution";
          const title = `SLA breached: ${ticket.title}`.slice(0, 160);
          const message =
            `"${ticket.title}" passed its ${deadline} deadline (${ticket.dueAt}). ` +
            `Priority: ${ticket.priority}. Status: ${ticket.status}.`;

          for (const recipient of recipients) {
            await tx.insert(notifications).values({
              userId: recipient.userId,
              title,
              message,
              type: "error",
              link: recipient.link,
            });
            notificationsCreated++;
            queued.push({ userId: recipient.userId, title, body: message, url: recipient.link });
          }

          breaches.push({ ticketId: ticket.id, tenantId, reason, dueAt: ticket.dueAt });
        }

        return { breaches, events, notificationsCreated, pushes: queued };
      });

      result.ticketsBreached += outcome.breaches.length;
      result.eventsWritten += outcome.events;
      result.notificationsCreated += outcome.notificationsCreated;
      result.breaches.push(...outcome.breaches);
      pushes = outcome.pushes;
    } catch (error) {
      // One company's failure must not stop the others, and must not be
      // reported as a clean sweep.
      result.tenantsFailed++;
      console.error(`SLA breach sweep failed for company ${tenantId}:`, error);
    }

    // Push is external I/O: send it only after the row is committed, and never
    // let a push failure undo or block the sweep.
    for (const push of pushes) {
      try {
        await sendPushNotification(push.userId, {
          title: push.title,
          body: push.body,
          tag: "sla-breach",
          data: { url: push.url },
        });
      } catch (error) {
        console.error("SLA breach push notification failed:", error);
      }
    }
  }

  result.finishedAt = new Date().toISOString();
  return result;
}

const DEFAULT_INTERVAL_MINUTES = 5;

let sweepTimer: ReturnType<typeof setInterval> | null = null;
let sweepRunning = false;

export function slaSweepIntervalMinutes(): number {
  const raw = process.env.SLA_SWEEP_INTERVAL_MINUTES;
  if (raw === undefined || raw.trim() === "") return DEFAULT_INTERVAL_MINUTES;
  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes < 0) return DEFAULT_INTERVAL_MINUTES;
  return minutes;
}

async function runScheduledSweep(): Promise<void> {
  if (sweepRunning) return; // a slow sweep never stacks up behind itself
  sweepRunning = true;
  try {
    const sweep = await runSlaBreachSweep();
    if (sweep.ticketsBreached > 0) {
      console.log(
        `[sla-sweep] Marked ${sweep.ticketsBreached} ticket(s) breached in ${sweep.tenantsScanned} company(ies)`,
      );
    }
  } catch (error) {
    console.error("[sla-sweep] Scheduled sweep failed:", error);
  } finally {
    sweepRunning = false;
  }
}

/**
 * Start the periodic breach check. Safe to call once at startup.
 * Set SLA_SWEEP_INTERVAL_MINUTES=0 to disable it.
 */
export function startSlaBreachScheduler(): ReturnType<typeof setInterval> | null {
  if (sweepTimer) return sweepTimer;
  const minutes = slaSweepIntervalMinutes();
  if (minutes === 0) {
    console.log("[sla-sweep] Disabled by SLA_SWEEP_INTERVAL_MINUTES=0");
    return null;
  }
  if (process.env.VERCEL === "1") {
    // Serverless functions do not keep a timer alive. Trigger the check from a
    // scheduler instead: POST /api/admin/sla-sweep as an IT administrator.
    console.log("[sla-sweep] Serverless host: run the check via POST /api/admin/sla-sweep");
    return null;
  }
  sweepTimer = setInterval(() => void runScheduledSweep(), minutes * 60_000);
  sweepTimer.unref();
  console.log(`[sla-sweep] Checking for SLA breaches every ${minutes} minute(s)`);
  return sweepTimer;
}

export function stopSlaBreachScheduler(): void {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
}
