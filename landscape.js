(() => {
  'use strict';
  // The relief is pre-rendered from real elevation data and hosted locally.
  // Its Mercator rectangle stays registered to the streets during zoom/rotation.
  let image, pixels, metadata;
  let patch, patchContext, patchPixels;
  let ready = false;
  const radiusEarth = 6378137;
  const version = 'selected-map-grain-26';
  const originWorld = origin => [origin[0] * Math.PI / 180 * radiusEarth,
    Math.asinh(Math.tan(origin[1] * Math.PI / 180)) * radiusEarth];

  async function load() {
    const response = await fetch(`./assets/monterrey-landscape.json?v=${version}`);
    if (!response.ok) throw new Error('Landscape metadata unavailable');
    metadata = await response.json();
    image = new Image();
    image.src = `./assets/${metadata.image}?v=${version}`;
    await image.decode();
    const source = document.createElement('canvas');
    source.width = image.naturalWidth; source.height = image.naturalHeight;
    const context = source.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    pixels = context.getImageData(0, 0, source.width, source.height).data;
    patch = document.createElement('canvas');
    patchContext = patch.getContext('2d');
    ready = true;
  }

  function draw(context, camera, origin) {
    if (!ready || !camera || !origin) return;
    const [ox, oy] = originWorld(origin);
    context.save();
    context.transform(camera.a, camera.b, camera.c, camera.d, camera.e, camera.f);
    context.drawImage(image, metadata.west - ox, oy - metadata.north, metadata.width, metadata.height);
    context.restore();
  }

  function drawPatch(context, settings) {
    if (!ready) return;
    const { left, top, span, ratio, pointer, radius, strength, camera, origin } = settings;
    // Keep terrain sampling bounded on high-density phones. Streets are still
    // redrawn separately from their vectors at full device resolution.
    const density = Math.min(ratio, 1.5);
    const size = Math.ceil(span * density);
    if (patch.width !== size || patch.height !== size) {
      patch.width = patch.height = size;
      patchPixels = patchContext.createImageData(size, size);
    }
    const target = patchPixels.data;
    const [ox, oy] = originWorld(origin);
    const inverse = camera.inverse();
    const sx = image.naturalWidth / metadata.width, sy = image.naturalHeight / metadata.height;
    const imageWidth = image.naturalWidth, imageHeight = image.naturalHeight;
    const step = span / size;
    for (let y = 0, at = 0; y < size; y++) {
      const dy = top + (y + .5) * step - pointer[1];
      for (let x = 0; x < size; x++, at += 4) {
        const dx = left + (x + .5) * step - pointer[0];
        const distance = Math.hypot(dx, dy) / radius;
        const falloff = Math.max(0, 1 - distance * distance);
        const influence = falloff ** 3 * strength;
        const factor = 1 - .6 * influence;
        const px = pointer[0] + dx * factor, py = pointer[1] + dy * factor;
        const u = (inverse.a * px + inverse.c * py + inverse.e + ox - metadata.west) * sx - .5;
        const v = (inverse.b * px + inverse.d * py + inverse.f - oy + metadata.north) * sy - .5;
        if (u < 0 || v < 0 || u >= imageWidth - 1 || v >= imageHeight - 1) {
          target[at] = target[at + 1] = target[at + 2] = 20; target[at + 3] = 255; continue;
        }
        const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
        const rowA = (iy * imageWidth + ix) * 4, rowB = rowA + imageWidth * 4;
        const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
        for (let channel = 0; channel < 3; channel++) {
          const value = pixels[rowA + channel] * a + pixels[rowA + 4 + channel] * b +
            pixels[rowB + channel] * c + pixels[rowB + 4 + channel] * d;
          // A soft pigment bloom travels with the deformation, without a rim.
          const bloom = channel === 0 ? 20 : channel === 1 ? 12 : 35;
          target[at + channel] = value + influence * bloom;
        }
        target[at + 3] = 255;
      }
    }
    patchContext.putImageData(patchPixels, 0, 0);
    context.drawImage(patch, left, top, span, span);
  }

  window.portfolioLandscape = { load, draw, drawPatch };
})();
