import { useWatch } from "react-hook-form";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import type { SectionFormProps } from "../editor-values";
import { emptySlide, type HeroSlide, mostMoreSlides } from "./schema";

/** Heading, text and button: the first slide, and all of a call to action. */
export function HeadingFields({ id, path, form, errorOf }: SectionFormProps) {
  return (
    <>
      <FormField
        {...form.register(`${path}.heading`)}
        id={`${id}-heading`}
        label="Heading"
        error={errorOf("heading")}
      />
      <TextAreaField
        {...form.register(`${path}.intro`)}
        id={`${id}-intro`}
        label="Opening text"
        hint="One or two sentences under the heading. You may leave it empty."
        error={errorOf("intro")}
      />
      <FormField
        {...form.register(`${path}.buttonLabel`)}
        id={`${id}-buttonLabel`}
        label="Words on the button"
        hint="Leave this and the link empty for no button."
        error={errorOf("buttonLabel")}
      />
      <FormField
        {...form.register(`${path}.buttonLink`)}
        id={`${id}-buttonLink`}
        label="Link of the button"
        hint="Such as https://example.com, or /about for a page on this site."
        error={errorOf("buttonLink")}
      />
    </>
  );
}

const nepali = [
  { field: "headingNe", label: "Heading in Nepali", most: 160 },
  { field: "introNe", label: "Opening text in Nepali", most: 800 },
  { field: "buttonLabelNe", label: "Words on the button in Nepali", most: 60 },
] as const;

export function HeroForm(props: SectionFormProps) {
  const { id, path, form, errorOf } = props;
  const slides = (useWatch({ control: form.control, name: `${path}.slides` }) ?? []) as HeroSlide[];
  const set = (next: HeroSlide[]) => form.setValue(`${path}.slides`, next, { shouldDirty: true });

  return (
    <>
      <HeadingFields {...props} />
      {nepali.map(({ field, label }) => (
        <FormField
          key={field}
          {...form.register(`${path}.${field}`)}
          id={`${id}-${field}`}
          lang="ne"
          label={label}
          hint="Shown under the English. You may leave it empty."
          error={errorOf(field)}
        />
      ))}
      {slides.map((slide, index) => (
        <SlideFields
          key={index}
          id={`${id}-slides-${index}`}
          number={index + 2}
          slide={slide}
          errorOf={(field) => errorOf(`slides-${index}-${field}`)}
          onChange={(change) =>
            set(slides.map((old, place) => (place === index ? { ...old, ...change } : old)))
          }
          onRemove={() => set(slides.toSpliced(index, 1))}
        />
      ))}
      <div className="max-w-text space-y-2">
        <Button
          size="small"
          variant="outline"
          disabled={slides.length >= mostMoreSlides}
          onClick={() => set([...slides, emptySlide()])}
        >
          Add a slide
        </Button>
        <p className="text-small text-muted">
          At most {mostMoreSlides + 1} slides. Visitors see them only with the layout “Slides over the
          moving scene”. Other layouts show the first one.
        </p>
      </div>
    </>
  );
}

type SlideProps = {
  id: string;
  number: number;
  slide: HeroSlide;
  errorOf: (field: string) => string | undefined;
  onChange: (change: Partial<HeroSlide>) => void;
  onRemove: () => void;
};

function SlideFields({ id, number, slide, errorOf, onChange, onRemove }: SlideProps) {
  const field = (name: keyof HeroSlide, label: string, most?: number, hint?: string) => (
    <FormField
      name={`${id}-${name}`}
      label={label}
      hint={hint}
      lang={name.endsWith("Ne") ? "ne" : undefined}
      maxLength={most}
      value={slide[name]}
      error={errorOf(name)}
      onChange={(event) => onChange({ [name]: event.target.value })}
    />
  );
  return (
    <fieldset className="max-w-text space-y-4 border-2 border-control p-4">
      <legend className="px-2 font-bold">Slide {number}</legend>
      {field("heading", "Heading", 160)}
      <TextAreaField
        name={`${id}-intro`}
        id={`${id}-intro`}
        label="Opening text"
        hint="You may leave it empty."
        maxLength={800}
        value={slide.intro}
        error={errorOf("intro")}
        onChange={(event) => onChange({ intro: event.target.value })}
      />
      {field("buttonLabel", "Words on the button", 60, "Leave this and the link empty for no button.")}
      {field("buttonLink", "Link of the button", undefined, "Such as https://example.com, or /about.")}
      {nepali.map(({ field: name, label, most }) => (
        <div key={name}>{field(name, label, most, "You may leave it empty.")}</div>
      ))}
      <Button size="small" variant="outline" aria-label={`Remove slide ${number}`} onClick={onRemove}>
        Remove
      </Button>
    </fieldset>
  );
}
