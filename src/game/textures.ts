import * as THREE from 'three';

export const EARNOS_COIN_ASSET_URL =
  '/assets/aistudio/A5dkFJ4s__1__2cd98e72.jpg';

export interface EarnOSTextureSet {
  coinFaceMap: THREE.CanvasTexture;
  coinFaceBumpMap: THREE.CanvasTexture;
  emblemAlphaMap: THREE.CanvasTexture;
  coinEdgeBumpMap: THREE.CanvasTexture;
  grassTopMap: THREE.CanvasTexture;
  earthBrickMap: THREE.CanvasTexture;
  earthBrickBumpMap: THREE.CanvasTexture;
  stoneBlockMap: THREE.CanvasTexture;
  snowTopMap: THREE.CanvasTexture;
  woodPlankMap: THREE.CanvasTexture;
  mysteryBoxMap: THREE.CanvasTexture;
  usedBoxMap: THREE.CanvasTexture;
  castleWallMap: THREE.CanvasTexture;
  iceMap: THREE.CanvasTexture;
  lavaMap: THREE.CanvasTexture;
  volcanoRockMap: THREE.CanvasTexture;
  goldTileMap: THREE.CanvasTexture;
  waterfallMap: THREE.CanvasTexture;
  cloudStoneMap: THREE.CanvasTexture;
  royalCarpetMap: THREE.CanvasTexture;
  aoStripMap: THREE.CanvasTexture;
  knitBumpMap: THREE.CanvasTexture;
  skinBumpMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function drawEarnOSEmblem(
  ctx: CanvasRenderingContext2D,
  size: number,
  options: { background?: string; color?: string; scale?: number } = {},
): void {
  const { background, color = '#ffffff', scale = 0.68 } = options;
  ctx.save();
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.clearRect(0, 0, size, size);
  }

  ctx.translate(size / 2, size / 2);
  const unit = (size * scale) / 100;
  ctx.fillStyle = color;

  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);

    const shaftW = 10.5 * unit;
    ctx.fillRect(-shaftW / 2, -50 * unit, shaftW, 38 * unit);

    ctx.save();
    ctx.translate(0, -14 * unit);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-shaftW / 2, -41 * unit, shaftW, 38 * unit);
    ctx.restore();

    ctx.save();
    ctx.translate(0, -14 * unit);
    ctx.rotate(-Math.PI / 4);
    ctx.fillRect(-shaftW / 2, -41 * unit, shaftW, 38 * unit);
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-12.5 * unit, -17 * unit);
    ctx.lineTo(12.5 * unit, -17 * unit);
    ctx.lineTo(6.2 * unit, -9.2 * unit);
    ctx.lineTo(-6.2 * unit, -9.2 * unit);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  if (background) {
    ctx.fillStyle = background;
    const hole = 17.5 * unit;
    ctx.fillRect(-hole / 2, -hole / 2, hole, hole);
  } else {
    ctx.globalCompositeOperation = 'destination-out';
    const hole = 17.5 * unit;
    ctx.fillRect(-hole / 2, -hole / 2, hole, hole);
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.restore();
}

function makeCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  opts: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    maxAniso?: number;
  } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = opts.maxAniso ?? 4;
  if (opts.repeatX || opts.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

function hydrateFromUploadedCoinImage(
  coinFaceMap: THREE.CanvasTexture,
  coinFaceBumpMap: THREE.CanvasTexture,
  emblemAlphaMap: THREE.CanvasTexture,
): void {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const size = 512;
    const inset = size * 0.07;

    const faceCanvas = coinFaceMap.image as HTMLCanvasElement;
    const fCtx = faceCanvas.getContext('2d')!;
    fCtx.fillStyle = '#050608';
    fCtx.fillRect(0, 0, size, size);

    const rad = fCtx.createRadialGradient(
      size * 0.42,
      size * 0.36,
      size * 0.04,
      size * 0.5,
      size * 0.5,
      size * 0.5,
    );
    rad.addColorStop(0, '#1e2430');
    rad.addColorStop(0.55, '#07080b');
    rad.addColorStop(1, '#020304');
    fCtx.fillStyle = rad;
    fCtx.fillRect(0, 0, size, size);

    fCtx.save();
    fCtx.globalCompositeOperation = 'lighten';
    fCtx.drawImage(img, inset, inset, size - inset * 2, size - inset * 2);
    fCtx.restore();

    fCtx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    fCtx.lineWidth = 5;
    fCtx.beginPath();
    fCtx.arc(size / 2, size / 2, size * 0.455, 0, Math.PI * 2);
    fCtx.stroke();
    coinFaceMap.needsUpdate = true;

    const bumpCanvas = coinFaceBumpMap.image as HTMLCanvasElement;
    const bCtx = bumpCanvas.getContext('2d')!;
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, 0, size, size);
    bCtx.save();
    bCtx.globalCompositeOperation = 'lighten';
    bCtx.drawImage(img, inset, inset, size - inset * 2, size - inset * 2);
    bCtx.restore();
    coinFaceBumpMap.needsUpdate = true;

    const emCanvas = emblemAlphaMap.image as HTMLCanvasElement;
    const eCtx = emCanvas.getContext('2d')!;
    const tmp = document.createElement('canvas');
    tmp.width = size;
    tmp.height = size;
    const tCtx = tmp.getContext('2d')!;
    tCtx.fillStyle = '#000000';
    tCtx.fillRect(0, 0, size, size);
    tCtx.drawImage(img, 0, 0, size, size);

    const srcData = tCtx.getImageData(0, 0, size, size);
    const outData = eCtx.createImageData(size, size);
    const s = srcData.data;
    const o = outData.data;
    for (let i = 0; i < s.length; i += 4) {
      const lum = (s[i] + s[i + 1] + s[i + 2]) / 3;
      const alpha = lum < 28 ? 0 : Math.min(255, Math.round((lum - 28) * 1.35));
      o[i] = 255;
      o[i + 1] = 255;
      o[i + 2] = 255;
      o[i + 3] = alpha;
    }
    eCtx.clearRect(0, 0, size, size);
    eCtx.putImageData(outData, 0, 0);
    emblemAlphaMap.needsUpdate = true;
  };
  img.src = EARNOS_COIN_ASSET_URL;
}

export function createEarnOSTextures(
  renderer: THREE.WebGLRenderer,
): EarnOSTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const coinFaceMap = makeCanvasTex(
    512,
    (ctx, s) => {
      drawEarnOSEmblem(ctx, s, {
        background: '#050608',
        color: '#ffffff',
        scale: 0.64,
      });
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.455, 0, Math.PI * 2);
      ctx.stroke();
    },
    { srgb: true, maxAniso },
  );

  const coinFaceBumpMap = makeCanvasTex(
    512,
    (ctx, s) => {
      drawEarnOSEmblem(ctx, s, {
        background: '#202020',
        color: '#ffffff',
        scale: 0.64,
      });
    },
    { srgb: false, maxAniso },
  );

  const emblemAlphaMap = makeCanvasTex(
    512,
    (ctx, s) => {
      drawEarnOSEmblem(ctx, s, { color: '#ffffff', scale: 0.72 });
    },
    { srgb: true, maxAniso },
  );

  hydrateFromUploadedCoinImage(coinFaceMap, coinFaceBumpMap, emblemAlphaMap);

  const coinEdgeBumpMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, s, s);
      const stripes = 64;
      const w = s / stripes;
      for (let i = 0; i < stripes; i++) {
        const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0);
        g.addColorStop(0, '#303030');
        g.addColorStop(0.5, '#f0f0f0');
        g.addColorStop(1, '#303030');
        ctx.fillStyle = g;
        ctx.fillRect(i * w, 0, w, s);
      }
    },
    { srgb: false, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Lush Mario-inspired emerald grass texture
  const grassTopMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#46b839';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 600; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        ctx.fillStyle =
          Math.random() > 0.45 ? 'rgba(130, 224, 92, 0.4)' : 'rgba(34, 128, 30, 0.35)';
        ctx.fillRect(x, y, 4 + Math.random() * 6, 4 + Math.random() * 6);
      }
      // Subtle checkered Mario-style meadow squares
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      const step = s / 4;
      for (let gx = 0; gx < 4; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          if ((gx + gy) % 2 === 0) {
            ctx.fillRect(gx * step, gy * step, step, step);
          }
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Warm stylized Mario earth/clay masonry side texture
  const earthBrickMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#b96d38';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset;
          const y = r * rh;
          const tone = 0.92 + ((r * 7 + c * 13) % 5) * 0.04;
          const rr = Math.min(255, Math.round(196 * tone));
          const gg = Math.min(255, Math.round(115 * tone));
          const bb = Math.min(255, Math.round(62 * tone));
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);

          // Top highlight bevel
          ctx.fillStyle = 'rgba(255,235,205,0.28)';
          ctx.fillRect(x + 3, y + 3, cw - 6, 5);
          // Bottom shadow bevel
          ctx.fillStyle = 'rgba(84,38,14,0.32)';
          ctx.fillRect(x + 3, y + rh - 8, cw - 6, 5);
        }
      }
      // Dark mortar lines
      ctx.fillStyle = '#6f3616';
      for (let r = 0; r <= rows; r++) {
        ctx.fillRect(0, r * rh - 2, s, 4);
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  const earthBrickBumpMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 6;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          ctx.strokeRect(c * cw + offset, r * rh, cw, rh);
        }
      }
    },
    { srgb: false, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Clean stylized stone/cobble blocks for alpine & castle platforms
  const stoneBlockMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9aa8b8';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset;
          const y = r * rh;
          const shade = 148 + ((r * 3 + c * 11) % 5) * 9;
          ctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 14})`;
          ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(x + 3, y + 3, cw - 6, 4);
          ctx.fillStyle = 'rgba(30,41,59,0.25)';
          ctx.fillRect(x + 3, y + rh - 7, cw - 6, 4);
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Sparkling fresh snow cap
  const snowTopMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#f4f9ff';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        ctx.fillStyle =
          Math.random() > 0.5 ? 'rgba(219, 238, 255, 0.7)' : 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(x, y, 2 + Math.random() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Warm wooden plank bridge texture
  const woodPlankMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9c5e2c';
      ctx.fillRect(0, 0, s, s);
      const planks = 6;
      const pw = s / planks;
      for (let i = 0; i < planks; i++) {
        const shade = i % 2 === 0 ? '#a86734' : '#935626';
        ctx.fillStyle = shade;
        ctx.fillRect(i * pw + 2, 0, pw - 4, s);
        ctx.fillStyle = '#4e290f';
        ctx.fillRect(i * pw, 0, 3, s);
        // Subtle nail heads
        ctx.fillStyle = '#2b1a0e';
        ctx.beginPath();
        ctx.arc(i * pw + pw / 2, 16, 4, 0, Math.PI * 2);
        ctx.arc(i * pw + pw / 2, s - 16, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { srgb: true, repeatX: 1, repeatY: 1, maxAniso },
  );

  // Iconic Mario-inspired golden Mystery Block (?)
  const mysteryBoxMap = makeCanvasTex(
    256,
    (ctx, s) => {
      // Rich golden base
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#ffd43b');
      g.addColorStop(0.5, '#f59f00');
      g.addColorStop(1, '#d97706');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);

      // Raised inner border frame
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, s - 14, s - 14);
      ctx.strokeStyle = '#fff3bf';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, s - 36, s - 36);

      // Corner rivets
      const corners = [
        [34, 34],
        [s - 34, 34],
        [34, s - 34],
        [s - 34, s - 34],
      ];
      corners.forEach(([cx, cy]) => {
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe8a3';
        ctx.beginPath();
        ctx.arc(cx - 2, cy - 2, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Bold "?" drop shadow + crisp white glyph
      ctx.font = '800 158px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#78350f';
      ctx.fillText('?', s / 2 + 6, s / 2 + 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('?', s / 2, s / 2 + 6);
    },
    { srgb: true, maxAniso },
  );

  // Used/spent mystery box bronze metal texture
  const usedBoxMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6c584c';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#3d312a';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, s - 16, s - 16);
      ctx.strokeStyle = '#8b7365';
      ctx.lineWidth = 5;
      ctx.strokeRect(20, 20, s - 40, s - 40);
      const corners = [
        [36, 36],
        [s - 36, 36],
        [36, s - 36],
        [s - 36, s - 36],
      ];
      corners.forEach(([cx, cy]) => {
        ctx.fillStyle = '#3d312a';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
      });
    },
    { srgb: true, maxAniso },
  );

  // Castle stone ashlar wall
  const castleWallMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#d4d8de';
      ctx.fillRect(0, 0, s, s);
      const rows = 6;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const v = 200 + ((r * 11 + c * 7) % 5) * 6;
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
          ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      ctx.strokeStyle = '#8b95a5';
      ctx.lineWidth = 3;
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * rh);
        ctx.lineTo(s, r * rh);
        ctx.stroke();
      }
    },
    { srgb: true, repeatX: 2, repeatY: 2, maxAniso },
  );

  // Translucent sparkling glacier ice texture
  const iceMap = makeCanvasTex(
    256,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#c8f1ff');
      g.addColorStop(0.5, '#7dd3fc');
      g.addColorStop(1, '#bae6fd');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);

      // Crisp crystalline diagonal specular streaks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(66, 0);
      ctx.lineTo(0, 128);
      ctx.lineTo(0, 82);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(148, 0);
      ctx.lineTo(174, 0);
      ctx.lineTo(42, s);
      ctx.lineTo(16, s);
      ctx.closePath();
      ctx.fill();

      // Subtle internal fracture lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(24, 48);
      ctx.lineTo(92, 96);
      ctx.lineTo(156, 78);
      ctx.moveTo(192, 168);
      ctx.lineTo(128, 198);
      ctx.lineTo(86, 236);
      ctx.stroke();

      // Border bevel frost
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, s - 8, s - 8);
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Molten glowing lava surface (animated via UV scroll!)
  const lavaMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c2290a';
      ctx.fillRect(0, 0, s, s);

      // Bright yellow-orange magma pools
      for (let i = 0; i < 42; i++) {
        const cx = ((i * 67) % s);
        const cy = ((i * 97) % s);
        const r = 18 + (i % 5) * 11;
        const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        grad.addColorStop(0, '#fff3a1');
        grad.addColorStop(0.35, '#ff9f1c');
        grad.addColorStop(0.75, '#e63900');
        grad.addColorStop(1, 'rgba(120, 18, 6, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cooled dark basalt magma crust ribbons (seamless wrap feel)
      ctx.strokeStyle = 'rgba(42, 12, 8, 0.62)';
      ctx.lineWidth = 10;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        const y0 = (i / 8) * s;
        ctx.moveTo(0, y0);
        ctx.bezierCurveTo(s * 0.3, y0 + 26, s * 0.7, y0 - 24, s, y0);
        ctx.stroke();
      }
    },
    { srgb: true, repeatX: 6, repeatY: 2, maxAniso },
  );

  // Dark chiseled volcanic basalt rock with glowing magma cracks
  const volcanoRockMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#2d2326';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off;
          const y = r * rh;
          const v = 50 + ((r * 9 + c * 13) % 4) * 10;
          ctx.fillStyle = `rgb(${v + 8},${v - 2},${v + 2})`;
          ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255, 190, 140, 0.12)';
          ctx.fillRect(x + 3, y + 3, cw - 6, 4);
          ctx.fillStyle = 'rgba(10, 4, 4, 0.45)';
          ctx.fillRect(x + 3, y + rh - 7, cw - 6, 4);
        }
      }
      // Subtle warm ember seams
      ctx.strokeStyle = 'rgba(255, 102, 24, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.5);
      ctx.lineTo(s * 0.35, s * 0.46);
      ctx.lineTo(s * 0.58, s * 0.54);
      ctx.lineTo(s, s * 0.5);
      ctx.stroke();
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Regal sculpted golden & ivory tilework for EarnOS Castle & Treasure Rooms
  const goldTileMap = makeCanvasTex(
    256,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#fde047');
      g.addColorStop(0.5, '#f59e0b');
      g.addColorStop(1, '#d97706');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);

      const step = s / 2;
      for (let gx = 0; gx < 2; gx++) {
        for (let gy = 0; gy < 2; gy++) {
          const x = gx * step;
          const y = gy * step;
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 8;
          ctx.strokeRect(x + 4, y + 4, step - 8, step - 8);
          ctx.strokeStyle = 'rgba(255, 252, 224, 0.65)';
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 12, y + 12, step - 24, step - 24);
          // Diamond inlay center
          ctx.fillStyle = 'rgba(255, 247, 194, 0.45)';
          ctx.beginPath();
          ctx.moveTo(x + step / 2, y + 26);
          ctx.lineTo(x + step - 26, y + step / 2);
          ctx.lineTo(x + step / 2, y + step - 26);
          ctx.lineTo(x + 26, y + step / 2);
          ctx.closePath();
          ctx.fill();
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Cascading animated Sky Kingdom waterfall texture
  const waterfallMap = makeCanvasTex(
    256,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, 0);
      g.addColorStop(0, '#38bdf8');
      g.addColorStop(0.5, '#7dd3fc');
      g.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);

      for (let i = 0; i < 28; i++) {
        const x = (i / 28) * s;
        const w = 4 + (i % 3) * 5;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.6)' : 'rgba(224,242,254,0.35)';
        ctx.fillRect(x, (i * 41) % s, w, 46 + (i % 4) * 24);
        ctx.fillRect(x, ((i * 41) % s) - s, w, 46 + (i % 4) * 24);
      }
    },
    { srgb: true, repeatX: 1, repeatY: 2, maxAniso },
  );

  // Bright warm ivory sky-island sandstone underside
  const cloudStoneMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#e7e2d5';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off;
          const y = r * rh;
          const t = 218 + ((r * 5 + c * 9) % 4) * 7;
          ctx.fillStyle = `rgb(${t + 4},${t},${t - 10})`;
          ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(x + 3, y + 3, cw - 6, 4);
          ctx.fillStyle = 'rgba(130,115,92,0.22)';
          ctx.fillRect(x + 3, y + rh - 7, cw - 6, 4);
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Royal crimson carpet runner with golden border trim
  const royalCarpetMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, s, s);
      // Gold runner borders
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, 14, s, 14);
      ctx.fillRect(0, s - 28, s, 14);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(0, 32, s, 5);
      ctx.fillRect(0, s - 37, s, 5);
      // Subtle woven diamonds
      ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
      for (let x = 0; x < s; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, s * 0.34);
        ctx.lineTo(x + 56, s * 0.5);
        ctx.lineTo(x + 32, s * 0.66);
        ctx.lineTo(x + 8, s * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1, maxAniso },
  );

  // Soft baked ambient-occlusion strip under overhanging platform lips
  const aoStripMap = makeCanvasTex(
    64,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, 'rgba(6, 10, 18, 0.52)');
      g.addColorStop(0.55, 'rgba(6, 10, 18, 0.18)');
      g.addColorStop(1, 'rgba(6, 10, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    { srgb: true },
  );

  const knitBumpMap = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      const cols = 16;
      const rows = 16;
      const cw = s / cols;
      const rh = s / rows;
      ctx.strokeStyle = '#c8c8c8';
      ctx.lineWidth = 2.2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw + cw / 2;
          const y = r * rh;
          ctx.beginPath();
          ctx.moveTo(x - cw * 0.34, y + rh * 0.15);
          ctx.lineTo(x, y + rh * 0.85);
          ctx.lineTo(x + cw * 0.34, y + rh * 0.15);
          ctx.stroke();
        }
      }
    },
    { srgb: false, repeatX: 4, repeatY: 4, maxAniso },
  );

  const skinBumpMap = makeCanvasTex(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 800; i++) {
        const v = 112 + Math.floor(Math.random() * 32);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { srgb: false, repeatX: 3, repeatY: 3 },
  );

  const contactShadowMap = makeCanvasTex(
    256,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(
        s / 2,
        s / 2,
        s * 0.04,
        s / 2,
        s / 2,
        s * 0.48,
      );
      grad.addColorStop(0, 'rgba(6, 12, 20, 0.72)');
      grad.addColorStop(0.55, 'rgba(6, 12, 20, 0.28)');
      grad.addColorStop(1, 'rgba(6, 12, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    { srgb: true },
  );

  return {
    coinFaceMap,
    coinFaceBumpMap,
    emblemAlphaMap,
    coinEdgeBumpMap,
    grassTopMap,
    earthBrickMap,
    earthBrickBumpMap,
    stoneBlockMap,
    snowTopMap,
    woodPlankMap,
    mysteryBoxMap,
    usedBoxMap,
    castleWallMap,
    iceMap,
    lavaMap,
    volcanoRockMap,
    goldTileMap,
    waterfallMap,
    cloudStoneMap,
    royalCarpetMap,
    aoStripMap,
    knitBumpMap,
    skinBumpMap,
    contactShadowMap,
    dispose: () => {
      coinFaceMap.dispose();
      coinFaceBumpMap.dispose();
      emblemAlphaMap.dispose();
      coinEdgeBumpMap.dispose();
      grassTopMap.dispose();
      earthBrickMap.dispose();
      earthBrickBumpMap.dispose();
      stoneBlockMap.dispose();
      snowTopMap.dispose();
      woodPlankMap.dispose();
      mysteryBoxMap.dispose();
      usedBoxMap.dispose();
      castleWallMap.dispose();
      iceMap.dispose();
      lavaMap.dispose();
      volcanoRockMap.dispose();
      goldTileMap.dispose();
      waterfallMap.dispose();
      cloudStoneMap.dispose();
      royalCarpetMap.dispose();
      aoStripMap.dispose();
      knitBumpMap.dispose();
      skinBumpMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

export function createSkyDomeTexture(
  skyTop: string,
  skyMid: string,
  skyHorizon: string,
  sunColor = '#6ee7b7',
  sunX = 0.72,
  sunY = 0.3,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(0.45, skyMid);
  grad.addColorStop(0.74, skyHorizon);
  grad.addColorStop(1, '#02070d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle baked midnight starfield (deterministic, zero runtime cost!)
  let seed = 13379;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 255;
    const r = rand() > 0.88 ? 1.45 : rand() > 0.55 ? 0.95 : 0.65;
    const alpha = 0.25 + rand() * 0.65;
    ctx.fillStyle =
      i % 7 === 0
        ? `rgba(110, 231, 183, ${alpha})`
        : `rgba(226, 232, 240, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft moon / volumetric atmospheric glow halo
  const sx = sunX * 512;
  const sy = sunY * 512;
  const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 155);
  halo.addColorStop(0, sunColor);
  halo.addColorStop(0.18, 'rgba(52, 211, 153, 0.28)');
  halo.addColorStop(0.48, 'rgba(16, 185, 129, 0.10)');
  halo.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp subtle moon disc inside halo
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.beginPath();
  ctx.arc(sx, sy, 11, 0, Math.PI * 2);
  ctx.fill();

  // Cinematic emerald aurora ribbons sweeping gently above horizon
  const aurora = ctx.createLinearGradient(0, 175, 0, 295);
  aurora.addColorStop(0, 'rgba(16, 185, 129, 0)');
  aurora.addColorStop(0.48, 'rgba(16, 185, 129, 0.16)');
  aurora.addColorStop(0.75, 'rgba(6, 182, 212, 0.08)');
  aurora.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = aurora;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(
      (i / 5) * 512,
      235 + Math.sin(i * 1.6) * 20,
      95 + (i % 2) * 35,
      22 + (i % 3) * 8,
      -0.08 + (i % 2) * 0.14,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Deep atmospheric mist bank along horizon
  ctx.fillStyle = 'rgba(10, 32, 34, 0.32)';
  for (let i = 0; i < 16; i++) {
    const cx = (i / 16) * 512;
    const cy = 296 + Math.sin(i * 1.4) * 12;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 + (i % 3) * 18, 16 + (i % 2) * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
