(() => {
  'use strict';

  const root = document.documentElement;
  const map = document.getElementById('map');
  const base = document.getElementById('street-map');
  const lens = document.getElementById('lens-map');
  const status = document.getElementById('map-status');
  const toggle = document.getElementById('drawer-toggle');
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
  let projectFrame = 0;
  let pinnedProject = null;
  let lensPatch = null;
  const messages = {
    en: {
      map: 'Street map from Monterrey to Montemorelos', projects: 'Projects',
      panel: 'Project panel', open: 'Open panel', close: 'Close panel',
      loading: 'Loading map…', error: 'The map could not be loaded. Please reload the page.',
      language: 'Language', english: 'English', spanish: 'Spanish',
      attribution: '© OpenStreetMap contributors', preview: 'Project image'
    },
    es: {
      map: 'Mapa de calles de Monterrey a Montemorelos', projects: 'Proyectos',
      panel: 'Panel de proyectos', open: 'Abrir panel', close: 'Cerrar panel',
      loading: 'Cargando mapa…', error: 'No se pudo cargar el mapa. Vuelve a cargar la página.',
      language: 'Idioma', english: 'Inglés', spanish: 'Español',
      attribution: '© Colaboradores de OpenStreetMap', preview: 'Imagen del proyecto'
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
  let drawerClosedHeight = 52;
  let drawerOpenHeight = Math.max(52, window.innerHeight * 0.25);
  let hoveredProject = null;
  let lastRenderKey = '';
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
    return Math.max(80, window.innerHeight - (drawerOpen || drawerClosing ? drawerOpenHeight : drawerClosedHeight));
  }

  function frameMap(width, height) {
    const northWest = project(bounds[0], bounds[3]);
    const southEast = project(bounds[2], bounds[1]);
    const sites = projects.map(item => project(item.longitude, item.latitude));
    const top = document.querySelector('.site-header').getBoundingClientRect().bottom + 36;
    const bottom = Math.max(top + 24, height - 54);
    const targetY = (top + bottom) / 2;
    const mobileHeight = Math.max(0, Math.min(1, (window.innerHeight - 600) / 160));
    const mobileAspect = Math.max(0, Math.min(1, (0.65 - width / window.innerHeight) / 0.15));
    const preferred = width <= 600 ? Math.PI * (0.1 + 0.13 * Math.min(mobileHeight, mobileAspect)) : 0;
    let fallback;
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
        if (!fallback && fraction === 0.5) fallback = camera(fit * 0.98);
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
    const key = `${width}:${height}:${ratio}:${availableMapHeight()}`;
    if (key === lastRenderKey) return;
    lastRenderKey = key;
    mapPixelRatio = ratio;
    const { screen } = frameMap(width, availableMapHeight());
    for (const item of projects) item.screen = screen(...project(item.longitude, item.latitude));
    let nearest = Infinity;
    for (let i = 0; i < projects.length; i++) {
      for (let j = i + 1; j < projects.length; j++) nearest = Math.min(nearest,
        Math.hypot(projects[i].screen[0] - projects[j].screen[0], projects[i].screen[1] - projects[j].screen[1]));
    }
    pointSize = Math.max(16, Math.min(32, nearest * 0.72));
    root.style.setProperty('--point-size', `${pointSize}px`);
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
    const warp = (x, y) => warpMapPoint(x, y, radius);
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
    lensPatch = { left, top, span: size / ratio };
    scheduleProjects();
  }

  function updatePointer(event) {
    pointerKind = event.pointerType || 'mouse';
    if (event.pointerType === 'touch' && event.type === 'pointerdown') {
      const nearest = projects.filter(item => item.position).map(item => ({ item,
        distance: Math.hypot(item.position[0] - event.clientX, item.position[1] - event.clientY) }))
        .sort((a, b) => a.distance - b.distance)[0];
      pinnedProject = nearest && nearest.distance <= 22 ? (pinnedProject === nearest.item.id ? null : nearest.item.id) : null;
      hoveredProject = null;
      updateProjectInfo();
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
    if (!target) { pinnedProject = hoveredProject = null; updateProjectInfo(); }
    if (distortionTarget !== target) {
      distortionFrom = distortionStrength;
      distortionTarget = target;
      distortionStarted = performance.now();
      distortionDuration = target ? 380 : 320;
    }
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
      control.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        hoveredProject = item.id;
        updateProjectInfo();
      });
      control.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && hoveredProject === item.id) {
          hoveredProject = null;
          updateProjectInfo();
        }
      });
      control.addEventListener('click', event => {
        if (event.detail !== 0) return;
        pinnedProject = pinnedProject === item.id ? null : item.id;
        pointer = [...item.screen];
        pointerKind = 'keyboard';
        setDistortionTarget(pinnedProject ? 1 : 0);
        updateProjectInfo();
      });
      control.addEventListener('focus', () => {
        if (!control.matches(':focus-visible') || !item.screen) return;
        hoveredProject = item.id;
        pointerKind = 'keyboard';
        pointer = [...item.screen];
        setDistortionTarget(1);
        updateProjectInfo();
      });
      control.addEventListener('blur', () => {
        if (hoveredProject === item.id) hoveredProject = null;
        if (!pinnedProject) hideMagnification();
        updateProjectInfo();
      });
      element.append(dot, control);
      projectContainer.append(element);
      Object.assign(item, { element, surface, color, control, preview });
    }
  }

  function updateProjectInfo() {
    const item = projects.find(project => project.id === (pinnedProject || hoveredProject));
    for (const project of projects) {
      if (project.preview) project.preview.classList.toggle('is-active', project === item);
    }
    info.hidden = !item;
    if (!item) {
      delete info.dataset.project;
      return;
    }
    if (info.dataset.project === item.id && info.dataset.language === language) return;
    info.dataset.project = item.id;
    info.dataset.language = language;
    infoTitle.textContent = item.title;
    infoCategory.textContent = item.category[language];
  }

  function scheduleProjects() {
    if (!projectFrame) projectFrame = requestAnimationFrame(drawProjects);
  }

  function paintInvertedMap(canvas, left, top) {
    const ratio = mapPixelRatio;
    const size = Math.round(pointSize * ratio);
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    canvas.style.width = canvas.style.height = `${pointSize}px`;
    const context = canvas.getContext('2d', { alpha: false });
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = '#141414';
    context.fillRect(0, 0, pointSize, pointSize);
    context.drawImage(base, left * ratio, top * ratio, pointSize * ratio, pointSize * ratio, 0, 0, pointSize, pointSize);
    if (lensPatch && map.classList.contains('is-magnifying')) {
      context.drawImage(lens, lensPatch.left - left, lensPatch.top - top, lensPatch.span, lensPatch.span);
    }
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
        const coversPoint = projects.some(project => project.screen &&
          project.screen[0] + 36 > box.left && project.screen[0] - 36 < box.right &&
          project.screen[1] + 36 > box.top && project.screen[1] - 36 < box.bottom);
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
      paintInvertedMap(item.surface, x - pointSize / 2, y - pointSize / 2);
      const distance = pointer ? Math.hypot(item.screen[0] - pointer[0], item.screen[1] - pointer[1]) : Infinity;
      const intensity = smoothStep(1 - distance / radius) * distortionStrength;
      // Increase street contrast only inside this marker as it enters the
      // fisheye. Anchor the white background so screen blending colors lines only.
      const contrast = 1.2 + 6.8 * intensity;
      const brightness = (0.5 + 0.5 / contrast) / (1 - 20 / 255);
      item.surface.style.filter = `invert(1) brightness(${brightness}) contrast(${contrast})`;
      item.color.style.opacity = String(intensity);
      const active = pointerKind === 'touch' || pointerKind === 'pen'
        ? pinnedProject === item.id : pinnedProject ? pinnedProject === item.id : nearest?.item === item;
      if (active && !item.previewActive) item.preview.hidden = !placePreview(item);
      else if (!active) item.preview.hidden = true;
      item.previewActive = active;
      item.control.setAttribute('aria-expanded', String(active));
    }
    if (pointerKind === 'mouse') {
      const direct = pointer && distortionTarget > 0 && projects.find(item => item.position && Math.hypot(item.position[0] - pointer[0], item.position[1] - pointer[1]) <= pointSize / 2);
      hoveredProject = direct ? direct.id : null;
    }
    updateProjectInfo();
  }

  map.addEventListener('pointerenter', updatePointer, { passive: true });
  map.addEventListener('pointermove', updatePointer, { passive: true });
  map.addEventListener('pointerdown', updatePointer, { passive: true });
  map.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' || !pinnedProject) hideMagnification();
  });
  map.addEventListener('pointercancel', hideMagnification);
  map.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse' && !pinnedProject) hideMagnification();
  });
  window.addEventListener('blur', hideMagnification);
  document.querySelector('.site-header').addEventListener('pointerenter', hideMagnification);
  toggle.addEventListener('pointerenter', hideMagnification);
  drawer.addEventListener('pointerenter', hideMagnification);
  languageSwitch.addEventListener('pointerenter', hideMagnification);

  function setLanguage(next, remember = true) {
    if (!messages[next]) return;
    language = next;
    const text = messages[language];
    root.lang = language;
    map.setAttribute('aria-label', text.map);
    document.getElementById('project-points').setAttribute('aria-label', text.projects);
    drawer.setAttribute('aria-label', text.panel);
    toggle.setAttribute('aria-label', text[toggle.getAttribute('aria-expanded') === 'true' ? 'close' : 'open']);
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
    updateProjectInfo();
    updateLanguageUnderline();
    document.getElementById('map-attribution').textContent = text.attribution;
    status.textContent = text[mapLoadState === 'error' ? 'error' : 'loading'];
    if (remember) {
      try { localStorage.setItem('urquijoelg-language', language); } catch (_) {}
    }
  }
  languageButtons.forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.language)));

  function updateLanguageUnderline() {
    const selected = languageButtons.find(button => button.dataset.language === language);
    languageSwitch.style.setProperty('--language-x', `${selected.offsetLeft}px`);
    languageSwitch.style.setProperty('--language-width', `${selected.offsetWidth}px`);
  }

  function smoothStep(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function updateDrawerSizes() {
    const safeBottom = parseFloat(getComputedStyle(drawer).paddingBottom) || 0;
    drawerClosedHeight = 52 + safeBottom;
    drawerOpenHeight = Math.max(drawerClosedHeight, window.innerHeight * 0.25);
    root.style.setProperty('--drawer-closed-height', `${drawerClosedHeight}px`);
    root.style.setProperty('--drawer-open-height', `${drawerOpenHeight}px`);
  }

  function resetProjects() {
    hoveredProject = pinnedProject = null;
    clearMagnification();
    for (const item of projects) {
      item.preview.hidden = true;
      item.previewActive = false;
    }
    updateProjectInfo();
  }

  function finishDrawerClose() {
    if (drawerOpen || !drawerClosing) return;
    clearTimeout(drawerCloseTimer);
    drawerClosing = false;
    resetProjects();
    render();
  }

  function setDrawer(open) {
    if (drawerOpen === open) return;
    const version = ++drawerVersion;
    clearTimeout(drawerCloseTimer);
    drawerOpen = open;
    drawerClosing = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', messages[language][open ? 'close' : 'open']);
    resetProjects();
    if (open) {
      render();
      // Reframe the markers before the rising panel can cover them.
      requestAnimationFrame(() => {
        if (version === drawerVersion && drawerOpen) drawer.classList.add('is-open');
      });
    } else {
      drawer.classList.remove('is-open');
      if (reducedMotion.matches) finishDrawerClose();
      else drawerCloseTimer = setTimeout(finishDrawerClose, 650);
    }
  }
  toggle.addEventListener('click', () => setDrawer(!drawerOpen));
  drawer.addEventListener('transitionend', event => {
    if (event.target === drawer && event.propertyName === 'transform') finishDrawerClose();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (document.activeElement?.classList.contains('project-control')) document.activeElement.blur();
    resetProjects();
    if (drawerOpen) { setDrawer(false); toggle.focus({ preventScroll: true }); }
  });
  window.addEventListener('resize', () => {
    resetProjects();
    updateDrawerSizes();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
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
  let savedLanguage = 'en';
  try { savedLanguage = localStorage.getItem('urquijoelg-language') || 'en'; } catch (_) {}
  setLanguage(messages[savedLanguage] ? savedLanguage : 'en', false);
  document.fonts.ready.then(() => {
    updateLanguageUnderline();
  });
  loadMap();
})();
