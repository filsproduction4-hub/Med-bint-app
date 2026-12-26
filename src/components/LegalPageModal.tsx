import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { MedBintLogo } from './MedBintLogo';

export type LegalPageType = 'privacy' | 'terms';

interface LegalPageModalProps {
  page: LegalPageType | null;
  onClose: () => void;
}

export function LegalPageModal({ page, onClose }: LegalPageModalProps) {
  if (!page) return null;

  const isPrivacy = page === 'privacy';

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#050507] text-white pt-safe pb-8 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label={
        isPrivacy ? 'Politique de confidentialité' : 'Conditions d’utilisation'
      }
    >
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white hover:bg-white/14 active:scale-92"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <MedBintLogo size="sm" showWordmark={false} showSignature={false} centered={false} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {isPrivacy ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#D92684]" />
            ) : (
              <FileText className="h-4 w-4 shrink-0 text-[#D92684]" />
            )}
            <h1 className="font-display text-base font-semibold tracking-tight truncate">
              {isPrivacy
                ? 'Politique de confidentialité'
                : 'Conditions d’utilisation'}
            </h1>
          </div>
          <p className="text-[11px] text-white/55">
            Med-bint · par Filsproduction
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-xs leading-relaxed text-white/80 no-scrollbar">
        {isPrivacy ? (
          <>
            <p className="text-white/60">
              Dernière mise à jour : décembre 2026. La présente politique
              explique comment <strong className="text-white">Med-bint</strong>{' '}
              (éditée par <strong className="text-white">Filsproduction</strong>)
              collecte, utilise et protège vos données personnelles.
            </p>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                1. Données collectées
              </h2>
              <p>
                • <strong className="text-white">Compte utilisateur :</strong>{' '}
                adresse e-mail, nom d’utilisateur unique, nom affiché, photo de
                profil et biographie facultative.
              </p>
              <p>
                • <strong className="text-white">Contenus publiés :</strong>{' '}
                vidéos verticales (30 secondes maximum), miniatures, légendes et
                commentaires.
              </p>
              <p>
                • <strong className="text-white">Interactions :</strong> j’aime,
                favoris, abonnements, vues comptabilisées, secondes de
                visualisation, signalements et liste d’utilisateurs bloqués.
              </p>
              <p>
                • <strong className="text-white">Retraits créateurs :</strong>{' '}
                opérateur Mobile Money (MTN ou Airtel), numéro de téléphone
                Mobile Money et nom complet du titulaire, collectés uniquement
                lorsque vous soumettez une demande de retrait.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                2. Utilisation des données
              </h2>
              <p>
                Vos données servent exclusivement à faire fonctionner
                l’application : affichage du fil vidéo, gestion des profils et
                abonnements, calcul transparent des vues, des gains en francs
                CFA et des Points Fils, traitement des demandes de boost et de
                retrait, ainsi que modération et sécurité de la communauté.
              </p>
              <p>
                Filsproduction ne vend jamais vos données personnelles à des
                tiers.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                3. Hébergement et sous-traitants techniques
              </h2>
              <p>
                • <strong className="text-white">Firebase (Google) :</strong>{' '}
                authentification des comptes et base de données Cloud Firestore.
              </p>
              <p>
                • <strong className="text-white">Cloudinary :</strong> stockage
                et diffusion des vidéos et miniatures.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                4. Vos droits
              </h2>
              <p>
                Vous pouvez à tout moment consulter et modifier les informations
                de votre profil, bloquer ou débloquer des utilisateurs, et
                supprimer définitivement votre compte depuis{' '}
                <strong className="text-white">
                  Profil → Réglages → Supprimer mon compte
                </strong>
                . La suppression efface votre compte d’authentification, votre
                profil, vos vidéos, vos commentaires, vos j’aime et vos Points
                Fils associés.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                5. Contact
              </h2>
              <p>
                Pour toute question sur la protection de vos données ou pour
                exercer vos droits, contactez l’équipe Filsproduction à
                l’adresse :{' '}
                <a
                  href="mailto:tanetyf@gmail.com"
                  className="font-semibold text-[#e24a98] underline"
                >
                  tanetyf@gmail.com
                </a>
                .
              </p>
            </section>
          </>
        ) : (
          <>
            <p className="text-white/60">
              Dernière mise à jour : décembre 2026. En utilisant{' '}
              <strong className="text-white">Med-bint</strong> (par{' '}
              <strong className="text-white">Filsproduction</strong>), vous
              acceptez les présentes conditions d’utilisation.
            </p>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                1. Format et publication des vidéos
              </h2>
              <p>
                Les vidéos publiées doivent avoir une durée maximale de{' '}
                <strong className="text-white">30 secondes</strong> et être
                accompagnées d’une légende de 150 caractères maximum. Vous devez
                détenir les droits sur tout contenu que vous publiez.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                2. Contenus interdits
              </h2>
              <p>
                Sont strictement interdits : la violence graphique ou les
                contenus choquants, le harcèlement et les discours haineux, les
                contenus sexuels ou pornographiques, les arnaques, le spam,
                l’usurpation d’identité et toute violation des droits d’auteur.
              </p>
              <p>
                Tout utilisateur peut signaler une vidéo, un commentaire ou un
                compte et bloquer un autre membre depuis son profil.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                3. Règles de monétisation et retraits
              </h2>
              <p>
                Seules les vues uniques d’utilisateurs connectés (hors auteur)
                ayant regardé au moins 5 secondes sont comptabilisées dans les
                gains. Paliers cumulés par vidéo :
              </p>
              <p>• 100 vues atteintes : 100 F CFA</p>
              <p>• 1 000 vues atteintes : 1 000 F CFA</p>
              <p>• 10 000 vues atteintes : 5 000 F CFA</p>
              <p>• Au-delà de 10 000 vues : +0,5 F CFA par vue supplémentaire</p>
              <p>
                Le déblocage définitif des retraits est acquis dès{' '}
                <strong className="text-white">100 abonnés</strong> et{' '}
                <strong className="text-white">50 heures de visualisation</strong>
                . Chaque demande de retrait doit être comprise entre{' '}
                <strong className="text-white">10 000 F et 50 000 F CFA</strong>{' '}
                et ne peut excéder le solde disponible. Une seule demande peut
                être en attente à la fois.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                4. Points Fils
              </h2>
              <p>
                Les Points Fils sont gagnés lorsqu’un autre utilisateur aime vos
                vidéos. Ils{' '}
                <strong className="text-white">
                  ne sont pas convertibles en argent pour le moment
                </strong>{' '}
                et seront prochainement utilisables dans l’application
                Filsproduction.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                5. Modération et suppression
              </h2>
              <p>
                Filsproduction se réserve le droit de supprimer sans préavis
                tout contenu signalé ou contraire aux présentes conditions, de
                refuser un retrait suspect (avec restitution du solde ou
                enquête), et de suspendre tout compte en infraction.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-white">
                6. Contact
              </h2>
              <p>
                Support et modération :{' '}
                <a
                  href="mailto:tanetyf@gmail.com"
                  className="font-semibold text-[#e24a98] underline"
                >
                  tanetyf@gmail.com
                </a>
                .
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
