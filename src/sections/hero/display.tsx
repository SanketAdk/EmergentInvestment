import { Source_Serif_4 } from "next/font/google";
import { buttonStyle } from "@/components/button";
import { SocialLinks } from "@/components/contact/social-links";
import { HeroSlides } from "@/components/hero/slides";
import { SiteLink } from "@/components/site-link";
import type { DisplayProps } from "../display";
import { type HeroSlide, slidesOf } from "./schema";

// Here and not in the layout, so that only pages with a large heading fetch it.
const serif = Source_Serif_4({ subsets: ["latin", "latin-ext"], weight: "300", variable: "--font-hero-serif" });

export function HeroDisplay(props: DisplayProps<"hero">) {
  const { section, headingId, isPageHeading } = props;
  if (section.arrangement === "scene") return <SceneDisplay {...props} />;

  const { heading, intro, buttonLabel, buttonLink, headingNe, introNe, buttonLabelNe } = section.content;
  const Heading = isPageHeading ? "h1" : "h2";
  const centre = section.arrangement === "centre";
  return (
    <div className={centre ? "flex flex-col items-center text-center" : ""}>
      {heading ? (
        <Heading
          id={headingId}
          className="max-w-[18ch] text-display font-extrabold tracking-tight wrap-break-word"
        >
          {heading}
        </Heading>
      ) : null}
      {headingNe ? <p lang="ne" className="mt-6 text-title font-bold wrap-break-word">{headingNe}</p> : null}
      {intro ? <p className="mt-8 max-w-text text-lead whitespace-pre-line">{intro}</p> : null}
      {introNe ? <p lang="ne" className="mt-4 max-w-text text-lead">{introNe}</p> : null}
      {buttonLabel && buttonLink ? (
        <SiteLink href={buttonLink} className={`mt-10 flex-wrap gap-x-3 ${buttonStyle("solid")}`}>
          {buttonLabel}
          {buttonLabelNe ? <span lang="ne">{buttonLabelNe}</span> : null}
        </SiteLink>
      ) : null}
    </div>
  );
}

function SceneDisplay({ section, headingId, isPageHeading, details }: DisplayProps<"hero">) {
  const slides = slidesOf(section.content);
  return (
    <HeroSlides
      label={slides[0]?.heading || "Introduction"}
      slides={slides.map((slide, index) => (
        <SlideText
          key={index}
          slide={slide}
          headingId={index === 0 ? headingId : undefined}
          isPageHeading={isPageHeading && index === 0}
        />
      ))}
    >
      <div className="absolute inset-y-0 right-5 hidden items-center md:flex">
        <SocialLinks social={details.social} look="column" />
      </div>
    </HeroSlides>
  );
}

type SlideProps = { slide: HeroSlide; headingId?: string; isPageHeading: boolean };

function SlideText({ slide, headingId, isPageHeading }: SlideProps) {
  const Heading = isPageHeading ? "h1" : "h2";
  return (
    <div className={`${serif.variable} flex max-w-4xl flex-col items-center text-center`}>
      {slide.heading ? (
        <Heading id={headingId} className="font-hero text-heading font-light text-balance wrap-anywhere">
          {slide.heading}
        </Heading>
      ) : null}
      {slide.headingNe ? (
        <p lang="ne" className="mt-4 text-title wrap-anywhere">
          {slide.headingNe}
        </p>
      ) : null}
      {slide.intro ? (
        <p className="mt-6 max-w-text text-lead whitespace-pre-line wrap-anywhere">{slide.intro}</p>
      ) : null}
      {slide.introNe ? (
        <p lang="ne" className="mt-3 max-w-text wrap-anywhere">
          {slide.introNe}
        </p>
      ) : null}
      {slide.buttonLabel && slide.buttonLink ? (
        <SiteLink
          href={slide.buttonLink}
          className="mt-10 inline-flex min-h-12 flex-wrap items-center justify-center gap-x-3 border border-white bg-black/50 px-8 py-3 hover:bg-white hover:text-black"
        >
          {slide.buttonLabel}
          {slide.buttonLabelNe ? <span lang="ne">{slide.buttonLabelNe}</span> : null}
        </SiteLink>
      ) : null}
    </div>
  );
}
