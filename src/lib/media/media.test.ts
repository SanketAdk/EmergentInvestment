import { expect, it } from "vitest";
import { searchImages, type StoredImage } from "./list";

const image = (id: string, alt: string, title?: string): StoredImage => ({
  id,
  alt,
  width: 1,
  height: 1,
  isPublic: false,
  uses: title ? [{ place: "page", id: "x", title }] : [],
});

it("finds images by their description and by where they are used", () => {
  const images = [image("a", "TEST river"), image("b", "", "TEST River report"), image("c", "TEST hill")];
  const ids = (typed: string) => searchImages(images, typed).map(({ id }) => id);
  expect(ids("")).toEqual(["a", "b", "c"]);
  expect(ids(" RIVER test ")).toEqual(["a", "b"]);
  expect(ids("river hill")).toEqual([]);
});
