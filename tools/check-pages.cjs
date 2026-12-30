'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const sandbox = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'content.js'),'utf8'),sandbox);
const data = sandbox.window.portfolioContent;
const pages = require('../pages.js')(data);
const routes = [
  ['/', 'en','map'], ['/projects/','en','projects'], ['/about/','en','about'], ['/contact/','en','contact'],
  ['/projects/parte-aguas/','en','project','parte-aguas'], ['/projects/centro-cultural/','en','project','centro-cultural'], ['/projects/rio-amazonas/','en','project','rio-amazonas'],
  ['/es/','es','map'], ['/es/proyectos/','es','projects'], ['/es/acerca-de/','es','about'], ['/es/contacto/','es','contact'],
  ['/es/proyectos/parte-aguas/','es','project','parte-aguas'], ['/es/proyectos/centro-cultural/','es','project','centro-cultural'], ['/es/proyectos/rio-amazonas/','es','project','rio-amazonas']
];
for (const [url,language,mode,id] of routes) {
  const parsed = pages.readRoute({pathname:url,hash:''});
  assert.equal(parsed.language,language); assert.equal(parsed.mode,mode); assert.equal(parsed.id,id||null);
  const html = fs.readFileSync(path.join(root,url,'index.html'),'utf8');
  assert(html.includes(`<html lang="${language}">`));
  const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
  assert.equal(canonical.length,1); assert.equal(canonical[0][1],pages.origin+url);
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert(!/noindex|nosnippet|\{\{[A-Z_]+\}\}/.test(html));
  assert(!html.includes('<meta name="description"'));
  const structured = JSON.parse(html.match(/<script id="site-structured-data"[^>]*>(.*?)<\/script>/s)[1]);
  assert.equal(structured['@graph'][0].name,'Luis Urquijo Elguezabal');
  for (const code of ['en','es','x-default']) assert(html.includes(`hreflang="${code}" href="${pages.origin}${pages.path(mode,id,code==='x-default'?'en':code)}"`));
  if (mode === 'about') {
    assert(html.includes(`<p>${pages.escape(data.about[language].intro[0])}</p>`));
    assert(!html.includes('about-experience'));
    assert(!html.includes('Rolando Girodengo'));
    assert(!Object.hasOwn(data.about[language], 'experience'));
  }
  if (mode === 'project') {
    assert(html.includes(`<p class="project-description">${pages.escape(data.projects[id].description[language][0])}</p>`));
    assert.equal((html.match(/data-image-index="/g)||[]).length,data.projects[id].images.length);
    for (const image of data.projects[id].images) {
      assert(fs.existsSync(path.join(root,image.src))); assert(html.includes(`alt="${pages.escape(image.caption[language])}"`));
    }
    assert(!html.includes('<figcaption'));
  }
  if (mode !== 'map') {
    assert(html.includes('class="bottom-drawer is-open"'));
    assert(html.includes('class="drawer-content" aria-hidden="false"'));
  }
  const nav = html.match(/<nav id="panel-navigation"[\s\S]*?<\/nav>/)[0];
  assert(!/href="#/.test(nav));
}
for (const [hash,mode,id,image] of [['#about','about',null,null],['#project/parte-aguas','project','parte-aguas',null],['#project/rio-amazonas/image/2','project','rio-amazonas',1],['#project/missing','map',null,null],['#menu','menu',null,null]]) {
  const r = pages.readRoute({pathname:'/',hash}); assert.equal(r.mode,mode); assert.equal(r.id,id); assert.equal(r.image,image);
}
assert.equal(pages.readRoute({pathname:'/projects/parte-aguas/',hash:'#image/999'}).image,null);
const sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
assert.equal((sitemap.match(/<loc>/g)||[]).length,routes.length);
for(const [url] of routes) assert(sitemap.includes(`<loc>${pages.origin}${url}</loc>`));
assert(!sitemap.includes('#'));
assert(fs.readFileSync(path.join(root,'robots.txt'),'utf8').includes('Allow: /\n\nSitemap: https://urquijoelg.com/sitemap.xml'));
execFileSync(process.execPath,[path.join(__dirname,'build-pages.cjs'),'--check'],{stdio:'inherit'});
console.log('PASS static content, real routes, canonical URLs, language alternates, image text, legacy routes, sitemap and robots');
