(() => {
  'use strict';

  const root = document.documentElement;
  const map = document.getElementById('map');
  const base = document.getElementById('street-map');
  const color = document.getElementById('color-map');
  const status = document.getElementById('map-status');
  const toggle = document.getElementById('about-toggle');
  const panel = document.getElementById('about-panel');
  const palette = ['#ff4b37', '#ff8035', '#ffbc38', '#f7eb46', '#9ee342',
    '#35d37b', '#29d5d0', '#35a8ff', '#6478ff', '#a16bff', '#f166ce'];
  const roadShades = ['#858483', '#c2c0bf', '#f2f0ef'];
  const earthRadius = 6378137;
  let roads = [];
  let origin;
  let bounds;
  let resizeFrame = 0;
  let pointerFrame = 0;
  let pointer = null;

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
    const colors = color.getContext('2d');
    for (const canvas of [base, color]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    for (const context of [white, colors]) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.globalCompositeOperation = 'source-over';
      context.clearRect(0, 0, width, height);
      context.lineCap = 'round';
      context.lineJoin = 'round';
    }
    white.fillStyle = 'rgb(20, 20, 20)';
    white.fillRect(0, 0, width, height);

    for (const [group, , coordinates] of roads) {
      const path = new Path2D();
      path.moveTo(...screen(coordinates[0], coordinates[1]));
      for (let i = 2; i < coordinates.length; i += 2) {
        path.lineTo(...screen(coordinates[i], coordinates[i + 1]));
      }
      white.lineWidth = colors.lineWidth = 0.10;
      white.strokeStyle = roadShades[group];
      colors.strokeStyle = '#fff';
      colors.globalAlpha = [0.45, 0.72, 1][group];
      white.stroke(path);
      colors.stroke(path);
    }

    // One continuous spectrum sits behind the street mask. Color depends
    // only on position, so crossing roads always share the same color.
    colors.globalAlpha = 1;
    const spectrum = colors.createLinearGradient(0, height * 0.15, width, height * 0.85);
    palette.forEach((stop, index) => spectrum.addColorStop(index / (palette.length - 1), stop));
    colors.globalCompositeOperation = 'source-in';
    colors.fillStyle = spectrum;
    colors.fillRect(0, 0, width, height);
    colors.globalCompositeOperation = 'destination-over';
    colors.fillStyle = 'rgb(20, 20, 20)';
    colors.fillRect(0, 0, width, height);
    colors.globalCompositeOperation = 'source-over';
  }

  function updatePointer(event) {
    pointer = [event.clientX, event.clientY];
    map.classList.add('is-revealing');
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      root.style.setProperty('--reveal-x', `${pointer[0]}px`);
      root.style.setProperty('--reveal-y', `${pointer[1]}px`);
    });
  }
  function hideReveal() { map.classList.remove('is-revealing'); }
  map.addEventListener('pointermove', updatePointer, { passive: true });
  map.addEventListener('pointerdown', updatePointer, { passive: true });
  map.addEventListener('pointerleave', hideReveal);
  map.addEventListener('pointercancel', hideReveal);
  map.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse') hideReveal();
  });
  window.addEventListener('blur', hideReveal);
  document.querySelector('.site-header').addEventListener('pointerenter', hideReveal);
  toggle.addEventListener('pointerenter', hideReveal);

  function setAbout(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar semblanza' : 'Abrir semblanza');
    hideReveal();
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
