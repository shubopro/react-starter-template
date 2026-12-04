import * as THREE from 'three';

const tau = Math.PI * 2;
const outerTop = 1.278;
const innerTop = 1.278;
const width = 1536;
const height = 448;

const outside = [
  [0.009, .483], [.023, .504], [.050, .507], [.080, .504],
  [.102, .547], [.127, .601], [.157, .656], [.205, .718],
  [.263, .762], [.332, .791], [.429, .803], [.528, .790],
  [.644, .772], [.778, .754], [.878, .753], [.995, .772],
  [1.107, .793], [1.199, .816], [1.254, .829], [outerTop, .834],
];
const inside = [
  [.149, 0], [.149, .124], [.150, .253], [.154, .391], [.167, .484],
  [.188, .535], [.228, .576], [.278, .612], [.356, .659], [.443, .697],
  [.534, .713], [.654, .702], [.779, .690], [.884, .692], [1.004, .714],
  [1.112, .741], [1.203, .766], [1.250, .781], [innerTop, .788],
];

function cubic(a, b, ca, cb, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * ca
    + (-2 * t3 + 3 * t2) * b + (t3 - t2) * cb;
}

function outerRadius(y) {
  const index = outside.findIndex(([at]) => at >= y);
  if (index < 0) return outside.at(-1)[1];
  if (index === 0) return outside[0][1];
  const [y0, r0] = outside[index - 1];
  const [y1, r1] = outside[index];
  const [yl, rl] = outside[Math.max(0, index - 2)];
  const [yr, rr] = outside[Math.min(outside.length - 1, index + 1)];
  const dy = y1 - y0;
  return cubic(r0, r1, dy * (r1 - rl) / (y1 - yl), dy * (rr - r0) / (yr - y0), (y - y0) / dy);
}

function thrownPoint(theta, y, radius, offset = 0) {
  const rise = Math.max(0, y);
  const rimFlex = THREE.MathUtils.smoothstep(rise, .75, 1.28);
  const ripple = (
    Math.cos(theta * 2 + rise * 1.46 + .44) * .008
    + Math.sin(theta * 3 - rise * 2.15) * .0055
    + Math.sin(theta * 7 + rise * 6.6 + .92) * .0016
  ) * radius;
  const tooling = Math.sin(rise * 82 + Math.sin(theta * 2) * .36) * .0011;
  const radial = radius + ripple + tooling * Math.min(radius / .22, 1) + offset;
  const centerX = Math.sin(rise * 3.4) * .009 * Math.min(radius / .29, 1);
  const centerZ = Math.sin(rise * 2.45 + .4) * .006 * Math.min(radius / .29, 1);
  const lip = rimFlex * (
    .0058 * Math.sin(theta * 2 + .7) + .0035 * Math.sin(theta * 3 + .8) + .0020 * Math.cos(theta * 5 - .5)
  );
  return new THREE.Vector3(centerX + radial * Math.cos(theta), y + lip, centerZ + radial * Math.sin(theta));
}

export function surfacePoint(theta, y, offset = 0) {
  return thrownPoint(theta, y, outerRadius(y), offset);
}

function smoothSeam(geometry, rows, stride) {
  const normal = geometry.getAttribute('normal');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let row = 0; row < rows; row++) {
    const first = row * stride;
    const last = first + stride - 1;
    a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
}

function roundMesh(rows, segments, pointFor, uvFor, flip = false) {
  const stride = segments + 1;
  const positions = [];
  const uv = [];
  const indices = [];
  for (let row = 0; row < rows; row++) {
    for (let segment = 0; segment <= segments; segment++) {
      const fraction = segment / segments;
      pointFor(row, fraction * tau).toArray(positions, positions.length);
      uv.push(...uvFor(row, fraction, positions.slice(-3)));
      if (row + 1 >= rows || segment === segments) continue;
      const a = row * stride + segment;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  smoothSeam(geometry, rows, stride);
  return geometry;
}

function genRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function mapped(canvas, color = true) {
  const map = new THREE.CanvasTexture(canvas);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function crackNetwork(w, h) {
  const columns = 34;
  const pitch = w / columns;
  const rows = Math.ceil(h / pitch) + 2;
  const random = genRandom(10529);
  const points = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: columns }, (_, x) =>
      [(x + .1 + random() * .8) * pitch, (y - .97 + random() * .8) * pitch]));
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column <= columns; column++) {
      const wrap = (x) => THREE.MathUtils.euclideanModulo(x, columns);
      const find = (x, yy) => {
        const point = points[yy][wrap(x)];
        return [point[0] + Math.floor(x / columns) * w, point[1]];
      };
      const [sx, sy] = find(column, row);
      const reach = pitch * 2;
      let hull = [[sx - reach, sy - reach], [sx + reach, sy - reach], [sx + reach, sy + reach], [sx - reach, sy + reach]];
      for (let dy = -2; dy <= 2 && hull.length; dy++) {
        if (row + dy < 0 || row + dy >= rows) continue;
        for (let dx = -2; dx <= 2 && hull.length; dx++) {
          if (!dx && !dy) continue;
          const [tx, ty] = find(column + dx, row + dy);
          const vx = tx - sx;
          const vy = ty - sy;
          const plane = .5 * (tx * tx + ty * ty - sx * sx - sy * sy);
          const clipped = [];
          for (let index = 0; index < hull.length; index++) {
            const a = hull[index];
            const b = hull[(index + 1) % hull.length];
            const da = a[0] * vx + a[1] * vy - plane;
            const db = b[0] * vx + b[1] * vy - plane;
            if (da <= 0) clipped.push(a);
            if ((da <= 0) !== (db <= 0)) {
              const t = da / (da - db);
              clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
            }
          }
          hull = clipped;
        }
      }
      cells.push(hull);
    }
  }
  return cells;
}

function thinCracks(ctx, paths, palette, alpha) {
  const random = genRandom(6683);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const loop of paths) {
    for (let index = 0; index < loop.length; index++) {
      const [ax, ay] = loop[index];
      const [bx, by] = loop[(index + 1) % loop.length];
      const relief = random();
      if (by < ay || (by === ay && bx < ax)) continue;
      ctx.globalAlpha = alpha * (.42 + .59 * relief);
      ctx.strokeStyle = palette;
      ctx.lineWidth = .43 + relief * .72;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2 + (by - ay) * .06, (ay + by) / 2 - (bx - ax) * .06, bx, by);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function specks(ctx, w, h, seed, amount, baseAlpha) {
  const random = genRandom(seed);
  for (let index = 0; index < amount; index++) {
    const x = random() * w;
    const y = random() * h;
    const size = .2 + random() ** 3 * 1.65;
    ctx.globalAlpha = baseAlpha * (.18 + random() ** 1.35 * .82);
    ctx.fillStyle = index % 9 ? '#574e3d' : '#a78368';
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * (.55 + random() * .5), random() * Math.PI, 0, tau);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function variegation(ctx, w, h, seed, light, dark) {
  const random = genRandom(seed);
  for (let index = 0; index < 85; index++) {
    const x = random() * w;
    const y = random() * h;
    const radius = 16 + random() * 84;
    for (const sx of [-w, 0, w]) {
      const tint = ctx.createRadialGradient(x + sx, y, 0, x + sx, y, radius);
      tint.addColorStop(0, index % 3 === 0 ? dark : light);
      tint.addColorStop(1, '#ffffff00');
      ctx.fillStyle = tint;
      ctx.fillRect(x + sx - radius, y - radius, radius * 2, radius * 2);
    }
  }
}

function reliefNormals(cracks) {
  const bump = canvasOf(width, height);
  const brush = bump.getContext('2d');
  brush.fillStyle = '#808080';
  brush.fillRect(0, 0, width, height);
  thinCracks(brush, cracks, '#565656', .27);
  specks(brush, width, height, 771, 1450, .17);
  const source = brush.getImageData(0, 0, width, height).data;
  const canvas = canvasOf(width, height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const left = (y * width + (x + width - 1) % width) * 4;
      const right = (y * width + (x + 1) % width) * 4;
      const top = (Math.max(0, y - 1) * width + x) * 4;
      const bottom = (Math.min(height - 1, y + 1) * width + x) * 4;
      const dx = (source[left] - source[right]) * .0065;
      const dy = (source[bottom] - source[top]) * .0065;
      const zz = 1 / Math.hypot(dx, dy, 1);
      image.data[at] = 128 + dx * zz * 127;
      image.data[at + 1] = 128 + dy * zz * 127;
      image.data[at + 2] = 128 + zz * 127;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return mapped(canvas, false);
}

function graduatedTexture(tones, seed, cracks, flecks, alpha, smoothFloor = false) {
  const canvas = canvasOf(width, height);
  const ctx = canvas.getContext('2d');
  const band = ctx.createLinearGradient(0, 0, 0, height);
  for (const [position, color] of tones) band.addColorStop(position, color);
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, width, height);
  variegation(ctx, width, height, seed, '#f5ead715', '#7b685613');
  thinCracks(ctx, cracks, '#706451', alpha);
  specks(ctx, width, height, seed ^ 532, flecks, .30);
  if (smoothFloor) {
    const floorColor = tones.at(-1)[1];
    const wash = ctx.createLinearGradient(0, height * .86, 0, height);
    wash.addColorStop(0, floorColor + '00');
    wash.addColorStop(.68, floorColor);
    ctx.fillStyle = wash;
    ctx.fillRect(0, height * .86, width, height * .14);
  }
  return mapped(canvas);
}

function smoothFloorNormals(sourceMap) {
  const canvas = canvasOf(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceMap.image, 0, 0);
  const fade = ctx.createLinearGradient(0, height * .86, 0, height);
  fade.addColorStop(0, '#8080ff00');
  fade.addColorStop(.68, '#8080ff');
  ctx.fillStyle = fade;
  ctx.fillRect(0, height * .86, width, height * .14);
  return mapped(canvas, false);
}

function baseGlaze(cracks) {
  const canvas = canvasOf(512, 512);
  const ctx = canvas.getContext('2d');
  const glaze = ctx.createRadialGradient(268, 249, 22, 256, 256, 296);
  glaze.addColorStop(0, '#dbd2b7');
  glaze.addColorStop(.64, '#dfd4bb');
  glaze.addColorStop(1, '#c4b394');
  ctx.fillStyle = glaze;
  ctx.fillRect(0, 0, 512, 512);
  ctx.save();
  ctx.scale(.72, .72);
  thinCracks(ctx, cracks, '#6f654d', .16);
  ctx.restore();
  specks(ctx, 512, 512, 87, 660, .18);

  ctx.save();
  ctx.translate(257, 270);
  ctx.rotate(-.52);
  ctx.scale(1.63, 1.63);
  ctx.translate(-430, -625);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#23326b';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(390, 630);
  ctx.quadraticCurveTo(401, 646, 426, 669);
  ctx.moveTo(411, 652);
  ctx.bezierCurveTo(412, 637, 410, 615, 417, 595);
  ctx.bezierCurveTo(423, 577, 438, 582, 442, 599);
  ctx.quadraticCurveTo(446, 608, 445, 618);
  ctx.bezierCurveTo(457, 617, 471, 624, 471, 633);
  ctx.bezierCurveTo(471, 646, 454, 655, 436, 654);
  ctx.quadraticCurveTo(423, 655, 412, 652);
  ctx.moveTo(444, 647);
  ctx.quadraticCurveTo(456, 655, 449, 662);
  ctx.stroke();
  ctx.restore();
  return mapped(canvas);
}

function makeGlazes() {
  const outer = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .27, metalness: 0, clearcoat: .74, clearcoatRoughness: .19,
  });
  const inner = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .20, metalness: 0, clearcoat: .78, clearcoatRoughness: .17,
  });
  const rim = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .24, metalness: 0, clearcoat: .76, clearcoatRoughness: .18,
  });
  const foot = new THREE.MeshStandardMaterial({ color: 0xc7b79c, roughness: .91, metalness: 0 });
  const base = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .34, clearcoat: .52, clearcoatRoughness: .22 });
  const handle = outer.clone();
  if (typeof document === 'undefined') {
    outer.color.setHex(0xd7cbb0);
    inner.color.setHex(0x548471);
    rim.color.setHex(0x92b7a1);
    base.color.setHex(0xd6c9a9);
    handle.color.copy(outer.color);
    return { outer, inner, rim, foot, base, handle };
  }

  const cracks = crackNetwork(width, height);
  outer.map = graduatedTexture([
    [0, '#d4cdb6'], [.29, '#d9cfb7'], [.65, '#ddd4bc'], [.84, '#d7c8ad'], [1, '#c7b296'],
  ], 519, cracks, 3300, .14);
  outer.normalMap = reliefNormals(cracks);
  outer.normalScale.set(.45, .45);
  outer.clearcoatNormalMap = outer.normalMap;
  outer.clearcoatNormalScale.set(.26, .26);

  inner.map = graduatedTexture([
    [0, '#83b6a4'], [.13, '#599485'], [.36, '#316453'], [.69, '#2f5547'],
    [.87, '#3b5443'], [1, '#465745'],
  ], 679, cracks, 1000, .08, true);
  inner.normalMap = smoothFloorNormals(outer.normalMap);
  inner.normalScale.set(.19, .19);
  rim.map = graduatedTexture([
    [0, '#85b7a2'], [.37, '#9fc3a9'], [.61, '#abc5af'], [.80, '#c9cdb3'], [1, '#d5ccb3'],
  ], 213, [], 70, 0);
  base.map = baseGlaze(crackNetwork(512, 512));

  const clay = canvasOf(512, 384);
  const clayCtx = clay.getContext('2d');
  clayCtx.fillStyle = '#f5ebd8';
  clayCtx.fillRect(0, 0, 512, 384);
  variegation(clayCtx, 512, 384, 931, '#faffef24', '#b88e6d24');
  specks(clayCtx, 512, 384, 96, 2900, .42);
  foot.map = mapped(clay);

  handle.map = outer.map.clone();
  handle.map.repeat.set(.165, .84);
  handle.map.offset.set(.37, .06);
  handle.normalMap = outer.normalMap.clone();
  handle.normalMap.repeat.copy(handle.map.repeat);
  handle.normalMap.offset.copy(handle.map.offset);
  handle.normalScale.set(.34, .34);
  handle.clearcoatNormalMap = handle.normalMap;
  handle.clearcoatNormalScale.set(.21, .21);
  return { outer, inner, rim, foot, base, handle };
}

function profileCurve(points, count) {
  const curve = new THREE.CatmullRomCurve3(points.map(([r, y]) => new THREE.Vector3(r, y, 0)));
  return curve.getPoints(count);
}

function lipGeometry() {
  const rings = profileCurve([
    [outerRadius(outerTop), outerTop], [.835, 1.286], [.832, 1.298],
    [.825, 1.306], [.815, 1.308], [.804, 1.304], [.795, 1.296],
    [.789, 1.285], [.788, innerTop],
  ], 23);
  return roundMesh(rings.length, 160,
    (row, theta) => thrownPoint(theta, rings[row].y, rings[row].x),
    (row, u) => [u, row / (rings.length - 1)]);
}

function handleGeometry() {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.756, 1.035, -.027), new THREE.Vector3(.866, 1.091, -.014),
    new THREE.Vector3(1.014, 1.139, .001), new THREE.Vector3(1.111, 1.136, .011),
    new THREE.Vector3(1.154, 1.058, .022), new THREE.Vector3(1.168, .906, .027),
    new THREE.Vector3(1.174, .703, .034), new THREE.Vector3(1.163, .495, .033),
    new THREE.Vector3(1.129, .321, .024), new THREE.Vector3(1.051, .203, .014),
    new THREE.Vector3(.938, .176, .006), new THREE.Vector3(.814, .204, -.005),
    new THREE.Vector3(.727, .241, -.013),
  ]);
  const rows = 89;
  const centers = [];
  const normals = [];
  const across = [];
  for (let index = 0; index < rows; index++) {
    const t = index / (rows - 1);
    const center = path.getPoint(t);
    const tangent = path.getTangent(t);
    const normal = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize();
    const widthAxis = tangent.clone().cross(normal).normalize();
    centers.push(center);
    normals.push(normal);
    across.push(widthAxis);
  }

  const oval = (value, power) => Math.sign(value) * Math.abs(value) ** power;
  return roundMesh(rows, 32, (row, angle) => {
    const t = row / (rows - 1);
    const topThumb = Math.exp(-(((t - .22) / .115) ** 2));
    const weldedEnds = .45 * Math.exp(-t * 27) + .68 * Math.exp(-(1 - t) * 27);
    const thickness = (.067 + .021 * topThumb + .014 * weldedEnds) * (1 + .032 * Math.sin(t * 34));
    const width = (.083 + .024 * topThumb + .020 * weldedEnds) * (1 + .036 * Math.cos(t * 26 - 1));
    const x = oval(Math.cos(angle), .67) * thickness;
    const z = oval(Math.sin(angle), .63) * width;
    return centers[row].clone().addScaledVector(normals[row], x).addScaledVector(across[row], z);
  }, (row, u) => [u, row / (rows - 1)], true);
}

function addPiece(cup, name, geometry, glaze) {
  const piece = new THREE.Mesh(geometry, glaze);
  piece.name = name;
  piece.castShadow = true;
  piece.receiveShadow = true;
  cup.add(piece);
  return piece;
}

export function createCupBody() {
  const cup = new THREE.Group();
  cup.name = 'Hand-thrown flower cup';
  const { outer, inner, rim, foot, base, handle } = makeGlazes();
  const wallRows = 133;
  const exteriorBottom = .028;
  const wall = roundMesh(wallRows, 160, (row, theta) =>
    surfacePoint(theta, THREE.MathUtils.lerp(exteriorBottom, outerTop, row / (wallRows - 1))),
  (row, u) => [u, row / (wallRows - 1)]);
  addPiece(cup, 'Warm ivory crackled glaze', wall, outer);
  addPiece(cup, 'Rounded celadon lip', lipGeometry(), rim);

  const innerRings = profileCurve(inside.map(([y, r]) => [r, y]), 121);
  const well = roundMesh(innerRings.length, 160, (row, theta) => {
    const { x: radius, y } = innerRings[row];
    return thrownPoint(theta, y, Math.max(0, radius));
  }, (row, u) => [u, THREE.MathUtils.clamp((innerRings[row].y - .149) / (innerTop - .149), 0, 1)], true);
  addPiece(cup, 'Deep teal glazed interior', well, inner);

  const ring = profileCurve([
    [outerRadius(exteriorBottom), exteriorBottom], [.5045, .019], [.499, .009], [.489, .0025],
    [.469, .0006], [.417, .0014], [.362, .002], [.349, .007],
    [.338, .018], [.332, .032],
  ], 38);
  const wheelFoot = roundMesh(ring.length, 144, (row, theta) => {
    const { x: radius, y } = ring[row];
    return thrownPoint(theta, Math.max(0, y), radius);
  }, (row, u) => [u, row / (ring.length - 1)], true);
  addPiece(cup, 'Unglazed clay foot ring', wheelFoot, foot);

  const recess = profileCurve([
    [.332, .032], [.327, .043], [.313, .058], [.284, .067],
    [.230, .071], [.157, .073], [.080, .074], [0, .0736],
  ], 38);
  const bottom = roundMesh(recess.length, 128, (row, theta) => thrownPoint(theta, recess[row].y, Math.max(0, recess[row].x)),
    (_row, _u, [x, , z]) => [.5 + x / .684, .5 + z / .684], true);
  addPiece(cup, 'Recessed glazed bottom with cobalt maker’s mark', bottom, base);
  addPiece(cup, 'Thrown slab handle with flattened thumb curve', handleGeometry(), handle);

  return cup;
}
