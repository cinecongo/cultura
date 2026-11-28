'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import {
  annonceFeedbackFrom,
  annonceFeedbackText,
  annonceFieldFor,
  type AnnonceFeedback,
} from '@/lib/annonce/feedback';
import {
  ANNONCE_FORMATS,
  ANNONCE_FORMAT_KEYS,
  ANNONCE_LANGUES,
  type AnnonceFormat,
  type AnnonceLangue,
} from '@/lib/annonce/keys';
import { t, type Locale, type StringKey } from '@/lib/i18n';

type FormState = {
  format: AnnonceFormat | '';
  langue: AnnonceLangue;
  titre: string;
  contenu: string;
  categorie_id: string;
  date: string;
  date_sortie: string;
  youtube_url: string;
  spotify_url: string;
  description_courte: string;
  realisateur: string;
  lieu_projection: string;
  lieu: string;
  date_debut: string;
  date_fin: string;
  description: string;
};

const INPUT_CLASS =
  'type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink';

const LANGUAGE_KEYS: Readonly<Record<AnnonceLangue, StringKey>> = {
  pt: 'language.pt',
  fr: 'language.fr',
  en: 'language.en',
};

function initialLangue(locale: Locale): AnnonceLangue {
  return locale === 'pt' || locale === 'fr' || locale === 'en' ? locale : 'pt';
}

function initialState(locale: Locale): FormState {
  return {
    format: '',
    langue: initialLangue(locale),
    titre: '',
    contenu: '',
    categorie_id: '',
    date: '',
    date_sortie: '',
    youtube_url: '',
    spotify_url: '',
    description_courte: '',
    realisateur: '',
    lieu_projection: '',
    lieu: '',
    date_debut: '',
    date_fin: '',
    description: '',
  };
}

/**
 * Formulaire P4.2 : les champs sont dérivés du format choisi. Le changement de
 * format est annoncé aux technologies d'assistance et ne réinitialise aucune
 * autre valeur (ADR-010 §5). Aucun texte en dur ni clé i18n composée.
 */
export function AnnonceCreateForm({
  locale,
  categories,
  acteurNom,
}: {
  readonly locale: Locale;
  readonly categories: readonly { readonly id: string; readonly nom: string }[];
  readonly acteurNom: string;
}) {
  const [state, setState] = useState<FormState>(() => initialState(locale));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AnnonceFeedback | null>(null);
  const [done, setDone] = useState(false);
  const [hydrated, setHydrated] = useState(false);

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
    if (annonceFieldFor(error.key) !== field) return null;
    return annonceFeedbackText(locale, error);
  }

  function describedBy(field: string, hintId?: string): string | undefined {
    const ids = [hintId, fieldError(field) ? `annonce-${field}-error` : undefined].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : undefined;
  }

  function errorNode(field: string): ReactNode {
    const message = fieldError(field);
    return message ? (
      <p id={`annonce-${field}-error`} role="alert" className="type-body mt-2 text-terracotta-text">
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
      id: `annonce-${field}`,
      name: field,
      required: !options.optional,
      maxLength: options.maxLength ?? 200,
      value,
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

  function dateField(field: keyof FormState, labelKey: StringKey) {
    const value = state[field];
    const hintId = `annonce-${field}-hint`;
    return (
      <div>
        <label htmlFor={`annonce-${field}`} className="type-body block text-ink">
          {t(locale, labelKey)}
        </label>
        <input
          id={`annonce-${field}`}
          name={field}
          type="date"
          required
          value={value}
          onChange={(event) => update(field, event.target.value)}
          aria-invalid={fieldError(field) ? true : undefined}
          aria-describedby={describedBy(field, hintId)}
          className={INPUT_CLASS}
        />
        <p id={hintId} className="type-body mt-2 text-stone">
          {t(locale, 'annonceCreate.hint.date')}
        </p>
        {errorNode(field)}
      </div>
    );
  }

  function body(): Record<string, unknown> {
    const base = { format: state.format, langue: state.langue, titre: state.titre };
    switch (state.format) {
      case 'actualite':
        return {
          ...base,
          contenu: state.contenu,
          categorie_id: state.categorie_id,
          date: state.date,
        };
      case 'annonce_officielle':
        return { ...base, contenu: state.contenu, date: state.date };
      case 'sortie_musicale':
        return {
          ...base,
          ...(state.contenu ? { contenu: state.contenu } : {}),
          date_sortie: state.date_sortie,
          ...(state.youtube_url ? { youtube_url: state.youtube_url } : {}),
          ...(state.spotify_url ? { spotify_url: state.spotify_url } : {}),
        };
      case 'video':
        return {
          ...base,
          ...(state.contenu ? { contenu: state.contenu } : {}),
          youtube_url: state.youtube_url,
          description_courte: state.description_courte,
        };
      case 'film':
        return {
          ...base,
          ...(state.contenu ? { contenu: state.contenu } : {}),
          realisateur: state.realisateur,
          date_sortie: state.date_sortie,
          lieu_projection: state.lieu_projection,
        };
      case 'exposition':
        return {
          ...base,
          ...(state.contenu ? { contenu: state.contenu } : {}),
          lieu: state.lieu,
          date_debut: state.date_debut,
          date_fin: state.date_fin,
          description: state.description,
        };
      default:
        return base;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy || !state.format) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/annonces', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body()),
      });
      if (!response.ok) {
        setError(annonceFeedbackFrom(await response.json().catch(() => null)));
        return;
      }
      setDone(true);
    } catch {
      setError({ key: 'auth.error.generic' });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section aria-labelledby="annonce-success" className="mt-8 border-t border-line pt-8">
        <div role="status" aria-live="polite">
          <h2 id="annonce-success" className="type-h2 text-ink">
            {t(locale, 'annonceCreate.success.title')}
          </h2>
        </div>
        <p className="type-body mt-3 text-stone">{t(locale, 'annonceCreate.success.lead')}</p>
        <button
          type="button"
          onClick={() => {
            setState(initialState(locale));
            setDone(false);
          }}
          className="text-link mt-4"
        >
          {t(locale, 'annonceCreate.success.action')}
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
        <legend className="type-body text-stone">
          {t(locale, 'annonceCreate.legend.required')}
        </legend>

        {error && !annonceFieldFor(error.key) ? (
          <section aria-labelledby="annonce-error" className="border border-line p-4">
            <h2
              id="annonce-error"
              role="alert"
              aria-live="assertive"
              className="type-body text-terracotta-text"
            >
              {t(locale, 'annonceCreate.error.title')}
            </h2>
            <p className="type-body mt-2 text-terracotta-text">
              {annonceFeedbackText(locale, error)}
            </p>
            <p className="type-body mt-2 text-stone">{t(locale, 'annonceCreate.error.lead')}</p>
            <button type="submit" className="text-link mt-2">
              {t(locale, 'annonceCreate.error.retry')}
            </button>
          </section>
        ) : null}

        <section className="flex flex-col gap-6">
          <h2 className="type-h2 text-ink">{t(locale, 'annonceCreate.fieldset.format')}</h2>

          <div>
            <label htmlFor="annonce-format" className="type-body block text-ink">
              {t(locale, 'annonceCreate.field.format')}
            </label>
            <select
              id="annonce-format"
              name="format"
              required
              value={state.format}
              onChange={(event) => update('format', event.target.value as AnnonceFormat)}
              aria-invalid={fieldError('format') ? true : undefined}
              aria-describedby={describedBy('format', 'annonce-format-hint')}
              className={INPUT_CLASS}
            >
              <option value="">{t(locale, 'annonceCreate.option.chooseFormat')}</option>
              {ANNONCE_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {t(locale, ANNONCE_FORMAT_KEYS[format])}
                </option>
              ))}
            </select>
            <p id="annonce-format-hint" className="type-body mt-2 text-stone">
              {t(locale, 'annonceCreate.hint.formatChange')}
            </p>
            <p role="status" aria-live="polite" className="sr-only">
              {state.format
                ? t(locale, 'annonceCreate.a11y.formatChanged', {
                    format: t(locale, ANNONCE_FORMAT_KEYS[state.format]),
                  })
                : ''}
            </p>
            {errorNode('format')}
          </div>

          <div>
            <label htmlFor="annonce-langue" className="type-body block text-ink">
              {t(locale, 'annonceCreate.field.langue')}
            </label>
            <select
              id="annonce-langue"
              name="langue"
              required
              value={state.langue}
              onChange={(event) => update('langue', event.target.value as AnnonceLangue)}
              aria-invalid={fieldError('langue') ? true : undefined}
              aria-describedby={describedBy('langue', 'annonce-langue-hint')}
              className={INPUT_CLASS}
            >
              {ANNONCE_LANGUES.map((langue) => (
                <option key={langue} value={langue}>
                  {t(locale, LANGUAGE_KEYS[langue])}
                </option>
              ))}
            </select>
            <p id="annonce-langue-hint" className="type-body mt-2 text-stone">
              {t(locale, 'annonceCreate.hint.langue')}
            </p>
            {errorNode('langue')}
          </div>
        </section>

        {!state.format ? (
          <section aria-labelledby="annonce-empty" className="border border-line p-4">
            <h2 id="annonce-empty" className="type-h2 text-ink">
              {t(locale, 'annonceCreate.empty.title')}
            </h2>
            <p className="type-body mt-2 text-stone">{t(locale, 'annonceCreate.empty.lead')}</p>
            <a href="#annonce-format" className="text-link mt-2 inline-block">
              {t(locale, 'annonceCreate.empty.action')}
            </a>
          </section>
        ) : (
          <section className="flex flex-col gap-6" aria-busy={busy ? true : undefined}>
            <h2 className="type-h2 text-ink">{t(locale, 'annonceCreate.fieldset.details')}</h2>

            <div>
              <p id="annonce-acteur-hint" className="type-body text-stone">
                {t(locale, 'annonceCreate.hint.acteur')}
              </p>
              <p className="type-body mt-1 text-ink">{acteurNom}</p>
            </div>

            {textField('titre', 'annonceCreate.field.titre', { maxLength: 200 })}

            {state.format === 'actualite' ? (
              <>
                <div>
                  <label htmlFor="annonce-categorie_id" className="type-body block text-ink">
                    {t(locale, 'annonceCreate.field.categorie')}
                  </label>
                  <select
                    id="annonce-categorie_id"
                    name="categorie_id"
                    required
                    value={state.categorie_id}
                    onChange={(event) => update('categorie_id', event.target.value)}
                    aria-invalid={fieldError('categorie_id') ? true : undefined}
                    aria-describedby={describedBy('categorie_id')}
                    className={INPUT_CLASS}
                  >
                    <option value="">{t(locale, 'annonceCreate.option.chooseCategorie')}</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.nom}
                      </option>
                    ))}
                  </select>
                  {errorNode('categorie_id')}
                </div>
                {dateField('date', 'annonceCreate.field.date')}
                {textField('contenu', 'annonceCreate.field.contenu', {
                  maxLength: 5000,
                  multiline: true,
                })}
              </>
            ) : null}

            {state.format === 'annonce_officielle' ? (
              <>
                {dateField('date', 'annonceCreate.field.date')}
                {textField('contenu', 'annonceCreate.field.contenu', {
                  maxLength: 5000,
                  multiline: true,
                })}
              </>
            ) : null}

            {state.format === 'sortie_musicale' ? (
              <>
                {dateField('date_sortie', 'annonceCreate.field.dateSortie')}
                {textField('youtube_url', 'annonceCreate.field.youtubeUrlOptional', {
                  maxLength: 500,
                  optional: true,
                })}
                {textField('spotify_url', 'annonceCreate.field.lienAudioVideoOptional', {
                  maxLength: 500,
                  optional: true,
                })}
                {textField('contenu', 'annonceCreate.field.contenuOptional', {
                  maxLength: 5000,
                  multiline: true,
                  optional: true,
                })}
              </>
            ) : null}

            {state.format === 'video' ? (
              <>
                {textField('youtube_url', 'annonceCreate.field.youtubeUrl', { maxLength: 500 })}
                {textField('description_courte', 'annonceCreate.field.descriptionCourte', {
                  maxLength: 500,
                })}
                {textField('contenu', 'annonceCreate.field.contenuOptional', {
                  maxLength: 5000,
                  multiline: true,
                  optional: true,
                })}
              </>
            ) : null}

            {state.format === 'film' ? (
              <>
                {textField('realisateur', 'annonceCreate.field.realisateur', { maxLength: 120 })}
                {dateField('date_sortie', 'annonceCreate.field.dateSortie')}
                {textField('lieu_projection', 'annonceCreate.field.lieuProjection', {
                  maxLength: 120,
                })}
                {textField('contenu', 'annonceCreate.field.contenuOptional', {
                  maxLength: 5000,
                  multiline: true,
                  optional: true,
                })}
              </>
            ) : null}

            {state.format === 'exposition' ? (
              <>
                {textField('lieu', 'annonceCreate.field.lieu', { maxLength: 120 })}
                {dateField('date_debut', 'annonceCreate.field.dateDebut')}
                {dateField('date_fin', 'annonceCreate.field.dateFin')}
                {textField('description', 'annonceCreate.field.description', {
                  maxLength: 5000,
                  multiline: true,
                })}
                {textField('contenu', 'annonceCreate.field.contenuOptional', {
                  maxLength: 5000,
                  multiline: true,
                  optional: true,
                })}
              </>
            ) : null}
          </section>
        )}

        <button
          type="submit"
          disabled={busy || !state.format}
          aria-disabled={busy || !state.format ? true : undefined}
          aria-busy={busy ? true : undefined}
          className="type-body min-h-12 rounded-control bg-ink px-5 text-paper disabled:opacity-60"
        >
          {busy ? t(locale, 'annonceCreate.submitting') : t(locale, 'annonceCreate.submit')}
        </button>
      </fieldset>
    </form>
  );
}
