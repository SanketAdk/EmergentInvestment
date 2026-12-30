import type { UseFormReturn } from "react-hook-form";
import type { PageDraft } from "@/lib/pages/draft";
import { type ReadSection, type Section, type SectionProblem, type SectionType } from "./registry";
import type { Theme } from "./define";

/**
 * The fields of every type together, so that the form library can name them.
 * Each section holds only those of its own type, and the server checks that.
 */
export type ContentValues = {
  heading: string;
  intro: string;
  buttonLabel: string;
  buttonLink: string;
  /** Rich text, kept whole. */
  body: unknown;
  image: unknown;
  /** The list of principles. */
  items: unknown;
  count: string;
  headingNe: string;
  introNe: string;
  buttonLabelNe: string;
  /** The slides of a large heading after the first. */
  slides: unknown;
};

export type SectionValues = {
  id: string;
  type: SectionType | "";
  version: number;
  hidden: boolean;
  theme: Theme;
  arrangement: string;
  content: ContentValues;
  /** Not empty for a section that could not be read. It can only be removed. */
  problem: "" | SectionProblem["reason"];
};

export type EditorValues = {
  title: string;
  searchTitle: string;
  searchDescription: string;
  sections: SectionValues[];
};

export type SectionFormProps = {
  /** The id of the section, for the ids of its fields. */
  id: string;
  path: `sections.${number}.content`;
  form: UseFormReturn<EditorValues>;
  errorOf: (field: string) => string | undefined;
};

export function toValues(section: Section): SectionValues {
  return { ...section, content: section.content as unknown as ContentValues, problem: "" };
}

/** `newId` names a damaged section, which may have no id of its own. */
export function readValues(results: readonly ReadSection[], newId: () => string): SectionValues[] {
  return results.map((result) =>
    "section" in result
      ? toValues(result.section)
      : {
          id: newId(),
          type: "",
          version: 1,
          hidden: true,
          theme: "light",
          arrangement: "",
          content: {} as ContentValues,
          problem: result.problem.reason,
        },
  );
}

/** What is sent to be saved. */
export function toPage(values: EditorValues): PageDraft {
  return {
    title: values.title,
    searchTitle: values.searchTitle,
    searchDescription: values.searchDescription,
    sections: values.sections.map(
      ({ id, type, version, hidden, theme, arrangement, content }) =>
        ({ id, type, version, hidden, theme, arrangement, content }) as unknown as Section,
    ),
  };
}
