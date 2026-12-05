import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The documents, from the project root (tests run from there). */
const root = process.cwd();
const docs = [
  'README.md',
  ...readdirSync(join(root, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
];

/** A heading's anchor as GitHub makes it: lower case, punctuation dropped, spaces to hyphens. */
function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

function anchors(file: string): Set<string> {
  const text = readFileSync(file, 'utf8');
  return new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1])));
}

/** Links to files in the project (and their #sections): not to the web. */
function localLinks(file: string): { target: string; anchor: string | null }[] {
  const text = readFileSync(join(root, file), 'utf8').replace(/```[\s\S]*?```/g, '');
  return [...text.matchAll(/\]\(([^)\s]+)\)|\b(?:href|src)="([^"]+)"/g)]
    .map((m) => m[1] ?? m[2])
    .filter((href) => !/^[a-z]+:/i.test(href))
    .map((href) => {
      const [path, anchor] = href.split('#');
      return { target: path ? resolve(dirname(join(root, file)), path) : join(root, file), anchor: anchor ?? null };
    });
}

describe('documentation links', () => {
  it.each(docs)('%s links only to files that exist', (file) => {
    const missing = localLinks(file)
      .filter((l) => !existsSync(l.target))
      .map((l) => l.target);
    expect(missing).toEqual([]);
  });

  it.each(docs)('%s links only to sections that exist', (file) => {
    const missing = localLinks(file)
      .filter((l) => l.anchor && l.target.endsWith('.md') && existsSync(l.target) && !anchors(l.target).has(l.anchor))
      .map((l) => `${l.target}#${l.anchor}`);
    expect(missing).toEqual([]);
  });
});
