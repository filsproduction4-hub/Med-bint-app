import { ArrowLeft, Banknote, CheckCircle2, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  createWithdrawalRequestAtomic,
  sanitizePhoneNumber,
} from '../services/withdrawalService';
import type {
  UserProfile,
  WithdrawalOperator,
  WithdrawalRequest,
} from '../types';
import {
  getReadableErrorMessageFR,
  OFFLINE_ERROR_FR,
} from '../utils/errorMessages';
import {
  formatFrancsFR,
  WITHDRAWAL_MAX_CFA,
  WITHDRAWAL_MIN_CFA,
} from '../utils/monetization';

interface WithdrawalModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  hasPendingWithdrawal: boolean;
  onClose: () => void;
  onCreated: (request: WithdrawalRequest) => void;
}

type Step = 'form' | 'confirm';

const OPERATORS: { id: WithdrawalOperator; label: string; color: string }[] = [
  { id: 'MTN', label: 'MTN Mobile Money', color: 'border-amber-400/70 bg-amber-400/12 text-amber-300' },
  { id: 'Airtel', label: 'Airtel Money', color: 'border-red-400/70 bg-red-500/12 text-red-300' },
];

export function WithdrawalModal({
  isOpen,
  profile,
  hasPendingWithdrawal,
  onClose,
  onCreated,
}: WithdrawalModalProps) {
  const [step, setStep] = useState<Step>('form');
  const [amountInput, setAmountInput] = useState('');
  const [operator, setOperator] = useState<WithdrawalOperator>('MTN');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep('form');
    setError(null);
    setSubmitting(false);
    const defaultHolder = profile?.displayName ?? '';
    setAccountHolderName((prev) => prev || defaultHolder);
  }, [isOpen, profile?.displayName]);

  if (!isOpen || !profile) return null;

  const balanceCfa = Math.max(0, profile.balanceCfa);
  const parsedAmount = Math.floor(Number(amountInput.replace(/\s+/g, '')));
  const maxAllowed = Math.min(WITHDRAWAL_MAX_CFA, Math.floor(balanceCfa));

  const validateForm = (): string | null => {
    if (hasPendingWithdrawal) {
      return 'Tu as déjà une demande de retrait en attente.';
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return 'Indique un montant valide en francs CFA.';
    }
    if (balanceCfa < WITHDRAWAL_MIN_CFA) {
      return `Solde insuffisant pour un retrait : il faut au moins ${formatFrancsFR(WITHDRAWAL_MIN_CFA)}.`;
    }
    if (parsedAmount < WITHDRAWAL_MIN_CFA) {
      return `Le montant minimum est de ${formatFrancsFR(WITHDRAWAL_MIN_CFA)}.`;
    }
    if (parsedAmount > WITHDRAWAL_MAX_CFA) {
      return `Le montant maximum est de ${formatFrancsFR(WITHDRAWAL_MAX_CFA)}.`;
    }
    if (parsedAmount > balanceCfa) {
      return 'Solde insuffisant pour un retrait : le montant demandé dépasse ton solde disponible.';
    }
    const cleanPhone = sanitizePhoneNumber(phoneNumber);
    if (cleanPhone.length < 6) {
      return 'Indique un numéro Mobile Money valide.';
    }
    if (accountHolderName.trim().length < 2) {
      return 'Indique le nom complet du titulaire du numéro.';
    }
    return null;
  };

  const handleGoToSummary = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setStep('confirm');
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    const validationErr = validateForm();
    if (validationErr) {
      setError(validationErr);
      setStep('form');
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError(OFFLINE_ERROR_FR);
      setStep('form');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createWithdrawalRequestAtomic({
        profile,
        amountCfa: parsedAmount,
        operator,
        phoneNumber,
        accountHolderName,
      });
      onCreated(created);
    } catch (err) {
      setError(
        getReadableErrorMessageFR(
          err,
          'Impossible d’envoyer ta demande de retrait. Réessaie.'
        )
      );
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-white pt-safe pb-6 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Demande de retrait"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => (step === 'confirm' ? setStep('form') : onClose())}
            aria-label={step === 'confirm' ? 'Modifier la demande' : 'Fermer'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white transition-colors hover:bg-white/14 active:scale-92 disabled:opacity-40"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight text-white">
              {step === 'form' ? 'Retirer mes gains' : 'Confirmation du retrait'}
            </h1>
            <p className="text-[11px] text-white/55">
              Mobile Money · MTN ou Airtel
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label="Fermer la fenêtre de retrait"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8 text-white/75 hover:bg-white/14 hover:text-white disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 no-scrollbar">
        {/* Available balance banner */}
        <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs text-white/60">
              <Banknote className="h-4 w-4 text-[#FF3D47]" />
              Solde disponible
            </span>
            <span className="text-[11px] text-white/50 tabular-nums">
              Min {formatFrancsFR(WITHDRAWAL_MIN_CFA)} · Max{' '}
              {formatFrancsFR(WITHDRAWAL_MAX_CFA)}
            </span>
          </div>
          <p className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white tabular-nums">
            {formatFrancsFR(balanceCfa)}
          </p>
        </div>

        {step === 'form' ? (
          <form onSubmit={handleGoToSummary} className="mt-5 space-y-4">
            {/* Amount */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label
                  htmlFor="withdrawal-amount"
                  className="font-medium text-white/80"
                >
                  Montant à retirer (F CFA)
                </label>
                {maxAllowed >= WITHDRAWAL_MIN_CFA && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountInput(String(maxAllowed));
                      setError(null);
                    }}
                    className="font-semibold text-[#FF3D47] hover:underline"
                  >
                    Max ({formatFrancsFR(maxAllowed)})
                  </button>
                )}
              </div>
              <input
                id="withdrawal-amount"
                type="number"
                inputMode="numeric"
                min={WITHDRAWAL_MIN_CFA}
                max={maxAllowed > 0 ? maxAllowed : WITHDRAWAL_MAX_CFA}
                step={100}
                required
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setError(null);
                }}
                placeholder="Ex. 15000"
                className="h-12 w-full rounded-xl bg-white/8 px-3.5 text-base font-semibold text-white tabular-nums placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
              />
              {balanceCfa < WITHDRAWAL_MIN_CFA && (
                <p className="mt-1.5 text-[11px] text-amber-300">
                  Solde insuffisant pour un retrait : il faut au moins{' '}
                  {formatFrancsFR(WITHDRAWAL_MIN_CFA)}.
                </p>
              )}
            </div>

            {/* Operator selector */}
            <div>
              <p className="mb-1.5 text-xs font-medium text-white/80">
                Opérateur Mobile Money
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {OPERATORS.map((op) => {
                  const selected = operator === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setOperator(op.id)}
                      className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                        selected
                          ? op.color
                          : 'border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/10'
                      }`}
                    >
                      {selected && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                      <span>{op.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Phone number */}
            <div>
              <label
                htmlFor="withdrawal-phone"
                className="mb-1.5 block text-xs font-medium text-white/80"
              >
                Numéro {operator} Mobile Money
              </label>
              <input
                id="withdrawal-phone"
                type="tel"
                required
                maxLength={24}
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  setError(null);
                }}
                placeholder="Ex. +242 06 123 45 67"
                className="h-12 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
              />
            </div>

            {/* Account holder name */}
            <div>
              <label
                htmlFor="withdrawal-holder"
                className="mb-1.5 block text-xs font-medium text-white/80"
              >
                Nom complet du titulaire du numéro
              </label>
              <input
                id="withdrawal-holder"
                type="text"
                required
                maxLength={80}
                value={accountHolderName}
                onChange={(e) => {
                  setAccountHolderName(e.target.value);
                  setError(null);
                }}
                placeholder="Nom tel qu’enregistré chez l’opérateur"
                className="h-12 w-full rounded-xl bg-white/8 px-3.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={hasPendingWithdrawal || balanceCfa < WITHDRAWAL_MIN_CFA}
              className="mt-2 flex h-12 w-full items-center justify-center rounded-xl bg-[#FF3D47] text-sm font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
            >
              Continuer vers le récapitulatif
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="space-y-3 rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
              <h2 className="font-display text-sm font-semibold text-white">
                Vérifie les informations
              </h2>
              <div className="space-y-2.5 border-t border-white/10 pt-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/55">Montant demandé</span>
                  <span className="font-display text-base font-bold text-[#FF3D47] tabular-nums">
                    {formatFrancsFR(parsedAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/55">Opérateur</span>
                  <span className="font-semibold text-white">{operator}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/55">Numéro</span>
                  <span className="font-semibold text-white tabular-nums">
                    {sanitizePhoneNumber(phoneNumber)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/55">Titulaire</span>
                  <span className="font-semibold text-white text-right">
                    {accountHolderName.trim()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
                  <span className="text-white/55">Solde restant après réservation</span>
                  <span className="font-semibold text-white tabular-nums">
                    {formatFrancsFR(Math.max(0, balanceCfa - parsedAmount))}
                  </span>
                </div>
              </div>
            </div>

            <p className="rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-[11px] leading-relaxed text-white/65">
              En confirmant, le montant est immédiatement réservé et déduit de
              ton solde disponible. En cas de refus par l’administration, il te
              sera automatiquement restitué.
            </p>

            {error && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('form')}
                className="h-12 flex-1 rounded-xl bg-white/10 text-sm font-semibold text-white transition-colors hover:bg-white/16 disabled:opacity-40"
              >
                Modifier
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSubmit()}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-sm font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Envoi…</span>
                  </>
                ) : (
                  <span>Confirmer</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
