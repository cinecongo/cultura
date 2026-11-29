import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { BenefitsNote } from '@/components/actor/benefits-note';
import { t, type Locale } from '@/lib/i18n';

const ROOT = process.cwd();
const COMPONENT = join(ROOT, 'src', 'components', 'actor', 'benefits-note.tsx');
const locales: readonly Locale[] = ['pt', 'fr', 'en'];

const variants = {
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
} as const;

function parse(file: string, content = readFileSync(file, 'utf8')) {
  return ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function decodeHtml(text: string): string {
  return text
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function imports(source: ts.SourceFile, specifier: string): boolean {
  return source.statements.some(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      (statement.moduleSpecifier.text === specifier ||
        statement.moduleSpecifier.text.includes(specifier)),
  );
}

function hasDirective(source: ts.SourceFile, value: string): boolean {
  return source.statements.some(
    (statement) =>
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression) &&
      statement.expression.text === value,
  );
}

function componentViolations(source: ts.SourceFile): string[] {
  const violations: string[] = [];
  if (hasDirective(source, 'use client')) violations.push('use client');
  if (imports(source, 'server-only')) violations.push('server-only');
  if (imports(source, '@/lib/auth')) violations.push('auth');
  if (imports(source, 'next/navigation')) violations.push('next/navigation');
  if (imports(source, 'next/link')) violations.push('next/link');
  return violations;
}

describe('BenefitsNote (P4.6) — rendu statique', () => {
  for (const locale of locales) {
    it(`rend la variante signup en ${locale} avec les clés exactes`, () => {
      const html = renderToStaticMarkup(<BenefitsNote locale={locale} />);
      const keys = variants.signup;

      expect(html).toContain('<h2');
      expect(html).toContain(`>${t(locale, keys.title)}</h2>`);
      expect(html).toContain('class="type-h2 max-w-[64ch] text-ink"');

      expect(html).toContain('<ul');
      expect(html).not.toContain('<ol');
      expect(html).not.toContain('list-decimal');
      expect(html).toContain('type-body mt-4 list-disc space-y-2 pl-5 text-stone');

      const items = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => decodeHtml(m[1] ?? ''));
      expect(items).toHaveLength(4);
      expect(items).toEqual(keys.benefits.map((key) => t(locale, key)));

      expect(html).toContain('border-t border-line pt-6');
    });

    it(`rend la variante publication en ${locale} sans habillage encadré`, () => {
      const html = renderToStaticMarkup(
        <BenefitsNote locale={locale} variant="publication" withRule={false} />,
      );
      const keys = variants.publication;

      expect(html).toContain(`>${t(locale, keys.title)}</h2>`);
      expect(html).toContain('class="type-h2 max-w-[64ch] text-ink"');

      const items = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => decodeHtml(m[1] ?? ''));
      expect(items).toHaveLength(4);
      expect(items).toEqual(keys.benefits.map((key) => t(locale, key)));

      expect(html).toContain('<ul');
      expect(html).not.toContain('<ol');
      expect(html).not.toContain('list-decimal');
      expect(html).toContain('type-body mt-4 list-disc space-y-2 pl-5 text-stone');

      // Variante publication sans règle : aucun habillage de carte/séparateur.
      expect(html).toContain('<section class="mt-8">');
      expect(html).not.toMatch(/\bborder-/);
      expect(html).not.toMatch(/\bpt-/);
      expect(html).not.toMatch(/\bpb-/);
      expect(html).not.toMatch(/\bmb-/);
      expect(html).not.toMatch(/\brounded-/);
      expect(html).not.toMatch(/\bshadow-/);
    });
  }

  it('utilise des clés i18n (pas de texte utilisateur en dur dans le composant)', () => {
    const source = readFileSync(COMPONENT, 'utf8');
    // Le composant ne contient que des clés, classes et structure ; aucune phrase traduite.
    expect(source).not.toMatch(/Pourquoi publier|Porquê publicar|Why publish/);
    expect(source).not.toMatch(/agenda nacional|national agenda/);
  });
});

describe('BenefitsNote (P4.6) — libellé 3 publication vs inscription', () => {
  it('publication benefit3 parle d’une page officielle, sans promettre le badge vérifié, et diffère de l’inscription dans les 3 langues', () => {
    const signup = {
      pt: t('pt', 'auth.signup.benefit3'),
      fr: t('fr', 'auth.signup.benefit3'),
      en: t('en', 'auth.signup.benefit3'),
    };
    const publication = {
      pt: t('pt', 'actor.benefits.benefit3'),
      fr: t('fr', 'actor.benefits.benefit3'),
      en: t('en', 'actor.benefits.benefit3'),
    };

    // Arbitrage du 2026-11-29 : « vérifié » est un badge posé par l'admin
    // (cahier §4.4 l.194, §7.4 l.325, glossaire l.35). La publication ne peut
    // donc pas le promettre : elle annonce une page officielle structurée.
    expect(publication.pt).toMatch(/página oficial/i);
    expect(publication.fr).toMatch(/page officielle/i);
    expect(publication.en).toMatch(/official page/i);
    expect(publication.pt).toMatch(/estruturada e profissional/i);
    expect(publication.fr).toMatch(/structurée et professionnelle/i);
    expect(publication.en).toMatch(/structured and professional/i);

    // Garde de non-régression : aucun « vérifié » automatique côté publication.
    expect(publication.pt).not.toMatch(/verificado/i);
    expect(publication.fr).not.toMatch(/vérifié/i);
    expect(publication.en).not.toMatch(/\bverified\b/i);

    // L'inscription conserve son libellé d'origine, non modifié en P4.6.
    expect(signup.pt).toMatch(/gerida pela equipa Cultura/i);
    expect(signup.fr).toMatch(/gérée par l'équipe Cultura/i);
    expect(signup.en).toMatch(/managed by the Cultura team/i);

    for (const locale of locales) {
      expect(publication[locale]).not.toBe(signup[locale]);
    }
  });
});

describe('BenefitsNote (P4.6) — garde AST', () => {
  it('le composant ne contient pas server-only/auth/use client/navigation', () => {
    expect(componentViolations(parse(COMPONENT)).join('\n')).toBe('');
  });

  it('détecte réellement une violation (garde non vide)', () => {
    const fixture = ts.createSourceFile(
      join(ROOT, 'tests', '__fixture_benefits__.tsx'),
      `'use client';\n` +
        `import 'server-only';\n` +
        `import { requireUser } from '@/lib/auth/session';\n` +
        `export const X = () => null;\n`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const violations = componentViolations(fixture);
    expect(violations).toEqual(expect.arrayContaining(['use client', 'server-only', 'auth']));
    expect(violations.length).toBeGreaterThan(0);
  });
});
