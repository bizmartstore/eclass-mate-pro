/**
 * Maps the user-facing 6-digit PIN to a Supabase Auth password.
 *
 * Auth rejects short numeric PINs (422 weak_password / pwned). This derivation
 * is deterministic so login/register/re-auth stay in sync.
 */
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
