import { TextLink } from "@/components/text-link";
import { mapAddress, phoneLink } from "@/lib/settings/details";
import type { Setting } from "@/lib/settings/schema";

export function ContactDetails({ company }: { company: Setting<"company"> }) {
  return (
    <address className="space-y-2 not-italic">
      <p>{company.address}</p>
      <p>
        {/* A plain link. No map is loaded here, so nobody is told who visits. */}
        <TextLink href={mapAddress(company)} target="_blank" rel="noopener noreferrer">
          Open the map (new tab)
        </TextLink>
      </p>
      <p>
        <TextLink href={phoneLink(company.phone)}>{company.phone}</TextLink>
      </p>
      <p>
        <TextLink href={`mailto:${company.email}`} className="wrap-anywhere">
          {company.email}
        </TextLink>
      </p>
    </address>
  );
}
