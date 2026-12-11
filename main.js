(() => {
  'use strict';

  const root = document.documentElement;
  const map = document.getElementById('map');
  const base = document.getElementById('street-map');
  const lens = document.getElementById('lens-map');
  const status = document.getElementById('map-status');
  const toggle = document.getElementById('about-toggle');
  const panel = document.getElementById('about-panel');
  const languageSwitch = document.getElementById('language-switch');
  const languageButtons = [...languageSwitch.querySelectorAll('[data-language]')];
  const biographyParagraphs = [...panel.querySelectorAll('p')];
  const messages = {
    en: {
      map: 'Street map from Monterrey to Montemorelos', projects: 'Projects',
      about: 'About Luis Urquijo', open: 'Open biography', close: 'Close biography',
      loading: 'Loading map…', error: 'The map could not be loaded. Please reload the page.',
      language: 'Language', english: 'English', spanish: 'Spanish',
      attribution: '© OpenStreetMap contributors',
      biography: biographyParagraphs.map(paragraph => paragraph.textContent)
    },
    es: {
      map: 'Mapa de calles de Monterrey a Montemorelos', projects: 'Proyectos',
      about: 'Sobre Luis Urquijo', open: 'Abrir semblanza', close: 'Cerrar semblanza',
      loading: 'Cargando mapa…', error: 'No se pudo cargar el mapa. Vuelve a cargar la página.',
      language: 'Idioma', english: 'Inglés', spanish: 'Español',
      attribution: '© Colaboradores de OpenStreetMap',
      biography: [
        'Luis Urquijo es estudiante de arquitectura en la Universidad de Monterrey. Su aproximación al diseño nace de la curiosidad, el cuestionamiento y la experimentación. Entiende la arquitectura como un proceso continuo que va más allá de la conclusión de un proyecto: los espacios pueden ofrecer posibilidades que sus diseñadores no habían previsto, a la espera de que quienes los habitan las descubran y reinterpreten.',
        'Su proceso de diseño se basa en la exploración y en pensar a través del hacer. Mediante el dibujo, la elaboración de maquetas y la experimentación con materiales, busca comprender las ideas al llevarlas a la práctica, cuestionando constantemente los métodos establecidos y buscando otras formas de desarrollarlas y comunicarlas. Valora el pensamiento crítico, la atención al detalle y la disposición a cuestionar lo que se da por hecho, y aborda cada proyecto como una oportunidad para explorar nuevas posibilidades.'
      ]
    }
  };
  let language = 'en';
  let mapLoadState = 'loading';
  const roadShades = ['#858483', '#c2c0bf', '#f2f0ef'];
  const earthRadius = 6378137;
  let roads = [];
  let origin;
  let bounds;
  let resizeFrame = 0;
  let pointerFrame = 0;
  let pointer = null;
  let distortionStrength = 0;
  let distortionTarget = 0;
  let distortionFrom = 0;
  let distortionStarted = 0;
  let distortionDuration = 0;
  let biographyVersion = 0;
  let biographyAnimation = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let screenRoads = [];
  let roadGrid = new Map();
  let mapPixelRatio = 1;
  const gridSize = 48;
  const warpLookup = Float32Array.from({ length: 1025 }, (_, index) => {
    const sourceRadius = index / 1024;
    let destinationRadius = Math.min(1, sourceRadius * 2.5);
    for (let step = 0; step < 8; step++) {
      const square = destinationRadius * destinationRadius;
      const falloff = 1 - square;
      const inverse = destinationRadius * (1 - 0.6 * falloff ** 3);
      const derivative = 1 - 0.6 * falloff ** 3 + 3.6 * square * falloff ** 2;
      destinationRadius = Math.max(0, Math.min(1,
        destinationRadius - (inverse - sourceRadius) / derivative));
    }
    return destinationRadius;
  });

  function project(lon, lat) {
    return [(lon - origin[0]) * 111319.4908,
      (Math.asinh(Math.tan(origin[1] * Math.PI / 180)) -
        Math.asinh(Math.tan(lat * Math.PI / 180))) * earthRadius];
  }

  function render() {
    if (!roads.length) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;
    mapPixelRatio = ratio;
    const northWest = project(-100.70, 25.91);
    const southEast = project(-99.73, 25.08);
    const narrow = width <= 600;
    const firstCity = project(-100.31, 25.68);
    const lastCity = project(-99.83, 25.19);
    const dataNorthWest = project(bounds[0], bounds[3]);
    const dataSouthEast = project(bounds[2], bounds[1]);
    const center = narrow
      ? [(firstCity[0] + lastCity[0]) / 2, (firstCity[1] + lastCity[1]) / 2]
      : [(dataNorthWest[0] + dataSouthEast[0]) / 2, (firstCity[1] + lastCity[1]) / 2];
    const regionWidth = narrow ? 65000 : southEast[0] - northWest[0];
    const regionHeight = narrow ? 125000 : southEast[1] - northWest[1];
    let scale = Math.min(width * 0.91 / regionWidth, height * 0.86 / regionHeight);
    if (!narrow) {
      const horizontalRoom = Math.min(center[0] - dataNorthWest[0], dataSouthEast[0] - center[0]);
      const verticalRoom = Math.min(center[1] - dataNorthWest[1], dataSouthEast[1] - center[1]);
      scale = Math.max(scale, width / (2 * horizontalRoom), height / (2 * verticalRoom)) * 1.015;
    }
    const bearing = narrow ? Math.PI * 0.23 : 0;
    const cosine = Math.cos(bearing);
    const sine = Math.sin(bearing);
    const screen = (x, y) => [
      ((x - center[0]) * cosine - (y - center[1]) * sine) * scale + width / 2,
      ((x - center[0]) * sine + (y - center[1]) * cosine) * scale + height / 2
    ];
    const white = base.getContext('2d', { alpha: false });
    base.width = Math.round(width * ratio);
    base.height = Math.round(height * ratio);
    white.setTransform(ratio, 0, 0, ratio, 0, 0);
    white.lineCap = 'round';
    white.lineJoin = 'round';
    white.fillStyle = 'rgb(20, 20, 20)';
    white.fillRect(0, 0, width, height);
    screenRoads = [];
    roadGrid = new Map();
    white.lineWidth = 0.10;
    let paintPath = null;
    let paintGroup = -1;
    let paintCount = 0;
    let paintBatch = -1;

    for (const [group, , coordinates] of roads) {
      if (group !== paintGroup || paintCount >= 256) {
        if (paintPath) {
          white.strokeStyle = roadShades[paintGroup];
          white.stroke(paintPath);
        }
        paintPath = new Path2D();
        paintGroup = group;
        paintCount = 0;
        paintBatch++;
      }
      const path = paintPath;
      const points = new Float32Array(coordinates.length);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < coordinates.length; i += 2) {
        const [x, y] = screen(coordinates[i], coordinates[i + 1]);
        points[i] = x;
        points[i + 1] = y;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      path.moveTo(points[0], points[1]);
      for (let i = 2; i < coordinates.length; i += 2) {
        path.lineTo(points[i], points[i + 1]);
      }
      paintCount++;
      if (maxX < -70 || minX > width + 70 || maxY < -70 || minY > height + 70) continue;
      const id = screenRoads.length;
      screenRoads.push({ group, points, minX, minY, maxX, maxY, batch: paintBatch });
      const firstX = Math.floor(Math.max(-70, minX) / gridSize);
      const lastX = Math.floor(Math.min(width + 70, maxX) / gridSize);
      const firstY = Math.floor(Math.max(-70, minY) / gridSize);
      const lastY = Math.floor(Math.min(height + 70, maxY) / gridSize);
      for (let row = firstY; row <= lastY; row++) {
        for (let column = firstX; column <= lastX; column++) {
          const key = `${column},${row}`;
          if (!roadGrid.has(key)) roadGrid.set(key, []);
          roadGrid.get(key).push(id);
        }
      }
    }
    if (paintPath) {
      white.strokeStyle = roadShades[paintGroup];
      white.stroke(paintPath);
    }
    if (pointer && distortionStrength > 0) drawLens();
  }

  function drawLens() {
    if (!screenRoads.length || !pointer) return;
    const radius = parseFloat(getComputedStyle(root).getPropertyValue('--lens-radius'));
    const ratio = mapPixelRatio;
    const padding = 24;
    const patchRadius = radius + padding;
    const size = Math.ceil(patchRadius * ratio * 2);
    const [centerX, centerY] = pointer;
    const left = Math.floor((centerX - patchRadius) * ratio) / ratio;
    const top = Math.floor((centerY - patchRadius) * ratio) / ratio;
    if (lens.width !== size || lens.height !== size) {
      lens.width = lens.height = size;
    }
    const context = lens.getContext('2d');
    const radiusSquared = radius * radius;
    const candidates = new Set();
    for (let row = Math.floor((centerY - patchRadius) / gridSize); row <= Math.floor((centerY + patchRadius) / gridSize); row++) {
      for (let column = Math.floor((centerX - patchRadius) / gridSize); column <= Math.floor((centerX + patchRadius) / gridSize); column++) {
        for (const id of roadGrid.get(`${column},${row}`) || []) candidates.add(id);
      }
    }
    const warp = (x, y) => {
      const dx = x - centerX, dy = y - centerY;
      const distance = Math.hypot(dx, dy);
      if (distance >= radius || distance === 0) return [x, y];
      const position = distance / radius * 1024;
      const index = Math.min(1023, Math.floor(position));
      const fraction = position - index;
      const destination = warpLookup[index] * (1 - fraction) + warpLookup[index + 1] * fraction;
      const fullFactor = destination * radius / distance;
      const factor = 1 + (fullFactor - 1) * distortionStrength;
      return [centerX + dx * factor, centerY + dy * factor];
    };
    context.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
    context.clearRect(left, top, size / ratio, size / ratio);
    context.save();
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = 'rgb(20, 20, 20)';
    context.fillRect(left, top, size / ratio, size / ratio);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = 0.10;

    // Redraw the original street geometry at the lens's native resolution.
    // Subdivide only the part of each segment inside the distortion.
    const paths = new Map();
    for (const id of candidates) {
      const road = screenRoads[id];
      if (road.maxX < left || road.minX > left + size / ratio ||
          road.maxY < top || road.minY > top + size / ratio) continue;
      if (!paths.has(road.batch)) paths.set(road.batch, { group: road.group, path: new Path2D() });
      const path = paths.get(road.batch).path;
      const points = road.points;
      const boxX = Math.max(road.minX - centerX, 0, centerX - road.maxX);
      const boxY = Math.max(road.minY - centerY, 0, centerY - road.maxY);
      if (boxX * boxX + boxY * boxY >= radiusSquared) {
        path.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        continue;
      }
      path.moveTo(...warp(points[0], points[1]));
      for (let i = 2; i < points.length; i += 2) {
        const ax = points[i - 2], ay = points[i - 1];
        const bx = points[i], by = points[i + 1];
        const dx = bx - ax, dy = by - ay;
        const lengthSquared = dx * dx + dy * dy;
        const qx = ax - centerX, qy = ay - centerY;
        const b = 2 * (qx * dx + qy * dy);
        const c = qx * qx + qy * qy - radiusSquared;
        const discriminant = b * b - 4 * lengthSquared * c;
        if (lengthSquared === 0 || discriminant <= 0) {
          path.lineTo(bx, by);
          continue;
        }
        const root = Math.sqrt(discriminant);
        const entry = Math.max(0, (-b - root) / (2 * lengthSquared));
        const exit = Math.min(1, (-b + root) / (2 * lengthSquared));
        if (entry >= exit) {
          path.lineTo(bx, by);
          continue;
        }
        if (entry > 0) path.lineTo(ax + dx * entry, ay + dy * entry);
        const steps = Math.max(1, Math.ceil((exit - entry) * Math.sqrt(lengthSquared)));
        for (let step = 1; step <= steps; step++) {
          const t = entry + (exit - entry) * step / steps;
          path.lineTo(...warp(ax + dx * t, ay + dy * t));
        }
        if (exit < 1) path.lineTo(bx, by);
      }
    }
    // Use the same paint batches and pixel density as the undistorted map.
    // The surrounding unchanged streets make the patch blend with no rim.
    for (const [, batch] of [...paths.entries()].sort((a, b) => a[0] - b[0])) {
      context.strokeStyle = roadShades[batch.group];
      context.stroke(batch.path);
    }
    const span = size / ratio;
    const edge = 8 / span;
    context.globalCompositeOperation = 'destination-in';
    for (const gradient of [context.createLinearGradient(left, top, left + span, top),
      context.createLinearGradient(left, top, left, top + span)]) {
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(edge, '#000');
      gradient.addColorStop(1 - edge, '#000');
      gradient.addColorStop(1, 'transparent');
      context.fillStyle = gradient;
      context.fillRect(left, top, span, span);
    }
    context.restore();
    lens.style.left = `${left}px`;
    lens.style.top = `${top}px`;
    lens.style.width = `${size / ratio}px`;
    lens.style.height = `${size / ratio}px`;
    map.classList.add('is-magnifying');
  }

  function updatePointer(event) {
    pointer = [event.clientX, event.clientY];
    setDistortionTarget(1);
  }
  function animateDistortion(time) {
    pointerFrame = 0;
    const progress = reducedMotion.matches || !distortionDuration ? 1
      : Math.max(0, Math.min(1, (time - distortionStarted) / distortionDuration));
    const eased = progress * progress * (3 - 2 * progress);
    distortionStrength = distortionFrom + (distortionTarget - distortionFrom) * eased;
    if (pointer && distortionStrength > 0.0001) drawLens();
    if (progress < 1) {
      pointerFrame = requestAnimationFrame(animateDistortion);
    } else if (distortionTarget === 0) {
      clearMagnification();
    }
  }
  function setDistortionTarget(target) {
    if (distortionTarget !== target) {
      distortionFrom = distortionStrength;
      distortionTarget = target;
      distortionStarted = performance.now();
      distortionDuration = target ? 380 : 320;
    }
    if (!pointerFrame) pointerFrame = requestAnimationFrame(animateDistortion);
  }
  function clearMagnification() {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    pointer = null;
    distortionStrength = distortionFrom = distortionTarget = 0;
    distortionDuration = 0;
    map.classList.remove('is-magnifying');
  }
  function hideMagnification() { setDistortionTarget(0); }
  map.addEventListener('pointerenter', updatePointer, { passive: true });
  map.addEventListener('pointermove', updatePointer, { passive: true });
  map.addEventListener('pointerdown', updatePointer, { passive: true });
  map.addEventListener('pointerleave', hideMagnification);
  map.addEventListener('pointercancel', hideMagnification);
  map.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse') hideMagnification();
  });
  window.addEventListener('blur', hideMagnification);
  document.querySelector('.site-header').addEventListener('pointerenter', hideMagnification);
  toggle.addEventListener('pointerenter', hideMagnification);
  panel.addEventListener('pointerenter', hideMagnification);
  languageSwitch.addEventListener('pointerenter', hideMagnification);

  function setLanguage(next, remember = true) {
    if (!messages[next]) return;
    language = next;
    const text = messages[language];
    root.lang = language;
    map.setAttribute('aria-label', text.map);
    document.getElementById('project-points').setAttribute('aria-label', text.projects);
    panel.setAttribute('aria-label', text.about);
    toggle.setAttribute('aria-label', text[toggle.getAttribute('aria-expanded') === 'true' ? 'close' : 'open']);
    languageSwitch.setAttribute('aria-label', text.language);
    for (const button of languageButtons) {
      const selected = button.dataset.language === language;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', text[button.dataset.language === 'en' ? 'english' : 'spanish']);
    }
    biographyParagraphs.forEach((paragraph, index) => { paragraph.textContent = text.biography[index]; });
    document.getElementById('map-attribution').textContent = text.attribution;
    status.textContent = text[mapLoadState === 'error' ? 'error' : 'loading'];
    if (remember) {
      try { localStorage.setItem('urquijoelg-language', language); } catch (_) {}
    }
  }
  languageButtons.forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.language)));

  function biographyFrames() {
    const control = toggle.getBoundingClientRect();
    const style = getComputedStyle(panel);
    const right = window.innerWidth - parseFloat(style.right);
    const bottom = window.innerHeight - parseFloat(style.bottom);
    const dx = control.left + control.width / 2 - right;
    const dy = control.top + control.height / 2 - bottom;
    return [
      { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.025)` },
      { opacity: 1, offset: 0.18 },
      { opacity: 1, transform: 'translate(0px, 0px) scale(1)' }
    ];
  }

  function setAbout(open) {
    if ((toggle.getAttribute('aria-expanded') === 'true') === open) return;
    const version = ++biographyVersion;
    const wasHidden = panel.hidden;
    if (open) panel.hidden = false;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', messages[language][open ? 'close' : 'open']);
    hideMagnification();
    if (!reducedMotion.matches) {
      if (wasHidden || !biographyAnimation) {
        biographyAnimation?.cancel();
        biographyAnimation = panel.animate(biographyFrames(), {
          duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both'
        });
        if (!open) biographyAnimation.finish();
      } else {
        biographyAnimation.effect.setKeyframes(biographyFrames());
      }
      const animation = biographyAnimation;
      if (open) {
        animation.playbackRate = 1;
        animation.play();
      } else if (Number(animation.currentTime) > 0) {
        animation.reverse();
        animation.finished.then(() => {
          if (version === biographyVersion && toggle.getAttribute('aria-expanded') === 'false') panel.hidden = true;
        }).catch(() => {});
      } else {
        panel.hidden = true;
      }
    } else {
      biographyAnimation?.cancel();
      biographyAnimation = null;
      panel.hidden = !open;
    }
    toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', () => setAbout(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (event.key === 'Escape') setAbout(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target) && !languageSwitch.contains(event.target)) setAbout(false);
  });

  window.addEventListener('resize', () => {
    clearMagnification();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  });

  async function loadMap() {
    try {
      const response = await fetch('./assets/monterrey-montemorelos.json.gz');
      if (!response.ok) throw new Error(`Map request: ${response.status}`);
      const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      if (!Array.isArray(data.roads) || !data.roads.length) throw new Error('Empty road dataset');
      origin = data.origin;
      bounds = data.bounds;
      if (data.encoding === 'delta-5m') {
        let previousX = 0;
        let previousY = 0;
        roads = data.roads.map(([group, colorIndex, values]) => {
          let x = previousX + values[0];
          let y = previousY + values[1];
          previousX = x;
          previousY = y;
          const coordinates = [x * 5, y * 5];
          for (let i = 2; i < values.length; i += 2) {
            x += values[i];
            y += values[i + 1];
            coordinates.push(x * 5, y * 5);
          }
          return [group, colorIndex, coordinates];
        });
      } else {
        roads = data.roads;
      }
      roads.sort((a, b) => a[0] - b[0]);
      render();
      mapLoadState = 'loaded';
      status.hidden = true;
    } catch (error) {
      mapLoadState = 'error';
      status.textContent = messages[language].error;
      console.error('Map could not load:', error);
    }
  }
  let savedLanguage = 'en';
  try { savedLanguage = localStorage.getItem('urquijoelg-language') || 'en'; } catch (_) {}
  setLanguage(messages[savedLanguage] ? savedLanguage : 'en', false);
  loadMap();
})();
