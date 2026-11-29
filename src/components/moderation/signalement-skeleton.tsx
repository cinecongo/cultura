import { t, type Locale } from '@/lib/i18n';

/**
 * Squelette de la file de signalements (ADR-016 §4, DESIGN.md §9.6).
 *
 * Deux colonnes 380 px / 1fr comme la file de modération et la vérification :
 * les blocs réservent les dimensions réelles, sans saut pendant le streaming.
 */
export function SignalementSkeleton({ locale }: { readonly locale: Locale }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{t(locale, 'signalement.loading')}</span>
      <div className="mt-8 grid gap-8 md:grid-cols-[380px_1fr]" aria-hidden="true">
        <div className="border-t border-line">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-16 border-b border-line">
              <div className="mt-3 h-3 w-24 bg-sand" />
              <div className="mt-2 h-4 w-48 bg-sand" />
            </div>
          ))}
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
