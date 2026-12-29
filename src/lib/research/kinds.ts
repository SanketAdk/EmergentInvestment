/** The two kinds of research, and where each one is on the public site. */
export const kinds = {
  article: { list: "/insights", all: "All insights", name: "Article" },
  document: { list: "/documents", all: "All documents", name: "PDF" },
} as const;

export type ItemKind = keyof typeof kinds;

export const isKind = (kind: string): kind is ItemKind => Object.hasOwn(kinds, kind);

export const itemPath = (kind: ItemKind, slug: string) => `${kinds[kind].list}/${slug}`;
