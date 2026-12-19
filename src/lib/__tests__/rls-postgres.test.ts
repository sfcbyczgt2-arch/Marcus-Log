// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const WEEKLY_PLAN_A = "aaaa1111-1111-4111-8111-111111111111";

const ALL_PUBLIC_TABLES = [
  "user_settings",
  "exercise_catalog",
  "daily_context",
  "encrypted_integrations",
  "daily_metrics",
  "synced_workouts",
  "weekly_plans",
  "planned_sessions",
  "coach_sessions",
  "paper_scans",
  "recipes",
  "nutrition_plans",
  "canteen_menus",
  "meal_logs",
  "shopping_lists",
  "ai_usage_logs",
  "security_audit_logs",
] as const;

type TableName = (typeof ALL_PUBLIC_TABLES)[number];

const INSERT_AS_USER_A_SQL: Record<TableName, string> = {
  user_settings: `insert into public.user_settings (user_id) values ('${USER_A}')`,
  exercise_catalog: `insert into public.exercise_catalog (user_id, name, category, default_reps_or_duration) values ('${USER_A}', 'Evil Pullup', 'strength_a', '10')`,
  daily_context: `insert into public.daily_context (user_id, date, day_mode) values ('${USER_A}', '2026-12-20', 'office')`,
  encrypted_integrations: `insert into public.encrypted_integrations (user_id, provider, encrypted_payload) values ('${USER_A}', 'icloud_ics', 'v1:fake')`,
  daily_metrics: `insert into public.daily_metrics (user_id, date, weight_kg) values ('${USER_A}', '2026-12-20', 80.1)`,
  synced_workouts: `insert into public.synced_workouts (user_id, external_id, started_at, sport_type) values ('${USER_A}', 'evil-ext-1', '2026-12-20T10:00:00Z', 'ride')`,
  weekly_plans: `insert into public.weekly_plans (user_id, sprint_number, week_id, title) values ('${USER_A}', 99, '2026-W52', 'Evil Plan')`,
  planned_sessions: `insert into public.planned_sessions (weekly_plan_id, user_id, date, day_label, modality, unit_label) values ('${WEEKLY_PLAN_A}', '${USER_A}', '2026-12-20', 'So', 'strength', 'GK Kraft B')`,
  coach_sessions: `insert into public.coach_sessions (user_id) values ('${USER_A}')`,
  paper_scans: `insert into public.paper_scans (user_id, week_id, storage_path) values ('${USER_A}', '2026-W51', '${USER_A}/evil.jpg')`,
  recipes: `insert into public.recipes (user_id, slug, title, cuisine, meal_slot, prep_minutes, est_kcal, est_protein_g) values ('${USER_A}', 'evil-recipe', 'Evil', 'Test', 'lunch', 10, 500, 40)`,
  nutrition_plans: `insert into public.nutrition_plans (user_id, week_id) values ('${USER_A}', '2026-W52')`,
  canteen_menus: `insert into public.canteen_menus (user_id, week_id, source_type) values ('${USER_A}', '2026-W52', 'text')`,
  meal_logs: `insert into public.meal_logs (user_id, date, slot, title, source) values ('${USER_A}', '2026-12-20', 'lunch', 'Evil', 'custom')`,
  shopping_lists: `insert into public.shopping_lists (user_id, title) values ('${USER_A}', 'Evil List')`,
  ai_usage_logs: `insert into public.ai_usage_logs (user_id, model) values ('${USER_A}', 'gemini-2.5-flash')`,
  security_audit_logs: `insert into public.security_audit_logs (user_id, event_type, source) values ('${USER_A}', 'auth_allowlist_failed', 'spoof')`,
};

const APPEND_ONLY_TABLES = new Set<TableName>([
  "ai_usage_logs",
  "security_audit_logs",
]);

function isRlsOrPrivilegeError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  return (
    code === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("row-level security")
  );
}

describe("PostgreSQL RLS, Storage & Append-Only Enforcement (PGlite)", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();

    // Supabase-compatible preamble (auth + storage schemas, non-bypassing roles)
    await db.exec(`
      create schema if not exists auth;
      create schema if not exists storage;

      create role anon nologin nobypassrls;
      create role authenticated nologin nobypassrls;
      create role service_role nologin bypassrls;

      grant usage on schema public, storage, auth to anon, authenticated, service_role;

      create table auth.users (
        id uuid primary key,
        email text unique
      );

      create or replace function auth.uid()
      returns uuid
      language sql
      stable
      as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;

      grant execute on function auth.uid() to anon, authenticated;

      create table storage.buckets (
        id text primary key,
        name text not null,
        public boolean not null default false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );

      create table storage.objects (
        id uuid primary key default gen_random_uuid(),
        bucket_id text not null references storage.buckets(id),
        name text not null
      );

      alter table storage.objects enable row level security;
      revoke all on table storage.objects from anon, authenticated;
      grant select, insert, update, delete on table storage.objects to authenticated;

      create or replace function storage.foldername(name text)
      returns text[]
      language sql
      immutable
      as $$
        select string_to_array(trim(leading '/' from name), '/');
      $$;

      grant execute on function storage.foldername(text) to anon, authenticated;
    `);

    // Execute every migration in exact lexicographical order
    const migrationsDir = resolve(process.cwd(), "supabase/migrations");
    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const sql = readFileSync(resolve(migrationsDir, file), "utf8");
      await db.exec(sql);
    }

    // Seed two auth users
    await db.exec(`
      insert into auth.users (id, email) values
        ('${USER_A}', 'marcuspleissner@googlemail.com'),
        ('${USER_B}', 'other-user@example.com');
    `);

    // Seed 1 valid row owned by USER_A in all 17 public tables + 2 storage objects
    await db.exec(`
      insert into public.user_settings (user_id) values ('${USER_A}');
      insert into public.exercise_catalog (user_id, name, category, default_reps_or_duration)
        values ('${USER_A}', 'Klimmzüge', 'strength_a', '4x10');
      insert into public.daily_context (user_id, date, day_mode)
        values ('${USER_A}', '2026-12-18', 'home_office');
      insert into public.encrypted_integrations (user_id, provider, encrypted_payload)
        values ('${USER_A}', 'intervals_icu', 'v1:iv:tag:cipher');
      insert into public.daily_metrics (user_id, date, weight_kg, body_fat_pct, muscle_mass_kg)
        values ('${USER_A}', '2026-12-18', 80.5, 17.6, 66.5);
      insert into public.synced_workouts (user_id, external_id, started_at, sport_type)
        values ('${USER_A}', 'ext-1', '2026-12-18T17:00:00Z', 'ride');
      insert into public.weekly_plans (id, user_id, sprint_number, week_id, title)
        values ('${WEEKLY_PLAN_A}', '${USER_A}', 12, '2026-W51', 'Sprint 12');
      insert into public.planned_sessions (weekly_plan_id, user_id, date, day_label, modality, unit_label)
        values ('${WEEKLY_PLAN_A}', '${USER_A}', '2026-12-18', 'Fr', 'endurance', 'Rad Z2');
      insert into public.coach_sessions (user_id, weekly_plan_id)
        values ('${USER_A}', '${WEEKLY_PLAN_A}');
      insert into public.paper_scans (user_id, week_id, weekly_plan_id, storage_path)
        values ('${USER_A}', '2026-W51', '${WEEKLY_PLAN_A}', '${USER_A}/scan.jpg');
      insert into public.recipes (user_id, slug, title, cuisine, meal_slot, prep_minutes, est_kcal, est_protein_g)
        values ('${USER_A}', 'skyr-bowl', 'Skyr-Bowl', 'Deutsch', 'breakfast', 5, 550, 30);
      insert into public.nutrition_plans (user_id, week_id, weekly_plan_id)
        values ('${USER_A}', '2026-W51', '${WEEKLY_PLAN_A}');
      insert into public.canteen_menus (user_id, week_id, source_type, storage_path)
        values ('${USER_A}', '2026-W51', 'weekly_pdf', '${USER_A}/menu.pdf');
      insert into public.meal_logs (user_id, date, slot, title, source, est_kcal, est_protein_g)
        values ('${USER_A}', '2026-12-18', 'breakfast', 'Skyr-Bowl', 'quick_preset', 550, 30);
      insert into public.shopping_lists (user_id, title)
        values ('${USER_A}', 'Edeka Woche 51');
      insert into public.ai_usage_logs (user_id, model, prompt_tokens, output_tokens, estimated_cost_eur)
        values ('${USER_A}', 'gemini-2.5-flash', 100, 50, 0.0005);
      insert into public.security_audit_logs (user_id, event_type, severity, source, metadata_json)
        values ('${USER_A}', 'integration_or_secret_changed', 'info', 'test', '{}'::jsonb);

      insert into storage.objects (bucket_id, name) values
        ('paper-scans', '${USER_A}/scan.jpg'),
        ('canteen-uploads', '${USER_A}/menu.pdf');
    `);
  });

  afterAll(async () => {
    await db.close();
  });

  it("enables RLS on all 17 public tables and storage.objects", async () => {
    const tablesRes = await db.query<{ table_name: string }>(`
      select table_name
      from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
      order by table_name;
    `);
    const actualTables = tablesRes.rows.map((r) => r.table_name).sort();
    expect(actualTables).toEqual([...ALL_PUBLIC_TABLES].sort());

    const rlsRes = await db.query<{ schemaname: string; tablename: string; rowsecurity: boolean }>(`
      select schemaname, tablename, rowsecurity
      from pg_tables
      where (schemaname = 'public' and tablename = any($1))
         or (schemaname = 'storage' and tablename = 'objects');
    `, [[...ALL_PUBLIC_TABLES]]);

    expect(rlsRes.rows.length).toBe(ALL_PUBLIC_TABLES.length + 1);
    for (const row of rlsRes.rows) {
      expect(row.rowsecurity, `RLS must be enabled on ${row.schemaname}.${row.tablename}`).toBe(true);
    }
  });

  it("enforces private buckets with strict 5 MB photo and 10 MB PDF limits", async () => {
    const res = await db.query<{
      id: string;
      public: boolean;
      file_size_limit: string | number;
      allowed_mime_types: string[];
    }>(`
      select id, public, file_size_limit, allowed_mime_types
      from storage.buckets
      order by id;
    `);

    const byId = new Map(res.rows.map((r) => [r.id, r]));
    const paper = byId.get("paper-scans");
    const canteen = byId.get("canteen-uploads");

    expect(paper).toBeDefined();
    expect(paper?.public).toBe(false);
    expect(Number(paper?.file_size_limit)).toBe(5242880);
    expect(paper?.allowed_mime_types).toEqual(["image/jpeg", "image/png"]);

    expect(canteen).toBeDefined();
    expect(canteen?.public).toBe(false);
    expect(Number(canteen?.file_size_limit)).toBe(10485760);
    expect(canteen?.allowed_mime_types).toEqual([
      "application/pdf",
      "image/jpeg",
      "image/png",
    ]);
  });

  it("blocks unauthenticated anon role from SELECT, INSERT, and DELETE across all 17 tables and storage.objects", async () => {
    await db.exec(`begin; set local role anon; set local request.jwt.claim.sub = '';`);
    try {
      for (const table of ALL_PUBLIC_TABLES) {
        // SELECT (savepoint so expected 42501 does not abort transaction)
        await db.exec("savepoint sp_sel;");
        try {
          const res = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.${table}`);
          expect(Number(res.rows[0]?.cnt ?? 0), `anon SELECT on ${table}`).toBe(0);
        } catch (err) {
          expect(isRlsOrPrivilegeError(err), `anon SELECT error on ${table}: ${err}`).toBe(true);
        }
        await db.exec("rollback to savepoint sp_sel; release savepoint sp_sel;");

        // INSERT (savepoint so transaction stays usable)
        await db.exec("savepoint sp_ins;");
        let insertBlocked = false;
        try {
          await db.exec(INSERT_AS_USER_A_SQL[table]);
        } catch (err) {
          insertBlocked = isRlsOrPrivilegeError(err);
        }
        await db.exec("rollback to savepoint sp_ins; release savepoint sp_ins;");
        expect(insertBlocked, `anon INSERT must be blocked on ${table}`).toBe(true);

        // DELETE
        await db.exec("savepoint sp_del;");
        try {
          const del = await db.query(`delete from public.${table} returning 1`);
          expect(del.rows.length, `anon DELETE on ${table}`).toBe(0);
        } catch (err) {
          expect(isRlsOrPrivilegeError(err), `anon DELETE error on ${table}: ${err}`).toBe(true);
        }
        await db.exec("rollback to savepoint sp_del; release savepoint sp_del;");
      }

      // storage.objects
      await db.exec("savepoint sp_obj_sel;");
      try {
        const res = await db.query<{ cnt: string }>(`select count(*)::text as cnt from storage.objects`);
        expect(Number(res.rows[0]?.cnt ?? 0)).toBe(0);
      } catch (err) {
        expect(isRlsOrPrivilegeError(err)).toBe(true);
      }
      await db.exec("rollback to savepoint sp_obj_sel; release savepoint sp_obj_sel;");

      await db.exec("savepoint sp_obj;");
      let objInsertBlocked = false;
      try {
        await db.exec(`insert into storage.objects (bucket_id, name) values ('paper-scans', '${USER_A}/evil.jpg')`);
      } catch (err) {
        objInsertBlocked = isRlsOrPrivilegeError(err);
      }
      await db.exec("rollback to savepoint sp_obj; release savepoint sp_obj;");
      expect(objInsertBlocked).toBe(true);
    } finally {
      await db.exec("rollback;");
    }
  });

  it("blocks second authenticated user USER_B from reading, inserting, or deleting USER_A rows across all 17 tables and storage.objects", async () => {
    await db.exec(
      `begin; set local role authenticated; set local request.jwt.claim.sub = '${USER_B}';`
    );
    try {
      for (const table of ALL_PUBLIC_TABLES) {
        // SELECT -> strictly 0 rows
        const sel = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.${table}`);
        expect(Number(sel.rows[0]?.cnt ?? 0), `USER_B SELECT on ${table}`).toBe(0);

        // DELETE -> strictly 0 rows affected or permission denied (append-only tables)
        await db.exec("savepoint sp_del;");
        try {
          const del = await db.query(`delete from public.${table} returning 1`);
          expect(del.rows.length, `USER_B DELETE on ${table}`).toBe(0);
        } catch (err) {
          expect(isRlsOrPrivilegeError(err), `USER_B DELETE error on ${table}: ${err}`).toBe(true);
        }
        await db.exec("rollback to savepoint sp_del; release savepoint sp_del;");

        // Cross-tenant INSERT with USER_A's user_id -> blocked
        await db.exec("savepoint sp_ins;");
        let insertBlocked = false;
        try {
          await db.exec(INSERT_AS_USER_A_SQL[table]);
        } catch (err) {
          insertBlocked = isRlsOrPrivilegeError(err);
        }
        await db.exec("rollback to savepoint sp_ins; release savepoint sp_ins;");
        expect(insertBlocked, `USER_B cross-tenant INSERT must fail on ${table}`).toBe(true);
      }

      // storage.objects isolation
      const objSel = await db.query<{ cnt: string }>(`select count(*)::text as cnt from storage.objects`);
      expect(Number(objSel.rows[0]?.cnt ?? 0)).toBe(0);

      const objDel = await db.query(`delete from storage.objects returning 1`);
      expect(objDel.rows.length).toBe(0);

      await db.exec("savepoint sp_obj_ins;");
      let objInsertBlocked = false;
      try {
        await db.exec(`insert into storage.objects (bucket_id, name) values ('paper-scans', '${USER_A}/evil.jpg')`);
      } catch (err) {
        objInsertBlocked = isRlsOrPrivilegeError(err);
      }
      await db.exec("rollback to savepoint sp_obj_ins; release savepoint sp_obj_ins;");
      expect(objInsertBlocked).toBe(true);
    } finally {
      await db.exec("rollback;");
    }
  });

  it("allows USER_A to read own rows and enforces append-only on ai_usage_logs & security_audit_logs", async () => {
    await db.exec(
      `begin; set local role authenticated; set local request.jwt.claim.sub = '${USER_A}';`
    );
    try {
      for (const table of ALL_PUBLIC_TABLES) {
        const sel = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.${table}`);
        expect(Number(sel.rows[0]?.cnt ?? 0), `USER_A SELECT on ${table}`).toBe(1);
      }

      const objSel = await db.query<{ cnt: string }>(`select count(*)::text as cnt from storage.objects`);
      expect(Number(objSel.rows[0]?.cnt ?? 0)).toBe(2);

      // Append-only enforcement
      for (const table of APPEND_ONLY_TABLES) {
        await db.exec("savepoint sp_upd;");
        let updateDenied = false;
        try {
          await db.exec(`update public.${table} set user_id = '${USER_A}'`);
        } catch (err) {
          updateDenied = isRlsOrPrivilegeError(err);
        }
        await db.exec("rollback to savepoint sp_upd; release savepoint sp_upd;");
        expect(updateDenied, `UPDATE must be denied on append-only ${table}`).toBe(true);

        await db.exec("savepoint sp_del;");
        let deleteDenied = false;
        try {
          await db.exec(`delete from public.${table}`);
        } catch (err) {
          deleteDenied = isRlsOrPrivilegeError(err);
        }
        await db.exec("rollback to savepoint sp_del; release savepoint sp_del;");
        expect(deleteDenied, `DELETE must be denied on append-only ${table}`).toBe(true);
      }

      // USER_A can append own security audit event
      await db.exec(`
        insert into public.security_audit_logs (user_id, event_type, severity, source, metadata_json)
        values ('${USER_A}', 'auth_allowlist_failed', 'warn', 'test_append', '{}'::jsonb);
      `);
      const afterInsert = await db.query<{ cnt: string }>(
        `select count(*)::text as cnt from public.security_audit_logs`
      );
      expect(Number(afterInsert.rows[0]?.cnt ?? 0)).toBe(2);
    } finally {
      await db.exec("rollback;");
    }
  });

  it("enforces Migration 5 event types, RPC privileges, and >= 30 day audit log retention floor", async () => {
    // Seed an old (120d) and fresh (1d) audit row as superuser
    await db.exec(`
      insert into public.security_audit_logs (user_id, event_type, severity, source, created_at)
      values
        ('${USER_A}', 'circuit_breaker_tripped', 'critical', 'test_cb_old', now() - interval '120 days'),
        ('${USER_A}', 'hygiene_cleanup_executed', 'info', 'test_hygiene_fresh', now() - interval '1 day');
    `);

    // 1. anon and authenticated must NOT be allowed to execute purge RPC
    for (const [role, sub] of [
      ["anon", ""],
      ["authenticated", USER_A],
      ["authenticated", USER_B],
    ] as const) {
      await db.exec(`begin; set local role ${role}; set local request.jwt.claim.sub = '${sub}';`);
      try {
        await db.exec("savepoint sp_rpc;");
        let rpcDenied = false;
        try {
          await db.query("select public.purge_expired_security_audit_logs(90)");
        } catch (err) {
          rpcDenied = isRlsOrPrivilegeError(err);
        }
        await db.exec("rollback to savepoint sp_rpc; release savepoint sp_rpc;");
        expect(rpcDenied, `${role} must not execute purge_expired_security_audit_logs`).toBe(true);
      } finally {
        await db.exec("rollback;");
      }
    }

    // 2. USER_A can append circuit_breaker_tripped but still cannot UPDATE or DELETE it
    await db.exec(`begin; set local role authenticated; set local request.jwt.claim.sub = '${USER_A}';`);
    try {
      await db.exec(`
        insert into public.security_audit_logs (user_id, event_type, severity, source)
        values ('${USER_A}', 'circuit_breaker_tripped', 'critical', 'user_append_cb');
      `);
      await db.exec("savepoint sp_del;");
      let delDenied = false;
      try {
        await db.exec("delete from public.security_audit_logs");
      } catch (err) {
        delDenied = isRlsOrPrivilegeError(err);
      }
      await db.exec("rollback to savepoint sp_del; release savepoint sp_del;");
      expect(delDenied).toBe(true);
    } finally {
      await db.exec("rollback;");
    }

    // 3. service_role cannot bypass 30-day minimum retention floor
    await db.exec("begin; set local role service_role;");
    try {
      await db.exec("savepoint sp_floor;");
      let floorRejected = false;
      try {
        await db.query("select public.purge_expired_security_audit_logs(10)");
      } catch (err) {
        floorRejected = String(err instanceof Error ? err.message : err)
          .toLowerCase()
          .includes("at least 30 days");
      }
      await db.exec("rollback to savepoint sp_floor; release savepoint sp_floor;");
      expect(floorRejected).toBe(true);

      // 90-day purge deletes only the 120d row and preserves the fresh 1d row
      const purgeRes = await db.query<{ deleted: number }>(
        "select public.purge_expired_security_audit_logs(90) as deleted"
      );
      expect(Number(purgeRes.rows[0]?.deleted ?? 0)).toBe(1);

      const remaining = await db.query<{ source: string }>(
        "select source from public.security_audit_logs where source in ('test_cb_old', 'test_hygiene_fresh')"
      );
      expect(remaining.rows.map((r) => r.source)).toEqual(["test_hygiene_fresh"]);
    } finally {
      await db.exec("rollback;");
    }
  });
});
