'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import {
  eventFeedbackFrom,
  eventFeedbackText,
  eventFieldFor,
  type EventFeedback,
} from '@/lib/event/feedback';
import { EVENT_LANGUES, LANGUAGE_KEYS, type EventLangue } from '@/lib/event/keys';
import { formatDate, formatKz, formatTime, t, tp, type Locale, type StringKey } from '@/lib/i18n';

type FormState = {
  langue: EventLangue;
  titre: string;
  description: string;
  date: string;
  heure: string;
  date_fin: string;
  heure_fin: string;
  ville: string;
  commune: string;
  quartier: string;
  lieu: string;
  categorie_id: string;
  gratuit: boolean;
  prix_kz: string;
  prix: string;
  contact: string;
};

type SimilarEvent = {
  readonly id: string;
  readonly titre: string;
  readonly date_event: string;
  readonly ville: string;
};

const INPUT_CLASS =
  'type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink';

function initialState(locale: Locale): FormState {
  return {
    langue: locale === 'pt' || locale === 'fr' || locale === 'en' ? locale : 'pt',
    titre: '',
    description: '',
    date: '',
    heure: '',
    date_fin: '',
    heure_fin: '',
    ville: '',
    commune: '',
    quartier: '',
    lieu: '',
    categorie_id: '',
    gratuit: false,
    prix_kz: '',
    prix: '',
    contact: '',
  };
}

/**
 * Formulaire P4.3 : la date et l'heure sont saisies dans le fuseau de Luanda.
 * Un doublon est un avertissement : la confirmation déclenche une seconde
 * soumission, sans écriture de signalement (ADR-011 §5).
 */
export function EventCreateForm({
  locale,
  villes,
  communes,
  categories,
  acteurNom,
}: {
  readonly locale: Locale;
  readonly villes: readonly string[];
  readonly communes: readonly string[];
  readonly categories: readonly { readonly id: string; readonly nom: string }[];
  readonly acteurNom: string;
}) {
  const [state, setState] = useState<FormState>(() => initialState(locale));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<EventFeedback | null>(null);
  const [done, setDone] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [duplicates, setDuplicates] = useState<readonly SimilarEvent[] | null>(null);

  // Marqueur de montage attendu par les parcours e2e avant tout remplissage.
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof FormState>(field: K, value: FormState[K]): void {
    setState((current) => ({ ...current, [field]: value }));
  }

  function fieldError(field: string): string | null {
    if (!error) return null;
    if (eventFieldFor(error.key) !== field) return null;
    return eventFeedbackText(locale, error);
  }

  function describedBy(field: string, hintId?: string): string | undefined {
    const ids = [hintId, fieldError(field) ? `event-${field}-error` : undefined].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : undefined;
  }

  function errorNode(field: string): ReactNode {
    const message = fieldError(field);
    return message ? (
      <p id={`event-${field}-error`} role="alert" className="type-body mt-2 text-terracotta-text">
        {message}
      </p>
    ) : null;
  }

  function textField(
    field: keyof FormState,
    labelKey: StringKey,
    options: {
      readonly hintId?: string;
      readonly maxLength?: number;
      readonly multiline?: boolean;
      readonly optional?: boolean;
    } = {},
  ) {
    const value = state[field];
    const common = {
      id: `event-${field}`,
      name: field,
      required: !options.optional,
      maxLength: options.maxLength ?? 200,
      value: String(value),
      onChange: (event: { target: { value: string } }) => update(field, event.target.value),
      'aria-invalid': fieldError(field) ? (true as const) : undefined,
      'aria-describedby': describedBy(field, options.hintId),
      className: `${INPUT_CLASS}${options.multiline ? ' py-3' : ''}`,
    };
    return (
      <div>
        <label htmlFor={common.id} className="type-body block text-ink">
          {t(locale, labelKey)}
        </label>
        {options.multiline ? <textarea {...common} rows={4} /> : <input {...common} type="text" />}
        {errorNode(field)}
      </div>
    );
  }

  function dateField(field: 'date' | 'date_fin', labelKey: StringKey, hintId?: string) {
    return (
      <div>
        <label htmlFor={`event-${field}`} className="type-body block text-ink">
          {t(locale, labelKey)}
        </label>
        <input
          id={`event-${field}`}
          name={field}
          type="date"
          required={field === 'date'}
          value={state[field]}
          onChange={(event) => update(field, event.target.value)}
          aria-invalid={fieldError(field) ? true : undefined}
          aria-describedby={describedBy(field, hintId)}
          className={INPUT_CLASS}
        />
        {errorNode(field)}
      </div>
    );
  }

  function timeField(field: 'heure' | 'heure_fin', labelKey: StringKey, hintId?: string) {
    return (
      <div>
        <label htmlFor={`event-${field}`} className="type-body block text-ink">
          {t(locale, labelKey)}
        </label>
        <input
          id={`event-${field}`}
          name={field}
          type="time"
          required={field === 'heure'}
          value={state[field]}
          onChange={(event) => update(field, event.target.value)}
          aria-invalid={fieldError(field) ? true : undefined}
          aria-describedby={describedBy(field, hintId)}
          className={INPUT_CLASS}
        />
        {errorNode(field)}
      </div>
    );
  }

  function body(confirmation: boolean): Record<string, unknown> {
    return {
      titre: state.titre,
      ...(state.description ? { description: state.description } : {}),
      date: state.date,
      heure: state.heure,
      ...(state.date_fin ? { date_fin: state.date_fin } : {}),
      ...(state.heure_fin ? { heure_fin: state.heure_fin } : {}),
      ville: state.ville,
      commune: state.commune,
      quartier: state.quartier,
      lieu: state.lieu,
      categorie_id: state.categorie_id,
      gratuit: state.gratuit,
      prix_kz: state.gratuit ? 0 : Number(state.prix_kz),
      ...(!state.gratuit && state.prix ? { prix: state.prix } : {}),
      contact: state.contact,
      langue: state.langue,
      confirmation,
    };
  }

  async function send(confirmation: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/evenements', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body(confirmation)),
      });
      if (!response.ok) {
        setError(eventFeedbackFrom(await response.json().catch(() => null)));
        setDuplicates(null);
        return;
      }
      const payload: unknown = await response.json().catch(() => null);
      if (
        typeof payload === 'object' &&
        payload !== null &&
        'status' in payload &&
        payload.status === 'duplicate' &&
        'candidates' in payload &&
        Array.isArray(payload.candidates)
      ) {
        setDuplicates(payload.candidates as readonly SimilarEvent[]);
        return;
      }
      setDuplicates(null);
      setDone(true);
    } catch {
      setError({ key: 'auth.error.generic' });
      setDuplicates(null);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    await send(false);
  }

  if (done) {
    return (
      <section aria-labelledby="event-success" className="mt-8 border-t border-line pt-8">
        <div role="status" aria-live="polite">
          <h2 id="event-success" className="type-h2 text-ink">
            {t(locale, 'eventCreate.success.title')}
          </h2>
        </div>
        <p className="type-body mt-3 text-stone">{t(locale, 'eventCreate.success.lead')}</p>
        <button
          type="button"
          onClick={() => {
            setState(initialState(locale));
            setDone(false);
          }}
          className="text-link mt-4"
        >
          {t(locale, 'eventCreate.success.action')}
        </button>
      </section>
    );
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      data-hydrated={hydrated ? 'true' : undefined}
      className="mt-8 border-t border-line pt-8"
    >
      <fieldset disabled={busy} className="flex flex-col gap-6">
        <legend className="type-body text-stone">{t(locale, 'eventCreate.legend.required')}</legend>

        {error && !eventFieldFor(error.key) ? (
          <section aria-labelledby="event-error" className="border border-line p-4">
            <h2
              id="event-error"
              role="alert"
              aria-live="assertive"
              className="type-body text-terracotta-text"
            >
              {t(locale, 'eventCreate.error.title')}
            </h2>
            <p className="type-body mt-2 text-terracotta-text">
              {eventFeedbackText(locale, error)}
            </p>
            <p className="type-body mt-2 text-stone">{t(locale, 'eventCreate.error.lead')}</p>
            <button type="submit" className="text-link mt-2">
              {t(locale, 'eventCreate.error.retry')}
            </button>
          </section>
        ) : null}

        {duplicates ? (
          <section aria-labelledby="event-duplicate" className="border border-line p-4">
            <h2 id="event-duplicate" role="alert" className="type-h2 text-ink">
              {t(locale, 'eventCreate.duplicate.title')}
            </h2>
            <p className="type-body mt-2 text-stone" aria-live="polite">
              {tp(locale, 'eventCreate.duplicate.count', duplicates.length)}
            </p>
            <ul className="type-body mt-2 text-ink">
              {duplicates.map((candidate) => (
                <li key={candidate.id}>
                  {candidate.titre} — {formatDate(locale, new Date(candidate.date_event))}{' '}
                  {formatTime(locale, new Date(candidate.date_event))} — {candidate.ville}
                </li>
              ))}
            </ul>
            <p className="type-body mt-2 text-stone">{t(locale, 'eventCreate.duplicate.lead')}</p>
            <div className="mt-4 flex flex-wrap gap-4">
              <button type="button" onClick={() => void send(true)} className="text-link">
                {t(locale, 'eventCreate.duplicate.confirm')}
              </button>
              <button type="button" onClick={() => setDuplicates(null)} className="text-link">
                {t(locale, 'eventCreate.duplicate.back')}
              </button>
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-6" aria-busy={busy ? true : undefined}>
          <h2 className="type-h2 text-ink">{t(locale, 'eventCreate.fieldset.details')}</h2>

          <div>
            <p id="event-acteur-hint" className="type-body text-stone">
              {t(locale, 'eventCreate.hint.acteur')}
            </p>
            <p className="type-body mt-1 text-ink">{acteurNom}</p>
          </div>

          {textField('titre', 'eventCreate.field.titre', { maxLength: 200 })}
          {textField('description', 'eventCreate.field.description', {
            maxLength: 5000,
            multiline: true,
            optional: true,
          })}

          {dateField('date', 'eventCreate.field.date', 'event-date-hint')}
          {timeField('heure', 'eventCreate.field.heure')}
          <p id="event-date-hint" className="type-body text-stone">
            {t(locale, 'eventCreate.hint.date')}
          </p>

          {dateField('date_fin', 'eventCreate.field.dateFin', 'event-date-fin-hint')}
          {timeField('heure_fin', 'eventCreate.field.heureFin', 'event-date-fin-hint')}
          <p id="event-date-fin-hint" className="type-body text-stone">
            {t(locale, 'eventCreate.hint.dateFin')}
          </p>

          <div>
            <label htmlFor="event-ville" className="type-body block text-ink">
              {t(locale, 'eventCreate.field.ville')}
            </label>
            <select
              id="event-ville"
              name="ville"
              required
              value={state.ville}
              onChange={(event) => update('ville', event.target.value)}
              aria-invalid={fieldError('ville') ? true : undefined}
              aria-describedby={describedBy('ville')}
              className={INPUT_CLASS}
            >
              <option value="">{t(locale, 'eventCreate.option.chooseVille')}</option>
              {villes.map((ville) => (
                <option key={ville} value={ville}>
                  {ville}
                </option>
              ))}
            </select>
            {errorNode('ville')}
          </div>

          <div>
            <label htmlFor="event-commune" className="type-body block text-ink">
              {t(locale, 'eventCreate.field.commune')}
            </label>
            <select
              id="event-commune"
              name="commune"
              required
              value={state.commune}
              onChange={(event) => update('commune', event.target.value)}
              aria-invalid={fieldError('commune') ? true : undefined}
              aria-describedby={describedBy('commune')}
              className={INPUT_CLASS}
            >
              <option value="">{t(locale, 'eventCreate.option.chooseCommune')}</option>
              {communes.map((commune) => (
                <option key={commune} value={commune}>
                  {commune}
                </option>
              ))}
            </select>
            {errorNode('commune')}
          </div>

          {textField('quartier', 'eventCreate.field.quartier', { maxLength: 80 })}
          {textField('lieu', 'eventCreate.field.lieu', { maxLength: 120 })}

          <div>
            <label htmlFor="event-categorie_id" className="type-body block text-ink">
              {t(locale, 'eventCreate.field.categorie')}
            </label>
            <select
              id="event-categorie_id"
              name="categorie_id"
              required
              value={state.categorie_id}
              onChange={(event) => update('categorie_id', event.target.value)}
              aria-invalid={fieldError('categorie_id') ? true : undefined}
              aria-describedby={describedBy('categorie_id')}
              className={INPUT_CLASS}
            >
              <option value="">{t(locale, 'eventCreate.option.chooseCategorie')}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nom}
                </option>
              ))}
            </select>
            {errorNode('categorie_id')}
          </div>

          <div>
            <label htmlFor="event-gratuit" className="type-body flex items-center gap-3 text-ink">
              <input
                id="event-gratuit"
                name="gratuit"
                type="checkbox"
                checked={state.gratuit}
                onChange={(event) => {
                  const gratuit = event.target.checked;
                  setState((current) => ({
                    ...current,
                    gratuit,
                    ...(gratuit ? { prix_kz: '0', prix: '' } : {}),
                  }));
                }}
                className="min-h-12 min-w-12 shrink-0"
              />
              {t(locale, 'eventCreate.field.gratuit')}
            </label>
          </div>

          {!state.gratuit ? (
            <>
              <div>
                <label htmlFor="event-prix_kz" className="type-body block text-ink">
                  {t(locale, 'eventCreate.field.prixKz')}
                </label>
                <input
                  id="event-prix_kz"
                  name="prix_kz"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={state.prix_kz}
                  onChange={(event) => update('prix_kz', event.target.value)}
                  aria-invalid={fieldError('prix_kz') ? true : undefined}
                  aria-describedby={describedBy('prix_kz', 'event-prix-kz-hint')}
                  className={INPUT_CLASS}
                />
                <p id="event-prix-kz-hint" className="type-body mt-2 text-stone">
                  {t(locale, 'eventCreate.hint.prixKz')}
                </p>
                {errorNode('prix_kz')}
              </div>
              {textField('prix', 'eventCreate.field.prix', {
                maxLength: 200,
                optional: true,
                hintId: 'event-prix-hint',
              })}
              <p id="event-prix-hint" className="type-body text-stone">
                {t(locale, 'eventCreate.hint.prix')}
              </p>
              {state.prix_kz !== '' && Number(state.prix_kz) > 0 ? (
                <p className="type-body text-ink" aria-live="polite">
                  {t(locale, 'eventCreate.preview.prix', {
                    montant: formatKz(locale, Number(state.prix_kz)),
                  })}
                </p>
              ) : null}
            </>
          ) : null}

          {textField('contact', 'eventCreate.field.contact', {
            maxLength: 200,
            hintId: 'event-contact-hint',
          })}
          <p id="event-contact-hint" className="type-body text-stone">
            {t(locale, 'eventCreate.hint.contact')}
          </p>

          <div>
            <label htmlFor="event-langue" className="type-body block text-ink">
              {t(locale, 'eventCreate.field.langue')}
            </label>
            <select
              id="event-langue"
              name="langue"
              required
              value={state.langue}
              onChange={(event) => update('langue', event.target.value as EventLangue)}
              aria-invalid={fieldError('langue') ? true : undefined}
              aria-describedby={describedBy('langue', 'event-langue-hint')}
              className={INPUT_CLASS}
            >
              {EVENT_LANGUES.map((langue) => (
                <option key={langue} value={langue}>
                  {t(locale, LANGUAGE_KEYS[langue])}
                </option>
              ))}
            </select>
            <p id="event-langue-hint" className="type-body mt-2 text-stone">
              {t(locale, 'eventCreate.hint.langue')}
            </p>
            {errorNode('langue')}
          </div>
        </section>

        <button
          type="submit"
          disabled={busy}
          aria-disabled={busy ? true : undefined}
          aria-busy={busy ? true : undefined}
          className="type-body min-h-12 rounded-control bg-ink px-5 text-paper disabled:opacity-60"
        >
          {busy ? t(locale, 'eventCreate.submitting') : t(locale, 'eventCreate.submit')}
        </button>
      </fieldset>
    </form>
  );
}
