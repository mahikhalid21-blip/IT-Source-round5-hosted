import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

// Session storage table for Replit Auth OIDC sessions.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const replitAuthSessions = pgTable(
  "replit_auth_sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_replit_session_expire").on(table.expire)]
);

// Replit Auth user storage table - stores OIDC identity info.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const replitAuthUsers = pgTable("replit_auth_users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Link table to connect Replit Auth identities with existing app users
export const replitUserLinks = pgTable("replit_user_links", {
  id: varchar("id").primaryKey().$defaultFn(() => `rul_${crypto.randomUUID()}`),
  replitUserId: varchar("replit_user_id").notNull().references(() => replitAuthUsers.id),
  appUserId: varchar("app_user_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export type UpsertReplitUser = typeof replitAuthUsers.$inferInsert;
export type ReplitUser = typeof replitAuthUsers.$inferSelect;
export type ReplitUserLink = typeof replitUserLinks.$inferSelect;
