import { Node } from "@tiptap/core";
import { z } from "zod";
import { privateFile } from "@/lib/images/private-file";

const isId = (value: unknown) => z.uuid().safeParse(value).success;

/**
 * An image inside text. Only our own images, by their id: one pasted from another
 * site has none, and is left out.
 */
export const ImageNode = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      mediaId: { default: null, parseHTML: (element) => element.getAttribute("data-media-id") },
      alt: { default: "", parseHTML: (element) => element.getAttribute("alt") ?? "" },
      decorative: {
        default: false,
        parseHTML: (element) => element.hasAttribute("data-decorative"),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "img[data-media-id]",
        getAttrs: (element) => (isId(element.getAttribute("data-media-id")) ? null : false),
      },
    ];
  },

  renderHTML({ node }) {
    const { mediaId, alt, decorative } = node.attrs;
    return [
      "img",
      {
        src: privateFile(String(mediaId)),
        "data-media-id": mediaId,
        alt: decorative ? "" : alt,
        ...(decorative ? { "data-decorative": "" } : {}),
      },
    ];
  },
});
