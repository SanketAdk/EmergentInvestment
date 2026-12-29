import type { Metadata } from "next";
import { z } from "zod";
import { ConfirmDelete } from "@/components/confirm-delete";
import { PageHeading } from "@/components/page-heading";
import { PagesOf } from "@/components/pages-of";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { deleteMessage } from "@/lib/messages/actions";
import { listMessages, messagesPerPage } from "@/lib/messages/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Messages", robots: { index: false } };

type Props = { searchParams: Promise<{ page?: string | string[] }> };
const pageNumber = z.coerce.number().int().min(1).max(100_000).catch(1);

export default async function MessagesPage({ searchParams }: Props) {
  await requireOwner("/admin");
  const page = pageNumber.parse((await searchParams).page ?? 1);
  const { messages, total } = await listMessages(page);
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Messages">
          <p>
            What people sent with the form on the home page, the newest first. Nobody has checked that
            a name or an address is really theirs. Do not open links that you did not expect.
          </p>
        </PageHeading>
      </div>
      {messages.length === 0 ? (
        <p className="mt-10 text-muted">There are no messages{page > 1 ? " in this part" : ""}.</p>
      ) : (
        <ul className="mt-10 space-y-8">
          {messages.map(({ id, name, email, subject, body, sentAt }) => (
            <li key={id} className="border-t-2 border-ink pt-5">
              <h2 className="text-title font-bold wrap-anywhere">{subject}</h2>
              <p className="mt-1 text-small text-muted wrap-anywhere">
                {name}, <a href={`mailto:${encodeURIComponent(email)}`} className="underline underline-offset-4">{email}</a>, {sentAt}
              </p>
              {/* Plain text on purpose: a link in it cannot be pressed. */}
              <p className="mt-4 max-w-text whitespace-pre-wrap wrap-anywhere">{body}</p>
              <div className="mt-4">
                <ConfirmDelete
                  id={id}
                  name={`the message “${subject}” from ${name}`}
                  question="Delete this message for good?"
                  action={deleteMessage}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <PagesOf page={page} total={total} perPage={messagesPerPage} href={(to) => `/admin/messages?page=${to}`} />
    </PrivateShell>
  );
}
