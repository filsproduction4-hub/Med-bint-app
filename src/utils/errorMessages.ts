export const OFFLINE_ERROR_FR =
  'Pas de connexion internet. Vérifie ton réseau et réessaie.';

export const VIDEO_TOO_LARGE_FR =
  'Vidéo trop lourde : la taille maximale autorisée est de 100 Mo.';

function extractRawErrorMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    const msg = error.message || '';
    if (msg.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: unknown };
        if (typeof parsed.error === 'string') {
          return parsed.error;
        }
      } catch {
        // Ignore invalid JSON
      }
    }
    return msg;
  }
  if (typeof error === 'object' && 'message' in error) {
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === 'string') return maybeMessage;
  }
  return '';
}

function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code.toLowerCase();
  }
  return '';
}

export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const code = extractErrorCode(error);
  if (
    code === 'auth/network-request-failed' ||
    code === 'unavailable' ||
    code === 'network-error'
  ) {
    return true;
  }
  const raw = extractRawErrorMessage(error).toLowerCase();
  return (
    raw.includes('client is offline') ||
    raw.includes('network-request-failed') ||
    raw.includes('failed to fetch') ||
    raw.includes('networkerror') ||
    raw.includes('network error') ||
    raw.includes('err_internet_disconnected') ||
    raw.includes('pas de connexion') ||
    raw.includes('hors ligne') ||
    raw.includes('unavailable')
  );
}

export function getReadableErrorMessageFR(
  error: unknown,
  fallback: string,
): string {
  if (isOfflineError(error)) {
    return OFFLINE_ERROR_FR;
  }

  const code = extractErrorCode(error);
  const raw = extractRawErrorMessage(error);
  const lower = raw.toLowerCase();

  if (
    code === 'unauthenticated' ||
    code === 'auth/user-token-expired' ||
    code === 'auth/invalid-user-token' ||
    code === 'auth/user-disabled' ||
    lower.includes('unauthenticated') ||
    lower.includes('token-expired')
  ) {
    return 'Ta session a expiré. Reconnecte-toi pour continuer.';
  }
  if (code === 'permission-denied' || lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Action refusée : tu n’as pas les droits nécessaires ou ta session a expiré.';
  }
  if (code === 'deadline-exceeded' || lower.includes('timeout') || lower.includes('timed out')) {
    return 'La requête a expiré. Vérifie ta connexion et réessaie.';
  }

  if (raw === 'USER_PROFILE_NOT_FOUND') {
    return 'Le profil de ce créateur est introuvable.';
  }
  if (raw === 'VIDEO_TOO_LARGE' || lower.includes('trop lourde')) {
    return VIDEO_TOO_LARGE_FR;
  }
  if (raw === 'INVALID_LINK' || lower.startsWith('lien invalide')) {
    return raw === 'INVALID_LINK'
      ? 'Lien invalide : saisis une adresse complète commençant par https://.'
      : raw;
  }
  if (raw === 'INSUFFICIENT_BALANCE') {
    return 'Solde insuffisant pour effectuer cette opération.';
  }
  if (raw === 'ALREADY_PENDING') {
    return 'Tu as déjà une demande de retrait en attente de traitement.';
  }
  if (raw === 'WITHDRAWALS_LOCKED') {
    return 'Les retraits ne sont pas encore débloqués sur ton compte.';
  }
  if (raw === 'INVALID_AMOUNT') {
    return 'Montant invalide : il doit être compris entre 10 000 F et 50 000 F.';
  }
  if (raw === 'MISSING_FIELDS') {
    return 'Merci de renseigner tous les champs obligatoires.';
  }
  if (raw === 'BLOCKED_BY_RECIPIENT') {
    return 'Impossible d’envoyer un message à cet utilisateur.';
  }
  if (raw === 'BLOCKED_BY_SENDER') {
    return 'Tu as bloqué cet utilisateur. Débloque-le dans tes réglages pour lui écrire.';
  }
  if (raw === 'NOT_VIDEO_OWNER') {
    return 'Tu ne peux effectuer cette action que sur tes propres vidéos.';
  }
  if (raw === 'VIDEO_NOT_FOUND') {
    return 'Cette vidéo est introuvable ou a été supprimée.';
  }
  if (raw === 'PHOTO_URL_INVALID') {
    return 'Lien invalide : l’adresse de la photo doit commencer par https://.';
  }

  if (!raw) return fallback;

  // Éviter d'afficher du JSON brut ou des messages techniques en anglais
  if (raw.trim().startsWith('{')) {
    return fallback;
  }
  if (
    /^(failed to|unable to|cannot |error:|firebase:|missing or insufficient|request failed|unexpected token|network|abort)/i.test(
      raw.trim(),
    )
  ) {
    return fallback;
  }

  // Si le message semble déjà rédigé en français (contient des accents ou mots-clés FR connus), le conserver
  if (/[àâäéèêëîïôöùûüç’]|\b(vidéo|lien|solde|retrait|connexion|compte|impossible|merci|aucun|veuillez|montant|champ|durée|fichier|erreur)\b/i.test(raw)) {
    return raw;
  }

  return fallback;
}
