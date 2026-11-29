import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * P4.5 — garde AST de l'upload (ADR-013 §Vérification). Une regex lirait le
 * code et les commentaires indifféremment : on parcourt donc l'arbre TS.
 */

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const PIPELINE = join(SRC, 'lib', 'media', 'upload.ts');
const FIELD = join(SRC, 'components', 'media', 'image-upload-field.web.tsx');

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(SRC);
const parse = (file: string) =>
  ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

function isClient(source: ts.SourceFile): boolean {
  return source.statements.some(
    (statement) =>
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression) &&
      statement.expression.text === 'use client',
  );
}

function imports(source: ts.SourceFile, specifier: string): boolean {
  return source.statements.some(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      (statement.moduleSpecifier.text === specifier ||
        statement.moduleSpecifier.text.endsWith(`/${specifier}`)),
  );
}

function importsNamed(source: ts.SourceFile, name: string): boolean {
  return source.statements.some(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      statement.importClause?.namedBindings !== undefined &&
      ts.isNamedImports(statement.importClause.namedBindings) &&
      statement.importClause.namedBindings.elements.some((element) => element.name.text === name),
  );
}

function callsNamed(source: ts.SourceFile, name: string): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === name
    ) {
      found = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function textOf(source: ts.SourceFile): string {
  return source.getFullText();
}

type Candidate = { readonly file: string; readonly source: ts.SourceFile };
const candidates = (files: readonly string[]): Candidate[] =>
  files.map((file) => ({ file, source: parse(file) }));

/** Chaîne complète : la fixture l'exerce exactement comme le garde réel. */
function clientImportViolations(items: readonly Candidate[]): string[] {
  return items
    .filter(({ file }) => file !== PIPELINE && /\.(ts|tsx)$/.test(file))
    .filter(
      ({ source }) =>
        isClient(source) &&
        (imports(source, '@/lib/media/upload') || imports(source, '@/lib/auth/clients')),
    )
    .map(({ file }) => relative(ROOT, file).replaceAll('\\', '/'));
}

function webOnlyViolations(items: readonly Candidate[]): string[] {
  return items
    .filter(({ file }) => /\.(ts|tsx)$/.test(file))
    .filter(({ file, source }) => {
      if (file.endsWith('.mobile.tsx')) {
        if (imports(source, '@/components/media/image-upload-field.web')) return true;
        if (importsNamed(source, 'mediaUploadEndpoint')) return true;
      }
      return (
        file !== FIELD &&
        file !== join(SRC, 'lib', 'platform', 'routes.ts') &&
        file !== join(SRC, 'lib', 'platform', 'index.ts') &&
        /\.tsx$/.test(file) &&
        textOf(source).includes("'/api/media/upload'")
      );
    })
    .map(({ file }) => relative(ROOT, file).replaceAll('\\', '/'));
}

describe('garde AST de l’upload (P4.5)', () => {
  it('garde le pipeline côté serveur, sans réseau ni journalisation', () => {
    const source = parse(PIPELINE);
    expect(textOf(source)).toContain("import 'server-only'");
    expect(callsNamed(source, 'log')).toBe(false);
    expect(callsNamed(source, 'error')).toBe(false);
    expect(callsNamed(source, 'warn')).toBe(false);
    expect(textOf(source)).not.toContain('fetch(');
  });

  it('interdit à tout composant client d’importer le pipeline ou le client de service', () => {
    expect(clientImportViolations(candidates(files)).join('\n')).toBe('');
  });

  it('réserve le composant d’aperçu au web et l’endpoint aux handlers web', () => {
    expect(webOnlyViolations(candidates(files)).join('\n')).toBe('');
  });

  it('détecte réellement une violation (les gardes précédentes ne sont pas vides)', () => {
    const fixture = ts.createSourceFile(
      join(ROOT, 'tests', '__fixture_upload__.tsx'),
      `'use client';\n` +
        `import { prepareImage } from '@/lib/media/upload';\n` +
        `import { mediaUploadEndpoint } from '@/lib/platform';\n` +
        `export const X = () => fetch('/api/media/upload', { method: 'POST' });\n`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const item = [{ file: join(ROOT, 'tests', '__fixture_upload__.tsx'), source: fixture }];
    expect(clientImportViolations(item)).toEqual(['tests/__fixture_upload__.tsx']);
    expect(webOnlyViolations(item)).toEqual(['tests/__fixture_upload__.tsx']);
  });

  it('déclare les en-têtes no-store sur /api/media/:path*', () => {
    const config = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
    expect(config).toContain("source: '/api/media/:path*'");
    const section = config.slice(config.indexOf("source: '/api/media/:path*'"));
    expect(section.slice(0, 200)).toContain("'Cache-Control'");
    expect(section.slice(0, 200)).toContain("'no-store'");
  });
});
