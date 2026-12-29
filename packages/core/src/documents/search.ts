import { clip, excerpt, splitFrontmatter } from "../markdown";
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

/**
 * One character as the search compares it: without its accent, a curly quote as a straight one.
 * Always one for one, so a place in the folded text is the same place in the text it came from.
 */
function foldChar(c: string): string {
  if (/[\u2018\u2019\u02bc]/.test(c)) return "'";
  if (/[\u201c\u201d]/.test(c)) return '"';
  const bare = c.normalize("NFD").replace(/\p{M}+/gu, "");
  return bare.length === 1 ? bare : c;
}

/** What the search compares: `text` (accents composed, NFC) without capitals, accents or curly quotes, each letter in its place. */
const fold = (text: string) => text.replace(/[^\x00-\x7f]/g, foldChar).toLowerCase();
const foldAny = (text: string) => fold(text.normalize("NFC"));

interface Words {
  body: string;
  plain: string;
  folded: string;
}

/**
 * Each Document's words, stripped and folded once: the store hands back the
 * same object for a Document that hasn't changed, so typing in the palette
 * re-strips nothing. Keyed by the object, so a dropped Document drops its entry.
 */
const wordsCache = new WeakMap<Document, Words>();

function wordsOf(doc: Document): Words {
  const body = bodyOf(doc);
  const cached = wordsCache.get(doc);
  if (cached && cached.body === body) return cached;
  const plain = plainText(body).normalize("NFC");
  const words = { body, plain, folded: fold(plain) };
  wordsCache.set(doc, words);
  return words;
}

/** The start of a body's words, as `excerpt` gives it. */
const opening = (plain: string, n = 120) => clip(plain, n);

/**
 * Full-text over title, aliases (frontmatter) and body, whatever the capitals, accents or quotes.
 * Ranking: the title itself, then a title match, then alias, then body; ties by most recently updated.
 * Keeps the best `limit` hits, and builds the words around a match only for those.
 */
export function searchDocuments(
  docs: Document[],
  query: string,
  aliasesFor: (n: Document) => string[] = () => [],
  limit = Infinity,
): SearchHit[] {
  const q = foldAny(query).replace(/\s+/g, " ").trim();
  if (!q) return [];
  // A body's words are read without these marks (`plainText`), so they are looked for without them.
  const words = q.replace(/[*_>`]/g, "").trim();
  const hits: { doc: Document; rank: number; at: number }[] = [];
  for (const doc of docs) {
    const title = foldAny(doc.title);
    if (title.includes(q)) hits.push({ doc, rank: title === q ? 0 : 1, at: -1 });
    else if (aliasesFor(doc).some((a) => foldAny(a).includes(q))) hits.push({ doc, rank: 2, at: -1 });
    else if (words) {
      const at = wordsOf(doc).folded.indexOf(words);
      if (at >= 0) hits.push({ doc, rank: 3, at });
    }
  }
  return hits
    .sort((a, b) => a.rank - b.rank || b.doc.updatedAt.localeCompare(a.doc.updatedAt))
    .slice(0, limit)
    .map(({ doc, at }) => {
      const { plain } = wordsOf(doc);
      return { doc, snippet: at < 0 ? opening(plain) : snippetAround(plain, at, at + words.length) };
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
