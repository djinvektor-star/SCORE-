import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquarePlus, Star, Trash2, X } from 'lucide-react';
import type { UserReviewItem, UserReviewsApiResponse } from '../types/radarMatch';

interface UserReviewsSectionProps {
  apiHeaders?: Record<string, string>;
  isAdmin?: boolean;
}

function getInitials(name: string): string {
  const parts = (name || 'M').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function formatReviewDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const dim = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  return (
    <div className="inline-flex items-center gap-1" aria-label={`${rating} sur 5 étoiles`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${dim} shrink-0 ${
            n <= rating
              ? 'fill-amber-400 text-amber-400'
              : 'fill-transparent text-slate-300 dark:text-slate-600'
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function UserReviewsSection({
  apiHeaders = {},
  isAdmin = false,
}: UserReviewsSectionProps) {
  const [data, setData] = useState<UserReviewsApiResponse>({
    reviews: [],
    totalCount: 0,
    averageRating: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [category, setCategory] = useState<'vip_elite' | 'radar_prediction'>('vip_elite');
  const [authorName, setAuthorName] = useState('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/reviews')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: UserReviewsApiResponse | null) => {
        if (active && json && Array.isArray(json.reviews)) {
          setData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (comment.trim().length < 2) {
      setFeedback({ tone: 'err', text: 'Écrivez un commentaire avant de publier.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...apiHeaders,
        },
        body: JSON.stringify({
          rating,
          category,
          authorName: authorName.trim(),
          title: title.trim(),
          comment: comment.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as UserReviewsApiResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      if (Array.isArray(json.reviews)) {
        setData(json);
      }
      setTitle('');
      setComment('');
      setRating(5);
      setFormOpen(false);
      setFeedback({ tone: 'ok', text: 'Merci ! Votre avis a bien été publié.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Envoi impossible.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: apiHeaders,
      });
      const json = (await res.json().catch(() => ({}))) as UserReviewsApiResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      if (Array.isArray(json.reviews)) {
        setData(json);
      }
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Suppression impossible.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="pt-5 border-t border-blue-100 dark:border-blue-500/20 space-y-4">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Avis des utilisateurs
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {data.totalCount > 0 ? (
              <>
                <StarRow rating={Math.round(data.averageRating)} />
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {data.averageRating.toFixed(1)}/5
                </span>
                <span>
                  ({data.totalCount} {data.totalCount > 1 ? 'avis' : 'avis'})
                </span>
              </>
            ) : (
              <span>VIP Élite &amp; Prédiction Radar · Note de 1 à 5 étoiles</span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((prev) => !prev);
            setFeedback(null);
          }}
          className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
            formOpen
              ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
          }`}
        >
          {formOpen ? (
            <>
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Fermer</span>
            </>
          ) : (
            <>
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Laisser un avis</span>
            </>
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
            feedback.tone === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Review Submission Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-amber-300/60 dark:border-amber-400/30 bg-[#FFFDF5] dark:bg-[#071124] p-4 space-y-3.5"
        >
          {/* Star Picker 1-5 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Votre note ({rating} / 5)
            </label>
            <div className="flex items-center gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`${n} étoile${n > 1 ? 's' : ''}`}
                  aria-pressed={rating >= n}
                  className="p-1.5 rounded-lg hover:bg-amber-400/15 transition-colors"
                >
                  <Star
                    className={`w-7 h-7 transition-transform ${
                      n <= rating
                        ? 'fill-amber-400 text-amber-400 scale-105'
                        : 'fill-transparent text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Category Switcher */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'vip_elite', label: 'VIP Élite' },
                { id: 'radar_prediction', label: 'Prédiction Radar' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategory(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  category === opt.id
                    ? 'bg-amber-400 border-amber-400 text-slate-950'
                    : 'bg-white dark:bg-[#0B172E] border-blue-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              maxLength={40}
              placeholder="Votre prénom ou pseudo (ex: Moussa D.)"
              className="w-full px-3 py-2.5 text-xs rounded-xl bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/25 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Titre court (ex: Analyses très précises)"
              className="w-full px-3 py-2.5 text-xs rounded-xl bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/25 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <textarea
            required
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={420}
            placeholder="Partagez votre avis sur VIP Élite ou les prédictions Radar…"
            className="w-full px-3 py-2.5 text-xs rounded-xl bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/25 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 resize-none"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors disabled:opacity-60"
          >
            {submitting ? 'Publication…' : 'Publier mon avis'}
          </button>
        </form>
      )}

      {/* Horizontal Swipeable Cards Carousel (modeled directly on reference screenshot) */}
      {loading ? (
        <div className="rounded-2xl border border-blue-100 dark:border-blue-500/20 bg-[#F8FAFF] dark:bg-[#071124] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Chargement des avis…
        </div>
      ) : data.reviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-amber-400/25 bg-[#F8FAFF] dark:bg-[#071124] p-6 text-center space-y-2">
          <div className="flex justify-center">
            <StarRow rating={5} size="md" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Aucun avis publié pour le moment
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Soyez le premier à noter <strong className="text-slate-700 dark:text-slate-200">VIP Élite</strong> ou <strong className="text-slate-700 dark:text-slate-200">Prédiction Radar</strong> de 1 à 5 étoiles.
          </p>
        </div>
      ) : (
        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory">
          {data.reviews.map((rev: UserReviewItem) => (
            <article
              key={rev.id}
              className="min-w-[278px] max-w-[320px] shrink-0 snap-start rounded-2xl border border-slate-200 dark:border-amber-400/25 bg-white dark:bg-[#071124] p-5 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-3">
                {/* Stars row + optional admin delete */}
                <div className="flex items-center justify-between gap-2">
                  <StarRow rating={rev.rating} size="md" />
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={deletingId === rev.id}
                      onClick={() => void handleDelete(rev.id)}
                      aria-label="Supprimer cet avis"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Bold headline */}
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {rev.title}
                </h3>

                {/* Quoted comment body */}
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  « {rev.comment} »
                </p>
              </div>

              {/* Author row: circular initials avatar + name + subtitle */}
              <div className="flex items-center gap-3 pt-1">
                <span className="w-10 h-10 rounded-full bg-amber-400/15 dark:bg-amber-400/20 border border-amber-400/40 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {getInitials(rev.authorName)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {rev.authorName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {rev.authorRole}
                    {rev.createdAt ? ` · ${formatReviewDate(rev.createdAt)}` : ''}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
