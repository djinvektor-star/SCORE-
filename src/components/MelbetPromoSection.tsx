import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Copy,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { parseJsonSafe } from '../lib/safeFetchJson';

interface MelbetPromoSectionProps {
  hasVerifiedAccount: boolean;
  accountBlockReason: string | null;
  authToken: string | null;
  phoneToken?: string | null;
  emailToken?: string | null;
  accountPhone?: string | null;
  userEmail: string | null;
  clientId: string;
  compressImage: (file: File) => Promise<{ dataUrl: string; mimeType: string }>;
  onPaymentSubmitted?: () => Promise<void> | void;
  onOpenSettings?: () => void;
}

type StepId = 1 | 2 | 3;

const PROMO_CODE = 'PHA50';

function compressForDualUpload(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Fichier image vide.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * maxDim) / width));
              width = maxDim;
            } else {
              width = Math.max(1, Math.round((width * maxDim) / height));
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.68);
          resolve(compressed.length > 100 ? compressed : rawUrl);
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function PhoneMockupInscription() {
  return (
    <div className="mx-auto w-[196px] rounded-[28px] border-2 border-cyan-400 bg-[#061320] p-3.5 shadow-[0_0_24px_rgba(34,211,238,0.16)]">
      {/* Speaker notch */}
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-600/80" />

      {/* Skeleton input fields */}
      <div className="space-y-2.5">
        <div className="h-5 rounded-md bg-slate-700/45" />
        <div className="h-5 rounded-md bg-slate-700/45" />
        <div className="h-5 rounded-md bg-slate-700/45" />

        {/* Highlighted Promo Input */}
        <div className="pt-1 space-y-1">
          <div className="text-[10px] font-semibold text-slate-300 pl-0.5">
            Promo
          </div>
          <div className="relative flex items-center">
            <div className="w-full rounded-lg border-2 border-emerald-400 bg-[#072622] py-1.5 text-center font-mono text-sm font-extrabold tracking-widest text-emerald-300">
              {PROMO_CODE}
            </div>
            <span
              aria-hidden="true"
              className="absolute -right-5 text-base font-bold text-emerald-400 select-none"
            >
              ←
            </span>
          </div>
        </div>

        {/* Cyan CTA bar */}
        <div className="pt-5 pb-3">
          <div className="h-8 w-full rounded-lg bg-cyan-400" />
        </div>
      </div>
    </div>
  );
}

function PhoneMockupDeposit() {
  return (
    <div className="mx-auto w-[196px] rounded-[28px] border-2 border-cyan-400 bg-[#061320] p-3.5 shadow-[0_0_24px_rgba(34,211,238,0.16)]">
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-600/80" />
      <div className="space-y-3 py-1">
        <div className="rounded-lg bg-[#0B2234] border border-cyan-400/30 p-2.5 text-center space-y-1">
          <div className="text-[10px] font-medium text-slate-400">
            Premier dépôt minimum
          </div>
          <div className="font-mono tabular-nums text-base font-extrabold text-emerald-400">
            3 000 CFA
          </div>
        </div>
        <div className="rounded-lg border border-emerald-400/50 bg-[#072622] px-2.5 py-2 flex items-center justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Code promo</span>
          <span className="font-mono font-extrabold text-emerald-300">
            {PROMO_CODE} · Actif
          </span>
        </div>
        <div className="pt-3 pb-2">
          <div className="h-8 w-full rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-400 flex items-center justify-center text-[11px] font-extrabold text-slate-950">
            Dépôt confirmé
          </div>
        </div>
      </div>
    </div>
  );
}

export function MelbetPromoSection({
  hasVerifiedAccount,
  accountBlockReason,
  authToken,
  phoneToken,
  emailToken,
  accountPhone,
  userEmail,
  clientId,
  compressImage,
  onPaymentSubmitted,
  onOpenSettings,
}: MelbetPromoSectionProps) {
  const [openStep, setOpenStep] = useState<StepId | null>(1);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showExamples, setShowExamples] = useState(false);

  const [melbetId, setMelbetId] = useState('');
  const [cap1Base64, setCap1Base64] = useState('');
  const [cap1Name, setCap1Name] = useState('');
  const [cap2Base64, setCap2Base64] = useState('');
  const [cap2Name, setCap2Name] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleStep = (id: StepId) => {
    setOpenStep((prev) => (prev === id ? null : id));
  };

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(PROMO_CODE);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handlePickCapture = async (
    e: ChangeEvent<HTMLInputElement>,
    slot: 1 | 2
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setResult({ type: 'err', text: 'Image trop volumineuse (max 12 Mo).' });
      return;
    }
    setResult(null);
    try {
      const dataUrl = await compressForDualUpload(file).catch(async () => {
        const fallback = await compressImage(file);
        return fallback.dataUrl;
      });
      if (slot === 1) {
        setCap1Base64(dataUrl);
        setCap1Name(file.name);
      } else {
        setCap2Base64(dataUrl);
        setCap2Name(file.name);
      }
    } catch (err) {
      setResult({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de lire cette capture.',
      });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasVerifiedAccount) {
      setResult({
        type: 'err',
        text:
          accountBlockReason ||
          'Connectez votre compte (WhatsApp ou e-mail) dans Paramètres avant d’envoyer vos captures.',
      });
      return;
    }
    const cleanId = melbetId.trim();
    if (cleanId.length < 4) {
      setResult({
        type: 'err',
        text: 'Veuillez saisir votre numéro d’identifiant MelBet (ID) valide.',
      });
      return;
    }
    if (!cap1Base64) {
      setResult({
        type: 'err',
        text: 'Veuillez ajouter la Capture 1 (inscription MelBet avec le code promo PHA50 et votre ID).',
      });
      return;
    }
    if (!cap2Base64) {
      setResult({
        type: 'err',
        text: 'Veuillez ajouter la Capture 2 (profil MelBet après premier dépôt de 3 000 CFA ou plus).',
      });
      return;
    }

    setSubmitting(true);
    setResult(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-client-id': clientId,
      };
      if (authToken) headers['x-auth-token'] = authToken;
      if (phoneToken) headers['x-phone-token'] = phoneToken;
      if (emailToken) headers['x-email-token'] = emailToken;
      if (accountPhone) headers['x-phone-account'] = accountPhone;

      const res = await fetch('/api/payments/verify-melbet-promo', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          melbetId: cleanId,
          promoCode: PROMO_CODE,
          inscriptionImageBase64: cap1Base64,
          depositImageBase64: cap2Base64,
          accountPhone,
          userEmail,
        }),
      });
      const json = await parseJsonSafe<{ error?: string; aiSummary?: string }>(res);
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);

      setMelbetId('');
      setCap1Base64('');
      setCap1Name('');
      setCap2Base64('');
      setCap2Name('');
      setResult({
        type: 'ok',
        text: `Captures envoyées à l’administrateur · ID MelBet ${cleanId} · Code promo ${PROMO_CODE}. Statut : en attente de validation manuelle.`,
      });

      // Refresh payment list in background so the UI unlocks immediately
      if (onPaymentSubmitted) {
        void Promise.resolve(onPaymentSubmitted()).catch(() => undefined);
      }
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setResult({
        type: 'err',
        text: isTimeout
          ? 'Délai dépassé pendant l’envoi (connexion lente). Vérifiez votre réseau et réessayez.'
          : err instanceof Error
            ? err.message
            : 'Erreur lors de l’envoi de vos captures.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="MelBet Code Promo PHA50"
      className="bg-white dark:bg-[#081523] border border-blue-200 dark:border-white/10 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs"
    >
      {/* Title + Promo Code Copy Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            MelBet · Code promo{' '}
            <span className="font-mono text-emerald-600 dark:text-emerald-400">
              {PROMO_CODE}
            </span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Condition premier dépôt : 3 000 CFA minimum avec le code promo actif.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyCode}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-400/60 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer shrink-0"
        >
          {copiedCode ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Code {PROMO_CODE} copié</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono">Copier {PROMO_CODE}</span>
            </>
          )}
        </button>
      </div>

      {/* Accordion Steps (1 · Inscription, 2 · Dépôt, 3 · Preuves) */}
      <div className="space-y-2.5">
        {/* Step 1: Inscription */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleStep(1)}
            aria-expanded={openStep === 1}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              1 · Inscription
            </span>
            {openStep === 1 ? (
              <Minus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            )}
          </button>

          {openStep === 1 && (
            <div className="px-4 pb-5 pt-1 space-y-4 text-center">
              <PhoneMockupInscription />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xs mx-auto leading-relaxed">
                1 · Ouvre l’inscription MelBet et saisis le code promo{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {PROMO_CODE}
                </strong>
                .
              </p>
            </div>
          )}
        </div>

        {/* Step 2: Dépôt */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleStep(2)}
            aria-expanded={openStep === 2}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              2 · Dépôt
            </span>
            {openStep === 2 ? (
              <Minus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            )}
          </button>

          {openStep === 2 && (
            <div className="px-4 pb-5 pt-1 space-y-4 text-center">
              <PhoneMockupDeposit />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
                2 · Conditions : effectue ton premier dépôt de{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  3 000 CFA
                </strong>{' '}
                minimum avec le code promo MelBet{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {PROMO_CODE}
                </strong>{' '}
                actif.
              </p>
            </div>
          )}
        </div>

        {/* Step 3: Preuves */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleStep(3)}
            aria-expanded={openStep === 3}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              3 · Preuves
            </span>
            {openStep === 3 ? (
              <Minus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            )}
          </button>

          {openStep === 3 && (
            <div className="px-4 pb-4 pt-1 space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Indique ton <strong className="text-slate-900 dark:text-white">numéro d’identifiant (ID) MelBet</strong> exact.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900 dark:text-white">Capture 1 :</strong> écran d’inscription montrant le code promo <strong className="font-mono text-emerald-600 dark:text-emerald-400">{PROMO_CODE}</strong> et ton ID (cache seulement le mot de passe).
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900 dark:text-white">Capture 2 :</strong> profil après premier dépôt montrant le même ID et un solde de <strong className="font-mono text-emerald-600 dark:text-emerald-400">3 000 CFA ou plus</strong>.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Step 4: Upload Form */}
      <form onSubmit={handleSubmit} className="pt-2 space-y-4">
        <div className="flex flex-col items-start gap-2.5">
          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            4. Envoie tes 2 captures
          </h3>
          <button
            type="button"
            onClick={() => setShowExamples(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-[#F4F8FF] dark:bg-[#0D1E2E] hover:border-cyan-400/50 text-xs sm:text-sm font-bold text-slate-900 dark:text-white transition-colors cursor-pointer"
          >
            Voir des exemples
          </button>
        </div>

        {/* Account required warning if not logged in */}
        {!hasVerifiedAccount && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/70 space-y-2 text-xs">
            <div className="font-semibold text-red-700 dark:text-red-300">
              Compte requis pour envoyer vos captures MelBet
            </div>
            <p className="text-red-600 dark:text-red-300/90 leading-relaxed">
              {accountBlockReason}
            </p>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center px-3 py-1.5 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
              >
                Connecter / Vérifier mon compte
              </button>
            )}
          </div>
        )}

        {/* Numéro d'identifiant MelBet (ID) */}
        <div className="space-y-1.5">
          <label
            htmlFor="melbet-id-input"
            className="block text-xs font-bold text-slate-900 dark:text-white"
          >
            Numéro d’identifiant MelBet (ID)
          </label>
          <input
            id="melbet-id-input"
            type="text"
            inputMode="text"
            required
            value={melbetId}
            onChange={(e) => setMelbetId(e.target.value)}
            placeholder="Ex : 104859231"
            className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono rounded-xl bg-[#F4F8FF] dark:bg-[#061320] border border-blue-200 dark:border-white/15 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Capture 1 */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] p-4 space-y-3">
          <div className="space-y-1">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Capture 1 · Ton inscription
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Le code promo <strong className="font-mono">{PROMO_CODE}</strong> ET ton numéro d’identifiant (ID) doivent être bien visibles. Cache seulement le mot de passe.
            </p>
          </div>

          {cap1Base64 ? (
            <div className="rounded-xl border border-emerald-500/45 bg-white dark:bg-[#061320] p-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={cap1Base64}
                  alt="Aperçu Capture 1 inscription MelBet"
                  className="w-14 h-14 rounded-lg object-cover border border-emerald-500/30 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 truncate">
                    Capture 1 ajoutée
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {cap1Name || 'capture-1.jpg'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCap1Base64('');
                  setCap1Name('');
                }}
                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline px-2 py-1 shrink-0 cursor-pointer"
              >
                Retirer
              </button>
            </div>
          ) : (
            <label className="min-h-[112px] w-full rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 bg-white/70 dark:bg-[#061320] hover:border-cyan-400/60 transition-colors flex flex-col items-center justify-center gap-2 p-4 cursor-pointer text-center">
              <Camera className="w-7 h-7 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Ajouter la capture
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handlePickCapture(e, 1)}
                className="sr-only"
              />
            </label>
          )}
        </div>

        {/* Capture 2 */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] p-4 space-y-3">
          <div className="space-y-1">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Capture 2 · Ton profil après dépôt
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Le même ID de compte et le solde (<strong className="font-mono">3 000 CFA ou plus</strong>) doivent être visibles.
            </p>
          </div>

          {cap2Base64 ? (
            <div className="rounded-xl border border-emerald-500/45 bg-white dark:bg-[#061320] p-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={cap2Base64}
                  alt="Aperçu Capture 2 profil dépôt MelBet"
                  className="w-14 h-14 rounded-lg object-cover border border-emerald-500/30 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 truncate">
                    Capture 2 ajoutée
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {cap2Name || 'capture-2.jpg'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCap2Base64('');
                  setCap2Name('');
                }}
                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline px-2 py-1 shrink-0 cursor-pointer"
              >
                Retirer
              </button>
            </div>
          ) : (
            <label className="min-h-[112px] w-full rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 bg-white/70 dark:bg-[#061320] hover:border-cyan-400/60 transition-colors flex flex-col items-center justify-center gap-2 p-4 cursor-pointer text-center">
              <Camera className="w-7 h-7 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Ajouter la capture
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handlePickCapture(e, 2)}
                className="sr-only"
              />
            </label>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitting || !hasVerifiedAccount}
          className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 text-sm font-extrabold tracking-tight transition-colors disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting
            ? 'Envoi à l’administrateur…'
            : 'Envoyer les captures à l’administrateur'}
        </button>

        {result && (
          <div
            className={`p-3.5 rounded-xl text-xs border leading-relaxed ${
              result.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
            }`}
          >
            {result.text}
          </div>
        )}
      </form>

      {/* Examples Modal */}
      {showExamples && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exemples de captures MelBet PHA50"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-white/15 p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Exemples de captures attendues · {PROMO_CODE}
              </h3>
              <button
                type="button"
                onClick={() => setShowExamples(false)}
                aria-label="Fermer les exemples"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-4 space-y-3 text-center">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Exemple Capture 1 · Inscription
                </div>
                <PhoneMockupInscription />
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Code promo <strong className="font-mono">{PROMO_CODE}</strong> et numéro ID bien visibles. Masquez votre mot de passe.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-4 space-y-3 text-center">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Exemple Capture 2 · Dépôt 3 000 CFA
                </div>
                <PhoneMockupDeposit />
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Même ID MelBet et solde affiché à <strong>3 000 CFA ou plus</strong> après votre premier dépôt.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
