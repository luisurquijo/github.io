#!/usr/bin/env node
'use strict';
// No framework or browser is required: build every document from the shared views.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), sandbox);
const content = JSON.parse(JSON.stringify(sandbox.window.portfolioContent));
const pages = require('../pages.js')(content);
const template = fs.readFileSync(path.join(__dirname, 'page-template.txt'), 'utf8');
const check = process.argv.includes('--check');
function write(file, value) {
  if (check) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== value) throw new Error(`Stale generated page: ${path.relative(root, file)}. Run node tools/build-pages.cjs`);
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value);
  }
}
const entries = [];
for (const language of ['en', 'es']) {
  for (const mode of ['map', 'projects', 'about', 'contact']) entries.push({ mode, language, id: null });
  for (const item of pages.projects) entries.push({ mode: 'project', language, id: item.id });
}
for (const entry of entries) {
  const { mode, language, id } = entry;
  const text = content.ui[language], open = mode !== 'map', heading = mode === 'project' ? pages.projects.find(item => item.id === id).title : text[mode];
  const active = section => mode === section || section === 'projects' && mode === 'project' ? ' aria-current="page"' : '';
  const switches = `<nav id="language-switch" class="language-switch" aria-label="${language === 'es' ? 'Idioma' : 'Language'}">${['en','es'].map((code, index) => `${index ? '<span aria-hidden="true">/</span>' : ''}<a href="${pages.path(mode, id, code)}" data-language="${code}" lang="${code}" aria-label="${code === 'en' ? 'English' : 'Español'}"${code === language ? ' aria-current="page"' : ''}><span class="link-text">${code}</span></a>`).join('')}</nav>`;
  const tokens = {
    POINTS_LABEL: language === 'es' ? 'Proyectos' : 'Projects', VIEWER_LABEL: text.viewImage, VIEWER_CLOSE: text.closeImage, PREVIOUS_IMAGE: text.previousImage, NEXT_IMAGE: text.nextImage,
    LANG: language, TITLE: pages.escape(pages.title(mode,id,language)), CANONICAL: pages.origin + pages.path(mode,id,language),
    ALTERNATES: ['en','es','x-default'].map(code => `  <link rel="alternate" hreflang="${code}" href="${pages.origin}${pages.path(mode,id,code === 'x-default' ? 'en' : code)}">`).join('\n'),
    STRUCTURED: JSON.stringify(pages.structured(mode,id,language)).replace(/</g,'\\u003c'), HOME: pages.path('map',null,language),
    MAP_LABEL: language === 'es' ? 'Mapa de calles de Monterrey a Montemorelos' : 'Street map from Monterrey to Montemorelos',
    OPEN_CLASS: open ? ' is-open' : '', PANEL_MODE: open ? mode : 'menu', PANEL_LABEL: pages.escape(open ? heading : text.project),
    OPEN: String(open), MENU_LABEL: pages.escape(open ? text.close : text.menu), HEADING_HIDDEN: open ? '' : ' hidden', HEADING: open ? pages.escape(heading) : '',
    BACK_LABEL: pages.escape(text.backToIndex), BACK_HIDDEN: mode === 'project' ? '' : ' hidden', LANGUAGE_SWITCH: switches,
    INERT: open ? '' : ' inert', CONTENT_HIDDEN: String(!open), NAV_LABEL: pages.escape(text.navigation),
    PROJECTS_URL: pages.path('projects',null,language), ABOUT_URL: pages.path('about',null,language), CONTACT_URL: pages.path('contact',null,language),
    PROJECTS_LABEL: pages.escape(text.projectsShort), ABOUT_LABEL: pages.escape(text.about), CONTACT_LABEL: pages.escape(text.contact),
    PROJECTS_CURRENT: active('projects'), ABOUT_CURRENT: active('about'), CONTACT_CURRENT: active('contact'),
    PROJECT_CLASS: mode === 'project' ? ' panel-body--project' : '', BODY_HIDDEN: open ? '' : ' hidden', PANEL_BODY: open ? pages.renderPanel(mode,id,language) : '',
    ATTRIBUTION: language === 'es' ? '© Colaboradores de OpenStreetMap' : '© OpenStreetMap contributors', TERRAIN_LABEL: language === 'es' ? 'Relieve: INEGI / Mapzen' : 'Terrain: INEGI / Mapzen',
    LOADING: language === 'es' ? 'Cargando mapa…' : 'Loading map…',
    FALLBACK_NAV: open ? '' : `<nav class="no-script-navigation" aria-label="${pages.escape(text.navigation)}">${['projects','about','contact'].map(section => `<a href="${pages.path(section,null,language)}">${pages.escape(text[section])}</a>`).join('')}</nav>`
  };
  const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!(key in tokens)) throw new Error(`Unknown template token: ${key}`);
    return tokens[key];
  });
  const destination = path.join(root, pages.path(mode,id,language), 'index.html');
  write(destination, html);
}
const urls = entries.map(({mode,id,language}) => pages.origin + pages.path(mode,id,language));
write(path.join(root,'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`);
write(path.join(root,'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://urquijoelg.com/sitemap.xml\n');
console.log(`${check ? 'Verified' : 'Built'} ${entries.length} HTML pages, sitemap.xml and robots.txt`);
