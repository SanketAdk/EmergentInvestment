import { findItemPeople } from "@/lib/activity/item-people";

/** Who made an item and who last published it. Employees do not see it. */
export async function ItemPeople({ id, isPublished }: { id: string; isPublished: boolean }) {
  const people = await findItemPeople(id, isPublished);
  if (!people) return null;
  return (
    <dl className="mb-10 grid gap-x-8 gap-y-2 text-small md:grid-cols-[auto_1fr]">
      <dt className="font-bold">Created by</dt>
      <dd className="wrap-anywhere">{people.created}</dd>
      <dt className="font-bold">Last published by</dt>
      <dd className="wrap-anywhere">{people.published}</dd>
    </dl>
  );
}
