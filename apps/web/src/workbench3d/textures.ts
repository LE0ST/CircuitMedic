import * as THREE from 'three';
import type { ResolvedTheme } from '../theme/theme';

export interface DmmLcdParams {
  powered: boolean;
  nodeLabel: string;
  frequencyHz: number;
  valueV: number | null;
  statusLine: string;
  isMeasuring: boolean;
  budgetRemaining: number;
  budgetInitial: number;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural texture.');
  }
  return [canvas, ctx];
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 192;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.14, w / 2, h / 2, w * 0.5);
  grad.addColorStop(0, 'rgba(15, 30, 26, 0.34)');
  grad.addColorStop(0.58, 'rgba(15, 30, 26, 0.16)');
  grad.addColorStop(1, 'rgba(15, 30, 26, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeNoise1D(size: number, seed: number): (x: number) => number {
  const rng = makeSeededRng(seed);
  const vals = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    vals[i] = rng();
  }
  return (x: number) => {
    const xi = ((Math.floor(x) % size) + size) % size;
    const x1 = (xi + 1) % size;
    const f = x - Math.floor(x);
    const u = f * f * (3 - 2 * f);
    return vals[xi] * (1 - u) + vals[x1] * u;
  };
}

export interface BenchSurfaceTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Natural pale matte birch/maple benchtop (5 irregular stave widths, feathered seams, calm grain).
 */
export function createWoodBenchTextures(): BenchSurfaceTextures {
  const w = 512;
  const h = 512;
  const [albedoCanvas, ctx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);

  const rng = makeSeededRng(20261222);
  const img = ctx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  // 5 irregular stave widths summing to 512px
  const widths = [89, 123, 81, 116, 103];
  const starts: number[] = [];
  let acc = 0;
  for (const sw of widths) {
    starts.push(acc);
    acc += sw;
  }
  const staves = widths.map(() => ({
    hueShift: (rng() - 0.5) * 8.0,
    phaseY: rng() * 18.0,
    phaseX: rng() * 24.0,
    ringScale: 0.14 + rng() * 0.08,
    grainAmp: 0.72 + rng() * 0.38,
  }));

  const noiseA = makeNoise1D(128, 101);
  const noiseB = makeNoise1D(256, 202);
  const colNoise = makeNoise1D(128, 303);

  for (let y = 0; y < h; y += 1) {
    let sIdx = staves.length - 1;
    for (let i = 0; i < staves.length; i += 1) {
      if (y < starts[i] + widths[i]) {
        sIdx = i;
        break;
      }
    }
    const localY = y - starts[sIdx];
    const staveH = widths[sIdx];
    const st = staves[sIdx];
    const distSeam = Math.min(localY, staveH - 1 - localY);
    const seamFactor = distSeam < 3 ? Math.pow((3 - distSeam) / 3, 2) : 0;

    for (let x = 0; x < w; x += 1) {
      const tx = (x / w) * Math.PI * 2;
      const warp =
        Math.sin(tx * 2 + st.phaseX) * 2.8 +
        Math.sin(tx * 5 + st.phaseX * 1.4) * 1.1 +
        (colNoise(x * 0.08 + st.phaseX) - 0.5) * 2.0;
      const wy = localY + st.phaseY + warp * 0.6;
      const ring = Math.abs(Math.sin(wy * st.ringScale + Math.sin(tx + st.phaseX) * 0.55));
      const fiber =
        (noiseA(wy * 1.4 + Math.sin(tx * 2) * 0.6) - 0.5) * 0.6 +
        (noiseB(wy * 3.1 + Math.cos(tx * 3) * 0.4) - 0.5) * 0.4;
      const grain = (ring * 0.52 - 0.26) * 11.0 * st.grainAmp + fiber * 9.5;
      const k = 1 - seamFactor * 0.11;

      const idx = (y * w + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, Math.round((210 + st.hueShift + grain * 0.94) * k)));
      img.data[idx + 1] = Math.max(0, Math.min(255, Math.round((191 + st.hueShift * 0.9 + grain * 0.86) * k)));
      img.data[idx + 2] = Math.max(0, Math.min(255, Math.round((161 + st.hueShift * 0.72 + grain * 0.72) * k)));
      img.data[idx + 3] = 255;

      const roughVal = Math.max(0.79, Math.min(0.93, 0.83 - ring * 0.02 + Math.abs(fiber) * 0.05 + seamFactor * 0.08));
      const rByte = Math.round(roughVal * 255);
      rImg.data[idx] = rByte;
      rImg.data[idx + 1] = rByte;
      rImg.data[idx + 2] = rByte;
      rImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.45, 1.25);
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1.45, 1.25);
  roughnessMap.anisotropy = 2;

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Matte phenolic / anti-static graphite benchtop for Dark mode.
 */
export function createGraphiteBenchTextures(): BenchSurfaceTextures {
  const w = 512;
  const h = 512;
  const [albedoCanvas, ctx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);
  const rng = makeSeededRng(88442211);
  const img = ctx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  for (let y = 0; y < h; y += 1) {
    const waveY = Math.sin(y * 0.42) * 0.6;
    for (let x = 0; x < w; x += 1) {
      const wave = (Math.sin(x * 0.36) * 0.35 + waveY) * 0.5;
      const micro = (rng() - 0.5) * 6.5;
      const speck = rng() > 0.986 ? 7.5 : 0;
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.max(10, Math.min(52, Math.round(24 + micro * 0.65 + speck + wave)));
      img.data[idx + 1] = Math.max(14, Math.min(58, Math.round(31 + micro * 0.72 + speck + wave)));
      img.data[idx + 2] = Math.max(14, Math.min(57, Math.round(30 + micro * 0.72 + speck + wave)));
      img.data[idx + 3] = 255;

      const roughVal = Math.max(0.84, Math.min(0.95, 0.89 + (rng() - 0.5) * 0.05));
      const rByte = Math.round(roughVal * 255);
      rImg.data[idx] = rByte;
      rImg.data[idx + 1] = rByte;
      rImg.data[idx + 2] = rByte;
      rImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.0, 1.5);
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.0, 1.5);
  roughnessMap.anisotropy = 2;

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Two-stage grounded contact shadow right beneath the ESD cutting mat (zero floating edge).
 */
export function createMatContactShadowTexture(theme: ResolvedTheme = 'light'): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const isDark = theme === 'dark';
  const padX = 28;
  const padY = 24;
  const rw = w - padX * 2;
  const rh = h - padY * 2;

  // Soft outer penumbra
  ctx.save();
  ctx.filter = 'blur(12px)';
  ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.56)' : 'rgba(26, 22, 16, 0.28)';
  ctx.fillRect(padX - 4, padY - 2, rw + 8, rh + 6);
  ctx.restore();

  // Tight darker contact occlusion hugging the exact mat perimeter
  ctx.save();
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(20, 18, 12, 0.48)';
  ctx.fillRect(padX + 2, padY + 2, rw - 4, rh - 3);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCuttingMatTexture(theme: ResolvedTheme = 'light'): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);
  const isDark = theme === 'dark';

  ctx.fillStyle = isDark ? '#1b2624' : '#cad6d2';
  ctx.fillRect(0, 0, w, h);

  // Subtle matte grain
  ctx.fillStyle = isDark ? 'rgba(130, 210, 198, 0.025)' : 'rgba(20, 58, 52, 0.025)';
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 97) % w;
    const y = (i * 53) % h;
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid
  ctx.strokeStyle = isDark ? 'rgba(84, 178, 164, 0.11)' : 'rgba(24, 62, 56, 0.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 32) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += 32) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // Major grid
  ctx.strokeStyle = isDark ? 'rgba(92, 192, 176, 0.22)' : 'rgba(24, 62, 56, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 128) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y <= h; y += 128) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Border frame + bottom ruler ticks
  ctx.strokeStyle = isDark ? 'rgba(116, 206, 192, 0.36)' : 'rgba(20, 54, 48, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.fillStyle = isDark ? 'rgba(182, 226, 218, 0.72)' : 'rgba(20, 54, 48, 0.72)';
  ctx.font = 'bold 14px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 7; i += 1) {
    const rx = 64 + i * 128;
    ctx.fillRect(rx - 1, h - 46, 2, 16);
    ctx.fillText(`${i * 5} cm`, rx, h - 52);
  }
  ctx.textAlign = 'left';
  ctx.fillText('ESD WORKBENCH MAT · CIRCUITMEDIC SK-10', 34, 42);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createSilkscreenTexture(): THREE.CanvasTexture {
  // Maps directly onto PCB top: width 5.8 (x: -2.9..+2.9), depth 3.4 (z: -1.7..+1.7)
  const w = 1160;
  const h = 680;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const toPx = (x: number, z: number): [number, number] => [
    ((x + 2.9) / 5.8) * w,
    ((z + 1.7) / 3.4) * h,
  ];

  // Crisp outer silkscreen border
  ctx.strokeStyle = 'rgba(244, 241, 230, 0.6)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 7]);
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.setLineDash([]);

  ctx.fillStyle = '#f4f1e6';
  ctx.font = 'bold 26px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CM-SK10  ·  UNITY SALLEN-KEY', 52, 64);

  ctx.textAlign = 'center';
  const drawLabel = (text: string, x: number, z: number, size = 24, color = '#f4f1e6') => {
    const [px, py] = toPx(x, z);
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ui-monospace, Consolas, monospace`;
    ctx.fillText(text, px, py);
  };

  drawLabel('Vin', -2.42, -0.34, 26);
  drawLabel('1 Vrms', -2.42, 0.42, 20, '#cce3dd');
  drawLabel('R1 · 10k', -1.6, -0.38, 25);
  drawLabel('TP-A', -0.75, 0.52, 24, '#f8e3a2');
  drawLabel('R2 · 10k', 0.05, -0.38, 25);
  drawLabel('C1 · 10nF', 0.75, -1.48, 23);
  drawLabel('B', 0.85, -0.26, 24, '#d3e7e1');
  drawLabel('C2 · 10nF', 0.16, 0.86, 21);
  drawLabel('GND', 0.46, 1.48, 22, '#f8e3a2');
  drawLabel('FOLLOWER', 1.5, -0.38, 20);
  drawLabel('TP-OUT', 2.16, 0.62, 23, '#f8e3a2');
  drawLabel('Vout', 2.58, -0.18, 24);
  drawLabel('Vout → −', 1.62, 1.24, 19, '#cce3dd');

  // Earth ground symbol next to GND lug
  const [gx, gy] = toPx(0.18, 1.38);
  ctx.strokeStyle = '#f8e3a2';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gx, gy - 12);
  ctx.lineTo(gx, gy + 2);
  ctx.moveTo(gx - 14, gy + 2);
  ctx.lineTo(gx + 14, gy + 2);
  ctx.moveTo(gx - 9, gy + 8);
  ctx.lineTo(gx + 9, gy + 8);
  ctx.moveTo(gx - 4, gy + 14);
  ctx.lineTo(gx + 4, gy + 14);
  ctx.stroke();

  // Component nominal disclaimer note at bottom-left
  ctx.textAlign = 'left';
  ctx.font = 'bold 16px ui-monospace, Consolas, monospace';
  ctx.fillStyle = 'rgba(204, 227, 221, 0.8)';
  ctx.fillText('PRINTED: NOMINAL VALUES', 52, h - 38);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createCapacitorDiscTexture(code: '103' | '203'): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#cc7a3b';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(96, 86, 12, 128, 128, 128);
  grad.addColorStop(0, '#f2bd80');
  grad.addColorStop(0.68, '#c77032');
  grad.addColorStop(1, '#8c4316');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(128, 130);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = code === '203' ? '#6d1208' : '#2d1607';
  ctx.font = 'bold 78px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 0, 0);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createOpAmpTopTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#242928';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Semicircular orientation notch on pin-1 (left) edge
  ctx.fillStyle = '#121514';
  ctx.beginPath();
  ctx.arc(8, 128, 22, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,224,220,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Pin-1 recessed dot
  ctx.fillStyle = '#b4c2be';
  ctx.beginPath();
  ctx.arc(46, 50, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e5e2d8';
  ctx.font = 'bold 36px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OPAMP', 132, 114);
  ctx.font = 'bold 32px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#9bc2b8';
  ctx.fillText('×1', 132, 162);

  ctx.font = 'bold 26px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#d3e7e1';
  ctx.textAlign = 'left';
  ctx.fillText('+', 26, 94);
  ctx.fillText('−', 26, 198);
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
  ctx.fillText('OUT', 234, 134);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createDmmFaceplateTexture(): THREE.CanvasTexture {
  // Maps directly onto DMM top housing: width 2.42 (x: -1.21..+1.21), depth 3.12 (z: -1.56..+1.56)
  const w = 726;
  const h = 936;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const toPx = (x: number, z: number): [number, number] => [
    ((x + 1.21) / 2.42) * w,
    ((z + 1.56) / 3.12) * h,
  ];

  // Header brand + clear Source+Meter descriptor
  const [, hy] = toPx(0, -1.36);
  ctx.fillStyle = '#2b302d';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
  ctx.fillText('CM-DMM 2026', w / 2, hy + 4);
  ctx.fillStyle = '#155448';
  ctx.font = 'bold 17px ui-monospace, Consolas, monospace';
  ctx.fillText('AC SOURCE 1 Vrms · RMS METER', w / 2, hy + 28);

  // Key labels under frequency buttons (buttons sit at z = -0.22)
  const freqLabels = ['500 Hz', 'f0 1.59k', '5 kHz'];
  const keyXs = [-0.66, 0, 0.66];
  freqLabels.forEach((label, idx) => {
    const [kx, ky] = toPx(keyXs[idx], -0.02);
    ctx.fillStyle = '#2e3330';
    ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
    ctx.fillText(label, kx, ky + 6);
  });

  // Dial scale legend around rotary knob centered at (-0.28, 0.56)
  const [dx, dy] = toPx(-0.28, 0.56);
  ctx.strokeStyle = 'rgba(40, 48, 45, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dx, dy, 134, Math.PI * 0.92, Math.PI * 2.08);
  ctx.stroke();

  const dialMarks: Array<{ angle: number; text: string; color?: string }> = [
    { angle: -Math.PI * 0.85, text: 'OFF', color: '#8c2918' },
    { angle: -Math.PI * 0.64, text: '500' },
    { angle: -Math.PI * 0.5, text: '1.59k', color: '#155448' },
    { angle: -Math.PI * 0.32, text: '5k' },
  ];
  dialMarks.forEach((mark) => {
    const rTickIn = 122;
    const rTickOut = 138;
    ctx.strokeStyle = mark.color ?? '#2e3330';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(dx + Math.cos(mark.angle) * rTickIn, dy + Math.sin(mark.angle) * rTickIn);
    ctx.lineTo(dx + Math.cos(mark.angle) * rTickOut, dy + Math.sin(mark.angle) * rTickOut);
    ctx.stroke();

    const rTxt = 166;
    ctx.fillStyle = mark.color ?? '#2e3330';
    ctx.font = 'bold 18px ui-monospace, Consolas, monospace';
    ctx.fillText(mark.text, dx + Math.cos(mark.angle) * rTxt, dy + Math.sin(mark.angle) * rTxt + 6);
  });

  // Label under MEAS button at (0.72, 0.56)
  const [mx, my] = toPx(0.72, 0.86);
  ctx.fillStyle = '#8c2918';
  ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
  ctx.fillText('MEAS', mx, my);
  ctx.fillStyle = '#4e4b42';
  ctx.font = 'bold 14px ui-monospace, Consolas, monospace';
  ctx.fillText('(SPENDS CR)', mx, my + 20);

  // Banana jack labels
  const [comX, comY] = toPx(-0.56, 1.43);
  ctx.fillStyle = '#1e2423';
  ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
  ctx.fillText('COM ⏚', comX, comY);

  const [vX, vY] = toPx(0.56, 1.43);
  ctx.fillStyle = '#a02b18';
  ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
  ctx.fillText('VΩ RMS', vX, vY);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function paintDmmLcd(canvas: HTMLCanvasElement, params: DmmLcdParams): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (!params.powered) {
    ctx.fillStyle = '#8b9689';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(20, 30, 22, 0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = 'rgba(20, 30, 22, 0.78)';
    ctx.font = 'bold 36px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STANDBY · OFF', w / 2, h / 2 + 12);
    return;
  }

  const isNeg = params.valueV !== null && params.valueV < 0;
  ctx.fillStyle = isNeg ? '#e6c1b8' : '#c6d2be';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isNeg ? 'rgba(130, 35, 25, 0.34)' : 'rgba(26, 44, 30, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  const ink = isNeg ? '#59160d' : '#18241a';
  ctx.fillStyle = ink;

  // Top bar
  ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(params.nodeLabel, 22, 42);
  ctx.textAlign = 'right';
  const freqStr =
    params.frequencyHz >= 1000
      ? `${(params.frequencyHz / 1000).toFixed(2)} kHz`
      : `${params.frequencyHz.toFixed(0)} Hz`;
  ctx.fillText(freqStr, w - 22, 42);

  // Main RMS reading
  ctx.font = 'bold 74px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  if (params.isMeasuring) {
    ctx.fillText('MEAS…', 22, 134);
  } else if (params.valueV === null) {
    ctx.fillText('--- V', 22, 134);
  } else {
    const sign = params.valueV < 0 ? '-' : '';
    ctx.fillText(`${sign}${Math.abs(params.valueV).toFixed(4)} V`, 22, 134);
  }

  // Bottom bar
  ctx.font = 'bold 21px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(params.statusLine.toUpperCase().slice(0, 22), 22, h - 22);
  ctx.textAlign = 'right';
  ctx.fillText(`${params.budgetRemaining}/${params.budgetInitial} CR`, w - 22, h - 22);
}

export function createDmmLcdTexture(initial: DmmLcdParams): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const [canvas] = makeCanvas(512, 200);
  paintDmmLcd(canvas, initial);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { canvas, texture };
}
