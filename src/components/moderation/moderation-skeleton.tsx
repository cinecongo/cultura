import { t, type Locale } from '@/lib/i18n';

/**
 * Squelette de la file de modération (ADR-014 §4, DESIGN.md §8.8).
 *
 * Les blocs réservent les dimensions de la file réelle : aucun saut de mise en
 * page pendant le streaming, pas de spinner plein écran. Le texte destiné aux
 * technologies d'assistance passe par une clé i18n, jamais par une chaîne en dur.
 */
export function ModerationSkeleton({ locale }: { readonly locale: Locale }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{t(locale, 'moderation.loading')}</span>
      <div className="mt-8 grid gap-8 md:grid-cols-[380px_1fr]" aria-hidden="true">
        <div>
          <div className="h-7 w-56 bg-sand" />
          <div className="mt-4 border-t border-line">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-16 border-b border-line">
                <div className="mt-3 h-3 w-32 bg-sand" />
                <div className="mt-2 h-4 w-48 bg-sand" />
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-line pt-8 md:border-t-0 md:border-l md:pl-8">
          <div className="h-7 w-40 bg-sand" />
          <div className="mt-4 h-4 w-56 bg-sand" />
          <div className="mt-4 h-24 w-full bg-sand" />
        </div>
      </div>
    </div>
  );
}
