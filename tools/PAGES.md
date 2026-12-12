# Static portfolio pages

`content.js` holds the bilingual portfolio content. `pages.js` defines the project
catalog, routes and shared HTML views used by both the browser and the build.
`page-template.txt` supplies the document shell.

After editing content, routes or the template, run from the repository root:

```sh
node tools/build-pages.cjs
node tools/check-pages.cjs
```

Commit the generated HTML documents, `sitemap.xml` and `robots.txt` along with the
source changes. The build needs only Node.js and is deterministic. Use
`node tools/build-pages.cjs --check` to verify generated documents without writing.

Every content page has its own directory and `index.html`, so GitHub Pages can
serve its text and image markup without JavaScript or a catch-all redirect.
English uses `/about/`, `/contact/`, `/projects/` and `/projects/<id>/`.
Spanish uses `/es/acerca-de/`, `/es/contacto/`, `/es/proyectos/` and
`/es/proyectos/<id>/`. Each version has a self-canonical URL and reciprocal
language alternates. The homepage remains the map; its initial navigation links
point to the generated pages. Description metadata remains omitted.

The browser enhances normal links into animated panels with the History API.
Language is determined by the URL, not by an automatic preference redirect.
Old `#about` and `#project/...` bookmarks are normalized to real URLs. Image
viewer state uses `#image/<number>` on the canonical project URL, and the compact
menu uses `#menu` on the language homepage; neither is a separate sitemap page.
