import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a tangent-space RGB normal map.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.2,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const l = sample(x - 1, y);
      const bl = sample(x - 1, y + 1);
      const t = sample(x, y - 1);
      const b = sample(x, y + 1);
      const tr = sample(x + 1, y - 1);
      const r = sample(x + 1, y);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return finalizeTexture(outCanvas, repeatX, repeatY, false);
}

export interface WorldTextures {
  marble: THREE.CanvasTexture;
  marbleNormal: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  marbleInlay: THREE.CanvasTexture;
  marbleFrieze: THREE.CanvasTexture;
  marblePanel: THREE.CanvasTexture;
  marblePanelNormal: THREE.CanvasTexture;
  sandstone: THREE.CanvasTexture;
  sandstoneNormal: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  waterColor: THREE.CanvasTexture;
  jali: THREE.CanvasTexture;
  jaliAlpha: THREE.CanvasTexture;
}

let cachedTextures: WorldTextures | null = null;

export function getWorldTextures(): WorldTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Makrana White Marble (subtle creamy translucency, organic mineral veins, subtle block joints)
  const [mCanvas, mCtx] = makeCanvas(512);
  const [mHeight, mHCtx] = makeCanvas(512);
  const [mRough, mRCtx] = makeCanvas(512);

  mCtx.fillStyle = '#f7f1e7';
  mCtx.fillRect(0, 0, 512, 512);
  mHCtx.fillStyle = '#e0e0e0';
  mHCtx.fillRect(0, 0, 512, 512);
  mRCtx.fillStyle = '#484848'; // smooth polished marble (~0.28 roughness)
  mRCtx.fillRect(0, 0, 512, 512);

  // Subtle tonal slab variations
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const offset = row % 2 === 0 ? 0 : 128;
      const x = (col * 256 + offset) % 512;
      const y = row * 128;
      const shade = ((row * 3 + col * 5) % 5) - 2;
      mCtx.fillStyle = shade > 0 ? 'rgba(255,250,242,0.22)' : 'rgba(222,210,194,0.18)';
      mCtx.fillRect(x, y, 256, 128);
      mRCtx.fillStyle = shade > 0 ? '#3e3e3e' : '#555555';
      mRCtx.fillRect(x, y, 256, 128);
    }
  }

  // Flowing organic Makrana marble veining
  for (let i = 0; i < 42; i++) {
    mCtx.strokeStyle =
      i % 3 === 0 ? 'rgba(196, 180, 160, 0.22)' : 'rgba(165, 152, 138, 0.14)';
    mCtx.lineWidth = 0.8 + (i % 3) * 0.7;
    mCtx.beginPath();
    let y = (i * 23) % 512;
    mCtx.moveTo(0, y);
    for (let x = 24; x <= 512; x += 24) {
      y += Math.sin(x * 0.025 + i * 1.3) * 8 + Math.cos(x * 0.06 - i) * 3;
      mCtx.lineTo(x, y);
    }
    mCtx.stroke();
  }

  // Fine recessed ashlar mortar grooves
  mCtx.strokeStyle = 'rgba(182, 168, 150, 0.34)';
  mCtx.lineWidth = 2;
  mHCtx.strokeStyle = '#909090';
  mHCtx.lineWidth = 3;
  mRCtx.strokeStyle = '#9e9e9e';
  mRCtx.lineWidth = 3;

  for (let row = 0; row < 4; row++) {
    const ry = row * 128;
    [mCtx, mHCtx, mRCtx].forEach((ctx) => {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(512, ry);
      ctx.stroke();
    });
    const offset = row % 2 === 0 ? 0 : 128;
    for (let col = 0; col < 2; col++) {
      const cx = (col * 256 + offset) % 512;
      [mCtx, mHCtx, mRCtx].forEach((ctx) => {
        ctx.beginPath();
        ctx.moveTo(cx, ry);
        ctx.lineTo(cx, ry + 128);
        ctx.stroke();
      });
    }
  }

  const marble = finalizeTexture(mCanvas, 4, 4, true);
  const marbleNormal = heightCanvasToNormalTexture(mHeight, 1.4, 4, 4);
  const marbleRoughness = finalizeTexture(mRough, 4, 4, false);

  // 2. Pietra Dura Marble Inlay (refined floral arabesque & carnelian/jade inlay borders)
  const [iCanvas, iCtx] = makeCanvas(512);
  iCtx.fillStyle = '#f5efe4';
  iCtx.fillRect(0, 0, 512, 512);
  // Subtle marble veins under inlay
  for (let i = 0; i < 18; i++) {
    iCtx.strokeStyle = 'rgba(190,175,158,0.16)';
    iCtx.lineWidth = 1.5;
    iCtx.beginPath();
    iCtx.moveTo(0, i * 28);
    iCtx.bezierCurveTo(170, i * 28 + 18, 340, i * 28 - 18, 512, i * 28);
    iCtx.stroke();
  }
  // Double calligraphic frame borders (black onyx + gold ochre)
  iCtx.strokeStyle = '#2d2925';
  iCtx.lineWidth = 8;
  iCtx.strokeRect(18, 18, 476, 476);
  iCtx.strokeStyle = '#9a6f3d';
  iCtx.lineWidth = 3;
  iCtx.strokeRect(32, 32, 448, 448);

  // Delicate Mughal floral tendril spandrel ornament
  iCtx.strokeStyle = '#2c5c50';
  iCtx.lineWidth = 3;
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    const x1 = 256 + Math.cos(ang) * 44;
    const y1 = 256 + Math.sin(ang) * 44;
    const x2 = 256 + Math.cos(ang) * 124;
    const y2 = 256 + Math.sin(ang) * 124;
    iCtx.beginPath();
    iCtx.moveTo(x1, y1);
    iCtx.quadraticCurveTo(
      256 + Math.cos(ang + 0.35) * 90,
      256 + Math.sin(ang + 0.35) * 90,
      x2,
      y2,
    );
    iCtx.stroke();

    // Carnelian lotus petal
    iCtx.fillStyle = '#b44835';
    iCtx.beginPath();
    iCtx.ellipse(x2, y2, 12, 6, ang, 0, Math.PI * 2);
    iCtx.fill();
  }
  iCtx.fillStyle = '#c29242';
  iCtx.beginPath();
  iCtx.arc(256, 256, 22, 0, Math.PI * 2);
  iCtx.fill();
  iCtx.fillStyle = '#265347';
  iCtx.beginPath();
  iCtx.arc(256, 256, 11, 0, Math.PI * 2);
  iCtx.fill();

  const marbleInlay = finalizeTexture(iCanvas, 1, 1, true);

  // 2b. Repeating Mughal Calligraphic & Pietra Dura Frieze Band (for plinths, drums, arch frames)
  const [fCanvas, fCtx] = makeCanvas(512);
  fCtx.fillStyle = '#f6efe3';
  fCtx.fillRect(0, 0, 512, 512);
  fCtx.fillStyle = '#2e2924';
  fCtx.fillRect(0, 40, 512, 14);
  fCtx.fillRect(0, 458, 512, 14);
  fCtx.fillStyle = '#9a6e3c';
  fCtx.fillRect(0, 74, 512, 6);
  fCtx.fillRect(0, 432, 512, 6);
  // Stylized continuous geometric & floral scroll motifs
  for (let x = 32; x < 512; x += 64) {
    fCtx.strokeStyle = '#29574b';
    fCtx.lineWidth = 4;
    fCtx.beginPath();
    fCtx.arc(x, 256, 36, 0, Math.PI * 2);
    fCtx.stroke();
    fCtx.fillStyle = '#b44a36';
    fCtx.beginPath();
    fCtx.moveTo(x, 198);
    fCtx.lineTo(x + 16, 256);
    fCtx.lineTo(x, 314);
    fCtx.lineTo(x - 16, 256);
    fCtx.closePath();
    fCtx.fill();
    fCtx.fillStyle = '#c49445';
    fCtx.beginPath();
    fCtx.arc(x, 256, 8, 0, Math.PI * 2);
    fCtx.fill();
  }
  const marbleFrieze = finalizeTexture(fCanvas, 12, 1, true);

  // 2c. Carved Recessed Dado Relief Panels + Normal Map (authentic Taj Mahal wall framing)
  const [pCanvas, pCtx] = makeCanvas(512);
  const [pHeight, pHCtx] = makeCanvas(512);
  pCtx.fillStyle = '#f6efe4';
  pCtx.fillRect(0, 0, 512, 512);
  pHCtx.fillStyle = '#dcdcdc';
  pHCtx.fillRect(0, 0, 512, 512);
  for (let col = 0; col < 2; col++) {
    const px = col * 256 + 24;
    const pw = 208;
    pCtx.strokeStyle = '#b9aa96';
    pCtx.lineWidth = 4;
    pCtx.strokeRect(px, 28, pw, 456);
    pHCtx.strokeStyle = '#888888';
    pHCtx.lineWidth = 8;
    pHCtx.strokeRect(px, 28, pw, 456);
    // Pointed arch silhouette carved inside panel
    pCtx.strokeStyle = '#998975';
    pCtx.lineWidth = 3;
    pCtx.beginPath();
    pCtx.moveTo(px + 28, 450);
    pCtx.lineTo(px + 28, 175);
    pCtx.quadraticCurveTo(px + pw / 2, 72, px + pw - 28, 175);
    pCtx.lineTo(px + pw - 28, 450);
    pCtx.stroke();

    pHCtx.strokeStyle = '#6f6f6f';
    pHCtx.lineWidth = 6;
    pHCtx.beginPath();
    pHCtx.moveTo(px + 28, 450);
    pHCtx.lineTo(px + 28, 175);
    pHCtx.quadraticCurveTo(px + pw / 2, 72, px + pw - 28, 175);
    pHCtx.lineTo(px + pw - 28, 450);
    pHCtx.stroke();
  }
  const marblePanel = finalizeTexture(pCanvas, 6, 1, true);
  const marblePanelNormal = heightCanvasToNormalTexture(pHeight, 2.0, 6, 1);

  // 3. Agra Red Sandstone (rich layered grain + carved block normal map)
  const [sCanvas, sCtx] = makeCanvas(512);
  const [sHeight, sHCtx] = makeCanvas(512);
  sCtx.fillStyle = '#9b4a39';
  sCtx.fillRect(0, 0, 512, 512);
  sHCtx.fillStyle = '#d4d4d4';
  sHCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 8; row++) {
    const ry = row * 64;
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = 0; col < 4; col++) {
      const cx = (col * 128 + offset) % 512;
      const tone = ((row * 7 + col * 3) % 5) - 2;
      sCtx.fillStyle =
        tone > 0 ? 'rgba(176, 92, 68, 0.25)' : 'rgba(110, 42, 30, 0.22)';
      sCtx.fillRect(cx, ry, 128, 64);
    }
  }
  // Sedimentary sandstone streaks
  for (let i = 0; i < 1600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    sCtx.fillStyle =
      i % 3 === 0 ? 'rgba(112, 42, 30, 0.28)' : 'rgba(196, 118, 92, 0.18)';
    sCtx.fillRect(x, y, 8 + (i % 6), 2);
    sHCtx.fillStyle = i % 2 === 0 ? '#bfbfbf' : '#e2e2e2';
    sHCtx.fillRect(x, y, 6, 2);
  }

  sCtx.strokeStyle = 'rgba(66, 24, 17, 0.5)';
  sCtx.lineWidth = 2;
  sHCtx.strokeStyle = '#686868';
  sHCtx.lineWidth = 3;
  for (let row = 0; row < 8; row++) {
    const ry = row * 64;
    [sCtx, sHCtx].forEach((ctx) => {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(512, ry);
      ctx.stroke();
    });
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = 0; col < 4; col++) {
      const cx = (col * 128 + offset) % 512;
      [sCtx, sHCtx].forEach((ctx) => {
        ctx.beginPath();
        ctx.moveTo(cx, ry);
        ctx.lineTo(cx, ry + 64);
        ctx.stroke();
      });
    }
  }

  const sandstone = finalizeTexture(sCanvas, 6, 6, true);
  const sandstoneNormal = heightCanvasToNormalTexture(sHeight, 2.1, 6, 6);

  // 4. Manicured Charbagh Mughal Lawn (organic turf noise + subtle mower/garden variation)
  const [gCanvas, gCtx] = makeCanvas(512);
  gCtx.fillStyle = '#3b6533';
  gCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    gCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(78, 122, 58, 0.38)'
        : i % 3 === 1
          ? 'rgba(34, 68, 30, 0.36)'
          : 'rgba(104, 142, 72, 0.22)';
    gCtx.fillRect(x, y, 3, 6);
  }
  const grass = finalizeTexture(gCanvas, 18, 18, true);

  // 5. Reflecting Pool Water (deep turquoise-teal + animated wave normal map)
  const [wCanvas, wCtx] = makeCanvas(256);
  const [wHeight, wHCtx] = makeCanvas(256);
  wCtx.fillStyle = '#1f5e66';
  wCtx.fillRect(0, 0, 256, 256);
  wHCtx.fillStyle = '#808080';
  wHCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const wave =
        Math.sin(x * 0.098 + y * 0.049) * 0.5 +
        Math.cos(y * 0.147 - x * 0.049) * 0.5;
      const v = Math.round(128 + wave * 42);
      wHCtx.fillStyle = `rgb(${v},${v},${v})`;
      wHCtx.fillRect(x, y, 2, 2);
      if (wave > 0.35) {
        wCtx.fillStyle = 'rgba(130, 206, 212, 0.09)';
        wCtx.fillRect(x, y, 2, 2);
      }
    }
  }

  const waterColor = finalizeTexture(wCanvas, 2, 10, true);
  const waterNormal = heightCanvasToNormalTexture(wHeight, 1.5, 3, 12);

  // 6. Pierced Marble Jali Lattice (with alpha cutout!)
  const [jCanvas, jCtx] = makeCanvas(256);
  const [jAlpha, jACtx] = makeCanvas(256);
  jCtx.fillStyle = '#f1e9dc';
  jCtx.fillRect(0, 0, 256, 256);
  jACtx.fillStyle = '#ffffff';
  jACtx.fillRect(0, 0, 256, 256);

  // Border frame stays solid
  jCtx.strokeStyle = '#d8ccb9';
  jCtx.lineWidth = 6;
  jCtx.strokeRect(4, 4, 248, 248);

  // Pierced Mughal diamond / octagonal lattice apertures
  for (let gx = 32; gx < 256; gx += 48) {
    for (let gy = 32; gy < 256; gy += 48) {
      jCtx.fillStyle = '#473e35';
      jACtx.fillStyle = '#141414';
      [jCtx, jACtx].forEach((ctx) => {
        ctx.beginPath();
        ctx.moveTo(gx, gy - 14);
        ctx.lineTo(gx + 14, gy);
        ctx.lineTo(gx, gy + 14);
        ctx.lineTo(gx - 14, gy);
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  const jali = finalizeTexture(jCanvas, 2, 1, true);
  const jaliAlpha = finalizeTexture(jAlpha, 2, 1, false);

  cachedTextures = {
    marble,
    marbleNormal,
    marbleRoughness,
    marbleInlay,
    marbleFrieze,
    marblePanel,
    marblePanelNormal,
    sandstone,
    sandstoneNormal,
    grass,
    waterNormal,
    waterColor,
    jali,
    jaliAlpha,
  };
  return cachedTextures;
}
