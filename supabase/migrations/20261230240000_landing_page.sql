-- The new home page and menu. Each changes only if it still is exactly as an earlier
-- migration made it: what staff changed, also only as a draft, is never touched.
-- The old version stays in the history of the page, and the old section is hidden.

with old as (
  select $old$
[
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
      "body": {
        "type": "doc",
        "content": []
      }
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0004",
    "type": "contact",
    "version": 1,
    "hidden": false,
    "theme": "light",
    "arrangement": "form-right",
    "content": {
      "heading": "Get in touch",
      "intro": ""
    }
  }
]
$old$::jsonb as sections
), fresh as (
  select $home$
[
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0001",
    "type": "hero",
    "version": 2,
    "hidden": false,
    "theme": "dark",
    "arrangement": "scene",
    "content": {
      "heading": "Investment research from Kathmandu.",
      "intro": "We publish research to the public, and exclusive research to our investors.",
      "buttonLabel": "About us",
      "buttonLink": "/#about",
      "headingNe": "",
      "introNe": "",
      "buttonLabelNe": "",
      "slides": [
        {
          "heading": "Insights",
          "intro": "Our public articles, by year.",
          "buttonLabel": "Read the insights",
          "buttonLink": "/insights",
          "headingNe": "",
          "introNe": "",
          "buttonLabelNe": ""
        },
        {
          "heading": "Documents",
          "intro": "Our public research as PDF files, by year.",
          "buttonLabel": "See the documents",
          "buttonLink": "/documents",
          "headingNe": "",
          "introNe": "",
          "buttonLabelNe": ""
        }
      ]
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0005",
    "type": "text",
    "version": 1,
    "hidden": false,
    "theme": "light",
    "arrangement": "beside",
    "content": {
      "heading": "About us",
      "body": {
        "type": "doc",
        "content": [
          {
            "type": "paragraph",
            "content": [
              {
                "type": "text",
                "text": "Emergent Investment is an investment research company in Kathmandu, Nepal. We do not give buy or sell recommendations."
              }
            ]
          },
          {
            "type": "paragraph",
            "content": [
              {
                "type": "text",
                "text": "PLACEHOLDER: a short introduction to the company, to be written by the owner."
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0006",
    "type": "featured-research",
    "version": 1,
    "hidden": false,
    "theme": "light",
    "arrangement": "beside",
    "content": {
      "heading": "Newest insights",
      "intro": "",
      "count": "3"
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0007",
    "type": "featured-documents",
    "version": 1,
    "hidden": false,
    "theme": "light",
    "arrangement": "beside",
    "content": {
      "heading": "Newest documents",
      "intro": "",
      "count": "3"
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0002",
    "type": "text",
    "version": 1,
    "hidden": true,
    "theme": "dark",
    "arrangement": "above",
    "content": {
      "heading": "We do not give buy or sell recommendations.",
      "body": {
        "type": "doc",
        "content": []
      }
    }
  },
  {
    "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0004",
    "type": "contact",
    "version": 1,
    "hidden": false,
    "theme": "light",
    "arrangement": "form-right",
    "content": {
      "heading": "Get in touch",
      "intro": ""
    }
  }
]
$home$::jsonb as sections
), page as (
  select g.id, r.number, r.content
  from public.pages g
  cross join old
  cross join lateral (
    select v.number, v.content from public.revisions v
    where v.page_id = g.id order by v.number desc limit 1
  ) r
  where g.slug = 'home' and g.sections = old.sections and r.content -> 'sections' = old.sections
), shown as (
  update public.pages g
  set sections = fresh.sections, published_at = now()
  from page, fresh
  where g.id = page.id
  returning g.id
)
insert into public.revisions (page_id, number, content, published_at)
select page.id, page.number + 1, jsonb_set(page.content, '{sections}', fresh.sections), now()
from page join shown on shown.id = page.id cross join fresh;

update public.site_settings
set value = $menu$
{
  "items": [
    {
      "kind": "link",
      "label": "About",
      "href": "/#about"
    },
    {
      "kind": "link",
      "label": "Insights",
      "href": "/insights"
    },
    {
      "kind": "link",
      "label": "Documents",
      "href": "/documents"
    },
    {
      "kind": "link",
      "label": "Contact Us",
      "href": "/#contact"
    }
  ],
  "login": "Investor Login"
}
$menu$::jsonb
where key = 'menu' and value = $before$
{
  "items": [
    {
      "kind": "link",
      "label": "Home",
      "href": "/"
    },
    {
      "kind": "link",
      "label": "Insights",
      "href": "/insights"
    },
    {
      "kind": "link",
      "label": "Documents",
      "href": "/documents"
    },
    {
      "kind": "link",
      "label": "Contact",
      "href": "/#contact"
    }
  ],
  "login": "Investor Login"
}
$before$::jsonb;
