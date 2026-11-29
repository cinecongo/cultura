'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import type { ActorForVerification } from '@/lib/actor-verification/types';
import { formatDateTime, t, type Locale, type StringKey } from '@/lib/i18n';

import { VerifiedBadge } from './verified-badge';

type Feedback = { readonly kind: 'success' | 'error'; readonly key: StringKey };

const ERROR_KEYS = [
  'actorVerification.error.generic',
  'actorVerification.error.reason',
  'actorVerification.error.motifInterdit',
  'actorVerification.error.invalid',
  'actorVerification.error.denied',
  'auth.error.generic',
] as const satisfies readonly StringKey[];

const INPUT_CLASS =
  'type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink';

function knownErrorKey(value: unknown): StringKey {
  return ERROR_KEYS.find((key) => key === value) ?? 'actorVerification.error.generic';
}

export function ActorVerificationList({
  locale,
  acteurs,
}: {
  readonly locale: Locale;
  readonly acteurs: readonly ActorForVerification[];
}) {
  const router = useRouter();
  const [selection, setSelection] = useState<string | null>(null);
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Aucun état dérivé n'est fabriqué côté client : `router.refresh()` relit
  // les données serveur, y compris `verified_at` produit par `pg_catalog.now()`.
  const items = acteurs;
  const selected = items.find((item) => item.id === selection);

  function select(id: string): void {
    setSelection(id);
    setMotif('');
    setFeedback(null);
  }

  async function decide(verified: boolean): Promise<void> {
    if (!selection || busy) return;
    if (!verified && motif.trim().length === 0) {
      setFeedback({ kind: 'error', key: 'actorVerification.error.reason' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/actor-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: selection,
          verified,
          ...(verified ? {} : { motif }),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const raw =
          typeof payload === 'object' && payload !== null && 'errorKey' in payload
            ? String((payload as { readonly errorKey: unknown }).errorKey)
            : '';
        setFeedback({ kind: 'error', key: knownErrorKey(raw) });
        return;
      }

      setMotif('');
      setFeedback({
        kind: 'success',
        key: verified ? 'actorVerification.success.verify' : 'actorVerification.success.revoke',
      });
      router.refresh();
    } catch {
      setFeedback({ kind: 'error', key: 'actorVerification.error.generic' });
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void decide(false);
  }

  return (
    <>
      <p className="type-body mt-3 text-stone">{t(locale, 'actorVerification.lead')}</p>

      <div className="mt-8 grid gap-8 md:grid-cols-[380px_1fr]">
        <section aria-label={t(locale, 'actorVerification.title')}>
          {items.length === 0 ? (
            <p className="type-body mt-4 text-stone">{t(locale, 'actorVerification.empty')}</p>
          ) : (
            <ul className="mt-4 border-t border-line">
              {items.map((item) => {
                const active = selection === item.id;
                return (
                  <li key={item.id} className="border-b border-line">
                    <button
                      type="button"
                      data-testid="actor-verification-item"
                      aria-pressed={active}
                      onClick={() => select(item.id)}
                      className={`type-body w-full border-l-2 py-3 pl-3 text-left ${
                        active
                          ? 'border-terracotta bg-sand text-ink'
                          : 'border-transparent text-ink'
                      }`}
                    >
                      <span className="block text-ink">{item.nom}</span>
                      <span className="type-meta block text-stone">
                        {item.type} · {item.ville}
                      </span>
                      <span className="mt-1 block">
                        <VerifiedBadge
                          locale={locale}
                          verified={item.verified}
                          testId="actor-verification-list-seal"
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="actor-verification-detail-title"
          className="border-t border-line pt-8 md:border-t-0 md:border-l md:pt-0 md:pl-8"
        >
          <h3 id="actor-verification-detail-title" className="type-h2 text-ink">
            {t(locale, 'moderation.preview.title')}
          </h3>

          {feedback ? (
            <p
              role={feedback.kind === 'success' ? 'status' : 'alert'}
              data-testid="actor-verification-feedback"
              className={`type-body mt-4 ${feedback.kind === 'success' ? 'text-ink' : 'text-terracotta-text'}`}
            >
              {t(locale, feedback.key)}
            </p>
          ) : null}

          {!selected ? (
            <p className="type-body mt-4 text-stone">{t(locale, 'moderation.preview.empty')}</p>
          ) : (
            <>
              <h4 className="type-body-lg mt-4 text-ink">{selected.nom}</h4>
              <ActorVerificationFacts locale={locale} selected={selected} />

              <form onSubmit={onSubmit} className="mt-8 border-t border-line pt-8">
                <label htmlFor="actor-verification-motif" className="type-body text-ink">
                  {t(locale, 'actorVerification.reason.label')}
                </label>
                <p id="actor-verification-motif-hint" className="type-meta mt-2 text-stone">
                  {t(locale, 'actorVerification.reason.hint')}
                </p>
                <textarea
                  id="actor-verification-motif"
                  data-testid="actor-verification-motif"
                  className={`${INPUT_CLASS} min-h-24`}
                  maxLength={1000}
                  value={motif}
                  onChange={(event) => setMotif(event.target.value)}
                  aria-describedby="actor-verification-motif-hint"
                />

                <div className="mt-6 flex flex-wrap gap-4">
                  <button
                    type="button"
                    data-testid="actor-verification-verify"
                    disabled={busy || selected.verified}
                    onClick={() => void decide(true)}
                    className="type-body min-h-12 rounded-control bg-ink px-5 text-paper disabled:opacity-60"
                  >
                    {t(locale, 'actorVerification.action.verify')}
                  </button>
                  <button
                    type="submit"
                    data-testid="actor-verification-revoke"
                    disabled={busy || !selected.verified}
                    className="type-body min-h-12 rounded-control border border-line bg-paper px-5 text-ink disabled:opacity-60"
                  >
                    {t(locale, 'actorVerification.action.revoke')}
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

/** Faits d'une fiche sélectionnée, rendus à l'identique côté serveur et client. */
export function ActorVerificationFacts({
  locale,
  selected,
}: {
  readonly locale: Locale;
  readonly selected: ActorForVerification;
}) {
  const date = selected.verifiedAt ? new Date(selected.verifiedAt) : null;
  const dateLabel = date && !Number.isNaN(date.getTime()) ? formatDateTime(locale, date) : '';

  return (
    <dl className="type-body mt-4">
      <dt className="type-meta text-stone">{t(locale, 'moderation.field.acteur')}</dt>
      <dd className="mb-3">{selected.type}</dd>
      <dt className="type-meta text-stone">{t(locale, 'moderation.field.ville')}</dt>
      <dd className="mb-3">{selected.ville}</dd>
      <dt className="type-meta text-stone">{t(locale, 'actorVerification.status.label')}</dt>
      <dd className="mb-3">
        <VerifiedBadge
          locale={locale}
          verified={selected.verified}
          testId="actor-verification-seal"
        />
      </dd>
      {selected.verified && dateLabel ? (
        <>
          <dt className="type-meta text-stone">{t(locale, 'actorVerification.date.label')}</dt>
          <dd className="mb-3">{dateLabel}</dd>
        </>
      ) : null}
    </dl>
  );
}
