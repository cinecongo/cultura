import { t, type Locale, type StringKey } from '@/lib/i18n';

/**
 * P4.6 — rappel des quatre avantages du cahier §3.3.
 *
 * Composant présentatif, sans import serveur ni URL : utilisable dans le
 * formulaire client d'inscription et dans les pages serveur de publication.
 * Les deux registres de clés restent distincts : l'inscription parle d'une
 * fiche existant déjà, la publication d'une fiche revendiquée et vérifiée.
 */
type Variant = 'signup' | 'publication';

const KEYS: Record<
  Variant,
  { readonly title: StringKey; readonly benefits: readonly StringKey[] }
> = {
  signup: {
    title: 'auth.signup.benefitsTitle',
    benefits: [
      'auth.signup.benefit1',
      'auth.signup.benefit2',
      'auth.signup.benefit3',
      'auth.signup.benefit4',
    ],
  },
  publication: {
    title: 'actor.benefits.title',
    benefits: [
      'actor.benefits.benefit1',
      'actor.benefits.benefit2',
      'actor.benefits.benefit3',
      'actor.benefits.benefit4',
    ],
  },
};

export function BenefitsNote({
  locale,
  variant = 'signup',
  withRule = true,
}: {
  readonly locale: Locale;
  readonly variant?: Variant;
  readonly withRule?: boolean;
}) {
  const keys = KEYS[variant];
  return (
    <section className={withRule ? 'mt-12 border-t border-line pt-6' : 'mt-8'}>
      <h2 className="type-h2 max-w-[64ch] text-ink">{t(locale, keys.title)}</h2>
      <ul className="type-body mt-4 list-disc space-y-2 pl-5 text-stone">
        {keys.benefits.map((key) => (
          <li key={key}>{t(locale, key)}</li>
        ))}
      </ul>
    </section>
  );
}
