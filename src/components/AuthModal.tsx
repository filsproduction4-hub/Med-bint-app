import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { MedBintLogo } from './MedBintLogo';
import { PWAInstallPrompt } from './PWAInstallPrompt';
import {
  getAuthErrorMessageFR,
  isUsernameAvailable,
  normalizeUsername,
  USERNAME_PATTERN,
} from '../services/userService';

export type AuthModalInitialView = 'choice' | 'email-signin' | 'email-signup';

interface AuthModalProps {
  isOpen: boolean;
  initialView?: AuthModalInitialView;
  reason?: string | null;
  onClose: () => void;
  onAuthenticated: () => void;
}

type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error';

function GoogleGlyph() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      viewBox="0 0 24 24"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthModal({
  isOpen,
  initialView = 'choice',
  reason,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();

  const [view, setView] = useState<AuthModalInitialView>(initialView);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setView(initialView);
      setErrorMsg(null);
      setSubmitting(false);
      setGoogleBusy(false);
    }
  }, [isOpen, initialView]);

  // Live username uniqueness verification during email sign-up
  useEffect(() => {
    if (!isOpen || view !== 'email-signup') return;
    const raw = username.trim();
    if (!raw) {
      setUsernameStatus('idle');
      return;
    }
    const normalized = normalizeUsername(raw);
    if (!USERNAME_PATTERN.test(normalized)) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(normalized);
        if (!cancelled) {
          setUsernameStatus(available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus('error');
        }
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, isOpen, view]);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (err) {
      const msg = getAuthErrorMessageFR(err);
      if (msg !== 'Connexion annulée.') {
        setErrorMsg(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (view === 'email-signup') {
      const normalized = normalizeUsername(username);
      if (!USERNAME_PATTERN.test(normalized)) {
        setErrorMsg(
          "Le nom d'utilisateur doit contenir entre 3 et 24 caractères (lettres, chiffres, _ ou -)."
        );
        return;
      }
      if (usernameStatus === 'taken') {
        setErrorMsg("Ce nom d'utilisateur est déjà pris. Choisis-en un autre.");
        return;
      }
      if (!email.trim()) {
        setErrorMsg('Renseigne ton adresse e-mail.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }

      setSubmitting(true);
      try {
        // Fresh check immediately before creating account
        const stillFree = await isUsernameAvailable(normalized);
        if (!stillFree) {
          setUsernameStatus('taken');
          setErrorMsg("Ce nom d'utilisateur est déjà pris. Choisis-en un autre.");
          return;
        }
        await signUpWithEmail({
          username: normalized,
          displayName: displayName.trim() || normalized,
          email: email.trim(),
          password,
        });
        onAuthenticated();
      } catch (err) {
        setErrorMsg(getAuthErrorMessageFR(err));
      } finally {
        setSubmitting(false);
      }
    } else {
      if (!email.trim() || !password) {
        setErrorMsg('Renseigne ton e-mail et ton mot de passe.');
        return;
      }
      setSubmitting(true);
      try {
        await signInWithEmail(email.trim(), password);
        onAuthenticated();
      } catch (err) {
        setErrorMsg(getAuthErrorMessageFR(err));
      } finally {
        setSubmitting(false);
      }
    }
  };

  const normalizedPreview = normalizeUsername(username);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/68 backdrop-blur-sm sm:items-center md:absolute"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Connecte-toi pour continuer"
    >
      <div
        className="animate-sheet-up relative w-full max-w-[400px] rounded-t-3xl bg-[#111116]/98 px-6 pt-3 pb-7 text-white ring-1 ring-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] sm:rounded-3xl sm:pt-5"
        style={{ paddingBottom: 'max(1.75rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          {view !== 'choice' ? (
            <button
              type="button"
              onClick={() => {
                setView('choice');
                setErrorMsg(null);
              }}
              aria-label="Retour"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <MedBintLogo size="sm" showWordmark={false} showSignature={false} centered={false} />
              <div className="leading-tight">
                <div className="font-display text-sm font-semibold tracking-tight text-white">
                  Med-bint
                </div>
                <div className="text-[10px] text-white/50">par Filsproduction</div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Choice view */}
        {view === 'choice' && (
          <div className="mt-2 flex flex-col items-center text-center">
            <h2 className="font-display text-[22px] font-semibold tracking-tight text-white">
              Connecte-toi pour continuer
            </h2>
            <p className="mt-2 max-w-[300px] text-sm leading-relaxed text-white/65">
              {reason ||
                'Rejoins Med-bint pour aimer, commenter, t’abonner, enregistrer tes favoris et publier.'}
            </p>

            {errorMsg && (
              <div className="mt-4 flex w-full items-start gap-2 rounded-2xl bg-[#FF3D47]/14 px-3.5 py-2.5 text-left text-xs text-[#ff8b91] ring-1 ring-[#FF3D47]/30">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="mt-6 flex w-full flex-col gap-3">
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogle}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white px-4 text-sm font-semibold text-[#0b0b0f] transition-transform hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
              >
                {googleBusy ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#0b0b0f]" />
                ) : (
                  <GoogleGlyph />
                )}
                <span>Continuer avec Google</span>
              </button>

              <button
                type="button"
                disabled={googleBusy}
                onClick={() => {
                  setView('email-signup');
                  setErrorMsg(null);
                }}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/14 transition-colors hover:bg-white/16 active:scale-[0.98]"
              >
                <Mail className="h-5 w-5" />
                <span>Continuer avec un e-mail</span>
              </button>
            </div>

            <div className="mt-3 w-full">
              <PWAInstallPrompt />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-3 flex h-11 min-w-[120px] items-center justify-center rounded-xl text-sm font-medium text-white/60 hover:text-white transition-colors"
            >
              Plus tard
            </button>
          </div>
        )}

        {/* Email sign-in / sign-up view */}
        {view !== 'choice' && (
          <div className="mt-1">
            <h2 className="font-display text-xl font-semibold tracking-tight text-white">
              {view === 'email-signup' ? 'Créer un compte' : 'Connexion e-mail'}
            </h2>

            {/* Segmented mode switch */}
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-white/6 p-1">
              <button
                type="button"
                onClick={() => {
                  setView('email-signup');
                  setErrorMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  view === 'email-signup'
                    ? 'bg-[#FF3D47] text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Inscription
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('email-signin');
                  setErrorMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  view === 'email-signin'
                    ? 'bg-[#FF3D47] text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Connexion
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
              {view === 'email-signup' && (
                <>
                  <div>
                    <label
                      htmlFor="mb-username"
                      className="mb-1 block text-xs font-medium text-white/75"
                    >
                      Nom d’utilisateur unique
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-white/45">
                        @
                      </span>
                      <input
                        id="mb-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="ex. nom_createur"
                        maxLength={24}
                        className="h-11 w-full rounded-xl bg-white/8 pr-10 pl-8 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                        required
                      />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
                        {usernameStatus === 'checking' && (
                          <Loader2 className="h-4 w-4 animate-spin text-white/60" />
                        )}
                        {usernameStatus === 'available' && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        )}
                        {(usernameStatus === 'taken' ||
                          usernameStatus === 'invalid') && (
                          <AlertCircle className="h-4 w-4 text-[#FF3D47]" />
                        )}
                      </span>
                    </div>

                    <div className="mt-1 min-h-[16px] text-[11px]">
                      {usernameStatus === 'checking' && (
                        <span className="text-white/55">
                          Vérification de @{normalizedPreview}…
                        </span>
                      )}
                      {usernameStatus === 'available' && (
                        <span className="text-emerald-400">
                          @{normalizedPreview} est disponible
                        </span>
                      )}
                      {usernameStatus === 'taken' && (
                        <span className="text-[#ff6b73]">
                          Ce nom d’utilisateur est déjà pris
                        </span>
                      )}
                      {usernameStatus === 'invalid' && (
                        <span className="text-[#ff6b73]">
                          3 à 24 caractères : lettres, chiffres, _ ou -
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="mb-display-name"
                      className="mb-1 block text-xs font-medium text-white/75"
                    >
                      Nom affiché (optionnel)
                    </label>
                    <input
                      id="mb-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Comment t’appelles-tu ?"
                      maxLength={60}
                      className="h-11 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="mb-email"
                  className="mb-1 block text-xs font-medium text-white/75"
                >
                  E-mail
                </label>
                <input
                  id="mb-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ton.nom@exemple.com"
                  className="h-11 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="mb-password"
                  className="mb-1 block text-xs font-medium text-white/75"
                >
                  Mot de passe
                </label>
                <input
                  id="mb-password"
                  type="password"
                  autoComplete={
                    view === 'email-signup' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    view === 'email-signup' ? '6 caractères minimum' : 'Ton mot de passe'
                  }
                  className="h-11 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                  required
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl bg-[#FF3D47]/14 px-3 py-2 text-xs text-[#ff8b91] ring-1 ring-[#FF3D47]/30">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  (view === 'email-signup' &&
                    (usernameStatus === 'taken' ||
                      usernameStatus === 'invalid' ||
                      usernameStatus === 'checking'))
                }
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF3D47] text-sm font-semibold text-white shadow-[0_6px_22px_rgba(255,61,71,0.38)] transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {view === 'email-signup' ? 'Créer mon compte' : 'Se connecter'}
                </span>
              </button>
            </form>

            <div className="mt-3">
              <PWAInstallPrompt />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-2 flex h-10 w-full items-center justify-center text-xs font-medium text-white/55 hover:text-white transition-colors"
            >
              Plus tard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
