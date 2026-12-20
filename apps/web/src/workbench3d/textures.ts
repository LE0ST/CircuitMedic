import * as THREE from 'three';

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

export function createCuttingMatTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = '#cad6d2';
  ctx.fillRect(0, 0, w, h);

  // Subtle matte noise variation
  ctx.fillStyle = 'rgba(20, 58, 52, 0.025)';
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 97) % w;
    const y = (i * 53) % h;
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid (every 32px)
  ctx.strokeStyle = 'rgba(24, 62, 56, 0.14)';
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

  // Major grid (every 128px)
  ctx.strokeStyle = 'rgba(24, 62, 56, 0.28)';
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
  ctx.strokeStyle = 'rgba(20, 54, 48, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.fillStyle = 'rgba(20, 54, 48, 0.72)';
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
  ctx.strokeStyle = 'rgba(244, 241, 230, 0.58)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 7]);
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.setLineDash([]);

  ctx.fillStyle = '#f4f1e6';
  ctx.font = 'bold 26px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CM-SK10  ·  UNITY SALLEN-KEY', 52, 66);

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
  drawLabel('TP-A', -0.75, 0.5, 24, '#f8e3a2');
  drawLabel('R2 · 10k', 0.05, -0.38, 25);
  drawLabel('C1 · 10nF', 0.75, -1.36, 25);
  drawLabel('B', 0.85, -0.26, 24, '#d3e7e1');
  drawLabel('C2', 0.42, 0.78, 24);
  drawLabel('10nF', 0.42, 1.0, 19, '#cce3dd');
  drawLabel('GND', 0.85, 1.56, 22, '#cce3dd');
  drawLabel('FOLLOWER', 1.5, -0.36, 20);
  drawLabel('TP-OUT', 2.16, 0.62, 23, '#f8e3a2');
  drawLabel('Vout', 2.58, -0.18, 24);
  drawLabel('Vout → −', 1.62, 1.24, 19, '#cce3dd');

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
  grad.addColorStop(0.7, '#c77032');
  grad.addColorStop(1, '#8c4316');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2d1607';
  ctx.font = 'bold 78px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 128, 132);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createOpAmpTopTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#262b2a';
  ctx.fillRect(0, 0, size, size);

  // Subtle moulded border
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Pin-1 dimple on left-top edge
  ctx.fillStyle = '#9aa8a4';
  ctx.beginPath();
  ctx.arc(38, 50, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e5e2d8';
  ctx.font = 'bold 38px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OPAMP', 128, 118);
  ctx.font = 'bold 34px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#9bc2b8';
  ctx.fillText('×1', 128, 168);

  ctx.font = 'bold 28px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#c9e0da';
  ctx.textAlign = 'left';
  ctx.fillText('+', 22, 92);
  ctx.fillText('−', 22, 194);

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
    ctx.fillStyle = '#6f796e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(30, 42, 32, 0.35)';
    ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STANDBY · OFF', w / 2, h / 2 + 6);
    return;
  }

  const isNeg = params.valueV !== null && params.valueV < 0;
  ctx.fillStyle = isNeg ? '#e3c4bc' : '#c6d1be';
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed inner LCD frame
  ctx.strokeStyle = isNeg ? 'rgba(130, 35, 25, 0.28)' : 'rgba(30, 46, 32, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  const ink = isNeg ? '#59160d' : '#1b261d';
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
    ctx.fillText('---.-- V', 22, 134);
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
