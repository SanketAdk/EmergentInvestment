"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import {
  checkMessage,
  contactAddress,
  type ContactReply,
  type MessageProblems,
  trapField,
} from "@/lib/contact/message";

const failed = "Your message was not sent. Check your connection and try again, or write to us by email.";
const tooMany = "Too many messages were sent. Try again in an hour, or write to us by email.";
const none: MessageProblems = {};

/** What was typed stays until the message has really arrived. */
export function ContactForm() {
  const hydrated = useHydrated();
  const form = useRef<HTMLFormElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<{ round: number; reply: ContactReply } | null>(null);
  const reply = answer?.reply;
  const problems = reply?.result === "problems" ? reply.problems : none;
  const round = answer?.round;

  // Goes to what needs attention: the first wrong field, or else the message.
  useEffect(() => {
    if (round === undefined) return;
    const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (wrong) wrong.focus();
    else outcome.current?.focus();
  }, [round]);

  const show = (next: ContactReply) =>
    setAnswer((last) => ({ round: (last?.round ?? 0) + 1, reply: next }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sent = Object.fromEntries(new FormData(event.currentTarget));
    const checked = checkMessage(sent);
    if ("problems" in checked) return show({ result: "problems", problems: checked.problems });
    setWorking(true);
    let next: ContactReply;
    try {
      const response = await fetch(contactAddress, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sent),
      });
      next = (await response.json()) as ContactReply;
    } catch {
      next = { result: "failed" };
    }
    setWorking(false);
    if (next.result === "sent") form.current?.reset();
    show(next);
  }

  return (
    <form ref={form} onSubmit={submit} noValidate aria-label="Send us a message" className="space-y-6">
      <div ref={outcome} tabIndex={-1} className="focus:outline-none">
        {working ? null : reply?.result === "sent" ? (
          <Notice tone="done" title="Thank you. Your message has arrived." />
        ) : reply?.result === "too-many" ? (
          <Notice tone="error" title={tooMany} />
        ) : reply?.result === "failed" ? (
          <Notice tone="error" title={failed} />
        ) : null}
      </div>
      <FormField name="name" id="contact-name" label="Name" autoComplete="name" error={problems.name} required />
      <FormField
        name="email"
        id="contact-email"
        type="email"
        label="Email"
        autoComplete="email"
        error={problems.email}
        required
      />
      <FormField name="subject" id="contact-subject" label="Subject" error={problems.subject} required />
      <TextAreaField
        name="message"
        id="contact-message"
        label="Message"
        rows={6}
        error={problems.message}
        required
      />
      {/* For simple spam programs. Nobody sees it, or reaches it with the keyboard. */}
      <div aria-hidden="true" className="absolute -left-[999rem] size-px overflow-hidden">
        <label>
          Leave this empty
          <input name={trapField} type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="max-w-text text-small text-muted">
        We use what you send only to read and answer your message. It is kept on this website and may
        be sent to us by email. Only we can read it.
      </p>
      <Button type="submit" working={working} disabled={!hydrated}>
        Send message
      </Button>
    </form>
  );
}
