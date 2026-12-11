(() => {
  'use strict';

  const root = document.documentElement;
  const map = document.getElementById('map');
  const base = document.getElementById('street-map');
  const lens = document.getElementById('lens-map');
  const status = document.getElementById('map-status');
  const toggle = document.getElementById('about-toggle');
  const panel = document.getElementById('about-panel');
  const roadShades = ['#858483', '#c2c0bf', '#f2f0ef'];
  const earthRadius = 6378137;
  let roads = [];
  let origin;
  let bounds;
  let resizeFrame = 0;
  let pointerFrame = 0;
  let pointer = null;
  let raster = null;
  let pixelRatio = 1;
  let lensImage = null;

  function project(lon, lat) {
    return [(lon - origin[0]) * 111319.4908,
      (Math.asinh(Math.tan(origin[1] * Math.PI / 180)) -
        Math.asinh(Math.tan(lat * Math.PI / 180))) * earthRadius];
  }

  function render() {
    if (!roads.length) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    pixelRatio = ratio;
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

    for (const [group, , coordinates] of roads) {
      const path = new Path2D();
      path.moveTo(...screen(coordinates[0], coordinates[1]));
      for (let i = 2; i < coordinates.length; i += 2) {
        path.lineTo(...screen(coordinates[i], coordinates[i + 1]));
      }
      white.lineWidth = 0.10;
      white.strokeStyle = roadShades[group];
      white.stroke(path);
    }
    raster = white.getImageData(0, 0, base.width, base.height);
    if (pointer) drawLens();
  }

  function drawLens() {
    if (!raster || !pointer) return;
    const radius = parseFloat(getComputedStyle(root).getPropertyValue('--lens-radius'));
    const deviceRadius = radius * pixelRatio;
    const size = Math.ceil(deviceRadius * 2);
    const centerX = pointer[0] * pixelRatio;
    const centerY = pointer[1] * pixelRatio;
    const left = Math.floor(centerX - deviceRadius);
    const top = Math.floor(centerY - deviceRadius);
    if (lens.width !== size || lens.height !== size) {
      lens.width = lens.height = size;
      lensImage = null;
    }
    const context = lens.getContext('2d');
    if (!lensImage) lensImage = context.createImageData(size, size);
    const output = lensImage.data;
    const source = raster.data;
    const sourceWidth = raster.width;
    const radiusSquared = deviceRadius * deviceRadius;
    output.fill(0);

    for (let y = 0; y < size; y++) {
      const dy = top + y + 0.5 - centerY;
      for (let x = 0; x < size; x++) {
        const dx = left + x + 0.5 - centerX;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= radiusSquared) continue;
        // Inverse radial warp: 2x at the center, identity and matching
        // slope at the edge, so the streets join without a visible rim.
        const falloff = 1 - distanceSquared / radiusSquared;
        const factor = 1 - 0.5 * falloff * falloff;
        const sx = Math.max(0, Math.min(sourceWidth - 1, centerX + dx * factor - 0.5));
        const sy = Math.max(0, Math.min(raster.height - 1, centerY + dy * factor - 0.5));
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(x0 + 1, sourceWidth - 1);
        const y1 = Math.min(y0 + 1, raster.height - 1);
        const fx = sx - x0;
        const fy = sy - y0;
        const a = (y0 * sourceWidth + x0) * 4;
        const b = (y0 * sourceWidth + x1) * 4;
        const c = (y1 * sourceWidth + x0) * 4;
        const d = (y1 * sourceWidth + x1) * 4;
        const target = (y * size + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const upper = source[a + channel] * (1 - fx) + source[b + channel] * fx;
          const lower = source[c + channel] * (1 - fx) + source[d + channel] * fx;
          output[target + channel] = upper * (1 - fy) + lower * fy;
        }
        output[target + 3] = 255;
      }
    }
    context.putImageData(lensImage, 0, 0);
    lens.style.left = `${left / pixelRatio}px`;
    lens.style.top = `${top / pixelRatio}px`;
    lens.style.width = `${size / pixelRatio}px`;
    lens.style.height = `${size / pixelRatio}px`;
    map.classList.add('is-magnifying');
  }

  function updatePointer(event) {
    pointer = [event.clientX, event.clientY];
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      drawLens();
    });
  }
  function hideMagnification() {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    pointer = null;
    map.classList.remove('is-magnifying');
  }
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

  function setAbout(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar semblanza' : 'Abrir semblanza');
    hideMagnification();
    toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', () => setAbout(panel.hidden));
  document.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (event.key === 'Escape') setAbout(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) setAbout(false);
  });

  window.addEventListener('resize', () => {
    hideMagnification();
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
      status.hidden = true;
    } catch (error) {
      status.textContent = 'No se pudo cargar el mapa. Intenta recargar la página.';
      console.error('Map could not load:', error);
    }
  }
  loadMap();
})();
