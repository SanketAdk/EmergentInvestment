"use client";

import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { FieldFrame, FormField } from "@/components/form-field";
import { isSafeLink, linkHelp } from "@/lib/links";
import type { ImageUse, RichTextDoc } from "@/lib/rich-text/schema";
import { ImageNode } from "./image-node";
import { DescriptionFields, ImageUpload } from "./image-upload";

/*
 * Offers only what src/lib/rich-text/schema.ts allows. That schema, checked on
 * the server, is what keeps text safe, and not this editor.
 */

// Tab leaves the editor from inside a table too, so the keyboard is never stuck.
const PlainTable = Table.extend({
  addKeyboardShortcuts() {
    const shortcuts = { ...this.parent?.() };
    delete shortcuts.Tab;
    delete shortcuts["Shift-Tab"];
    return shortcuts;
  },
});

const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    // It adds a line by itself, which would count as a change.
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: false,
      isAllowedUri: (address) => isSafeLink(address),
      HTMLAttributes: { target: null, rel: null },
    },
  }),
  PlainTable.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  ImageNode,
];

type Props = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** The language of the text, when it is not English. */
  lang?: string;
  /** Read once. After that the editor holds the text. */
  initial: RichTextDoc;
  onChange: (doc: unknown) => void;
};

export function RichTextField({ id, label, hint, error, lang, initial, onChange }: Props) {
  const editorProps = useMemo(() => {
    const describedBy = [hint && `${id}-hint`, error && `${id}-message`].filter(Boolean).join(" ");
    const attributes: Record<string, string> = {
      id,
      role: "textbox",
      "aria-multiline": "true",
      "aria-labelledby": `${id}-label`,
    };
    if (describedBy) attributes["aria-describedby"] = describedBy;
    if (error) attributes["aria-invalid"] = "true";
    if (lang) attributes.lang = lang;
    return { attributes };
  }, [id, hint, error, lang]);

  const editor = useEditor({
    extensions,
    editorProps,
    // The page is first drawn on the server, where there is no editor.
    immediatelyRender: false,
    content: initial.content.length > 0 ? initial : "",
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
  });

  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <div className={`mt-2 ${error ? "border-4 border-ink" : "border-2 border-control"}`}>
        {editor ? <Toolbar id={id} editor={editor} /> : null}
        <EditorContent editor={editor} className="rich-editor min-h-40" />
      </div>
    </FieldFrame>
  );
}

function Toolbar({ id, editor }: { id: string; editor: Editor }) {
  const [address, setAddress] = useState<string | null>(null);
  const [linkError, setLinkError] = useState("");
  const [isAddingImage, setIsAddingImage] = useState(false);
  /** The image whose description is being changed. */
  const [described, setDescribed] = useState<ImageUse | null>(null);
  const now = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      heading: current.isActive("heading", { level: 2 }),
      small: current.isActive("heading", { level: 3 }),
      bullets: current.isActive("bulletList"),
      numbers: current.isActive("orderedList"),
      quote: current.isActive("blockquote"),
      link: current.isActive("link"),
      table: current.isActive("table"),
      image: current.isActive("image"),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  const tool = (label: string, press: () => void, pressed?: boolean, disabled = false) => (
    <Button
      key={label}
      size="small"
      variant={pressed ? "solid" : "outline"}
      aria-pressed={pressed}
      disabled={disabled}
      // Keeps the selection in the text.
      onMouseDown={(event) => event.preventDefault()}
      onClick={press}
    >
      {label}
    </Button>
  );
  const chain = () => editor.chain().focus();

  function closeAll() {
    setAddress(null);
    setIsAddingImage(false);
    setDescribed(null);
  }

  function openLink() {
    closeAll();
    setLinkError("");
    setAddress(String(editor.getAttributes("link").href ?? ""));
  }

  function applyLink() {
    const href = (address ?? "").trim();
    if (editor.state.selection.empty && !now.link) {
      return setLinkError("First select the words in the text that should become the link.");
    }
    if (!isSafeLink(href)) return setLinkError(linkHelp);
    chain().extendMarkRange("link").setLink({ href }).run();
    setAddress(null);
  }

  return (
    <div className="border-b-2 border-control p-2">
      <div role="group" aria-label="Formatting" className="flex flex-wrap gap-1">
        {tool("Bold", () => chain().toggleBold().run(), now.bold)}
        {tool("Italic", () => chain().toggleItalic().run(), now.italic)}
        {tool("Heading", () => chain().toggleHeading({ level: 2 }).run(), now.heading)}
        {tool("Small heading", () => chain().toggleHeading({ level: 3 }).run(), now.small)}
        {tool("Bullet list", () => chain().toggleBulletList().run(), now.bullets)}
        {tool("Numbered list", () => chain().toggleOrderedList().run(), now.numbers)}
        {tool("Quote", () => chain().toggleBlockquote().run(), now.quote)}
        {tool("Link", openLink, now.link)}
        {now.link
          ? tool("Remove link", () => chain().extendMarkRange("link").unsetLink().run())
          : null}
        {now.table
          ? null
          : tool("Table", () =>
              chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
            )}
        {tool("Image", () => {
          closeAll();
          setIsAddingImage(true);
        })}
        {now.image
          ? tool("Describe image", () => {
              closeAll();
              setDescribed(editor.getAttributes("image") as ImageUse);
            })
          : null}
        {tool("Undo", () => chain().undo().run(), undefined, !now.canUndo)}
        {tool("Redo", () => chain().redo().run(), undefined, !now.canRedo)}
      </div>
      {now.table ? (
        <div role="group" aria-label="Table" className="mt-1 flex flex-wrap gap-1">
          {tool("Add row", () => chain().addRowAfter().run())}
          {tool("Delete row", () => chain().deleteRow().run())}
          {tool("Add column", () => chain().addColumnAfter().run())}
          {tool("Delete column", () => chain().deleteColumn().run())}
          {tool("Delete table", () => chain().deleteTable().run())}
        </div>
      ) : null}
      {isAddingImage ? (
        <div className="mt-3 p-2">
          <ImageUpload
            id={`${id}-image`}
            onAdd={(image) => {
              setIsAddingImage(false);
              // With an empty line after it, to go on writing.
              chain()
                .insertContent([{ type: "image", attrs: image }, { type: "paragraph" }])
                .run();
            }}
            onCancel={() => setIsAddingImage(false)}
          />
        </div>
      ) : null}
      {described && now.image ? (
        <div className="mt-3 space-y-3 p-2">
          <DescriptionFields
            id={`${id}-described`}
            alt={described.alt}
            decorative={described.decorative}
            onChange={(words) => setDescribed({ ...described, ...words })}
          />
          <div className="flex gap-2">
            {/* Only at the end: a change to the image also ends its selection. */}
            <Button
              size="small"
              onClick={() => {
                const { alt, decorative } = described;
                chain().updateAttributes("image", { alt, decorative }).run();
                setDescribed(null);
              }}
            >
              Save description
            </Button>
            <Button size="small" variant="outline" onClick={() => setDescribed(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {address === null ? null : (
        <div className="mt-3 space-y-3 p-2">
          <FormField
            id={`${id}-link`}
            name="link-address"
            label="Link address"
            hint="Such as https://example.com, or /about for a page on this site."
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
            error={linkError || undefined}
            autoFocus
          />
          <div className="flex gap-2">
            <Button size="small" onClick={applyLink}>
              Add link
            </Button>
            <Button size="small" variant="outline" onClick={() => setAddress(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
