/**
 * Liste des adresses e-mail autorisées à accéder au panneau d'administration.
 * Doit rester synchronisée avec la fonction `isAdmin()` dans firestore.rules.
 */
export const ADMIN_EMAILS: readonly string[] = ['tanetyf@gmail.com'];

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Vérifie qu'un lien de destination publicitaire est sûr (http ou https uniquement).
 */
export function sanitizeDestinationUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return '';
  }
}
