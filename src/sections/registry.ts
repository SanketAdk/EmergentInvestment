import { z } from "zod";
import { callToAction } from "./call-to-action/schema";
import { contact } from "./contact/schema";
import type { SectionDefinition, Theme } from "./define";
import { featuredDocuments, featuredResearch } from "./featured/schema";
import { hero } from "./hero/schema";
import { principles } from "./principles/schema";
import { text } from "./text/schema";
import { textImage } from "./text-image/schema";

/** Every section type. How each one looks is in display.tsx. */
export const definitions = {
  hero,
  text,
  "text-image": textImage,
  principles,
  "featured-research": featuredResearch,
  "featured-documents": featuredDocuments,
  "call-to-action": callToAction,
  contact,
} as const;

export type SectionType = keyof typeof definitions;
type Definition<Type extends SectionType> = (typeof definitions)[Type];
export type ContentOf<Type extends SectionType> = z.infer<Definition<Type>["content"]>;
export type ArrangementOf<Type extends SectionType> =
  Definition<Type>["arrangements"][number]["value"];

export type SectionOf<Type extends SectionType> = {
  id: string;
  type: Type;
  version: number;
  hidden: boolean;
  theme: Theme;
  arrangement: ArrangementOf<Type>;
  content: ContentOf<Type>;
};
export type Section = { [Type in SectionType]: SectionOf<Type> }[SectionType];

/** Why a section cannot be used. `position` counts from 1, as the owner sees it. */
export type SectionProblem = {
  position: number;
  reason: "unknown" | "damaged" | "newer";
};
export type ReadSection = { section: Section } | { problem: SectionProblem };

const envelope = z.object({
  id: z.uuid(),
  type: z.string(),
  version: z.int().min(1),
  hidden: z.boolean(),
  theme: z.enum(["light", "dark"]),
  arrangement: z.string(),
  content: z.unknown(),
});

function isSectionType(type: string): type is SectionType {
  return Object.hasOwn(definitions, type);
}

/** For code that treats all types alike. */
function definitionOf(type: SectionType): SectionDefinition {
  return definitions[type] as unknown as SectionDefinition;
}

function readOne(raw: unknown, position: number): ReadSection {
  const problem = (reason: SectionProblem["reason"]) => ({ problem: { position, reason } });
  try {
    const outer = envelope.safeParse(raw);
    if (!outer.success) return problem("damaged");
    const { type } = outer.data;
    if (!isSectionType(type)) return problem("unknown");

    const definition = definitionOf(type);
    if (outer.data.version > definition.version) return problem("newer");
    if (!definition.arrangements.some(({ value }) => value === outer.data.arrangement)) {
      return problem("damaged");
    }
    let { content } = outer.data;
    for (let version = outer.data.version; version < definition.version; version++) {
      const upgrade = definition.upgrades?.[version];
      if (!upgrade) return problem("damaged");
      content = upgrade(content);
    }
    const inner = definition.content.safeParse(content);
    if (!inner.success) return problem("damaged");
    return {
      section: {
        ...outer.data,
        version: definition.version,
        content: inner.data,
      } as unknown as Section,
    };
  } catch {
    // Such as content nested so deeply that checking it fails.
    return problem("damaged");
  }
}

/** Reads each section by itself, so that a damaged one never affects the others. */
export function readSections(raw: unknown): ReadSection[] {
  return Array.isArray(raw)
    ? raw.map((item, index) => readOne(item, index + 1))
    : [{ problem: { position: 1, reason: "damaged" } }];
}

/** What is wrong with the content of a section that could not be read, field by field. */
export function contentIssues(raw: unknown): z.core.$ZodIssue[] {
  const outer = envelope.safeParse(raw);
  if (!outer.success || !isSectionType(outer.data.type)) return [];
  try {
    return definitionOf(outer.data.type).content.safeParse(outer.data.content).error?.issues ?? [];
  } catch {
    return [];
  }
}

export function missingIn(section: Section): Record<string, string> {
  return definitionOf(section.type).missing(section.content);
}

export function emptySection(type: SectionType, id: string): Section {
  const definition = definitionOf(type);
  return {
    id,
    type,
    version: definition.version,
    hidden: false,
    theme: "light",
    arrangement: definition.arrangements[0]?.value,
    content: definition.empty(),
  } as unknown as Section;
}

export function sectionImages(section: Section): string[] {
  return definitionOf(section.type).images(section.content);
}
