import { excerpt, splitFrontmatter } from "../markdown";
import { visibleUnder, type PrivateGate } from "../private";
import { aliasesOf, type Document, type DocumentTypeDef } from "./types";
import { isVaultDoc } from "./registry";
import { TEMPLATE_TYPE } from "./ops";

const bodyOf = (n: Document) => (typeof n.body === "string" ? n.body : "");

/** Plain-ish version of a body for snippets (no frontmatter/fences/markdown syntax; newlines kept as spaces). */
function plainText(body: string): string {
  return splitFrontmatter(body)
    .content.replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, a, b) => b ?? a)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** `radius` chars either side of [from, to) in `text`, with ellipses where cut. */
function snippetAround(text: string, from: number, to: number, radius = 60): string {
  const start = Math.max(0, from - radius);
  const end = Math.min(text.length, to + radius);
  return (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
}

/** Excerpt around the first `#tag` occurrence in the body (falls back to the plain excerpt). */
export function tagSnippet(body: string, tag: string, radius = 60): string {
  const text = plainText(body);
  const re = new RegExp(`(^|[^\\w#/])#${escapeRe(tag)}(?![\\w/-])`, "i");
  const m = re.exec(text);
  if (!m) return excerpt(body, radius * 2);
  const from = m.index + (m[1] ?? "").length;
  return snippetAround(text, from, from + tag.length + 1, radius);
}

export interface SearchHit {
  doc: Document;
  /** Where the query matched: title/alias hits show the excerpt, body hits a snippet around the match. */
  snippet: string;
}

interface Words {
  body: string;
  plain: string;
  lower: string;
}

/**
 * Each Document's words, stripped and lower-cased once: the store hands back the
 * same object for a Document that hasn't changed, so typing in the palette
 * re-strips nothing. Keyed by the object, so a dropped Document drops its entry.
 */
const wordsCache = new WeakMap<Document, Words>();

function wordsOf(doc: Document): Words {
  const body = bodyOf(doc);
  const cached = wordsCache.get(doc);
  if (cached && cached.body === body) return cached;
  const plain = plainText(body);
  const words = { body, plain, lower: plain.toLowerCase() };
  wordsCache.set(doc, words);
  return words;
}

/** The start of a body's words, as `excerpt` gives it. */
function opening(plain: string, n = 120): string {
  return plain.length > n ? plain.slice(0, n - 1) + "…" : plain;
}

/**
 * Case-insensitive full-text over title, aliases (frontmatter) and body.
 * Ranking: title match, then alias, then body; ties by most recently updated.
 * Keeps the best `limit` hits, and builds the words around a match only for those.
 */
export function searchDocuments(
  docs: Document[],
  query: string,
  aliasesFor: (n: Document) => string[] = () => [],
  limit = Infinity,
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: { doc: Document; rank: number; at: number }[] = [];
  for (const doc of docs) {
    if (doc.title.toLowerCase().includes(q)) hits.push({ doc, rank: 0, at: -1 });
    else if (aliasesFor(doc).some((a) => a.toLowerCase().includes(q))) hits.push({ doc, rank: 1, at: -1 });
    else {
      const at = wordsOf(doc).lower.indexOf(q);
      if (at >= 0) hits.push({ doc, rank: 2, at });
    }
  }
  return hits
    .sort((a, b) => a.rank - b.rank || b.doc.updatedAt.localeCompare(a.doc.updatedAt))
    .slice(0, limit)
    .map(({ doc, at }) => {
      const { plain } = wordsOf(doc);
      return { doc, snippet: at < 0 ? opening(plain) : snippetAround(plain, at, at + q.length) };
    });
}

/** The palette searches pages from this many letters on: fewer would match half of everything. */
export const PAGE_SEARCH_MIN = 3;

/**
 * The palette's search (#899): Days and other pages whose words match, with the
 * words around the match. A page is what the Vault lists (`isVaultDoc`), never a
 * template.
 * Pages behind the Private lock are never listed while it is locked, even should
 * a caller hand them in (ADR 0038). Nothing below `PAGE_SEARCH_MIN` letters.
 */
export function searchPages(
  docs: Document[],
  query: string,
  { gate, typeOf, limit }: { gate: PrivateGate; typeOf: (type: string) => DocumentTypeDef | undefined; limit?: number },
): SearchHit[] {
  if (query.trim().length < PAGE_SEARCH_MIN) return [];
  const pages = visibleUnder(docs, gate).filter((d) => d.type !== TEMPLATE_TYPE && isVaultDoc(d, typeOf(d.type)));
  return searchDocuments(pages, query, (d) => aliasesOf(d, typeOf(d.type)), limit);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
