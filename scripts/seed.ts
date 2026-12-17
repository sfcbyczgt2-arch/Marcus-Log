import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Database } from "../src/types/database";
import { seedUserData } from "../src/lib/seed/ensure-user-seeded";

function loadLocalEnv() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;

  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawVal = trimmed.slice(eqIndex + 1).trim();
    const unquoted = rawVal.replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = unquoted;
    }
  }
}

async function main() {
  loadLocalEnv();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowedEmail = (process.env.ALLOWED_USER_EMAIL || "")
    .trim()
    .toLowerCase();

  if (!supabaseUrl || !secretKey) {
    console.error(
      "Fehler: NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SECRET_KEY müssen gesetzt sein (z. B. in .env.local)."
    );
    process.exit(1);
  }

  if (!allowedEmail) {
    console.error(
      "Fehler: ALLOWED_USER_EMAIL muss gesetzt sein (z. B. marcuspleissner@googlemail.com)."
    );
    process.exit(1);
  }

  const admin = createClient<Database>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: usersData, error: listError } =
    await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

  if (listError) {
    console.error("Fehler beim Laden der Supabase-User:", listError.message);
    process.exit(1);
  }

  const targetUser = usersData.users.find(
    (u) => u.email?.trim().toLowerCase() === allowedEmail
  );

  if (!targetUser) {
    console.log(
      `Kein Auth-User für "${allowedEmail}" gefunden.\n` +
        `Bitte lege den Account zunächst im Supabase Dashboard unter "Authentication -> Users" an.\n` +
        `Hinweis: Sobald sich Marcus erstmalig einloggt, werden die Seed-Daten alternativ auch automatisch per ensureUserSeeded() angelegt.`
    );
    process.exit(0);
  }

  const result = await seedUserData(admin, targetUser.id);
  console.log(
    `Seed erfolgreich (idempotent) für ${allowedEmail} (${targetUser.id}):`,
    result
  );
}

main().catch((err) => {
  console.error("Seed fehlgeschlagen:", err);
  process.exit(1);
});
