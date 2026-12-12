(function (global) {
  'use strict';
  function createPages(content) {
    const origin = 'https://urquijoelg.com';
    const name = 'Luis Urquijo Elguezabal';
    const sections = { en: { projects: 'projects', about: 'about', contact: 'contact' }, es: { projects: 'proyectos', about: 'acerca-de', contact: 'contacto' } };
    const projects = [
      { id: 'parte-aguas', title: 'parte.aguas', image: '/assets/parte-aguas.webp', aspect: 2048 / 1441, category: { en: 'Residential', es: 'Residencial' }, latitude: 25 + 10 / 60 + 5.3 / 3600, longitude: -(99 + 53 / 60 + 34.7 / 3600), coordinates: '25°10′05.3″N 99°53′34.7″W' },
      { id: 'centro-cultural', title: 'centro cultural santa catarina', image: '/assets/centro-cultural-santa-catarina.webp', aspect: 1494 / 1052, category: { en: 'Cultural', es: 'Cultural' }, latitude: 25 + 40 / 60 + 14.5 / 3600, longitude: -(100 + 24 / 60 + 56.3 / 3600), coordinates: '25°40′14.5″N 100°24′56.3″W' },
      { id: 'rio-amazonas', title: 'rio amazonas 132', image: '/assets/rio-amazonas-132.webp', aspect: 2048 / 1441, category: { en: 'Multifamily Housing', es: 'Vivienda multifamiliar' }, latitude: 25 + 39 / 60 + 37.3 / 3600, longitude: -(100 + 21 / 60 + 56.6 / 3600), coordinates: '25°39′37.3″N 100°21′56.6″W' }
    ].map(item => ({ ...item, ...content.projects[item.id] }));
    const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const linked = (text, className = '') => `<span class="${className}"><span class="link-text">${escape(text)}</span></span>`;
    const location = (item, language) => typeof item.location === 'string' ? item.location : item.location[language];
    function path(mode = 'map', id, language = 'en') {
      const prefix = language === 'es' ? '/es/' : '/';
      if (mode === 'project') return `${prefix}${sections[language].projects}/${id}/`;
      return sections[language][mode] ? `${prefix}${sections[language][mode]}/` : prefix;
    }
    function url(mode, id, language, image) {
      return path(mode, id, language) + (mode === 'menu' ? '#menu' : Number.isInteger(image) ? `#image/${image + 1}` : '');
    }
    function readRoute(location) {
      const pathname = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
      const parts = pathname.split('/').filter(Boolean);
      const language = parts[0] === 'es' ? 'es' : 'en';
      if (language === 'es') parts.shift();
      let mode = Object.keys(sections[language]).find(key => sections[language][key] === parts[0]) || 'map';
      let id = null, image = null, legacy = false;
      if (mode === 'projects' && parts[1] && projects.some(item => item.id === parts[1])) { mode = 'project'; id = parts[1]; }
      const hash = location.hash.replace(/^#/, '').split('/');
      if (['map', 'menu', 'projects', 'about', 'contact', 'project'].includes(hash[0])) {
        legacy = hash[0] !== 'menu' || parts.length > 0;
        mode = hash[0]; id = mode === 'project' ? hash[1] : null;
        if (mode === 'project' && hash[2] === 'image') image = Number(hash[3]) - 1;
      } else if (mode === 'project' && hash[0] === 'image') image = Number(hash[1]) - 1;
      const item = projects.find(item => item.id === id);
      if (mode === 'project' && !item) { mode = 'map'; id = null; image = null; }
      if (!Number.isInteger(image) || image < 0 || !item?.images[image]) image = null;
      if (hash[0] === 'image' && image === null) legacy = true;
      return { mode, id, language, image, legacy };
    }
    function title(mode, id, language) {
      if (mode === 'map' || mode === 'menu') return name;
      const label = mode === 'project' ? projects.find(item => item.id === id).title : content.ui[language][mode];
      return `${label} | ${name}`;
    }
    function structured(mode, id, language) {
      const person = { '@type': 'Person', '@id': `${origin}/#person`, name, url: `${origin}/`, sameAs: [`https://www.instagram.com/${content.contact.instagram}/`] };
      const graph = [person, { '@type': 'WebSite', '@id': `${origin}/#website`, name, url: `${origin}/`, author: { '@id': person['@id'] } }];
      const page = { '@type': mode === 'about' ? 'AboutPage' : mode === 'contact' ? 'ContactPage' : 'WebPage', '@id': origin + path(mode, id, language), url: origin + path(mode, id, language), name: title(mode, id, language), inLanguage: language, isPartOf: { '@id': `${origin}/#website` }, about: { '@id': person['@id'] } };
      graph.push(page);
      if (mode === 'project') {
        const item = projects.find(item => item.id === id);
        const work = { '@type': 'CreativeWork', '@id': `${page.url}#project`, name: item.title, creator: { '@id': person['@id'] }, url: page.url, image: item.images.map(image => origin + image.src), inLanguage: language };
        page.mainEntity = { '@id': work['@id'] }; graph.push(work);
      }
      return { '@context': 'https://schema.org', '@graph': graph };
    }
    function renderPanel(mode, id, language) {
      const text = content.ui[language];
      let body = '';
      if (mode === 'projects') {
        body = `<ol class="project-index">${projects.map((item, index) => `<li><a class="project-index-link" href="${path('project', item.id, language)}" data-project-link="${item.id}">${linked(String(index + 1).padStart(2, '0'), 'index-number')}${linked(item.title, 'index-title')}${linked(item.category[language], 'index-category')}${linked(location(item, language), 'index-location')}${linked('↗', 'index-arrow')}</a></li>`).join('')}</ol>`;
      } else if (mode === 'about') {
        const about = content.about[language];
        body = `<div class="about-intro">${about.intro.map(p => `<p>${escape(p)}</p>`).join('')}</div><div class="about-profile"><dl class="profile-facts">${about.facts.map(f => `<div><dt>${escape(f.label)}</dt><dd>${escape(f.value)}</dd></div>`).join('')}</dl><div class="about-experience"><h3 class="subsection-heading">${escape(text.experience)}</h3><p class="experience-role">${escape(about.experience.role)}</p><p class="experience-title">${escape(about.experience.title)}</p><p class="experience-period">${escape(about.experience.period)}</p></div></div>`;
      } else if (mode === 'contact') {
        const fields = [['email', content.contact.email, `mailto:${content.contact.email}`], ['phone', content.contact.phone, `tel:+${content.contact.phone.replace(/\D/g, '')}`], ['instagram', `@${content.contact.instagram}`, `https://www.instagram.com/${content.contact.instagram}/`]];
        body = `<dl class="contact-links">${fields.map(([key, value, href]) => `<div><dt class="detail-label">${escape(text[key])}</dt><dd><a href="${escape(href)}"${key === 'instagram' ? ' target="_blank" rel="noopener"' : ''}>${linked(value)}</a></dd></div>`).join('')}</dl>`;
      } else if (mode === 'project') {
        const item = projects.find(item => item.id === id), index = projects.indexOf(item);
        const pagination = [[-1, text.previous, '←'], [1, text.next, '→']].map(([offset, label, arrow]) => {
          const other = projects[(index + offset + projects.length) % projects.length];
          return `<a class="text-link" href="${path('project', other.id, language)}" data-project-link="${other.id}" aria-label="${escape(`${label}: ${other.title}`)}">${linked(`${arrow} ${other.title}`)}</a>`;
        }).join('');
        body = `<div class="project-details" tabindex="0" aria-label="${escape(item.title)}"><div class="project-meta"><p class="detail-category">${escape(item.category[language])}</p><p class="detail-location">${escape(location(item, language))}</p><p class="detail-coordinates">${escape(item.coordinates)}</p><dl class="project-facts"><div><dt>${escape(text.year)}</dt><dd>${item.year}</dd></div><div><dt>${escape(text.area)}</dt><dd>${item.area.toLocaleString(language === 'es' ? 'es-MX' : 'en-US')} m²</dd></div></dl></div>${item.description[language].map(p => `<p class="project-description">${escape(p)}</p>`).join('')}<nav class="project-pagination" aria-label="${escape(text.projects)}">${pagination}</nav></div>${renderGallery(item, language)}`;
      }
      return `<article class="panel-page panel-page--${mode}">${body}</article>`;
    }
    function renderGallery(item, language) {
      const text = content.ui[language];
      return `<section class="project-media" aria-label="${escape(text.gallery)}"><div class="project-gallery" tabindex="0" aria-label="${escape(text.gallery)}">${item.images.map((image, index) => {
        const label = `${text.viewImage}: ${image.caption[language]}. ${text.imagePosition.replace('{current}', index + 1).replace('{total}', item.images.length)}`;
        const style = `aspect-ratio:${image.width} / ${image.height};${image.kind === 'diagram' ? `--art-scale:${image.artScale || .90};--art-background:${image.background || '#0a0a0a'};` : ''}`;
        return `<a class="gallery-open${image.kind === 'diagram' ? ' is-diagram' : ''}" href="${escape(image.src)}" data-image-index="${index}" style="${escape(style)}" aria-label="${escape(label)}"><img src="${escape(image.src)}" alt="${escape(image.caption[language])}" width="${image.width}" height="${image.height}" decoding="async" loading="lazy" draggable="false"></a>`;
      }).join('')}</div></section>`;
    }
    return { origin, name, projects, escape, path, url, readRoute, title, structured, renderPanel, renderGallery, location };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = createPages;
  else global.portfolioPages = createPages(global.portfolioContent);
})(typeof window === 'undefined' ? globalThis : window);
