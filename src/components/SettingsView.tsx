import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  LogOut,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  deleteAccountCompletely,
  reauthenticateUserForDeletion,
  unblockUser,
} from '../services/moderationService';
import { updateUserDownloadSetting } from '../services/userService';
import type { BlockedUser, UserProfile } from '../types';
import { getReadableErrorMessageFR } from '../utils/errorMessages';
import { LegalPageModal, type LegalPageType } from './LegalPageModal';
import { PWAInstallPrompt } from './PWAInstallPrompt';

interface SettingsViewProps {
  firebaseUser: User;
  profile: UserProfile | null;
  blockedUsers: BlockedUser[];
  knownVideoIds: string[];
  onClose: () => void;
  onEditProfile: () => void;
  onSignOut: () => Promise<void>;
  onAccountDeleted: () => void;
  onNotify: (msg: string) => void;
}

type SettingsScreen = 'main' | 'blocked';
type DeleteStep = 'closed' | 'warn1' | 'warn2';

export function SettingsView({
  firebaseUser,
  profile,
  blockedUsers,
  knownVideoIds,
  onClose,
  onEditProfile,
  onSignOut,
  onAccountDeleted,
  onNotify,
}: SettingsViewProps) {
  const [screen, setScreen] = useState<SettingsScreen>('main');
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [allowDownloads, setAllowDownloads] = useState<boolean>(
    profile?.allowDownloads ?? true
  );
  const [savingDownloadPref, setSavingDownloadPref] = useState(false);

  const [deleteStep, setDeleteStep] = useState<DeleteStep>('closed');
  const [password, setPassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setAllowDownloads(profile?.allowDownloads ?? true);
  }, [profile?.allowDownloads]);

  const handleToggleAllowDownloads = async () => {
    if (savingDownloadPref) return;
    const nextValue = !allowDownloads;
    setAllowDownloads(nextValue);
    setSavingDownloadPref(true);
    try {
      await updateUserDownloadSetting(firebaseUser.uid, nextValue);
      onNotify(
        nextValue
          ? 'Téléchargements autorisés sur tes vidéos'
          : 'Téléchargements désactivés sur tes vidéos'
      );
    } catch (err) {
      setAllowDownloads(!nextValue);
      onNotify(
        getReadableErrorMessageFR(
          err,
          'Impossible de mettre à jour ce réglage.'
        )
      );
    } finally {
      setSavingDownloadPref(false);
    }
  };

  const usesPassword = firebaseUser.providerData.some(
    (p) => p.providerId === 'password'
  );

  const handleUnblock = async (target: BlockedUser) => {
    if (unblockingId) return;
    setUnblockingId(target.blockedUserId);
    try {
      await unblockUser(firebaseUser.uid, target.blockedUserId);
      onNotify(`@${target.blockedUsername} débloqué`);
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de débloquer cet utilisateur.')
      );
    } finally {
      setUnblockingId(null);
    }
  };

  const handleFinalDelete = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (deleteBusy) return;
    setDeleteError(null);
    if (usesPassword && !password) {
      setDeleteError('Saisis ton mot de passe pour confirmer.');
      return;
    }

    setDeleteBusy(true);
    try {
      await reauthenticateUserForDeletion(firebaseUser, password);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        setDeleteError('Mot de passe incorrect.');
      } else if (code === 'auth/popup-closed-by-user') {
        setDeleteError('Vérification Google annulée.');
      } else {
        setDeleteError(
          getReadableErrorMessageFR(
            err,
            'Impossible de vérifier ton identité. Réessaie.'
          )
        );
      }
      setDeleteBusy(false);
      return;
    }

    try {
      await deleteAccountCompletely({
        firebaseUser,
        profile,
        knownVideoIds,
      });
      setDeleteStep('closed');
      onAccountDeleted();
    } catch (err) {
      setDeleteError(
        getReadableErrorMessageFR(
          err,
          'Une erreur est survenue lors de la suppression.'
        )
      );
      setDeleteBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050507] text-white pt-safe pb-20 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Réglages du compte"
    >
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={() => (screen === 'blocked' ? setScreen('main') : onClose())}
          aria-label="Retour"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white hover:bg-white/14 active:scale-92"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-lg font-semibold tracking-tight text-white">
            {screen === 'blocked'
              ? 'Utilisateurs bloqués'
              : 'Réglages du compte'}
          </h1>
          <p className="text-[11px] text-white/55">
            {profile?.username ? `@${profile.username}` : firebaseUser.email}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-5 no-scrollbar">
        {screen === 'main' ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-[#111116] ring-1 ring-white/10 divide-y divide-white/8">
              <button
                type="button"
                onClick={onEditProfile}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-white">
                  <Pencil className="h-4 w-4 text-white/65" />
                  Modifier le profil
                </span>
                <ChevronRight className="h-4 w-4 text-white/40" />
              </button>

              <button
                type="button"
                onClick={() => setScreen('blocked')}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-white">
                  <Ban className="h-4 w-4 text-white/65" />
                  Utilisateurs bloqués
                </span>
                <span className="flex items-center gap-1.5 text-xs text-white/50 tabular-nums">
                  {blockedUsers.length}
                  <ChevronRight className="h-4 w-4 text-white/40" />
                </span>
              </button>

              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-white/65" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">
                      Autoriser le téléchargement de mes vidéos
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-white/50">
                      Les spectateurs peuvent enregistrer tes vidéos avec le logo Med-bint.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowDownloads}
                  aria-label="Autoriser le téléchargement de mes vidéos"
                  disabled={savingDownloadPref}
                  onClick={() => void handleToggleAllowDownloads()}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47] disabled:opacity-60 ${
                    allowDownloads ? 'bg-brand-gradient' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      allowDownloads ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <PWAInstallPrompt variant="row" />
            </div>

            <div className="overflow-hidden rounded-2xl bg-[#111116] ring-1 ring-white/10 divide-y divide-white/8">
              <button
                type="button"
                onClick={() => setLegalPage('privacy')}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-white">
                  <ShieldCheck className="h-4 w-4 text-white/65" />
                  Politique de confidentialité
                </span>
                <ChevronRight className="h-4 w-4 text-white/40" />
              </button>

              <button
                type="button"
                onClick={() => setLegalPage('terms')}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-white">
                  <FileText className="h-4 w-4 text-white/65" />
                  Conditions d’utilisation
                </span>
                <ChevronRight className="h-4 w-4 text-white/40" />
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl bg-[#111116] ring-1 ring-white/10 divide-y divide-white/8">
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-white/85 transition-colors hover:bg-white/[0.05]"
              >
                <LogOut className="h-4 w-4 text-white/65" />
                <span>Se déconnecter</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPassword('');
                  setDeleteError(null);
                  setDeleteStep('warn1');
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-[#ff5c66] transition-colors hover:bg-[#FF3D47]/12"
              >
                <Trash2 className="h-4 w-4" />
                <span>Supprimer mon compte</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {blockedUsers.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                Tu n’as bloqué aucun utilisateur pour le moment.
              </div>
            ) : (
              blockedUsers.map((b) => (
                <div
                  key={b.blockedUserId}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/10"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {b.blockedPhotoURL ? (
                      <img
                        src={b.blockedPhotoURL}
                        alt={b.blockedUsername}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
                        {b.blockedUsername.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {b.blockedDisplayName || `@${b.blockedUsername}`}
                      </p>
                      <p className="truncate text-[11px] text-white/55">
                        @{b.blockedUsername}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={unblockingId === b.blockedUserId}
                    onClick={() => void handleUnblock(b)}
                    className="h-9 shrink-0 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/18 disabled:opacity-45"
                  >
                    {unblockingId === b.blockedUserId ? '…' : 'Débloquer'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Double confirmation step 1 */}
      {deleteStep === 'warn1' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Supprimer mon compte — étape 1"
          onClick={() => setDeleteStep('closed')}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-[#FF3D47]/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF3D47]/15 text-[#FF3D47]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-display text-base font-semibold">
              Supprimer mon compte ?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/75">
              Cette action est définitive. Votre solde en francs et vos points
              Fils seront perdus.
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-white/55">
              Seront effacés : votre compte de connexion, votre profil, vos
              vidéos, vos commentaires, vos j’aime et les Points Fils associés.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteStep('closed')}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => setDeleteStep('warn2')}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white"
              >
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Double confirmation step 2 (re-auth + final delete) */}
      {deleteStep === 'warn2' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression définitive"
          onClick={() => !deleteBusy && setDeleteStep('closed')}
        >
          <form
            onSubmit={handleFinalDelete}
            className="w-full max-w-[340px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-[#FF3D47]/50"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-base font-semibold text-[#ff6d76]">
              Dernière confirmation
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/75">
              Cette action est définitive. Votre solde en francs et vos points
              Fils seront perdus.
            </p>

            {usesPassword ? (
              <div className="mt-4">
                <label
                  htmlFor="delete-account-password"
                  className="mb-1 block text-[11px] font-medium text-white/65"
                >
                  Saisis ton mot de passe pour confirmer
                </label>
                <input
                  id="delete-account-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setDeleteError(null);
                  }}
                  placeholder="Mot de passe"
                  className="h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                />
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-white/[0.05] px-3 py-2.5 text-[11px] text-white/70">
                Appuie sur le bouton ci-dessous pour te reconnecter avec Google
                et supprimer définitivement ton compte.
              </p>
            )}

            {deleteError && (
              <p className="mt-2.5 text-xs text-[#ff8b91]">{deleteError}</p>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteStep('closed')}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white disabled:opacity-40"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={deleteBusy}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                {deleteBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Suppression…</span>
                  </>
                ) : (
                  <span>
                    {usesPassword ? 'Supprimer' : 'Google & Supprimer'}
                  </span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <LegalPageModal page={legalPage} onClose={() => setLegalPage(null)} />
    </div>
  );
}
