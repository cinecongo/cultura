'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

import { feedbackFrom, feedbackText, fieldFor, type Feedback } from '@/lib/actor-profile/feedback';
import { ACTOR_TYPES, type ActorType } from '@/lib/actor-profile/keys';
import { t, type Locale, type StringKey } from '@/lib/i18n';
import { routePath } from '@/lib/platform';

type FormState = {
  nom: string;
  type: ActorType | '';
  ville: string;
  commune: string;
  bio: string;
  genre: string;
  photo: string;
  telephone: string;
  email_contact: string;
  liens: string;
};

const EMPTY: FormState = {
  nom: '',
  type: '',
  ville: '',
  commune: '',
  bio: '',
  genre: '',
  photo: '',
  telephone: '',
  email_contact: '',
  liens: '',
};

const INPUT_CLASS =
  'type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink';

/** Table explicite : aucune clé i18n construite à partir d'une valeur (ADR-002). */
const TYPE_KEYS: Readonly<Record<ActorType, StringKey>> = {
  artiste: 'actorProfile.type.artiste',
  promoteur: 'actorProfile.type.promoteur',
  salle: 'actorProfile.type.salle',
  festival: 'actorProfile.type.festival',
  organisation: 'actorProfile.type.organisation',
};

/**
 * Formulaire de création de fiche (P4.1). Les villes et communes viennent de la
 * base : aucune saisie libre. Les liens sont saisis un par ligne puis envoyés
 * sous forme de tableau ; aucun embed ni upload dans cette étape.
 */
export function ActorProfileForm({
  locale,
  villes,
  communes,
}: {
  readonly locale: Locale;
  readonly villes: readonly string[];
  readonly communes: readonly string[];
}) {
  const [state, setState] = useState<FormState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Feedback | null>(null);
  const [done, setDone] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Marqueur de montage : les parcours e2e attendent ce marqueur avant de
  // remplir les champs contrôlés (comme sur les écrans d'authentification).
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
    if (fieldFor(error.key) !== field) return null;
    return feedbackText(locale, error);
  }

  function describedBy(field: string): string | undefined {
    return fieldError(field) ? `actor-${field}-error` : undefined;
  }

  function errorNode(field: string) {
    const message = fieldError(field);
    return message ? (
      <p id={`actor-${field}-error`} role="alert" className="type-body mt-2 text-terracotta-text">
        {message}
      </p>
    ) : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const liens = state.liens
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    try {
      const response = await fetch('/api/actor-profile', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...state, type: state.type || undefined, liens }),
      });
      if (!response.ok) {
        setError(feedbackFrom(await response.json().catch(() => null)));
        return;
      }
      // Aucun `router.refresh()` : la page serveur redirigerait vers actorSpace
      // et ferait disparaître le message de succès avant que l'utilisateur le lise.
      setDone(true);
    } catch {
      setError({ key: 'auth.error.generic' });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section aria-labelledby="actor-profile-success" className="mt-8 border-t border-line pt-8">
        <p
          id="actor-profile-success"
          role="status"
          aria-live="polite"
          className="type-body-lg text-ink"
        >
          {t(locale, 'actorProfile.success')}
        </p>
        <Link
          href={routePath(locale, { name: 'actorSpace' })}
          className="text-link mt-4 inline-block"
        >
          {t(locale, 'actorProfile.successLink')}
        </Link>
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
        <legend className="type-body text-stone">{t(locale, 'actorProfile.create.legend')}</legend>

        {error && !fieldFor(error.key) ? (
          <p role="alert" aria-live="assertive" className="type-body text-terracotta-text">
            {feedbackText(locale, error)}
          </p>
        ) : null}

        <div>
          <label htmlFor="actor-nom" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.nom')}
          </label>
          <input
            id="actor-nom"
            name="nom"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={state.nom}
            onChange={(event) => update('nom', event.target.value)}
            aria-invalid={fieldError('nom') ? true : undefined}
            aria-describedby={describedBy('nom')}
            className={INPUT_CLASS}
          />
          {errorNode('nom')}
        </div>

        <div>
          <label htmlFor="actor-type" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.type')}
          </label>
          <select
            id="actor-type"
            name="type"
            required
            value={state.type}
            onChange={(event) => update('type', event.target.value as ActorType)}
            aria-invalid={fieldError('type') ? true : undefined}
            aria-describedby={describedBy('type')}
            className={INPUT_CLASS}
          >
            <option value="">{t(locale, 'actorProfile.option.chooseType')}</option>
            {ACTOR_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(locale, TYPE_KEYS[type])}
              </option>
            ))}
          </select>
          {errorNode('type')}
        </div>

        <div>
          <label htmlFor="actor-ville" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.ville')}
          </label>
          <select
            id="actor-ville"
            name="ville"
            required
            value={state.ville}
            onChange={(event) => update('ville', event.target.value)}
            aria-invalid={fieldError('ville') ? true : undefined}
            aria-describedby={describedBy('ville')}
            className={INPUT_CLASS}
          >
            <option value="">{t(locale, 'actorProfile.option.chooseVille')}</option>
            {villes.map((ville) => (
              <option key={ville} value={ville}>
                {ville}
              </option>
            ))}
          </select>
          {errorNode('ville')}
        </div>

        <div>
          <label htmlFor="actor-commune" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.commune')}
          </label>
          <select
            id="actor-commune"
            name="commune"
            value={state.commune}
            onChange={(event) => update('commune', event.target.value)}
            aria-invalid={fieldError('commune') ? true : undefined}
            aria-describedby={describedBy('commune')}
            className={INPUT_CLASS}
          >
            <option value="">{t(locale, 'actorProfile.option.noCommune')}</option>
            {communes.map((commune) => (
              <option key={commune} value={commune}>
                {commune}
              </option>
            ))}
          </select>
          {errorNode('commune')}
        </div>

        <div>
          <label htmlFor="actor-bio" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.bio')}
          </label>
          <textarea
            id="actor-bio"
            name="bio"
            rows={4}
            maxLength={2000}
            value={state.bio}
            onChange={(event) => update('bio', event.target.value)}
            aria-invalid={fieldError('bio') ? true : undefined}
            aria-describedby={describedBy('bio')}
            className={`${INPUT_CLASS} py-3`}
          />
          {errorNode('bio')}
        </div>

        <div>
          <label htmlFor="actor-genre" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.genre')}
          </label>
          <input
            id="actor-genre"
            name="genre"
            type="text"
            maxLength={120}
            value={state.genre}
            onChange={(event) => update('genre', event.target.value)}
            aria-invalid={fieldError('genre') ? true : undefined}
            aria-describedby={describedBy('genre')}
            className={INPUT_CLASS}
          />
          {errorNode('genre')}
        </div>

        <div>
          <label htmlFor="actor-photo" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.photo')}
          </label>
          <input
            id="actor-photo"
            name="photo"
            type="url"
            maxLength={500}
            value={state.photo}
            onChange={(event) => update('photo', event.target.value)}
            aria-invalid={fieldError('photo') ? true : undefined}
            aria-describedby={describedBy('photo')}
            className={INPUT_CLASS}
          />
          {errorNode('photo')}
        </div>

        <div>
          <label htmlFor="actor-telephone" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.telephone')}
          </label>
          <input
            id="actor-telephone"
            name="telephone"
            type="tel"
            maxLength={40}
            value={state.telephone}
            onChange={(event) => update('telephone', event.target.value)}
            aria-invalid={fieldError('telephone') ? true : undefined}
            aria-describedby={describedBy('telephone')}
            className={INPUT_CLASS}
          />
          {errorNode('telephone')}
        </div>

        <div>
          <label htmlFor="actor-email" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.email')}
          </label>
          <input
            id="actor-email"
            name="email_contact"
            type="email"
            maxLength={254}
            value={state.email_contact}
            onChange={(event) => update('email_contact', event.target.value)}
            aria-invalid={fieldError('email_contact') ? true : undefined}
            aria-describedby={describedBy('email_contact')}
            className={INPUT_CLASS}
          />
          {errorNode('email_contact')}
        </div>

        <div>
          <label htmlFor="actor-liens" className="type-body block text-ink">
            {t(locale, 'actorProfile.field.liens')}
          </label>
          <p id="actor-liens-hint" className="type-meta mt-2 text-stone">
            {t(locale, 'actorProfile.field.liensHint')}
          </p>
          <textarea
            id="actor-liens"
            name="liens"
            rows={3}
            value={state.liens}
            onChange={(event) => update('liens', event.target.value)}
            aria-invalid={fieldError('liens') ? true : undefined}
            aria-describedby={
              fieldError('liens') ? 'actor-liens-hint actor-liens-error' : 'actor-liens-hint'
            }
            className={`${INPUT_CLASS} py-3`}
          />
          {errorNode('liens')}
        </div>

        <button
          type="submit"
          disabled={busy}
          aria-disabled={busy}
          aria-busy={busy}
          className="type-body min-h-11 w-full rounded-control bg-ink px-5 py-3 text-paper disabled:opacity-40 md:w-auto md:self-end"
        >
          {busy ? t(locale, 'actorProfile.submitting') : t(locale, 'actorProfile.submit')}
        </button>
      </fieldset>
    </form>
  );
}
