-- The home page, with the draft wording it had before the CMS. It is made here
-- and not by the seed, which is only for fake local data: the hosted site needs
-- a home page too. A unit test checks this text against the section schemas.

with draft as (
  select $home$
{
  "title": "Home",
  "searchTitle": "",
  "searchDescription": "",
  "sections": [
    {
      "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0001",
      "type": "hero",
      "version": 1,
      "hidden": false,
      "theme": "light",
      "arrangement": "left",
      "content": {
        "heading": "Investment research from Kathmandu.",
        "intro": "We publish research to the public, and exclusive research to our investors.",
        "buttonLabel": "",
        "buttonLink": ""
      }
    },
    {
      "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0002",
      "type": "text",
      "version": 1,
      "hidden": false,
      "theme": "dark",
      "arrangement": "above",
      "content": {
        "heading": "We do not give buy or sell recommendations.",
        "body": { "type": "doc", "content": [] }
      }
    },
    {
      "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0003",
      "type": "text",
      "version": 1,
      "hidden": false,
      "theme": "light",
      "arrangement": "above",
      "content": {
        "heading": "Get in touch",
        "body": {
          "type": "doc",
          "content": [
            {
              "type": "paragraph",
              "content": [{ "type": "text", "text": "Dillibazar Height, Kathmandu" }]
            },
            {
              "type": "paragraph",
              "content": [
                {
                  "type": "text",
                  "text": "investmentemergent@gmail.com",
                  "marks": [
                    { "type": "link", "attrs": { "href": "mailto:investmentemergent@gmail.com" } }
                  ]
                }
              ]
            },
            {
              "type": "paragraph",
              "content": [
                {
                  "type": "text",
                  "text": "+977 9840329488",
                  "marks": [{ "type": "link", "attrs": { "href": "tel:+9779840329488" } }]
                }
              ]
            }
          ]
        }
      }
    }
  ]
}
$home$::jsonb as content
),
page as (
  insert into public.pages (slug, title, sections, status, published_at)
  select 'home', content ->> 'title', content -> 'sections', 'published', now() from draft
  returning id
)
insert into public.revisions (page_id, number, content, published_at)
select page.id, 1, draft.content, now() from page, draft;
