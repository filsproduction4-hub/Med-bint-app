import { AlertCircle, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  getAuthErrorMessageFR,
  PHOTO_URL_MAX,
} from '../services/userService';
import type { UserProfile } from '../types';

interface EditProfileModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSaved: () => void;
}

export function EditProfileModal({
  isOpen,
  profile,
  onClose,
  onSaved,
}: EditProfileModalProps) {
  const { saveProfileEdits } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && profile) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
      setPhotoURL(profile.photoURL);
      setErrorMsg(null);
    }
  }, [isOpen, profile]);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!displayName.trim()) {
      setErrorMsg('Le nom affiché ne peut pas être vide.');
      return;
    }
    const cleanPhoto = photoURL.trim();
    if (cleanPhoto && !cleanPhoto.startsWith('https://')) {
      setErrorMsg("L'URL de la photo doit commencer par https://.");
      return;
    }

    setSaving(true);
    try {
      await saveProfileEdits({
        displayName: displayName.trim(),
        bio: bio.trim(),
        photoURL: cleanPhoto,
      });
      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(getAuthErrorMessageFR(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/68 backdrop-blur-sm sm:items-center md:absolute"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Modifier le profil"
    >
      <div
        className="animate-sheet-up w-full max-w-[400px] rounded-t-3xl bg-[#111116]/98 px-6 pt-3 pb-7 text-white ring-1 ring-white/12 sm:rounded-3xl sm:pt-5"
        style={{ paddingBottom: 'max(1.75rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" />

        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 className="font-display text-lg font-semibold tracking-tight">
            Modifier le profil
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="edit-display-name"
              className="mb-1 block text-xs font-medium text-white/75"
            >
              Nom affiché
            </label>
            <input
              id="edit-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={DISPLAY_NAME_MAX}
              className="h-11 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
              required
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="edit-bio" className="font-medium text-white/75">
                Bio
              </label>
              <span className="text-white/45 tabular-nums">
                {bio.length} / {BIO_MAX}
              </span>
            </div>
            <textarea
              id="edit-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={BIO_MAX}
              placeholder="Parle brièvement de toi…"
              className="w-full resize-none rounded-xl bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-photo-url"
              className="mb-1 block text-xs font-medium text-white/75"
            >
              Photo de profil (URL https://)
            </label>
            <input
              id="edit-photo-url"
              type="url"
              value={photoURL}
              onChange={(e) => setPhotoURL(e.target.value)}
              maxLength={PHOTO_URL_MAX}
              placeholder="https://…"
              className="h-11 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-[#FF3D47]/14 px-3 py-2 text-xs text-[#ff8b91] ring-1 ring-[#FF3D47]/30">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl bg-white/10 text-sm font-medium text-white hover:bg-white/16 transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-sm font-semibold text-white hover:brightness-110 transition-all disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Enregistrer</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
