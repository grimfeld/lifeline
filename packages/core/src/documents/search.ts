import { excerpt, splitFrontmatter } from "../markdown";
import { visibleUnder, type PrivateGate } from "../private";
import { aliasesOf, type Document, type DocumentTypeDef } from "./types";
import { isVaultType } from "./registry";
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
export function snippetAround(text: string, from: number, to: number, radius = 60): string {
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
 * Case-insensitive full-text over title, aliases (frontmatter) and body.
 * Ranking: title match, then alias, then body; ties by most recently updated.
 */
export function searchDocuments(docs: Document[], query: string, aliasesOf: (n: Document) => string[] = () => []): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: { doc: Document; rank: number; snippet: string }[] = [];
  for (const doc of docs) {
    if (doc.title.toLowerCase().includes(q)) {
      hits.push({ doc, rank: 0, snippet: excerpt(bodyOf(doc), 120) });
      continue;
    }
    if (aliasesOf(doc).some((a) => a.toLowerCase().includes(q))) {
      hits.push({ doc, rank: 1, snippet: excerpt(bodyOf(doc), 120) });
      continue;
    }
    const text = plainText(bodyOf(doc));
    const i = text.toLowerCase().indexOf(q);
    if (i >= 0) hits.push({ doc, rank: 2, snippet: snippetAround(text, i, i + q.length) });
  }
  return hits.sort((a, b) => a.rank - b.rank || b.doc.updatedAt.localeCompare(a.doc.updatedAt)).map(({ doc, snippet }) => ({ doc, snippet }));
}

/** The palette searches pages from this many letters on: fewer would match half of everything. */
export const PAGE_SEARCH_MIN = 3;

/**
 * The palette's search (#899): Days and other pages whose words match, with the
 * words around the match. A page is a Document with words of its own: a body-first
 * type's, or any other with a body written; never a template or an internal one.
 * Pages behind the Private lock are never listed while it is locked, even should
 * a caller hand them in (ADR 0038). Nothing below `PAGE_SEARCH_MIN` letters.
 */
export function searchPages(
  docs: Document[],
  query: string,
  { gate, typeOf }: { gate: PrivateGate; typeOf: (type: string) => DocumentTypeDef | undefined },
): SearchHit[] {
  if (query.trim().length < PAGE_SEARCH_MIN) return [];
  const pages = visibleUnder(docs, gate).filter((d) => {
    if (d.type === TEMPLATE_TYPE) return false;
    const def = typeOf(d.type);
    if (def?.internal) return false;
    return (def && isVaultType(def)) || bodyOf(d).trim() !== "";
  });
  return searchDocuments(pages, query, (d) => aliasesOf(d, typeOf(d.type)));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
