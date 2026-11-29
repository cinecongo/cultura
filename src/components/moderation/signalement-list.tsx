'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { formatDateTime, t, tp, type Locale, type PluralKey, type StringKey } from '@/lib/i18n';
import type { SignalementItem } from '@/lib/signalement/types';

type Feedback = {
  readonly kind: 'success' | 'error';
  readonly key: StringKey | PluralKey;
  readonly count?: number;
};

const ERROR_KEYS = [
  'signalement.error.generic',
  'signalement.error.invalid',
  'signalement.error.denied',
  'signalement.error.reason',
  'signalement.error.cible',
  'signalement.error.creation',
  'auth.error.generic',
  'auth.error.tooManyRequests',
] as const satisfies readonly (StringKey | PluralKey)[];

const INPUT_CLASS = 'type-body mt-2 min-h-12 w-full rounded-control bg-paper px-3 text-ink';

/** Délai par défaut du scope `signalementTraitement` si le serveur ne le fournit pas. */
const RETRY_SECONDS = 60;

function knownError(payload: unknown): Feedback {
  const raw =
    typeof payload === 'object' && payload !== null && 'errorKey' in payload
      ? String((payload as { readonly errorKey: unknown }).errorKey)
      : '';
  const key = ERROR_KEYS.find((candidate) => candidate === raw) ?? 'signalement.error.generic';
  if (key !== 'auth.error.tooManyRequests') return { kind: 'error', key };
  const count =
    typeof payload === 'object' && payload !== null && 'count' in payload
      ? (payload as { readonly count: unknown }).count
      : null;
  return {
    kind: 'error',
    key,
    count: typeof count === 'number' ? count : RETRY_SECONDS,
  };
}

function feedbackText(locale: Locale, feedback: Feedback): string {
  return feedback.key === 'auth.error.tooManyRequests'
    ? tp(locale, feedback.key as PluralKey, feedback.count ?? RETRY_SECONDS)
    : t(locale, feedback.key as StringKey);
}

export function SignalementList({
  locale,
  signalements,
}: {
  readonly locale: Locale;
  readonly signalements: readonly SignalementItem[];
}) {
  const router = useRouter();
  const [selection, setSelection] = useState<string | null>(null);
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);

  // Le bouton est démonté par `router.refresh()` : on déplace le focus vers le
  // message de succès pour que la décision soit annoncée sans perte de repère.
  useEffect(() => {
    if (feedback?.kind === 'success') feedbackRef.current?.focus();
  }, [feedback]);

  const selected = signalements.find((item) => item.id === selection);
  const reasonInvalid = feedback?.kind === 'error' && feedback.key === 'signalement.error.reason';

  function select(id: string): void {
    setSelection(id);
    setMotif('');
    setFeedback(null);
  }

  async function traiter(): Promise<void> {
    if (!selection || busy) return;
    if (motif.trim().length === 0) {
      setFeedback({ kind: 'error', key: 'signalement.error.reason' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/signalements/traiter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalementId: selection, motif }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setFeedback(knownError(payload));
        return;
      }

      setMotif('');
      setSelection(null);
      setFeedback({ kind: 'success', key: 'signalement.success.traite' });
      router.refresh();
    } catch {
      setFeedback({ kind: 'error', key: 'signalement.error.generic' });
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void traiter();
  }

  return (
    <>
      <p className="type-body mt-3 text-stone">{t(locale, 'signalement.lead')}</p>

      <div className="mt-8 grid gap-8 md:grid-cols-[380px_1fr]">
        <section aria-label={t(locale, 'signalement.title')}>
          {signalements.length === 0 ? (
            <p className="type-body mt-4 text-stone">{t(locale, 'signalement.empty')}</p>
          ) : (
            <ul className="mt-4 border-t border-line">
              {signalements.map((item) => {
                const active = selection === item.id;
                return (
                  <li key={item.id} className="border-b border-line">
                    <button
                      type="button"
                      data-testid="signalement-item"
                      aria-pressed={active}
                      onClick={() => select(item.id)}
                      className={`type-body w-full border-l-2 py-3 pl-3 text-left ${
                        active
                          ? 'border-terracotta bg-sand text-ink'
                          : 'border-transparent text-ink'
                      }`}
                    >
                      <span className="block text-ink">
                        {item.cibleTitre || t(locale, 'signalement.cible.indisponible')}
                      </span>
                      <span className="type-meta mt-1 block text-stone">
                        <span
                          aria-hidden="true"
                          className="mr-2 inline-block h-2 w-2 rounded-full bg-ochre"
                        />
                        {t(locale, 'signalement.status.ouvert')} ·{' '}
                        {t(
                          locale,
                          item.contentType === 'annonce'
                            ? 'signalement.item.annonce'
                            : 'signalement.item.event',
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="signalement-detail-title"
          className="border-t border-line pt-8 md:border-t-0 md:border-l md:pt-0 md:pl-8"
        >
          <h3 id="signalement-detail-title" className="type-h2 text-ink">
            {t(locale, 'moderation.preview.title')}
          </h3>

          {feedback ? (
            <p
              id="signalement-feedback"
              ref={feedbackRef}
              tabIndex={-1}
              role={feedback.kind === 'success' ? 'status' : 'alert'}
              data-testid="signalement-feedback"
              className={`type-body mt-4 ${feedback.kind === 'success' ? 'text-ink' : 'text-terracotta-text'}`}
            >
              {feedbackText(locale, feedback)}
            </p>
          ) : null}

          {!selected ? (
            <p className="type-body mt-4 text-stone">{t(locale, 'moderation.preview.empty')}</p>
          ) : (
            <>
              <h4 className="type-body-lg mt-4 text-ink">
                {selected.cibleTitre || t(locale, 'signalement.cible.indisponible')}
              </h4>
              <dl className="type-body mt-4">
                <dt className="type-meta text-stone">{t(locale, 'signalement.field.type')}</dt>
                <dd className="mb-3">
                  {t(
                    locale,
                    selected.contentType === 'annonce'
                      ? 'signalement.item.annonce'
                      : 'signalement.item.event',
                  )}
                </dd>
                <dt className="type-meta text-stone">{t(locale, 'signalement.field.motif')}</dt>
                <dd className="mb-3">{selected.motif}</dd>
                <dt className="type-meta text-stone">{t(locale, 'signalement.field.date')}</dt>
                <dd className="mb-3">{formatDateTime(locale, new Date(selected.createdAt))}</dd>
              </dl>

              <form onSubmit={onSubmit} className="mt-8 border-t border-line pt-8">
                <label htmlFor="signalement-traitement-motif" className="type-body text-ink">
                  {t(locale, 'signalement.reason.label')}
                </label>
                <p id="signalement-traitement-hint" className="type-meta mt-2 text-stone">
                  {t(locale, 'signalement.reason.hint')}
                </p>
                <textarea
                  id="signalement-traitement-motif"
                  data-testid="signalement-traitement-motif"
                  className={`${INPUT_CLASS} min-h-24 border ${reasonInvalid ? 'border-terracotta-text' : 'border-line'}`}
                  maxLength={1000}
                  value={motif}
                  onChange={(event) => setMotif(event.target.value)}
                  aria-invalid={reasonInvalid}
                  aria-describedby={
                    reasonInvalid
                      ? 'signalement-traitement-hint signalement-feedback'
                      : 'signalement-traitement-hint'
                  }
                  required
                />
                <div className="mt-6">
                  <button
                    type="submit"
                    data-testid="signalement-traiter"
                    disabled={busy}
                    className="type-body min-h-12 rounded-control bg-ink px-5 text-paper disabled:opacity-60"
                  >
                    {t(locale, 'signalement.action.traiter')}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </>
  );
}
