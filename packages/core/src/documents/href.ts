import { documentTypeSync } from "./registry";
import type { Document, DocumentTypeDef } from "./types";

/** The Vault's generic page for any Document. */
export function vaultDocPath(id: string): string {
  return `/vault/d/${id}`;
}

/** Route that opens a Document: the type's own page when it has one, else the Vault's generic page. */
export function docHref(doc: Document, def: DocumentTypeDef | undefined = documentTypeSync(doc.type)): string {
  return def?.href?.(doc) ?? vaultDocPath(doc.id);
}

/** Route of a type's Base. */
export function basePath(type: string): string {
  return `/base/${type}`;
}

/** Route of a type's Templates: they all live on the Journal's Types, its Templates tab (ADR 0148), one section per type. */
export function templatesPath(type: string): string {
  return `/app/journal/t?tab=templates#templates-${type}`;
}

/**
 * Route of the Day of a date, in the Journal: any App can lead to a Day without
 * importing the Journal. Given `today`, today's Day is the bare Journal, as the
 * Journal's own links are.
 */
export function dayPath(date: string, today?: string): string {
  return today && date === today ? "/app/journal" : `/app/journal?d=${date}`;
}
