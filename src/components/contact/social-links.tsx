import type { ReactNode } from "react";
import { FacebookIcon, InstagramIcon, LinkedInIcon } from "@/components/brand-icons";
import { iconLink, roundIconLink } from "@/components/icon-link";
import type { Setting } from "@/lib/settings/schema";

const sites: { key: keyof Setting<"social">; name: string; icon: ReactNode }[] = [
  { key: "facebook", name: "Facebook", icon: <FacebookIcon /> },
  { key: "linkedin", name: "LinkedIn", icon: <LinkedInIcon /> },
  { key: "instagram", name: "Instagram", icon: <InstagramIcon /> },
];

/** A site without a link has no icon. Nothing is loaded from these sites. */
export function SocialLinks({
  social,
  look = "row",
}: {
  social: Setting<"social">;
  look?: "row" | "column";
}) {
  const shown = sites.filter(({ key }) => social[key]);
  if (shown.length === 0) return null;
  return (
    <ul aria-label="Social media" className={look === "row" ? "flex flex-wrap gap-2" : "flex flex-col gap-3"}>
      {shown.map(({ key, name, icon }) => (
        <li key={key}>
          <a
            href={social[key]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name} (new tab)`}
            title={name}
            className={look === "row" ? iconLink : roundIconLink}
          >
            {icon}
          </a>
        </li>
      ))}
    </ul>
  );
}
