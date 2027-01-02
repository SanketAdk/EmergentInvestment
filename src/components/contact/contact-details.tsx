import { TextLink } from "@/components/text-link";
import { mapAddress, mapInPage, phoneLink } from "@/lib/settings/details";
import type { Setting } from "@/lib/settings/schema";
import { OfficeMap } from "./office-map";

type Props = {
  company: Setting<"company">;
  /** Only on public pages: the policy of the others allows no map. */
  withMap?: boolean;
};

export function ContactDetails({ company, withMap = false }: Props) {
  return (
    <address className="space-y-2 not-italic">
      <p className="wrap-break-word">{company.address}</p>
      {withMap ? <OfficeMap address={mapInPage(company)} /> : null}
      <p>
        <TextLink href={mapAddress(company)} target="_blank" rel="noopener noreferrer">
          Open in Google Maps (new tab)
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
