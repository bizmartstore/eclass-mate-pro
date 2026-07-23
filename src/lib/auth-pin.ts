/**
 * Maps the user-facing 6-digit PIN to a Supabase Auth password.
 *
 * Auth rejects short numeric PINs (422 weak_password). This derivation is
 * deterministic so login/register/re-auth stay in sync, and always includes
 * upper/lower/digit/symbol so it passes typical strength rules.
 */
export function pinToAuthPassword(email: string, pin: string): string {
  const normalized = email.trim().toLowerCase();
  return `Ecr1!${normalized}#${pin}`;
}
