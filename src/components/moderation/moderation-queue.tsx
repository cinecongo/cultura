'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { formatDateTime, t, type Locale, type StringKey } from '@/lib/i18n';
import type { PendingAnnonce, PendingEvent } from '@/lib/moderation/types';

type Selection = { readonly contentType: 'annonce' | 'event'; readonly id: string };
type Feedback = { readonly kind: 'success' | 'error'; readonly key: StringKey };

const ERROR_KEYS = [
  'moderation.error.generic',
  'moderation.error.reason',
  'moderation.error.motifInterdit',
  'moderation.error.invalid',
  'moderation.error.denied',
  'auth.error.generic',
] as const satisfies readonly StringKey[];

const INPUT_CLASS =
  'type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink';

function knownErrorKey(value: unknown): StringKey {
  return ERROR_KEYS.find((key) => key === value) ?? 'moderation.error.generic';
}

export function ModerationQueue({
  locale,
  annonces,
  events,
}: {
  readonly locale: Locale;
  readonly annonces: readonly PendingAnnonce[];
  readonly events: readonly PendingEvent[];
}) {
  const router = useRouter();
  const [annonceItems, setAnnonceItems] = useState(annonces);
  const [eventItems, setEventItems] = useState(events);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const selectedAnnonce =
    selection?.contentType === 'annonce'
      ? annonceItems.find((item) => item.id === selection.id)
      : undefined;
  const selectedEvent =
    selection?.contentType === 'event'
      ? eventItems.find((item) => item.id === selection.id)
      : undefined;
  const selected = selectedAnnonce ?? selectedEvent;
  const dateLabel = (value: string): string => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : formatDateTime(locale, date);
  };

  function select(next: Selection): void {
    setSelection(next);
    setMotif('');
    setFeedback(null);
  }

  async function decide(action: 'valide' | 'rejete'): Promise<void> {
    if (!selection || busy) return;
    if (action === 'rejete' && motif.trim().length === 0) {
      setFeedback({ kind: 'error', key: 'moderation.error.reason' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentType: selection.contentType,
          contentId: selection.id,
          action,
          ...(action === 'rejete' ? { motif } : {}),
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

      const decided = selection;
      if (decided.contentType === 'annonce') {
        setAnnonceItems((items) => items.filter((item) => item.id !== decided.id));
      } else {
        setEventItems((items) => items.filter((item) => item.id !== decided.id));
      }
      setSelection(null);
      setMotif('');
      setFeedback({
        kind: 'success',
        key: action === 'valide' ? 'moderation.success.valide' : 'moderation.success.rejete',
      });
      router.refresh();
    } catch {
      setFeedback({ kind: 'error', key: 'moderation.error.generic' });
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void decide('rejete');
  }

  return (
    <>
      <p className="type-body mt-3 text-stone">{t(locale, 'moderation.legend')}</p>

      <div className="mt-8 grid gap-8 md:grid-cols-[380px_1fr]">
        <div>
          <section aria-labelledby="moderation-annonces-title">
            <h2 id="moderation-annonces-title" className="type-h2 text-ink">
              {t(locale, 'moderation.section.annonces')}
            </h2>
            <p className="type-meta mt-1 text-stone">
              {t(locale, 'moderation.section.count', { count: annonceItems.length })}
            </p>
            {annonceItems.length === 0 ? (
              <p className="type-body mt-4 text-stone">{t(locale, 'moderation.empty.annonces')}</p>
            ) : (
              <ul className="mt-4 border-t border-line">
                {annonceItems.map((item) => {
                  const active = selection?.contentType === 'annonce' && selection.id === item.id;
                  return (
                    <li key={item.id} className="border-b border-line">
                      <button
                        type="button"
                        data-testid="moderation-annonce"
                        aria-pressed={active}
                        onClick={() => select({ contentType: 'annonce', id: item.id })}
                        className="type-body w-full py-3 text-left"
                      >
                        <span className="type-meta block text-stone">
                          {t(locale, 'moderation.item.annonce')} · {dateLabel(item.createdAt)}
                        </span>
                        <span className="block text-ink">{item.titre}</span>
                        <span className="type-meta block text-stone">{item.acteurNom}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="moderation-events-title" className="mt-8">
            <h2 id="moderation-events-title" className="type-h2 text-ink">
              {t(locale, 'moderation.section.events')}
            </h2>
            <p className="type-meta mt-1 text-stone">
              {t(locale, 'moderation.section.count', { count: eventItems.length })}
            </p>
            {eventItems.length === 0 ? (
              <p className="type-body mt-4 text-stone">{t(locale, 'moderation.empty.events')}</p>
            ) : (
              <ul className="mt-4 border-t border-line">
                {eventItems.map((item) => {
                  const active = selection?.contentType === 'event' && selection.id === item.id;
                  return (
                    <li key={item.id} className="border-b border-line">
                      <button
                        type="button"
                        data-testid="moderation-event"
                        aria-pressed={active}
                        onClick={() => select({ contentType: 'event', id: item.id })}
                        className="type-body w-full py-3 text-left"
                      >
                        <span className="type-meta block text-stone">
                          {t(locale, 'moderation.item.event')} · {dateLabel(item.createdAt)}
                        </span>
                        <span className="block text-ink">{item.titre}</span>
                        <span className="type-meta block text-stone">{item.ville}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <section
          aria-labelledby="moderation-preview-title"
          className="border-t border-line pt-8 md:border-t-0 md:border-l md:pt-0 md:pl-8"
        >
          <h2 id="moderation-preview-title" className="type-h2 text-ink">
            {t(locale, 'moderation.preview.title')}
          </h2>

          {feedback ? (
            <p
              role={feedback.kind === 'success' ? 'status' : 'alert'}
              data-testid="moderation-feedback"
              className={`type-body mt-4 ${feedback.kind === 'success' ? 'text-ink' : 'text-terracotta-text'}`}
            >
              {t(locale, feedback.key)}
            </p>
          ) : null}

          {!selected ? (
            <p className="type-body mt-4 text-stone">{t(locale, 'moderation.preview.empty')}</p>
          ) : (
            <>
              <h3 className="type-body-lg mt-4 text-ink">{selected.titre}</h3>
              <dl className="type-body mt-4">
                <dt className="type-meta text-stone">{t(locale, 'moderation.field.acteur')}</dt>
                <dd className="mb-3">{selected.acteurNom}</dd>
                <dt className="type-meta text-stone">
                  <span
                    data-testid="moderation-status-dot"
                    aria-hidden="true"
                    className="mr-2 inline-block h-2 w-2 rounded-full bg-ochre align-middle"
                  />
                  {t(locale, 'moderation.status.enAttente')}
                </dt>
                <dd className="mb-3">{dateLabel(selected.createdAt)}</dd>
                {'format' in selected ? (
                  <>
                    <dt className="type-meta text-stone">{t(locale, 'moderation.field.format')}</dt>
                    <dd className="mb-3">{selected.format}</dd>
                    <dt className="type-meta text-stone">{t(locale, 'moderation.field.langue')}</dt>
                    <dd className="mb-3">{selected.langue}</dd>
                    <dt className="type-meta text-stone">
                      {t(locale, 'moderation.field.contenu')}
                    </dt>
                    <dd className="mb-3 whitespace-pre-line">{selected.contenu}</dd>
                  </>
                ) : (
                  <>
                    <dt className="type-meta text-stone">{t(locale, 'moderation.field.date')}</dt>
                    <dd className="mb-3">{dateLabel(selected.dateEvent)}</dd>
                    <dt className="type-meta text-stone">{t(locale, 'moderation.field.ville')}</dt>
                    <dd className="mb-3">
                      {selected.commune} · {selected.ville}
                    </dd>
                    <dt className="type-meta text-stone">
                      {t(locale, 'moderation.field.contenu')}
                    </dt>
                    <dd className="mb-3 whitespace-pre-line">{selected.description}</dd>
                  </>
                )}
              </dl>

              <form onSubmit={onSubmit} className="mt-8 border-t border-line pt-8">
                <label htmlFor="moderation-motif" className="type-body text-ink">
                  {t(locale, 'moderation.reason.label')}
                </label>
                <p id="moderation-motif-hint" className="type-meta mt-2 text-stone">
                  {t(locale, 'moderation.reason.hint')}
                </p>
                <textarea
                  id="moderation-motif"
                  data-testid="moderation-motif"
                  className={`${INPUT_CLASS} min-h-24`}
                  maxLength={1000}
                  value={motif}
                  onChange={(event) => setMotif(event.target.value)}
                  aria-describedby="moderation-motif-hint"
                />

                <div className="mt-6 flex flex-wrap gap-4">
                  <button
                    type="button"
                    data-testid="moderation-validate"
                    disabled={busy}
                    onClick={() => void decide('valide')}
                    className="type-body min-h-12 rounded-control bg-ink px-5 text-paper disabled:opacity-60"
                  >
                    {t(locale, 'moderation.action.valider')}
                  </button>
                  <button
                    type="submit"
                    data-testid="moderation-reject"
                    disabled={busy}
                    className="type-body min-h-12 rounded-control border border-line bg-paper px-5 text-ink disabled:opacity-60"
                  >
                    {t(locale, 'moderation.action.refuser')}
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
