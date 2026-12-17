/**
 * Administrative CLI to assign a user's role ('creator' | 'reviewer') using the
 * Supabase Service Role key. Never expose this script or SUPABASE_SERVICE_ROLE_KEY
 * in client code.
 *
 * Usage:
 *   node scripts/assign-role.mjs <user-email> <creator|reviewer>
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const [, , email, role] = process.argv;

if (!email || !role || !["creator", "reviewer"].includes(role)) {
  console.error("Usage: node scripts/assign-role.mjs <user-email> <creator|reviewer>");
  process.exit(1);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(emailToFind) {
  let page = 1;
  const perPage = 100;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }
    const users = data?.users ?? [];
    const match = users.find(
      (u) => u.email?.toLowerCase() === emailToFind.toLowerCase()
    );
    if (match) return match;
    if (users.length < perPage) return null;
    page += 1;
  }
}

async function main() {
  const targetUser = await findUserByEmail(email).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });

  if (!targetUser) {
    console.error(`No Supabase Auth user found with email: ${email}`);
    process.exit(1);
  }

  const { data: updated, error: updateError } = await admin
    .from("profiles")
    .update({ role })
    .eq("id", targetUser.id)
    .select("id, full_name, role")
    .single();

  if (updateError) {
    console.error("Failed to update profile role:", updateError.message);
    process.exit(1);
  }

  console.log(
    `Updated ${email} (${updated.id}) -> role="${updated.role}" (${updated.full_name})`
  );
}

main();
