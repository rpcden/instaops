import { createClient } from "@supabase/supabase-js";

const email = process.argv[2];
const password = process.argv[3];
const fullName = process.argv.slice(4).join(" ").trim();

if (!email || !password || !fullName) {
  console.error("Usage: npm run bootstrap-admin -- <email> <password> <full name>");
  process.exit(1);
}

if (password.length < 12) {
  console.error("Use a password of at least 12 characters.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const existing = await admin
  .from("profiles")
  .select("id", { count: "exact", head: true })
  .eq("role", "admin");

if (existing.error) {
  console.error("Could not read profiles. Apply supabase/migrations first.");
  process.exit(1);
}

if ((existing.count ?? 0) > 0) {
  console.error("An admin already exists. This script will not create another one.");
  process.exit(1);
}

const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});

if (created.error || !created.data.user) {
  console.error(created.error?.message ?? "The auth user could not be created.");
  process.exit(1);
}

const updated = await admin
  .from("profiles")
  .update({
    role: "admin",
    is_active: true,
    full_name: fullName,
    email: email.toLowerCase(),
  })
  .eq("id", created.data.user.id);

if (updated.error) {
  console.error("The auth user exists, but the admin profile could not be saved.");
  process.exit(1);
}

console.log("Admin profile created. The password was not printed.");
