import * as THREE from 'three';
import { surfacePoint } from './cupBody.js';

const tau = Math.PI * 2;
const paintBottom = 0.135;
const paintTop = 1.274;
const reliefRings = [0.18, 0.39, 0.60, 0.78, 0.92, 1];
const reliefSegments = 20;
const blue = [0x073e8d, 0x1047a0, 0x0e3586, 0x174ca0, 0x0f4089, 0x1753a2];
const olive = [0x404528, 0x4c4e2c, 0x50532d, 0x373e24, 0x414725, 0x555432];

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function reliefBatch() {
  const positions = [];
  const colors = [];
  const triangles = [];

  function vertex(point, color) {
    const index = positions.length / 3;
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
    return index;
  }

  function dab({ theta, y, width, length, height, tilt, color, shadow, seed, pointed = 0.26 }) {
    const base = surfacePoint(theta, y);
    const radius = Math.hypot(base.x, base.z);
    const turn = Math.cos(tilt);
    const side = Math.sin(tilt);
    const paint = new THREE.Color(color);
    const rim = new THREE.Color(shadow);
    const tint = new THREE.Color();
    const jaw = Math.sin(seed * 3.7) * 0.09;
    const center = vertex(surfacePoint(theta, y, height - 0.002), paint);

    for (const fraction of reliefRings) {
      for (let step = 0; step < reliefSegments; step++) {
        const angle = step * tau / reliefSegments;
        const longitudinal = Math.sin(angle);
        const uneven = 1 + 0.055 * Math.sin(3 * angle + seed) + 0.027 * Math.cos(5 * angle - seed);
        const u = fraction * width / 2 * (Math.cos(angle) * (1 - pointed * longitudinal) + jaw * longitudinal ** 2) * uneven;
        const v = fraction * length / 2 * longitudinal * uneven * (1 + 0.085 * Math.max(0, longitudinal));
        const offset = height * (1 - fraction * fraction) ** 0.58
          * (1 + fraction * (0.085 * Math.cos(2 * angle + seed) + 0.058 * Math.sin(angle - seed))) - 0.002;
        const point = surfacePoint(theta + (u * turn - v * side) / radius, y + u * side + v * turn, offset);
        const mottling = 0.025 * (1 + Math.sin(4 * angle + fraction * 6 + seed));
        tint.copy(paint).lerp(rim, 0.15 * fraction ** 2 + mottling);
        vertex(point, tint);
      }
    }

    for (let step = 0; step < reliefSegments; step++) {
      const next = (step + 1) % reliefSegments;
      triangles.push(center, center + 1 + next, center + 1 + step);
      for (let ring = 1; ring < reliefRings.length; ring++) {
        const inner = center + 1 + (ring - 1) * reliefSegments;
        const outer = inner + reliefSegments;
        triangles.push(inner + step, outer + next, outer + step, inner + step, inner + next, outer + next);
      }
    }
  }

  function finish(name, roughness, clearcoatRoughness) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness, clearcoat: 0.49, clearcoatRoughness,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  return { dab, finish };
}

function buildFlowerRelief(cobalt, greenery, random) {
  const vines = [];
  const plantCount = 27;
  const heights = [
    0.67, 0.79, 0.88, 0.65, 0.81, 0.76, 0.88, 0.69, 0.78, 0.91, 0.74, 0.66,
    0.85, 0.71, 0.82, 0.66, 0.77, 0.91, 0.70, 0.67, 0.78, 0.85, 0.70, 0.82, 0.73, 0.84, 0.69,
  ];

  const choose = (palette) => palette[Math.floor(random() * palette.length)];
  for (let plant = 0; plant < plantCount; plant++) {
    const theta = 0.19 + ((plant + 0.5 + (random() - 0.5) * 0.35) / plantCount) * (tau - 0.38);
    const lowY = 0.225 + random() * 0.053;
    const highY = heights[plant] + (random() - 0.5) * 0.056;
    const curve = (random() - 0.5) * 0.15;
    const bend = (random() - 0.5) * 0.065;
    const thetaAt = (y) => {
      const ratio = (y - lowY) / (highY - lowY);
      return theta + curve * ratio * ratio + bend * Math.sin(ratio * Math.PI * 1.18);
    };
    const branches = [];
    vines.push({ lowY, highY, thetaAt, branches });

    const blossomStart = 0.435 + random() * 0.087;
    const tiers = highY > 0.79 ? 4 : 3;
    for (let tier = 0; tier < tiers; tier++) {
      const level = THREE.MathUtils.lerp(blossomStart, highY - 0.105, tier / (tiers - 1));
      for (const side of [-1, 1]) {
        if (random() < 0.065) continue;
        const y = level + (random() - 0.5) * 0.040;
        const displacement = side * (0.043 + random() * 0.040);
        const petalTheta = thetaAt(y) + displacement;
        const height = 0.016 + random() * 0.016;
        branches.push({ y: y - 0.020, theta: petalTheta, tip: y - 0.010 });
        cobalt.dab({
          theta: petalTheta, y, width: 0.052 + random() * 0.048, length: 0.054 + random() * 0.051,
          height, tilt: -side * (0.55 + random() * 0.83), color: choose(blue), shadow: 0x092c67,
          seed: random() * tau, pointed: 0.09 + random() * 0.27,
        });
        if (random() < 0.27) {
          cobalt.dab({
            theta: petalTheta + side * 0.026, y: y + 0.012, width: 0.047 + random() * 0.019,
            length: 0.047 + random() * 0.024, height: height * 0.69, tilt: side * 0.43,
            color: choose(blue), shadow: 0x102f6a, seed: random() * tau, pointed: 0.10,
          });
        }
      }
    }

    cobalt.dab({
      theta: thetaAt(highY), y: highY - 0.032, width: 0.051 + random() * 0.035,
      length: 0.086 + random() * 0.047, height: 0.019 + random() * 0.018,
      tilt: (random() - 0.5) * 0.85, color: choose(blue), shadow: 0x0a285e,
      seed: random() * tau, pointed: 0.37,
    });

    const leaves = 3 + Math.floor(random() * 3);
    const direction = random() < 0.5 ? 1 : -1;
    for (let leaf = 0; leaf < leaves; leaf++) {
      const side = leaf % 2 ? direction : -direction;
      const y = 0.287 + leaf * 0.032 + (random() - 0.5) * 0.047;
      const leafTheta = thetaAt(y) + side * (0.027 + random() * 0.055);
      branches.push({ y: y - 0.014, theta: leafTheta, tip: y });
      greenery.dab({
        theta: leafTheta, y, width: 0.032 + random() * 0.045, length: 0.057 + random() * 0.071,
        height: 0.012 + random() * 0.015, tilt: -side * (0.53 + random() * 1.0),
        color: choose(olive), shadow: 0x282e18, seed: random() * tau, pointed: 0.15 + random() * 0.28,
      });
    }
  }
  return vines;
}

function flatFlower(ctx, radius, turn, random) {
  for (let petal = 0; petal < 5; petal++) {
    ctx.save();
    ctx.rotate(turn + petal * tau / 5 + (random() - 0.5) * 0.17);
    const length = radius * (0.89 + random() * 0.24);
    const half = radius * (0.23 + random() * 0.10);
    const edge = (random() - 0.5) * half * 0.34;
    ctx.beginPath();
    ctx.moveTo(radius * 0.07, -half * 0.21);
    ctx.bezierCurveTo(length * 0.49, -half * 0.75, length * 0.79, -half * 1.22 + edge, length * 0.94, -half * 0.57);
    ctx.bezierCurveTo(length * 1.05, -half * 0.19, length * 1.04, half * 0.61, length * 0.85, half * 0.85 + edge);
    ctx.bezierCurveTo(length * 0.59, half * 1.12, length * 0.40, half * 0.57, radius * 0.08, half * 0.22);
    ctx.closePath();
    const wash = ctx.createLinearGradient(radius * 0.1, 0, length, half * 0.15);
    wash.addColorStop(0, 'rgba(219, 144, 102, 0.43)');
    wash.addColorStop(0.36, 'rgba(201, 91, 83, 0.59)');
    wash.addColorStop(0.75, 'rgba(193, 76, 81, 0.67)');
    wash.addColorStop(1, 'rgba(202, 104, 93, 0.44)');
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 113, 100, 0.27)';
    ctx.lineWidth = half * 0.14;
    ctx.stroke();
    ctx.clip();
    ctx.lineCap = 'round';
    for (let stroke = 0; stroke < 8; stroke++) {
      const y = (random() - 0.5) * half * 1.51;
      ctx.beginPath();
      ctx.moveTo(length * (0.24 + random() * 0.19), y * 0.60);
      ctx.quadraticCurveTo(length * 0.58, y * 0.88, length * (0.67 + random() * 0.27), y + edge);
      ctx.strokeStyle = stroke % 3 ? 'rgba(151, 38, 53, 0.25)' : 'rgba(241, 148, 111, 0.29)';
      ctx.lineWidth = half * (0.07 + random() * 0.13);
      ctx.stroke();
    }
    ctx.restore();
  }

  const ocher = ctx.createRadialGradient(0, 0, radius * 0.06, 0, 0, radius * 0.32);
  ocher.addColorStop(0, 'rgba(206, 152, 39, 0.86)');
  ocher.addColorStop(0.62, 'rgba(215, 163, 51, 0.72)');
  ocher.addColorStop(1, 'rgba(224, 176, 71, 0)');
  ctx.fillStyle = ocher;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.32, radius * 0.30, turn, 0, tau);
  ctx.fill();
  for (let grain = 0; grain < 21; grain++) {
    const angle = random() * tau;
    const reach = Math.sqrt(random()) * radius * 0.17;
    ctx.fillStyle = grain % 3 ? 'rgba(197, 135, 35, 0.26)' : 'rgba(235, 181, 77, 0.58)';
    ctx.beginPath();
    ctx.ellipse(Math.cos(angle) * reach, Math.sin(angle) * reach, radius * 0.019, radius * 0.015, angle, 0, tau);
    ctx.fill();
  }
}

function buildPaint(vines, random) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const xPixel = (theta) => theta / tau * canvas.width;
  const yPixel = (y) => (paintTop - y) / (paintTop - paintBottom) * canvas.height;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { lowY, highY, thetaAt, branches } of vines) {
    ctx.beginPath();
    for (let section = 0; section <= 13; section++) {
      const y = THREE.MathUtils.lerp(lowY, highY - 0.008, section / 13);
      const x = xPixel(thetaAt(y));
      if (section === 0) ctx.moveTo(x, yPixel(y));
      else ctx.lineTo(x, yPixel(y));
    }
    ctx.strokeStyle = 'rgba(105, 101, 70, 0.46)';
    ctx.lineWidth = 2.5 + random() * 1.0;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(63, 67, 40, 0.89)';
    ctx.lineWidth = 0.85 + random() * 0.93;
    ctx.stroke();
    for (const branch of branches) {
      ctx.beginPath();
      ctx.moveTo(xPixel(thetaAt(branch.y - 0.014)), yPixel(branch.y - 0.014));
      ctx.quadraticCurveTo(xPixel((thetaAt(branch.y) + branch.theta) / 2), yPixel(branch.y),
        xPixel(branch.theta), yPixel(branch.tip));
      ctx.lineWidth = 0.77 + random() * 0.80;
      ctx.strokeStyle = 'rgba(71, 76, 48, 0.76)';
      ctx.stroke();
    }
  }

  for (let index = 0; index < 2; index++) {
    const yBase = index ? 0.199 : 0.167;
    const yAt = (theta) => yBase + 0.0034 * Math.sin(7 * theta + 0.8 + index * 0.4)
      + 0.0017 * Math.sin(19 * theta + 2.3) + 0.0010 * Math.cos(41 * theta + index);
    const skips = index ? [0.13, 0.64, 1.38, 2.54, 3.02, 3.71, 4.54, 5.83] : [0.07, 2.84, 4.17, 5.54];
    for (let step = 0; step < 420; step++) {
      const theta = step * tau / 420;
      if (skips.some((skip) => Math.abs(theta - skip) < (index ? 0.029 : 0.020))) continue;
      const next = (step + 1.025) * tau / 420;
      ctx.beginPath();
      ctx.moveTo(xPixel(theta), yPixel(yAt(theta)));
      ctx.lineTo(xPixel(next), yPixel(yAt(next)));
      ctx.strokeStyle = 'rgba(30, 70, 158, 0.41)';
      ctx.lineWidth = 3.7 + 1.1 * Math.sin(theta * 11 + index) + random() * 1.0;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(19, 56, 138, 0.83)';
      ctx.lineWidth *= 0.60 + random() * 0.22;
      ctx.stroke();
    }
  }

  const flowers = [
    [0.83, 1.100, 0.105, -0.19], [2.17, 1.143, 0.103, 0.67],
    [3.56, 1.108, 0.111, -0.39], [4.71, 1.152, 0.106, 0.19], [5.81, 1.095, 0.091, 0.43],
  ];
  for (const [theta, y, radius, angle] of flowers) {
    const point = surfacePoint(theta, y);
    const distanceFromAxis = Math.hypot(point.x, point.z);
    ctx.save();
    ctx.translate(xPixel(theta), yPixel(y));
    ctx.scale(canvas.width / (tau * distanceFromAxis), canvas.height / (paintTop - paintBottom));
    flatFlower(ctx, radius, angle, random);
    ctx.restore();
  }

  const positions = [];
  const coordinates = [];
  const indices = [];
  const slices = 176;
  const levels = 92;
  for (let row = 0; row <= levels; row++) {
    const v = row / levels;
    const y = THREE.MathUtils.lerp(paintBottom, paintTop, v);
    for (let column = 0; column <= slices; column++) {
      const u = column / slices;
      const point = surfacePoint(u * tau, y, 0.0015);
      positions.push(point.x, point.y, point.z);
      coordinates.push(u, v);
      if (row < levels && column < slices) {
        const a = row * (slices + 1) + column;
        const b = a + slices + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coordinates, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const paint = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, alphaTest: 0.025,
    roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  paint.name = 'Brush-painted flowers, stems and twin cobalt lines';
  return paint;
}

export function createCupDecoration() {
  const group = new THREE.Group();
  group.name = 'Ceramic slip relief and brush painting';
  const cobalt = reliefBatch();
  const greenery = reliefBatch();
  const vines = buildFlowerRelief(cobalt, greenery, seededRandom(349211));
  const paint = buildPaint(vines, seededRandom(251608));
  if (paint) group.add(paint);
  group.add(cobalt.finish('Raised cobalt slip petals', 0.34, 0.27));
  group.add(greenery.finish('Raised olive slip leaves', 0.36, 0.29));
  return group;
}
