(() => {
  'use strict';

  const root = document.documentElement;
  const landscape = window.portfolioLandscape || { load: () => Promise.resolve(), draw() {}, drawPatch() {} };
  const map = document.getElementById('map');
  const base = document.getElementById('street-map');
  const lens = document.getElementById('lens-map');
  const status = document.getElementById('map-status');
  const drawer = document.getElementById('bottom-drawer');
  const info = document.getElementById('project-info');
  const infoTitle = document.getElementById('project-title');
  const infoCategory = document.getElementById('project-category');
  const previewContainer = document.getElementById('project-previews');
  const languageSwitch = document.getElementById('language-switch');
  const languageButtons = [...languageSwitch.querySelectorAll('[data-language]')];
  const projectContainer = document.getElementById('project-points');
  const projects = [
    { id: 'parte-aguas', title: 'parte.aguas', image: './assets/parte-aguas.webp', aspect: 2048 / 1441, category: { en: 'Residential', es: 'Residencial' }, latitude: 25 + 10 / 60 + 5.3 / 3600,
      longitude: -(99 + 53 / 60 + 34.7 / 3600), coordinates: '25°10′05.3″N 99°53′34.7″W' },
    { id: 'centro-cultural', title: 'centro cultural santa catarina', image: './assets/centro-cultural-santa-catarina.webp', aspect: 1494 / 1052, category: { en: 'Cultural', es: 'Cultural' }, latitude: 25 + 40 / 60 + 14.5 / 3600,
      longitude: -(100 + 24 / 60 + 56.3 / 3600), coordinates: '25°40′14.5″N 100°24′56.3″W' },
    { id: 'rio-amazonas', title: 'rio amazonas 132', image: './assets/rio-amazonas-132.webp', aspect: 2048 / 1441, category: { en: 'Multifamily Housing', es: 'Vivienda multifamiliar' }, latitude: 25 + 39 / 60 + 37.3 / 3600,
      longitude: -(100 + 21 / 60 + 56.6 / 3600), coordinates: '25°39′37.3″N 100°21′56.6″W' }
  ];
  const portfolio = window.portfolioContent;
  for (const item of projects) Object.assign(item, portfolio.projects[item.id]);
  const menuToggle = document.getElementById('menu-toggle');
  const floatingControls = [
    { element: menuToggle, offset: 56 },
    { element: languageSwitch, offset: 56 },
    { element: document.querySelector('.map-credit'), offset: 35 }
  ];
  let floatingAnimations = [];
  const panelHeading = document.getElementById('panel-heading');
  const headingGroup = document.getElementById('drawer-heading-group');
  const projectBack = document.getElementById('project-back');
  const drawerContent = document.getElementById('drawer-content');
  const panelNavigation = document.getElementById('panel-navigation');
  const panelBody = document.getElementById('panel-body');
  const viewer = document.getElementById('image-viewer');
  const viewerImage = document.getElementById('viewer-image');
  const viewerCaption = document.getElementById('viewer-caption');
  const viewerClose = document.getElementById('viewer-close');
  const viewerPrevious = document.getElementById('viewer-previous');
  const viewerNext = document.getElementById('viewer-next');
  const viewerCount = document.getElementById('viewer-count');
  let activeGallery = null;
  let activeImage = null;
  let panelMode = 'menu';
  let selectedProject = null;
  let projectFrame = 0;
  let pinnedProject = null;
  let tapOrigin = null;
  let lastTouchActivation = null;
  let lensPatch = null;
  const messages = {
    en: {
      map: 'Street map from Monterrey to Montemorelos', projects: 'Projects',
      panel: 'Project panel', open: 'Open panel', close: 'Close panel',
      loading: 'Loading map…', error: 'The map could not be loaded. Please reload the page.',
      language: 'Language', english: 'English', spanish: 'Spanish',
      terrain: 'Terrain: INEGI / Mapzen', attribution: '© OpenStreetMap contributors', preview: 'Project image'
    },
    es: {
      map: 'Mapa de calles de Monterrey a Montemorelos', projects: 'Proyectos',
      panel: 'Panel de proyectos', open: 'Abrir panel', close: 'Cerrar panel',
      loading: 'Cargando mapa…', error: 'No se pudo cargar el mapa. Vuelve a cargar la página.',
      language: 'Idioma', english: 'Inglés', spanish: 'Español',
      terrain: 'Relieve: INEGI / Mapzen', attribution: '© Colaboradores de OpenStreetMap', preview: 'Imagen del proyecto'
    }
  };
  let language = 'en';
  let mapLoadState = 'loading';
  const roadShades = ['#aaa8a6', '#d7d5d3', '#f2f0ef'];
  const streetLineWidth = 0.16;
  const earthRadius = 6378137;
  let roads = [];
  let origin;
  let bounds;
  let resizeFrame = 0;
  let pointerFrame = 0;
  let pointer = null;
  let pointerKind = 'mouse';
  let distortionStrength = 0;
  let distortionTarget = 0;
  let distortionFrom = 0;
  let distortionStarted = 0;
  let distortionDuration = 0;
  let drawerOpen = false;
  let drawerClosing = false;
  let drawerCloseTimer = 0;
  let drawerVersion = 0;
  let drawerAnimation = null;
  let drawerClosedHeight = 56;
  let drawerOpenHeight = Math.max(56, window.innerHeight * 0.38);
  let lastRenderKey = '';
  let renderedCamera = null;
  let mapPadding = null;
  let mapAnimations = [];
  let mapAnimating = false;
  let mapView = new DOMMatrix();
  let navigationActive = false;
  let navigationFrame = 0;
  let navigationTimer = 0;
  let vectorBatches = [];
  const touchPointers = new Map();
  let pinch = null;
  let pan = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let screenRoads = [];
  let roadGrid = new Map();
  let mapPixelRatio = 1;
  let pointSize = 32;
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

  function availableMapHeight() {
    return Math.max(80, window.innerHeight - (drawerOpen ? drawerOpenHeight : drawerClosedHeight));
  }

  function frameMap(width, height) {
    const northWest = project(bounds[0], bounds[3]);
    const southEast = project(bounds[2], bounds[1]);
    const sites = projects.map(item => project(item.longitude, item.latitude));
    const top = document.querySelector('.site-header').getBoundingClientRect().bottom + 36;
    const bottom = Math.max(top + 24, height - (drawerOpen ? 80 : 54));
    const targetY = (top + bottom) / 2;
    const mobileHeight = Math.max(0, Math.min(1, (window.innerHeight - 600) / 160));
    const mobileAspect = Math.max(0, Math.min(1, (0.65 - width / window.innerHeight) / 0.15));
    const preferred = width <= 600 ? Math.PI * (0.1 + 0.13 * Math.min(mobileHeight, mobileAspect)) : 0;
    let fallback;
    let fallbackScale = 0;
    for (let step = 0; step <= 90; step++) {
      const bearing = preferred - step * Math.PI / 180;
      const cosine = Math.cos(bearing), sine = Math.sin(bearing);
      const rotated = sites.map(([x, y]) => [x * cosine - y * sine, x * sine + y * cosine]);
      const left = Math.min(...rotated.map(site => site[0]));
      const right = Math.max(...rotated.map(site => site[0]));
      const upper = Math.min(...rotated.map(site => site[1]));
      const lower = Math.max(...rotated.map(site => site[1]));
      const middleX = (left + right) / 2, middleY = (upper + lower) / 2;
      const center = [middleX * cosine + middleY * sine, -middleX * sine + middleY * cosine];
      for (const fraction of [0.5, 0.55, 0.6, 0.65, 0.45, 0.4, 0.35]) {
        const targetX = width * fraction;
        const fit = Math.min(
          Math.min(targetX - 38, width - 38 - targetX) / Math.max(1, (right - left) / 2),
          (bottom - top) / Math.max(1, lower - upper));
        let cover = 0;
        for (const [x, y] of [[0, 0], [width, 0], [width, height], [0, height]]) {
          const dx = x - targetX, dy = y - targetY;
          const u = dx * cosine + dy * sine, v = -dx * sine + dy * cosine;
          cover = Math.max(cover,
            u >= 0 ? u / (southEast[0] - center[0]) : -u / (center[0] - northWest[0]),
            v >= 0 ? v / (southEast[1] - center[1]) : -v / (center[1] - northWest[1]));
        }
        cover *= 1.015;
        const camera = scale => ({ screen: (x, y) => [
          ((x - center[0]) * cosine - (y - center[1]) * sine) * scale + targetX,
          ((x - center[0]) * sine + (y - center[1]) * cosine) * scale + targetY
        ] });
        if (fraction === 0.5 && fit > fallbackScale) {
          fallbackScale = fit;
          fallback = camera(fit * 0.96);
        }
        if (cover <= fit) return camera(cover);
      }
    }
    return fallback;
  }

  function render() {
    if (!roads.length) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;
    const padding = mapPadding || { left: 0, top: 0, right: 0, bottom: 0 };
    const key = `${width}:${height}:${ratio}:${availableMapHeight()}:${mapView.toString()}:${Object.values(padding).join(':')}`;
    if (key === lastRenderKey) return;
    lastRenderKey = key;
    mapPixelRatio = ratio;
    renderedCamera = targetMapCamera();
    const { a, b, c, d, e, f } = renderedCamera;
    const screen = (x, y) => [a * x + c * y + e, b * x + d * y + f];
    for (const item of projects) item.screen = screen(...project(item.longitude, item.latitude));
    let nearest = Infinity;
    for (let i = 0; i < projects.length; i++) {
      for (let j = i + 1; j < projects.length; j++) nearest = Math.min(nearest,
        Math.hypot(projects[i].screen[0] - projects[j].screen[0], projects[i].screen[1] - projects[j].screen[1]));
    }
    pointSize = Math.max(12, Math.min(36, nearest * 0.64));
    root.style.setProperty('--point-size', `${pointSize}px`);
    const white = base.getContext('2d', { alpha: false });
    const canvasWidth = width + padding.left + padding.right;
    const canvasHeight = height + padding.top + padding.bottom;
    base.width = Math.round(canvasWidth * ratio);
    base.height = Math.round(canvasHeight * ratio);
    Object.assign(base.style, { left: `${-padding.left}px`, top: `${-padding.top}px`,
      width: `${canvasWidth}px`, height: `${canvasHeight}px`,
      transformOrigin: `${padding.left}px ${padding.top}px` });
    white.setTransform(ratio, 0, 0, ratio, padding.left * ratio, padding.top * ratio);
    white.lineCap = 'round';
    white.lineJoin = 'round';
    white.fillStyle = 'rgb(20, 20, 20)';
    white.fillRect(-padding.left, -padding.top, canvasWidth, canvasHeight);
    landscape.draw(white, renderedCamera, origin);
    screenRoads = [];
    roadGrid = new Map();
    white.lineWidth = streetLineWidth;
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
    scheduleProjects();
  }

  function warpMapPoint(x, y, radius) {
    if (!pointer || !distortionStrength) return [x, y];
    const dx = x - pointer[0], dy = y - pointer[1];
    const distance = Math.hypot(dx, dy);
    if (distance >= radius || distance === 0) return [x, y];
    const position = distance / radius * 1024;
    const index = Math.min(1023, Math.floor(position));
    const fraction = position - index;
    const destination = warpLookup[index] * (1 - fraction) + warpLookup[index + 1] * fraction;
    const factor = 1 + (destination * radius / distance - 1) * distortionStrength;
    return [pointer[0] + dx * factor, pointer[1] + dy * factor];
  }

  function traceStreet(path, road, radius) {
    const [centerX, centerY] = pointer || [0, 0];
    const radiusSquared = radius * radius;
    const warp = (x, y) => warpMapPoint(x, y, radius);
    if (!pointer || !distortionStrength) {
      path.moveTo(road.points[0], road.points[1]);
      for (let i = 2; i < road.points.length; i += 2) path.lineTo(road.points[i], road.points[i + 1]);
      return;
    }
    const points = road.points;
      const boxX = Math.max(road.minX - centerX, 0, centerX - road.maxX);
      const boxY = Math.max(road.minY - centerY, 0, centerY - road.maxY);
      if (boxX * boxX + boxY * boxY >= radiusSquared) {
        path.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        return;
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
    const candidates = new Set();
    for (let row = Math.floor((centerY - patchRadius) / gridSize); row <= Math.floor((centerY + patchRadius) / gridSize); row++) {
      for (let column = Math.floor((centerX - patchRadius) / gridSize); column <= Math.floor((centerX + patchRadius) / gridSize); column++) {
        for (const id of roadGrid.get(`${column},${row}`) || []) candidates.add(id);
      }
    }
    context.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
    context.clearRect(left, top, size / ratio, size / ratio);
    context.save();
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = 'rgb(20, 20, 20)';
    context.fillRect(left, top, size / ratio, size / ratio);
    landscape.drawPatch(context, { left, top, span: size / ratio, ratio,
      pointer, radius, strength: distortionStrength, camera: renderedCamera, origin });
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = streetLineWidth;

    // Redraw the original street geometry at the lens's native resolution.
    // Subdivide only the part of each segment inside the distortion.
    const paths = new Map();
    for (const id of candidates) {
      const road = screenRoads[id];
      if (road.maxX < left || road.minX > left + size / ratio ||
          road.maxY < top || road.minY > top + size / ratio) continue;
      if (!paths.has(road.batch)) paths.set(road.batch, { group: road.group, path: new Path2D() });
      const path = paths.get(road.batch).path;
      traceStreet(path, road, radius);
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
    lensPatch = { left, top, span: size / ratio };
    scheduleProjects();
  }

  function projectAt(x, y) {
    let nearest = null, distance = 22;
    for (const item of projects) {
      if (!item.position) continue;
      const current = Math.hypot(item.position[0] - x, item.position[1] - y);
      if (current < distance) { nearest = item; distance = current; }
    }
    return nearest;
  }

  function updatePointer(event) {
    if (mapAnimating || navigationActive || touchPointers.size > 1) return;
    pointerKind = event.pointerType || 'mouse';
    if (event.pointerType === 'touch' && event.type === 'pointerdown') {
      tapOrigin = [event.clientX, event.clientY];
      const nearest = projectAt(event.clientX, event.clientY);
      pinnedProject = nearest ? nearest.id : null;
    }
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
    scheduleProjects();
    if (progress < 1) {
      pointerFrame = requestAnimationFrame(animateDistortion);
    } else if (distortionTarget === 0) {
      clearMagnification();
    }
  }
  function setDistortionTarget(target) {
    if (!target) pinnedProject = null;
    if (distortionTarget !== target) {
      distortionFrom = distortionStrength;
      distortionTarget = target;
      distortionStarted = performance.now();
      distortionDuration = target ? 380 : 320;
    }
    if (!target) updateProjectInfo();
    if (!pointerFrame) pointerFrame = requestAnimationFrame(animateDistortion);
    scheduleProjects();
  }
  function clearMagnification() {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    pointer = null;
    distortionStrength = distortionFrom = distortionTarget = 0;
    distortionDuration = 0;
    map.classList.remove('is-magnifying');
    lensPatch = null;
    scheduleProjects();
  }
  function hideMagnification() { setDistortionTarget(0); }
  function initializeProjects() {
    for (const item of projects) {
      const element = document.createElement('div');
      element.className = 'project-point';
      element.dataset.project = item.id;
      element.hidden = true;
      const dot = document.createElement('div');
      dot.className = 'project-dot';
      const surface = document.createElement('canvas');
      surface.className = 'project-inverted';
      surface.setAttribute('aria-hidden', 'true');
      const color = document.createElement('span');
      color.className = 'project-color';
      dot.append(surface, color);
      const preview = document.createElement('img');
      preview.className = 'project-preview';
      preview.dataset.project = item.id;
      preview.src = item.image;
      preview.hidden = true;
      previewContainer.append(preview);
      const control = document.createElement('button');
      control.className = 'project-control';
      control.type = 'button';
      control.setAttribute('aria-expanded', 'false');
      control.setAttribute('aria-controls', 'drawer-content');
      control.addEventListener('click', event => {
        if (event.detail === 0) { showPanel('project', item.id); return; }
        if (event.pointerType === 'touch' || lastTouchActivation &&
          performance.now() - lastTouchActivation.time < 700 &&
          Math.hypot(event.clientX - lastTouchActivation.x, event.clientY - lastTouchActivation.y) < 3) return;
        const nearest = projectAt(event.clientX, event.clientY);
        if (nearest) showPanel('project', nearest.id);
      });
      control.addEventListener('focus', () => {
        if (mapAnimating || navigationActive || !control.matches(':focus-visible') || !item.screen) return;
        pointerKind = 'keyboard';
        pointer = [...item.screen];
        setDistortionTarget(1);
        updateProjectInfo();
      });
      control.addEventListener('blur', () => {
        if (!pinnedProject) hideMagnification();
        updateProjectInfo();
      });
      element.append(dot, control);
      projectContainer.append(element);
      Object.assign(item, { element, surface, color, control, preview });
    }
  }

  function updateProjectInfo() {
    const preview = projects.find(project => project.previewActive && !project.preview.hidden);
    const item = !drawerOpen && distortionTarget > 0 ? preview : null;
    for (const project of projects) project.preview?.classList.toggle('is-active', project === preview);
    info.hidden = !item;
    if (!item) {
      delete info.dataset.project; delete info.dataset.language;
      infoTitle.replaceChildren(); infoCategory.replaceChildren(); info.removeAttribute('aria-label');
      return;
    }
    if (info.dataset.project === item.id && info.dataset.language === language) return;
    info.dataset.project = item.id; info.dataset.language = language;
    info.setAttribute('aria-label', `${panelText().viewProject}: ${item.title}`);
    selectionText(infoTitle, item.title);
    selectionText(infoCategory, item.category[language]);
  }

  function scheduleProjects() {
    if (!projectFrame) projectFrame = requestAnimationFrame(drawProjects);
  }

  function paintInvertedMap(canvas, left, top, contrast) {
    const ratio = mapPixelRatio;
    const size = Math.round(pointSize * ratio);
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    canvas.style.width = canvas.style.height = `${pointSize}px`;
    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    context.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
    context.fillStyle = '#141414';
    context.fillRect(left, top, pointSize, pointSize);
    context.lineWidth = streetLineWidth; context.lineCap = 'round'; context.lineJoin = 'round';
    const radius = parseFloat(getComputedStyle(root).getPropertyValue('--lens-radius'));
    // The radial deformation displaces geometry by at most 0.143 * radius.
    const margin = pointer && distortionStrength ? radius * 0.15 + 1 : 1;
    const query = { left: left - margin, top: top - margin,
      right: left + pointSize + margin, bottom: top + pointSize + margin };
    const candidates = new Set(), paths = new Map();
    for (let row = Math.floor(query.top / gridSize); row <= Math.floor(query.bottom / gridSize); row++) {
      for (let column = Math.floor(query.left / gridSize); column <= Math.floor(query.right / gridSize); column++) {
        for (const id of roadGrid.get(`${column},${row}`) || []) candidates.add(id);
      }
    }
    for (const id of candidates) {
      const road = screenRoads[id];
      if (road.maxX < query.left || road.minX > query.right || road.maxY < query.top || road.minY > query.bottom) continue;
      if (!paths.has(road.batch)) paths.set(road.batch, { group: road.group, path: new Path2D() });
      traceStreet(paths.get(road.batch).path, road, radius);
    }
    for (const [, batch] of [...paths.entries()].sort((a, b) => a[0] - b[0])) {
      context.strokeStyle = roadShades[batch.group]; context.stroke(batch.path);
    }
    // Bake the inversion into these small textures. A persistent circle no
    // longer depends on a filtered canvas being composited during transforms.
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const brightness = (0.5 + 0.5 / contrast) / (1 - 20 / 255);
    const gain = brightness * contrast, bias = 127.5 * (1 - contrast);
    for (let i = 0; i < pixels.data.length; i += 4) {
      for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = (255 - pixels.data[i + channel]) * gain + bias;
      pixels.data[i + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }

  function previewRandom(id) {
    let seed = 2166136261;
    for (const character of id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
    return () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function placePreview(item) {
    // Reset the project-specific seed for a reproducible scattered layout,
    // independent of hover order, page reloads, and the other visible photos.
    const random = previewRandom(item.id);
    const width = window.innerWidth;
    const height = availableMapHeight();
    const upper = document.querySelector('.site-header').getBoundingClientRect().bottom + 16;
    const layoutCamera = frameMap(width, height).screen;
    const layoutPoints = projects.map(projectItem => layoutCamera(...project(projectItem.longitude, projectItem.latitude)));
    let imageWidth = width <= 600 ? Math.min(360, width * 0.86) : 440 + random() * 120;
    imageWidth = Math.min(imageWidth, width - 24, (height - upper - 30) * item.aspect);
    for (let scale = 0; scale < 9; scale++, imageWidth *= 0.84) {
      const imageHeight = imageWidth / item.aspect;
      const maxX = width - imageWidth - 12, maxY = height - imageHeight - 28;
      if (maxX < 12 || maxY < upper) continue;
      for (let attempt = 0; attempt < 80; attempt++) {
        const left = 12 + random() * (maxX - 12);
        const top = upper + random() * (maxY - upper);
        const box = { left, top, right: left + imageWidth, bottom: top + imageHeight };
        const coversPoint = layoutPoints.some(([x, y]) =>
          x + 36 > box.left && x - 36 < box.right &&
          y + 36 > box.top && y - 36 < box.bottom);
        // Markers remain above the images; prefer a clear placement, then keep
        // the larger photo size instead of shrinking it around nearby points.
        if (attempt < 64 && coversPoint) continue;
        item.previewBox = box;
        Object.assign(item.preview.style, { left: `${left}px`, top: `${top}px`, width: `${imageWidth}px`, height: `${imageHeight}px` });
        return true;
      }
    }
    return false;
  }

  function drawProjects() {
    projectFrame = 0;
    const radius = parseFloat(getComputedStyle(root).getPropertyValue('--lens-radius'));
    const previewRadius = parseFloat(getComputedStyle(root).getPropertyValue('--preview-radius'));
    let nearest = null;
    if (pointer && distortionTarget > 0) {
      for (const item of projects) {
        if (!item.screen) continue;
        const position = warpMapPoint(...item.screen, radius);
        const distance = Math.hypot(position[0] - pointer[0], position[1] - pointer[1]);
        if (distance <= previewRadius && (!nearest || distance < nearest.distance)) nearest = { item, distance };
      }
    }
    for (const item of projects) {
      if (!item.screen || !item.element) continue;
      const [x, y] = warpMapPoint(...item.screen, radius).map(value => Math.round(value * mapPixelRatio) / mapPixelRatio);
      item.position = [x, y];
      item.element.hidden = false;
      item.element.style.transform = `translate(${x}px, ${y}px)`;
      const distance = pointer ? Math.hypot(item.screen[0] - pointer[0], item.screen[1] - pointer[1]) : Infinity;
      const selected = drawerOpen && panelMode === 'project' && selectedProject === item.id;
      const intensity = selected ? 1 : smoothStep(1 - distance / radius) * distortionStrength;
      // Increase street contrast only inside this marker as it enters the
      // fisheye. Anchor the white background so screen blending colors lines only.
      const contrast = 1.2 + 2.0 * intensity;
      paintInvertedMap(item.surface, x - pointSize / 2, y - pointSize / 2, contrast);
      item.color.style.opacity = String(intensity);
      const active = pointerKind === 'touch' || pointerKind === 'pen'
        ? pinnedProject === item.id : pinnedProject ? pinnedProject === item.id : nearest?.item === item;
      if (active && !item.previewActive) item.preview.hidden = !placePreview(item);
      else if (!active) item.preview.hidden = true;
      item.previewActive = active;
      item.element.classList.toggle('is-selected', selected);
      item.control.setAttribute('aria-expanded', String(active || selected));
    }
    updateProjectInfo();
  }

  initializeMapNavigation();
  map.addEventListener('pointerenter', updatePointer, { passive: true });
  map.addEventListener('pointermove', updatePointer, { passive: true });
  map.addEventListener('pointerdown', updatePointer, { passive: true });
  map.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' || !pinnedProject) hideMagnification();
  });
  map.addEventListener('pointercancel', hideMagnification);
  map.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') {
      const id = pinnedProject;
      const isTap = tapOrigin && Math.hypot(event.clientX - tapOrigin[0], event.clientY - tapOrigin[1]) < 10;
      lastTouchActivation = { x: event.clientX, y: event.clientY, time: performance.now() };
      tapOrigin = null;
      if (isTap && id && !navigationActive) showPanel('project', id);
      else if (!pinnedProject) hideMagnification();
    } else if (event.pointerType !== 'mouse' && !pinnedProject) hideMagnification();
  });

  window.addEventListener('blur', hideMagnification);
  document.querySelector('.site-header').addEventListener('pointerenter', hideMagnification);
  drawer.addEventListener('pointerenter', () => { hideMagnification(); updateProjectInfo(); });
  drawer.addEventListener('pointerleave', updateProjectInfo);
  languageSwitch.addEventListener('pointerenter', hideMagnification);

  function setLanguage(next, remember = true) {
    if (!messages[next] || remember && next === language) return;
    const previousScroll = panelBody.scrollTop;
    const previousRange = Math.max(0, panelBody.scrollHeight - panelBody.clientHeight);
    language = next;
    const text = messages[language];
    root.lang = language;
    map.setAttribute('aria-label', text.map);
    document.getElementById('project-points').setAttribute('aria-label', text.projects);
    drawer.setAttribute('aria-label', text.panel);
    languageSwitch.setAttribute('aria-label', text.language);
    for (const button of languageButtons) {
      const selected = button.dataset.language === language;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', text[button.dataset.language === 'en' ? 'english' : 'spanish']);
    }
    for (const item of projects) {
      item.control.setAttribute('aria-label', `${item.title}, ${item.category[language]}`);
      item.preview.alt = `${text.preview}: ${item.title}`;
    }
    renderPanel(true);
    if (previousRange > 0) panelBody.scrollTop = previousScroll / previousRange * Math.max(0, panelBody.scrollHeight - panelBody.clientHeight);
    updateProjectInfo();
    updateLanguageUnderline();
    setLinkText(document.getElementById('map-attribution'), text.attribution);
    setLinkText(document.getElementById('terrain-attribution'), text.terrain);
    status.textContent = text[mapLoadState === 'error' ? 'error' : 'loading'];
    if (remember) {
      try { localStorage.setItem('urquijoelg-language', language); } catch (_) {}
    }
  }
  languageButtons.forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.language)));

  function updateLanguageUnderline() {
    const selected = languageButtons.find(button => button.dataset.language === language);
    const text = selected.querySelector('.link-text') || selected;
    const box = text.getBoundingClientRect(), parent = languageSwitch.getBoundingClientRect();
    languageSwitch.style.setProperty('--language-x', `${box.left - parent.left}px`);
    languageSwitch.style.setProperty('--language-width', `${box.width}px`);
  }

  function smoothStep(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function updateDrawerSizes() {
    const safeBottom = parseFloat(getComputedStyle(drawer).paddingBottom) || 0;
    const height = window.innerHeight, mobile = window.innerWidth <= 600;
    drawerClosedHeight = 56 + safeBottom;
    const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
    const mapMinimum = Math.min(height - drawerClosedHeight, Math.max(120, headerBottom + 90));
    const preferred = height * (mobile ? 0.66 : 0.60);
    const minimum = mobile ? 340 : 360;
    const optionBoxes = [...panelNavigation.children].map(link => link.getBoundingClientRect());
    const optionsHeight = Math.max(...optionBoxes.map(box => box.bottom)) - Math.min(...optionBoxes.map(box => box.top));
    const desiredHeight = panelMode === 'menu'
      ? 56 + optionsHeight + Math.max(16, safeBottom)
      : Math.max(minimum, preferred);
    drawerOpenHeight = Math.max(drawerClosedHeight, Math.min(height - mapMinimum, desiredHeight));
    root.style.setProperty('--drawer-closed-height', `${drawerClosedHeight}px`);
    root.style.setProperty('--drawer-open-height', `${drawerOpenHeight}px`);
  }

  function resetProjects() {
    pinnedProject = null;
    clearMagnification();
    for (const item of projects) {
      item.preview.hidden = true;
      item.previewActive = false;
    }
    updateProjectInfo();
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) {
      if (className === 'link-text') selectionText(node, text);
      else node.textContent = text;
    }
    return node;
  }

  function selectionText(node, text) {
    // Atomic word spans keep the selection at one font-size high, independent
    // of a font's built-in leading or the size of the surrounding hit target.
    const parts = String(text).match(/\S+\s*|\s+/gu) || [];
    node.replaceChildren(...parts.map(part => {
      const fragment = document.createElement('span');
      fragment.className = 'link-fragment';
      fragment.textContent = part;
      return fragment;
    }));
  }

  function linkedText(text, className = '') {
    const outer = element('span', className);
    outer.append(element('span', 'link-text', text));
    return outer;
  }

  function setLinkText(node, text) {
    node.replaceChildren(element('span', 'link-text', text));
  }

  function panelText() { return portfolio.ui[language]; }

  function projectLocation(item) {
    return typeof item.location === 'string' ? item.location : item.location[language];
  }

  function imageLabel(item, index) {
    return item.images[index].caption[language];
  }

  function imagePosition(index, total) {
    return panelText().imagePosition.replace('{current}', index + 1).replace('{total}', total);
  }

  function imageControls(previous, next, count, index, total) {
    previous.disabled = index === 0;
    next.disabled = index === total - 1;
    previous.setAttribute('aria-label', panelText().previousImage);
    next.setAttribute('aria-label', panelText().nextImage);
    count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    count.setAttribute('aria-label', imagePosition(index, total));
  }

  function bindImageSwipe(target, change) {
    let start = null, suppressUntil = 0;
    target.addEventListener('pointerdown', event => {
      start = event.pointerType === 'touch' ? [event.clientX, event.clientY] : null;
    });
    target.addEventListener('pointercancel', () => { start = null; });
    target.addEventListener('pointerup', event => {
      if (!start) return;
      const dx = event.clientX - start[0], dy = event.clientY - start[1];
      start = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      suppressUntil = performance.now() + 500;
      change(dx < 0 ? 1 : -1);
      event.preventDefault();
    });
    return () => performance.now() < suppressUntil;
  }

  function renderGallery(item) {
    const media = element('section', 'project-media');
    media.setAttribute('aria-label', panelText().gallery);
    const gallery = element('div', 'project-gallery');
    gallery.tabIndex = 0;
    gallery.setAttribute('aria-label', panelText().gallery);
    const buttons = item.images.map((image, index) => {
      const button = element('button', 'gallery-open'); button.type = 'button';
      button.style.aspectRatio = `${image.width} / ${image.height}`;
      if (image.kind === 'diagram') {
        button.classList.add('is-diagram');
        button.style.setProperty('--art-scale', image.artScale || 0.90);
        button.style.setProperty('--art-background', image.background || '#0a0a0a');
      }
      button.setAttribute('aria-label', `${panelText().viewImage}: ${imageLabel(item, index)}. ${imagePosition(index, item.images.length)}`);
      const img = element('img'); img.src = image.src; img.alt = imageLabel(item, index);
      img.width = image.width; img.height = image.height; img.decoding = 'async'; img.loading = 'lazy'; img.draggable = false;
      button.append(img); button.addEventListener('click', () => openImage(item, index));
      gallery.append(button); return button;
    });
    gallery.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? gallery.clientWidth : 1;
      gallery.scrollLeft += event.deltaY * unit;
    }, { passive: false });
    media.append(gallery);
    activeGallery = { id: item.id, element: gallery, update(index) {
      const button = buttons[index];
      if (!button) return;
      const box = button.getBoundingClientRect(), frame = gallery.getBoundingClientRect();
      if (box.right <= frame.left || box.left >= frame.right) gallery.scrollLeft += box.left - frame.left;
    } };
    return media;
  }

  function projectLink(item, className) {
    const link = element('a', className);
    link.href = `#project/${item.id}`;
    link.dataset.projectLink = item.id;
    return link;
  }

  function updatePanelChrome() {
    const text = panelText();
    setLinkText(menuToggle, drawerOpen ? text.close : text.menu);
    menuToggle.setAttribute('aria-expanded', String(drawerOpen));
    drawerContent.inert = !drawerOpen;
    drawerContent.setAttribute('aria-hidden', String(!drawerOpen));
    panelNavigation.setAttribute('aria-label', text.navigation);
    const sectionLabel = panelMode === 'project' ? projects.find(item => item.id === selectedProject)?.title :
      panelMode === 'menu' ? text.menu : text[panelMode];
    drawer.setAttribute('aria-label', sectionLabel || text.menu);
    drawer.dataset.panel = panelMode;
    panelHeading.textContent = panelMode === 'menu' ? '' : sectionLabel || text.menu;
    panelHeading.hidden = !drawerOpen || panelMode === 'menu';
    headingGroup.hidden = panelHeading.hidden;
    projectBack.hidden = !drawerOpen || panelMode !== 'project';
    projectBack.setAttribute('aria-label', text.backToIndex);
    projectBack.title = text.backToIndex;
    panelBody.hidden = panelMode === 'menu';
    menuToggle.setAttribute('aria-label', drawerOpen ? text.closeMenu : text.openMenu);
    for (const link of panelNavigation.querySelectorAll('[data-section]')) {
      const section = link.dataset.section;
      setLinkText(link, section === 'projects' ? text.projectsShort : text[section]);
      if (section === panelMode || section === 'projects' && panelMode === 'project') link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    setLinkText(viewerClose, `${text.closeImage} ×`);
    panelBody.setAttribute('aria-labelledby', 'panel-heading');
    viewer.setAttribute('aria-label', text.viewImage);
  }

  function renderPanel(preserveScroll = false) {
    const retainedMedia = preserveScroll && panelMode === 'project' ? panelBody.querySelector('.project-media') : null;
    const retainedGallery = retainedMedia ? activeGallery : null;
    const galleryLeft = preserveScroll ? activeGallery?.element.scrollLeft || 0 : 0;
    const detailsTop = preserveScroll ? panelBody.querySelector('.project-details')?.scrollTop || 0 : 0;
    delete panelBody.dataset.project;
    panelBody.classList.toggle('panel-body--project', panelMode === 'project');
    activeGallery = null;
    const text = panelText();
    const content = element('div', `panel-page panel-page--${panelMode}`);
    if (panelMode === 'projects') {
      const list = element('ol', 'project-index');
      projects.forEach((item, index) => {
        const row = element('li');
        const link = projectLink(item, 'project-index-link');
        link.append(linkedText(String(index + 1).padStart(2, '0'), 'index-number'), linkedText(item.title, 'index-title'), linkedText(item.category[language], 'index-category'), linkedText(projectLocation(item), 'index-location'), linkedText('↗', 'index-arrow'));
        row.append(link); list.append(row);
      });
      content.append(list);
    } else if (panelMode === 'about') {
      const about = portfolio.about[language];
      const intro = element('div', 'about-intro');
      for (const paragraph of about.intro) intro.append(element('p', '', paragraph));
      const profile = element('div', 'about-profile');
      const facts = element('dl', 'profile-facts');
      for (const fact of about.facts) {
        const row = element('div'); row.append(element('dt', '', fact.label), element('dd', '', fact.value)); facts.append(row);
      }
      const experience = element('div', 'about-experience');
      experience.append(element('h3', 'subsection-heading', text.experience), element('p', 'experience-role', about.experience.role), element('p', 'experience-title', about.experience.title), element('p', 'experience-period', about.experience.period));
      profile.append(facts, experience); content.append(intro, profile);
    } else if (panelMode === 'contact') {
      const links = element('dl', 'contact-links');
      for (const [key, value, href] of [['email', portfolio.contact.email, `mailto:${portfolio.contact.email}`], ['phone', portfolio.contact.phone, `tel:+${portfolio.contact.phone.replace(/\D/g, '')}`], ['instagram', `@${portfolio.contact.instagram}`, `https://www.instagram.com/${portfolio.contact.instagram}/`]]) {
        const row = element('div'); const dd = element('dd'); const link = element('a'); setLinkText(link, value); link.href = href;
        if (key === 'instagram') { link.target = '_blank'; link.rel = 'noopener'; }
        dd.append(link); row.append(element('dt', 'detail-label', text[key]), dd); links.append(row);
      }
      content.append(links);
    } else if (panelMode === 'project') {
      const item = projects.find(projectItem => projectItem.id === selectedProject) || projects[0];
      const details = element('div', 'project-details');
      details.tabIndex = 0;
      details.setAttribute('aria-label', item.title);
      panelBody.dataset.project = item.id;
      const metadata = element('div', 'project-meta');
      metadata.append(element('p', 'detail-category', item.category[language]), element('p', 'detail-location', projectLocation(item)), element('p', 'detail-coordinates', item.coordinates));
      const facts = element('dl', 'project-facts');
      for (const [label, value] of [['year', item.year], ['area', `${item.area.toLocaleString(language === 'es' ? 'es-MX' : 'en-US')} m²`]]) {
        const row = element('div'); row.append(element('dt', '', text[label]), element('dd', '', String(value))); facts.append(row);
      }
      metadata.append(facts); details.append(metadata);
      for (const paragraph of item.description[language]) details.append(element('p', 'project-description', paragraph));
      const projectNav = element('nav', 'project-pagination'); projectNav.setAttribute('aria-label', text.projects);
      const index = projects.indexOf(item);
      for (const [offset, label, arrow] of [[-1, text.previous, '←'], [1, text.next, '→']]) {
        const other = projects[(index + offset + projects.length) % projects.length];
        const link = projectLink(other, 'text-link'); setLinkText(link, `${arrow} ${other.title}`); link.setAttribute('aria-label', `${label}: ${other.title}`); projectNav.append(link);
      }
      details.append(projectNav);
      if (retainedMedia && retainedGallery?.id === item.id) {
        activeGallery = retainedGallery;
        retainedMedia.setAttribute('aria-label', text.gallery);
        activeGallery.element.setAttribute('aria-label', text.gallery);
        for (const [index, button] of [...retainedMedia.querySelectorAll('.gallery-open')].entries()) {
          button.setAttribute('aria-label', `${text.viewImage}: ${imageLabel(item, index)}. ${imagePosition(index, item.images.length)}`);
          button.querySelector('img').alt = imageLabel(item, index);
        }
        content.append(details, retainedMedia);
      } else content.append(details, renderGallery(item));
    }
    panelBody.replaceChildren(content);
    updatePanelChrome();
    panelBody.scrollTop = 0;
    panelBody.scrollLeft = 0;
    if (activeGallery) activeGallery.element.scrollLeft = galleryLeft;
    const details = panelBody.querySelector('.project-details');
    if (details) details.scrollTop = detailsTop;
  }

  function panelHash(mode, id) { return mode === 'project' ? `#project/${id}` : mode === 'menu' ? '#menu' : `#${mode}`; }

  function showPanel(mode, id, historyMode = 'push') {
    if (mode === 'project' && !projects.some(item => item.id === id)) { mode = 'map'; id = null; }
    if (historyMode) {
      const hash = panelHash(mode, id);
      if (location.hash !== hash) history[historyMode === 'replace' ? 'replaceState' : 'pushState'](null, '', hash);
    }
    if (drawerOpen && panelMode === mode && (mode !== 'project' || selectedProject === id)) {
      panelBody.focus({ preventScroll: true }); return;
    }
    if (mode === 'map') {
      const restoreFocus = drawer.contains(document.activeElement);
      if (!drawerOpen && roads.length && mapView.a !== 1) {
        const from = visibleMapCamera(); stopNavigation(); mapView = new DOMMatrix(); animateMapCamera(from, ++drawerVersion);
      }
      setDrawer(false); panelMode = 'menu'; selectedProject = null; resetProjects();
      updatePanelChrome(); updateProjectInfo(); if (restoreFocus) menuToggle.focus({ preventScroll: true }); return;
    }
    panelMode = mode;
    if (id) selectedProject = id;
    resetProjects();
    renderPanel(); setDrawer(true); updateProjectInfo(); updatePanelChrome();
    (mode === 'menu' ? panelNavigation.querySelector('a') : panelBody).focus({ preventScroll: true });
  }

  function routeFromLocation() {
    const [mode, id, image, number] = location.hash.slice(1).split('/');
    if (viewer.open) viewer.close();
    if (mode === 'project' && projects.some(item => item.id === id)) {
      showPanel(mode, id, false);
      const item = projects.find(item => item.id === id);
      if (image === 'image') {
        const index = Number(number) - 1;
        if (Number.isInteger(index) && item.images[index]) openImage(item, index, true);
        else history.replaceState(null, '', panelHash('project', id));
      }
    } else if (['menu', 'projects', 'about', 'contact'].includes(mode)) showPanel(mode, null, false);
    else {
      if (mode && mode !== 'map') history.replaceState(null, '', '#map');
      showPanel('map', null, false);
    }
  }

  function openImage(item, index, fromRoute = false) {
    if (!fromRoute) history.pushState({ portfolioImage: true }, '', `#project/${item.id}/image/${index + 1}`);
    viewerImage.src = item.images[index].src;
    viewerImage.alt = imageLabel(item, index);
    viewerCaption.textContent = `${item.title}: ${imageLabel(item, index)}`;
    activeImage = { item, index };
    if (activeGallery?.id === item.id) activeGallery.update(index);
    imageControls(viewerPrevious, viewerNext, viewerCount, index, item.images.length);
    if (!viewer.open) { viewer.showModal(); viewerClose.focus(); }
  }

  function changeViewerImage(offset) {
    if (!activeImage || !viewer.open) return;
    const { item, index } = activeImage;
    const next = index + offset;
    if (next < 0 || next >= item.images.length) return;
    history.replaceState(history.state, '', `#project/${item.id}/image/${next + 1}`);
    openImage(item, next, true);
  }

  function closeImage() {
    viewer.close();
    activeImage = null;
    if (location.hash.includes('/image/')) {
      if (history.state?.portfolioImage) history.back();
      else history.replaceState(null, '', `#project/${selectedProject}`);
    }
  }

  function initializePanels() {
    document.querySelectorAll('.link-text').forEach(node => selectionText(node, node.textContent));
    menuToggle.addEventListener('click', () => {
      showPanel(drawerOpen ? 'map' : 'menu');
    });
    info.addEventListener('click', () => {
      const id = info.dataset.project;
      if (id && !info.hidden) showPanel('project', id);
    });
    drawer.addEventListener('click', event => {
      const link = event.target.closest('a[data-section], a[data-project-link]');
      if (!link) return;
      event.preventDefault();
      if (link.dataset.projectLink) showPanel('project', link.dataset.projectLink);
      else showPanel(link.dataset.section);
    });
    document.querySelector('.site-header a').addEventListener('click', event => { event.preventDefault(); showPanel('map'); });
    panelBody.addEventListener('keydown', event => {
      if (panelMode !== 'project' || event.target.closest('.project-details')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const gallery = activeGallery?.element;
      if (!gallery) return;
      event.preventDefault(); gallery.scrollLeft += (event.key === 'ArrowRight' ? 1 : -1) * gallery.clientWidth * 0.65;
    });
    viewerClose.addEventListener('click', closeImage);
    viewerPrevious.addEventListener('click', () => changeViewerImage(-1));
    viewerNext.addEventListener('click', () => changeViewerImage(1));
    viewer.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault(); changeViewerImage(event.key === 'ArrowRight' ? 1 : -1);
    });
    bindImageSwipe(viewerImage, changeViewerImage);
    setLinkText(viewerPrevious, '←'); setLinkText(viewerNext, '→');
    viewer.addEventListener('cancel', event => { event.preventDefault(); closeImage(); });
    viewer.addEventListener('click', event => { if (event.target === viewer) closeImage(); });
    window.addEventListener('hashchange', routeFromLocation);
    renderPanel();
  }

  function cameraMatrix(screen) {
    const [e, f] = screen(0, 0);
    const x = screen(1000, 0), y = screen(0, 1000);
    return new DOMMatrix([(x[0] - e) / 1000, (x[1] - f) / 1000,
      (y[0] - e) / 1000, (y[1] - f) / 1000, e, f]);
  }

  function targetMapCamera() {
    return mapView.multiply(cameraMatrix(frameMap(window.innerWidth, availableMapHeight()).screen));
  }

  function buildVectorBatches() {
    vectorBatches = [];
    let batch;
    for (const [group, , coordinates] of roads) {
      if (!batch || batch.group !== group || batch.count >= 256) {
        batch = { group, count: 0, path: new Path2D() };
        vectorBatches.push(batch);
      }
      batch.path.moveTo(coordinates[0], coordinates[1]);
      for (let i = 2; i < coordinates.length; i += 2) batch.path.lineTo(coordinates[i], coordinates[i + 1]);
      batch.count++;
    }
  }

  function constrainMapView(scale, x, y) {
    const width = window.innerWidth, height = availableMapHeight();
    const zoom = Math.max(1, Math.min(6, scale));
    return new DOMMatrix([zoom, 0, 0, zoom,
      Math.max(width * (1 - zoom), Math.min(0, x)),
      Math.max(height * (1 - zoom), Math.min(0, y))]);
  }

  function drawNavigation() {
    navigationFrame = 0;
    if (!navigationActive || !roads.length) return;
    const width = window.innerWidth, height = window.innerHeight, ratio = window.devicePixelRatio || 1;
    mapPadding = null;
    mapPixelRatio = ratio;
    if (base.width !== Math.round(width * ratio) || base.height !== Math.round(height * ratio)) {
      base.width = Math.round(width * ratio); base.height = Math.round(height * ratio);
    }
    Object.assign(base.style, { left: '0px', top: '0px', width: `${width}px`, height: `${height}px`, transformOrigin: '0 0' });
    const context = base.getContext('2d', { alpha: false });
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = '#141414'; context.fillRect(0, 0, width, height);
    renderedCamera = targetMapCamera();
    landscape.draw(context, renderedCamera, origin);
    const m = renderedCamera;
    context.setTransform(m.a * ratio, m.b * ratio, m.c * ratio, m.d * ratio, m.e * ratio, m.f * ratio);
    context.lineWidth = streetLineWidth / Math.hypot(m.a, m.b);
    context.lineCap = context.lineJoin = 'round';
    for (const batch of vectorBatches) { context.strokeStyle = roadShades[batch.group]; context.stroke(batch.path); }
    for (const item of projects) {
      const [x, y] = project(item.longitude, item.latitude);
      item.screen = [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    }
    cancelAnimationFrame(projectFrame);
    drawProjects();
    lastRenderKey = '';
  }

  function beginNavigation() {
    if (navigationActive) return;
    navigationActive = true;
    resetProjects();
    map.classList.add('is-navigating');
  }

  function queueNavigation() {
    if (!navigationFrame) navigationFrame = requestAnimationFrame(drawNavigation);
  }

  function stopNavigation() {
    clearTimeout(navigationTimer);
    cancelAnimationFrame(navigationFrame);
    navigationFrame = 0;
    navigationActive = false;
    touchPointers.clear(); pinch = pan = null;
    map.classList.remove('is-navigating');
  }

  function finishNavigation() {
    if (!navigationActive) return;
    if (navigationFrame) { cancelAnimationFrame(navigationFrame); drawNavigation(); }
    stopNavigation();
    render();
  }

  function initializeMapNavigation() {
    map.addEventListener('wheel', event => {
      event.preventDefault();
      if (mapAnimating || !roads.length) return;
      beginNavigation();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      const zoom = Math.max(1, Math.min(6, mapView.a * Math.exp(-delta * (event.ctrlKey ? 0.008 : 0.0018))));
      const factor = zoom / mapView.a;
      mapView = constrainMapView(zoom, event.clientX - (event.clientX - mapView.e) * factor,
        event.clientY - (event.clientY - mapView.f) * factor);
      queueNavigation();
      clearTimeout(navigationTimer);
      navigationTimer = setTimeout(finishNavigation, 160);
    }, { passive: false });

    const pair = () => {
      const [a, b] = [...touchPointers.values()];
      return { center: [(a.x + b.x) / 2, (a.y + b.y) / 2], distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    };
    map.addEventListener('pointerdown', event => {
      if (mapAnimating || !roads.length) return;
      if (event.pointerType === 'touch') touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPointers.size === 2) {
        beginNavigation();
        pinch = { ...pair(), view: new DOMMatrix(mapView) }; pan = null;
        for (const id of touchPointers.keys()) map.setPointerCapture(id);
      } else if (!navigationActive && mapView.a > 1 && (event.pointerType === 'touch' || event.button === 0)) {
        pan = { id: event.pointerId, x: event.clientX, y: event.clientY, view: new DOMMatrix(mapView), dragging: false };
      }
    }, { capture: true });
    map.addEventListener('pointermove', event => {
      if (touchPointers.has(event.pointerId)) touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && touchPointers.size >= 2) {
        const current = pair();
        const zoom = Math.max(1, Math.min(6, pinch.view.a * current.distance / pinch.distance));
        const factor = zoom / pinch.view.a;
        mapView = constrainMapView(zoom, current.center[0] - (pinch.center[0] - pinch.view.e) * factor,
          current.center[1] - (pinch.center[1] - pinch.view.f) * factor);
        queueNavigation();
      } else if (pan?.id === event.pointerId) {
        const dx = event.clientX - pan.x, dy = event.clientY - pan.y;
        if (!pan.dragging && Math.hypot(dx, dy) > 5) {
          beginNavigation(); pan.dragging = true; map.setPointerCapture(event.pointerId);
        }
        if (pan.dragging) { mapView = constrainMapView(pan.view.a, pan.view.e + dx, pan.view.f + dy); queueNavigation(); }
      }
    }, { capture: true });
    const release = event => {
      touchPointers.delete(event.pointerId);
      if (touchPointers.size < 2) pinch = null;
      if (pan?.id === event.pointerId) pan = null;
      if (navigationActive && !touchPointers.size) finishNavigation();
    };
    map.addEventListener('pointerup', release, { capture: true });
    map.addEventListener('pointercancel', release, { capture: true });
  }

  function visibleMapCamera() {
    if (!renderedCamera) return null;
    const transform = getComputedStyle(base).transform;
    return (transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform)).multiply(renderedCamera);
  }

  function stopMapAnimation() {
    for (const animation of mapAnimations) animation.cancel();
    mapAnimations = [];
    mapAnimating = false;
    mapPadding = null;
    map.classList.remove('is-reframing');
  }

  function animateMapCamera(from, version) {
    const parentStyle = getComputedStyle(projectContainer).transform;
    const pointStyle = projects[0]?.element ? getComputedStyle(projects[0].element).transform : 'none';
    const parentMatrix = parentStyle === 'none' ? new DOMMatrix() : new DOMMatrix(parentStyle);
    const pointMatrix = pointStyle === 'none' ? new DOMMatrix() : new DOMMatrix(pointStyle);
    const previousDiameter = pointSize * Math.hypot(parentMatrix.a, parentMatrix.b) * Math.hypot(pointMatrix.a, pointMatrix.b);
    stopMapAnimation();
    if (!from || !roads.length || reducedMotion.matches) { render(); return; }
    const to = targetMapCamera();
    const start = from.multiply(to.inverse());
    // Linear camera coefficients keep every marker on the straight path
    // between its two fitted positions instead of swinging off-screen.
    const matrixAt = t => new DOMMatrix([
      start.a + (1 - start.a) * t, start.b * (1 - t),
      start.c * (1 - t), start.d + (1 - start.d) * t,
      start.e * (1 - t), start.f * (1 - t)
    ]);
    let minX = 0, minY = 0, maxX = window.innerWidth, maxY = window.innerHeight;
    // Draw beyond the viewport so moving and rotating the map never exposes
    // the canvas edges. Only the compositor moves this full-resolution drawing.
    for (let step = 0; step <= 32; step++) {
      const t = step / 32;
      const inverse = matrixAt(t).inverse();
      for (const [x, y] of [[0, 0], [window.innerWidth, 0], [window.innerWidth, window.innerHeight], [0, window.innerHeight]]) {
        const p = inverse.transformPoint({ x, y });
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
    }
    mapPadding = { left: Math.ceil(-minX) + 4, top: Math.ceil(-minY) + 4,
      right: Math.ceil(maxX - window.innerWidth) + 4, bottom: Math.ceil(maxY - window.innerHeight) + 4 };
    mapAnimating = true;
    map.classList.add('is-reframing');
    render();
    cancelAnimationFrame(projectFrame);
    drawProjects();
    const frames = Array.from({ length: 33 }, (_, index) => ({ offset: index / 32, transform: matrixAt(index / 32).toString() }));
    const timing = { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' };
    projectContainer.style.transformOrigin = '0 0';
    mapAnimations = [base.animate(frames, timing), projectContainer.animate(frames, timing)];
    for (const item of projects) {
      if (!item.position) continue;
      const [x, y] = item.position;
      const markerFrames = frames.map(({ offset }) => {
        const matrix = matrixAt(offset);
        const diameter = previousDiameter + (pointSize - previousDiameter) * offset;
        const counterScale = diameter / (pointSize * Math.hypot(matrix.a, matrix.b));
        return { offset, transform: `translate(${x}px, ${y}px) scale(${counterScale})` };
      });
      mapAnimations.push(item.element.animate(markerFrames, timing));
    }
    Promise.allSettled(mapAnimations.map(animation => animation.finished)).then(() => {
      if (version !== drawerVersion || !mapAnimating) return;
      stopMapAnimation();
      render();
    });
  }

  function stopFloatingAnimations() {
    for (const animation of floatingAnimations) animation.cancel();
    floatingAnimations = [];
  }

  function animateFloatingControls(from, open) {
    if (reducedMotion.matches) return;
    const animations = floatingControls.map(({ element, offset }, index) => element.animate([
      { transform: from[index] },
      { transform: `translateY(${open ? -offset : 0}px)` }
    ], { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' }));
    floatingAnimations = animations;
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (floatingAnimations !== animations) return;
      stopFloatingAnimations();
    });
  }

  function finishDrawerClose() {
    if (drawerOpen || !drawerClosing) return;
    clearTimeout(drawerCloseTimer);
    drawerClosing = false;
    drawer.classList.remove('is-closing');
  }

  function setDrawer(open) {
    const from = visibleMapCamera();
    const previousBar = drawer.getBoundingClientRect();
    const oldHeight = drawerOpenHeight;
    updateDrawerSizes();
    if (drawerOpen === open && (!open || Math.abs(oldHeight - drawerOpenHeight) < 0.5)) { updatePanelChrome(); return; }
    const floatingFrom = floatingControls.map(({ element }) => getComputedStyle(element).transform);
    stopFloatingAnimations();
    stopNavigation();
    mapView = new DOMMatrix();
    const version = ++drawerVersion;
    clearTimeout(drawerCloseTimer);
    drawerOpen = open;
    drawerClosing = !open;
    drawer.classList.toggle('is-closing', !open);
    drawerAnimation?.cancel();
    drawerAnimation = null;
    resetProjects();
    animateMapCamera(from, version);
    drawer.classList.toggle('is-open', open);
    animateFloatingControls(floatingFrom, open);
    if (!reducedMotion.matches) {
      // Share the map's full timing even when an in-progress motion reverses.
      // CSS transitions shorten reversals, allowing the bar to overtake points.
      const animation = drawer.animate([
        { height: `${previousBar.height}px`, transform: `translateY(${previousBar.bottom - window.innerHeight}px)` },
        { height: `${drawerOpenHeight}px`, transform: `translateY(${open ? 0 : drawerOpenHeight - drawerClosedHeight}px)` }
      ], { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      drawerAnimation = animation;
      animation.finished.then(() => {
        if (drawerAnimation !== animation) return;
        animation.cancel(); drawerAnimation = null;
        finishDrawerClose();
      }).catch(() => {});
    }
    updatePanelChrome();
    updateProjectInfo();
    if (!open) {
      if (reducedMotion.matches) finishDrawerClose();
      else drawerCloseTimer = setTimeout(finishDrawerClose, 650);
    }
  }
  drawer.addEventListener('transitionend', event => {
    if (event.target === drawer && event.propertyName === 'transform') finishDrawerClose();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || viewer.open) return;
    if (document.activeElement?.classList.contains('project-control')) document.activeElement.blur();
    resetProjects();
    if (drawerOpen) { showPanel('map'); menuToggle.focus({ preventScroll: true }); }
  });
  window.addEventListener('resize', () => {
    ++drawerVersion;
    drawerAnimation?.cancel();
    drawerAnimation = null;
    stopFloatingAnimations();
    stopNavigation();
    mapView = new DOMMatrix();
    stopMapAnimation();
    resetProjects();
    updateDrawerSizes();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
    updatePanelChrome();
    updateLanguageUnderline();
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
      buildVectorBatches();
      render();
      mapLoadState = 'loaded';
      status.hidden = true;
    } catch (error) {
      mapLoadState = 'error';
      status.textContent = messages[language].error;
      console.error('Map could not load:', error);
    }
  }
  updateDrawerSizes();
  initializeProjects();
  initializePanels();
  let savedLanguage = 'en';
  try { savedLanguage = localStorage.getItem('urquijoelg-language') || 'en'; } catch (_) {}
  setLanguage(messages[savedLanguage] ? savedLanguage : 'en', false);
  document.fonts.ready.then(() => {
    updateLanguageUnderline();
  });
  routeFromLocation();
  landscape.load().then(() => {
    lastRenderKey = '';
    if (!mapAnimating && !navigationActive) render();
  }).catch(error => console.warn('Landscape unavailable; using the street map:', error));
  loadMap();
})();
