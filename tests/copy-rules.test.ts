import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { en } from '@/lib/i18n/messages/en';
import { fr } from '@/lib/i18n/messages/fr';
import { pt } from '@/lib/i18n/messages/pt';

/**
 * Garde-fous éditoriaux et structurels (ADR-002 §1 et §6, glossaire §8).
 *
 * Le scan des composants passe par l'AST TypeScript, pas par des expressions
 * régulières : une regex sur le fichier confond le code et le JSX.
 *
 * Cas couverts : texte JSX, expression JSX (`{'texte'}`), attributs lus par un
 * humain (y compris `aria-label={'…'}`, `title={`…`}`), et `title` /
 * `description` des objets `metadata` (texte visible dans l'onglet et en SEO).
 */

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const tsxFiles = walk(SRC).filter((file) => file.endsWith('.tsx'));

/** Attributs dont la valeur est lue par un humain ou un lecteur d'écran. */
const VISIBLE_ATTRIBUTES = new Set([
  'aria-label',
  'aria-description',
  'aria-placeholder',
  'title',
  'alt',
  'placeholder',
]);

const HAS_LETTERS = /\p{L}{2,}/u;

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
}

const literalValue = (node: ts.Node): string | null => {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
};

/** Textes réellement visibles dans un composant, avec leur emplacement. */
function visibleTexts(file: string): { where: string; text: string }[] {
  const source = parse(file);
  const found: { where: string; text: string }[] = [];

  const visit = (node: ts.Node): void => {
    // Enfant JSX littéral : <p>Bonjour</p>
    if (ts.isJsxText(node)) {
      const text = node.text.trim();
      if (HAS_LETTERS.test(text)) found.push({ where: 'texte JSX', text });
    }

    // Enfant JSX en expression littérale : <p>{'Bonjour'}</p>
    if (ts.isJsxExpression(node) && node.expression) {
      const text = literalValue(node.expression)?.trim();
      if (text && HAS_LETTERS.test(text)) found.push({ where: 'expression JSX', text });
    }

    // Attributs lisibles par un humain, y compris en expression littérale.
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      VISIBLE_ATTRIBUTES.has(node.name.text)
    ) {
      const initializer = node.initializer;
      const value = initializer
        ? ts.isStringLiteral(initializer)
          ? initializer.text
          : ts.isJsxExpression(initializer) && initializer.expression
            ? literalValue(initializer.expression)
            : null
        : null;
      const text = value?.trim();
      if (text && HAS_LETTERS.test(text)) {
        found.push({ where: `attribut ${node.name.text}`, text });
      }
    }

    // `metadata = { title: '…', description: '…' }` : visible en SEO.
    // Les clés i18n (`actor.benefits.title`) ont la forme d'identifiants pointés,
    // jamais de texte lisible : on les ignore pour éviter les faux positifs.
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      (node.name.text === 'title' || node.name.text === 'description')
    ) {
      const text = literalValue(node.initializer)?.trim();
      const looksLikeI18nKey = Boolean(text && /^[a-z][\w-]*(\.[a-z][\w-]*)+$/i.test(text));
      if (text && HAS_LETTERS.test(text) && !looksLikeI18nKey) {
        found.push({ where: `metadata.${node.name.text}`, text });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);
  return found;
}

function hardcodedHrefs(file: string): string[] {
  const source = parse(file);
  const found: string[] = [];

  const visit = (node: ts.Node): void => {
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'href' &&
      node.initializer !== undefined &&
      ts.isStringLiteral(node.initializer) &&
      node.initializer.text.startsWith('/')
    ) {
      const href = node.initializer.text;
      // Les fichiers statiques (police, image, icône) ne sont pas des routes :
      // eux seuls ont une extension.
      if (!/\/[^/]+\.[a-z0-9]+$/i.test(href)) found.push(`href="${href}"`);
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return found;
}

describe('textes d’interface', () => {
  it('ne contient aucun texte visible écrit en dur dans un composant', () => {
    const violations = tsxFiles.flatMap((file) =>
      visibleTexts(file).map(({ where, text }) => `${relative(ROOT, file)} : ${where} « ${text} »`),
    );

    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('passe toujours par routePath pour les liens internes', () => {
    const violations = tsxFiles.flatMap((file) =>
      hardcodedHrefs(file).map((detail) => `${relative(ROOT, file)} : ${detail}`),
    );

    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('détecte réellement un texte en dur (le test précédent n’est pas vide)', () => {
    const source = ts.createSourceFile(
      join(ROOT, 'tests', '__fixture__.tsx'),
      `export const metadata = { title: 'Accueil' };\n` +
        `export const X = () => <p aria-label={'Libellé'} title={\`Titre\`}>Bonjour {'monde'}</p>;`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );

    const found: string[] = [];
    const visit = (node: ts.Node): void => {
      if (ts.isJsxText(node) && HAS_LETTERS.test(node.text.trim())) found.push(node.text.trim());
      if (ts.isJsxExpression(node) && node.expression) {
        const text = literalValue(node.expression)?.trim();
        if (text && HAS_LETTERS.test(text)) found.push(text);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);

    expect(found).toHaveLength(4);
    expect(found).toEqual(expect.arrayContaining(['Bonjour', 'monde', 'Libellé', 'Titre']));
  });
});

describe('termes interdits', () => {
  const FORBIDDEN: ReadonlyArray<{ pattern: RegExp; instead: string }> = [
    { pattern: /\bpublicaç(ão|ões)\b/iu, instead: 'anúncio cultural' },
    { pattern: /\bpublication(s)?\b/iu, instead: 'annonce culturelle' },
    { pattern: /\bposts?\b/iu, instead: 'annonce culturelle' },
    { pattern: /\bplataformas?\b/iu, instead: 'a agenda' },
    { pattern: /\bplateformes?\b/iu, instead: 'la Cultura' },
    { pattern: /\butilizador(es)?\b/iu, instead: 'o público' },
    { pattern: /\butilisateur(s)?\b/iu, instead: 'le public' },
    { pattern: /\bconta de artista\b/iu, instead: 'conta de agente cultural' },
    { pattern: /\bcompte (d’|d')?artiste\b/iu, instead: 'compte acteur culturel' },
    { pattern: /\bseguidor(es)?\b/iu, instead: 'non applicable au MVP' },
    { pattern: /\bfollowers?\b/iu, instead: 'non applicable au MVP' },
    { pattern: /\babonnés\b/iu, instead: 'non applicable au MVP' },
    { pattern: /\bapplication(s)?\b/iu, instead: 'a Cultura' },
    { pattern: /\bstor(y|ies)\b/iu, instead: 'non applicable au MVP' },
    { pattern: /\breels?\b/iu, instead: 'non applicable au MVP' },
    { pattern: /\bscraping\b/iu, instead: 'non applicable au MVP' },
  ];

  const catalogs = { pt, fr, en } as const;

  const catalogueTexts = Object.entries(catalogs).flatMap(([locale, catalog]) =>
    Object.entries(catalog).flatMap(([key, value]) =>
      (typeof value === 'string' ? [value] : [value.one, value.other]).map((text) => ({
        origin: `${locale}.${key}`,
        text,
      })),
    ),
  );

  const jsxTexts = tsxFiles.flatMap((file) =>
    visibleTexts(file).map(({ where, text }) => ({
      origin: `${relative(ROOT, file)} (${where})`,
      text,
    })),
  );

  it('n’apparaît dans aucun catalogue', () => {
    const violations: string[] = [];

    for (const { origin, text } of catalogueTexts) {
      for (const { pattern, instead } of FORBIDDEN) {
        if (pattern.test(text)) violations.push(`${origin} : « ${text} » → utiliser ${instead}`);
      }
    }

    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('n’apparaît dans aucun texte visible d’un composant', () => {
    const violations: string[] = [];

    for (const { origin, text } of jsxTexts) {
      for (const { pattern, instead } of FORBIDDEN) {
        if (pattern.test(text)) violations.push(`${origin} : « ${text} » → utiliser ${instead}`);
      }
    }

    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('laisse passer les formes verbales exigées par la mention éditoriale', () => {
    const mention = 'Informação publicada pela equipa Cultura com base numa fonte pública.';
    expect(FORBIDDEN.some(({ pattern }) => pattern.test(mention))).toBe(false);
  });
});

/**
 * Garde source des intégrations YouTube/Spotify (P4.4, ADR-012 §Vérification).
 *
 * Les gardes de bundles ne voient ni `iframe`, ni URL libre, ni `'use client'` :
 * cette garde AST complète les garanties sans dépendre d'une page publique.
 * Le contrôle d'autorité reste dans `src/lib/media/embed.ts` ; ici on prouve
 * seulement que le HTML ne peut pas être assemblé ailleurs ou depuis l'URL.
 */

const sourceFiles = walk(SRC).filter((file) => /\.[jt]sx?$/.test(file));

function isClientComponent(source: ts.SourceFile): boolean {
  return source.statements.some(
    (statement) =>
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression) &&
      statement.expression.text === 'use client',
  );
}

function importedModules(source: ts.SourceFile): string[] {
  return source.statements
    .filter(ts.isImportDeclaration)
    .map((statement) => statement.moduleSpecifier)
    .filter(ts.isStringLiteral)
    .map((node) => node.text);
}

function iframeSrcAttributes(source: ts.SourceFile): ts.JsxAttribute[] {
  const found: ts.JsxAttribute[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ts.isIdentifier(node.tagName) &&
      node.tagName.text === 'iframe'
    ) {
      for (const attribute of node.attributes.properties) {
        if (
          ts.isJsxAttribute(attribute) &&
          ts.isIdentifier(attribute.name) &&
          attribute.name.text === 'src'
        ) {
          found.push(attribute);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function dangerousHtml(source: ts.SourceFile): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (
      (ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'dangerouslySetInnerHTML'
    ) {
      found = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function embedViolationsFor(source: ts.SourceFile, file: string): string[] {
  const where = relative(ROOT, file);
  const violations: string[] = [];

  if (isClientComponent(source)) {
    for (const moduleName of importedModules(source)) {
      if (moduleName.includes('media/embed') || moduleName.includes('media/media-embed')) {
        violations.push(`${where} : 'use client' importe ${moduleName}`);
      }
    }
  }

  if (dangerousHtml(source)) violations.push(`${where} : dangerouslySetInnerHTML`);

  for (const attribute of iframeSrcAttributes(source)) {
    if (!file.endsWith('media-embed.tsx')) {
      violations.push(`${where} : iframe déclarée hors de media-embed.tsx`);
      continue;
    }

    const initializer = attribute.initializer;
    if (!initializer || !ts.isJsxExpression(initializer) || initializer.expression === undefined) {
      violations.push(`${where} : src d'iframe non construit`);
      continue;
    }

    const expression = initializer.expression;
    if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
      violations.push(`${where} : src d'iframe littéral`);
      continue;
    }

    const identifiers: string[] = [];
    const visitIdentifier = (node: ts.Node): void => {
      if (ts.isIdentifier(node)) identifiers.push(node.text);
      ts.forEachChild(node, visitIdentifier);
    };
    visitIdentifier(expression);

    if (identifiers.includes('url') || !identifiers.includes('id')) {
      violations.push(`${where} : src d'iframe non dérivé de l'identifiant validé`);
    }
  }

  return violations;
}

const embedGuardViolations = (files: readonly string[]): string[] =>
  files.flatMap((file) => embedViolationsFor(parse(file), file));

describe('sécurité des intégrations (P4.4)', () => {
  it('n’autorise aucun composant client à importer l’extracteur ni le composant serveur', () => {
    const violations = embedGuardViolations(sourceFiles).filter((line) =>
      line.includes("'use client'"),
    );
    expect(violations.join('\n')).toBe('');
  });

  it('interdit tout dangerouslySetInnerHTML dans src/', () => {
    const violations = embedGuardViolations(sourceFiles).filter((line) =>
      line.includes('dangerouslySetInnerHTML'),
    );
    expect(violations.join('\n')).toBe('');
  });

  it('déclare toute iframe dans media-embed.tsx, avec un src dérivé de l’ID validé', () => {
    const violations = embedGuardViolations(sourceFiles).filter(
      (line) => line.includes('iframe') || line.includes("src d'iframe"),
    );
    expect(violations.join('\n')).toBe('');
  });

  it('détecte réellement une violation (les gardes précédentes ne sont pas vides)', () => {
    const fixture = ts.createSourceFile(
      join(ROOT, 'tests', '__fixture_embed__.tsx'),
      `'use client';\n` +
        `import { extractEmbed } from '@/lib/media/embed';\n` +
        `export const X = ({ url }: { url: string }) => (\n` +
        `  <iframe src={url} dangerouslySetInnerHTML={{ __html: url }} />\n` +
        `);`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );

    const violations = embedViolationsFor(fixture, join(SRC, '__fixture_embed__.tsx'));
    expect(violations).toHaveLength(3);
    expect(violations.join('\n')).toContain("'use client' importe");
    expect(violations.join('\n')).toContain('dangerouslySetInnerHTML');
    expect(violations.join('\n')).toContain('iframe déclarée hors de media-embed.tsx');

    const rawSrc = ts.createSourceFile(
      join(ROOT, 'tests', '__fixture_src__.tsx'),
      `export const X = ({ url }: { url: string }) => <iframe src={url} />;`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const srcViolations = embedViolationsFor(rawSrc, join(SRC, 'media', 'media-embed.tsx'));
    expect(srcViolations).toEqual([
      `${join('src', 'media', 'media-embed.tsx')} : src d'iframe non dérivé de l'identifiant validé`,
    ]);
  });
});
