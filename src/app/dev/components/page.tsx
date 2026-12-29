import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button";
import { FormField } from "@/components/form-field";
import { GemMark } from "@/components/gem-mark";
import { Logo } from "@/components/logo";
import { Notice } from "@/components/notice";
import { ResearchList } from "@/components/research-list";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TextLink } from "@/components/text-link";
import type { ResearchItem } from "@/lib/research-list";
import originalLogo from "../../../../logo.png";

export const metadata: Metadata = {
  title: "Components",
  robots: { index: false },
};

const fakeMenu = {
  links: Array.from({ length: 8 }, (_, index) => ({
    label: index % 2 ? "FAKE short" : "FAKE label with exactly forty characters",
    href: index === 1 ? "/dev/components" : `/fake-${index}`,
  })),
  login: "Investor Login",
};

const fakeItems: ResearchItem[] = [
  {
    id: "1",
    title: "FAKE: Short title",
    date: "2001-03-09",
    summary: "Short.",
    href: "#",
    pdfHref: "#",
  },
  {
    id: "2",
    title:
      "FAKE: A very long title that keeps going to show how a heading wraps on a narrow phone screen and on a wide desktop screen",
    date: "2001-11-28",
    summary:
      "FAKE: a long summary. It repeats itself to fill the space. It repeats itself to fill the space. It repeats itself to fill the space. It repeats itself to fill the space. Averyveryverylongwordwithnospacesatalltoshowthatitbreaksinsteadofoverflowing.",
    href: "#",
  },
  {
    id: "3",
    title: "नमुना शीर्षक",
    date: "2000-01-01",
    summary: "यो परीक्षणका लागि मात्र लेखिएको नमुना हो।",
    lang: "ne",
    pdfHref: "#",
  },
];

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-12">
      <h2 className="mb-8 text-title font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Showcase({ theme }: { theme: "light" | "dark" }) {
  return (
    <div className={theme === "light" ? "theme-light" : "theme-dark"}>
      <div className="mx-auto max-w-page px-gutter py-16">
        <p className="mb-8 text-heading font-extrabold">On {theme}</p>

        <Block title="Logo">
          <Logo />
        </Block>

        <Block title="Type">
          <p className="text-display font-extrabold tracking-tight">Display</p>
          <p className="text-heading font-extrabold">Heading</p>
          <p className="text-title font-bold">Title</p>
          <p className="text-lead">Lead paragraph</p>
          <p>Body text</p>
          <p className="text-small text-muted">Small muted text</p>
          <p lang="ne" className="text-title font-bold">
            नेपाली पाठ
          </p>
        </Block>

        <Block title="Buttons and links">
          <div className="flex flex-wrap items-center gap-5">
            <Button>Solid</Button>
            <Button variant="outline">Outline</Button>
            <Button disabled>Disabled</Button>
            <Button working>Save</Button>
            <ButtonLink href="#">Button link</ButtonLink>
            <TextLink href="#">Text link</TextLink>
          </div>
        </Block>

        <Block title="Form fields">
          <form className="space-y-8">
            <FormField
              id={`${theme}-default`}
              name="default"
              label="Default"
              hint="A hint for the reader"
            />
            <FormField
              id={`${theme}-error`}
              name="error"
              label="With an error"
              defaultValue="not-an-email"
              error="Enter an email address, such as name@example.com."
            />
            <FormField
              id={`${theme}-done`}
              name="done"
              label="Done"
              defaultValue="name@example.com"
              done="Saved."
            />
            <FormField
              id={`${theme}-disabled`}
              name="disabled"
              label="Disabled"
              defaultValue="Cannot be changed"
              disabled
            />
          </form>
        </Block>

        <Block title="Notices">
          <div className="space-y-5">
            <Notice title="For information">An ordinary message.</Notice>
            <Notice tone="error" title="Something went wrong">
              Try again.
            </Notice>
            <Notice tone="done" title="Done" />
          </div>
        </Block>

        <section className="border-t border-line py-12">
          <p className="mb-8 text-title font-bold">Research list</p>
          <ResearchList items={fakeItems} />
          <p className="mt-16 mb-4 text-title font-bold">Research list, empty</p>
          <ResearchList items={[]} />
        </section>
      </div>
    </div>
  );
}

/** For development only. In production this page is a 404. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      {/* Eight links, some with the longest label. Then the login alone. */}
      <SiteHeader menu={fakeMenu} />
      <SiteHeader />
      <main>
        <div className="mx-auto max-w-page px-gutter py-16">
          <h1 className="text-heading font-extrabold">Components</h1>

          <h2 className="mt-12 text-title font-bold">
            Gem: original beside the redraw
          </h2>
          <div className="mt-6 flex flex-wrap gap-10">
            <figure>
              {/* Crops logo.png to the gem, at three times its size. */}
              <div className="relative h-[258px] w-[282px] overflow-hidden">
                <Image
                  src={originalLogo}
                  alt="The gem from the original logo file"
                  unoptimized
                  className="absolute top-[-642px] left-[-222px] h-[1536px] w-[1536px] max-w-none"
                />
              </div>
              <figcaption className="mt-3 text-small">
                Original (logo.png, enlarged)
              </figcaption>
            </figure>
            <figure>
              <div className="h-[258px] w-[282px] pt-[12px] pl-[8.4px]">
                <GemMark className="w-[259px]" />
              </div>
              <figcaption className="mt-3 text-small">Redraw (SVG)</figcaption>
            </figure>
          </div>
        </div>
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </main>
      <SiteFooter />
    </>
  );
}
