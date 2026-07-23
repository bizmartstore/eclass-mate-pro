/**
 * Maps the user-facing 6-digit PIN to a Supabase Auth password.
 *
 * Auth rejects short numeric PINs (422 weak_password / pwned). This derivation
 * is deterministic so login/register/re-auth stay in sync.
 */
import { supabase } from "@/integrations/supabase/client";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function pinToAuthPassword(email: string, pin: string): Promise<string> {
  const input = `eclass-mate-pin-auth-v1:${normalizeEmail(email)}:${pin}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return `Ecm-${hash.slice(0, 18)}-${hash.slice(18, 36).toUpperCase()}!${hash.slice(36, 54)}#Pin`;
}

/** Re-auth with derived PIN password; migrates legacy raw-PIN accounts. */
export async function verifyCurrentUserPin(pin: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user?.email) return { ok: false, message: "Not signed in" };

  const email = normalizeEmail(u.user.email);
  const password = await pinToAuthPassword(email, pin);
  let { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const legacy = await supabase.auth.signInWithPassword({ email, password: pin });
    error = legacy.error;
    if (!legacy.error) {
      await supabase.auth.updateUser({ password });
    }
  }

  if (error) return { ok: false, message: "Incorrect PIN" };
  return { ok: true };
}
