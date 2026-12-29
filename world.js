// Builds a map: land, road, mountains, water, plants, bridges and buildings. The same rules and random numbers as RallyWorld.cpp and RallyPlaces.cpp.
import { Course, Rand, clamp, mix, fade, patch, shore, PINE, SNOW, RED, VALLEY, COAST, FIRE, CITY, ICE, SAND, BLOOM } from "./core.js";
const { sin, cos, abs, exp, sqrt, min, max, floor, ceil, pow, atan2, hypot, PI, round } = Math, RAD = PI / 180;

const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 0xffffff) / 0xffffff; };
function eroded(px, py) {
	let sum = 0, size = 1, sx = 0, sy = 0;
	for (let i = 0; i < 9; ++i) {
		const x = floor(px), y = floor(py), u = px - x, v = py - y, a = hash(x, y), b = hash(x + 1, y), c = hash(x, y + 1), d = hash(x + 1, y + 1), e = a - b - c + d;
		const U = u * u * u * (u * (u * 6 - 15) + 10), W = v * v * v * (v * (v * 6 - 15) + 10), du = 30 * u * u * (u * (u - 2) + 1), dv = 30 * v * v * (v * (v - 2) + 1);
		sx += du * (b - a + e * W) * 0.75; sy += dv * (c - a + e * U) * 0.75;
		sum += size * (a + (b - a) * U + (c - a) * W + e * U * W) / (1 + sx * sx + sy * sy); size *= 0.5;
		[px, py] = [1.6 * px - 1.2 * py + 17.3, 1.2 * px + 1.6 * py + 9.1];
	}
	return sum;
}

// Turned and stretched boxes and the like: three rows of four numbers, colour, roughness and metal.
const turn = (pitch, yaw, roll) => { const sp = sin(pitch * RAD), cp = cos(pitch * RAD), sy = sin(yaw * RAD), cy = cos(yaw * RAD), sr = sin(roll * RAD), cr = cos(roll * RAD); return [[cp * cy, cp * sy, sp], [sr * sp * cy - cr * sy, sr * sp * sy + cr * cy, -sr * cp], [-(cr * sp * cy + sr * sy), cy * sr - cr * sp * sy, cr * cp]]; };
const NONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const ACROSS = [-8.5, -6.8, -5.2, -4.2, -3.4, -2.3, -1.45, -0.85, 0, 0.85, 1.45, 2.3, 3.4, 4.2, 5.2, 6.8, 8.5];
class Solids {
	constructor(world) { this.world = world; this.lists = { cube: [], cylinder: [], cone: [], sphere: [] }; }
	// axes: where the shape's own X, Y and Z point. look: colour, kind, roughness, metal. hit: what it is like to crash into
	put(shape, at, size, axes, look, hit) {
		const [X, Y, Z] = axes, [sx, sy, sz] = size, c = look.c;
		if (c) this.lists[shape].push(X[0] * sx, Y[0] * sy, Z[0] * sz, at[0], X[1] * sx, Y[1] * sy, Z[1] * sz, at[1], X[2] * sx, Y[2] * sy, Z[2] * sz, at[2], c[0], c[1], c[2], look.k ?? 0, look.r ?? 0.6, look.m ?? 0);
		if (hit) this.world.block(shape, at, size, axes, hit);
	}
	beam(a, b, wide, high, look, hit) {
		const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), f = hypot(d[0], d[1]), X = [d[0] / l, d[1] / l, d[2] / l], Y = f > 1e-6 ? [-d[1] / f, d[0] / f, 0] : [0, 1, 0];
		const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
		this.put("cube", [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [l, wide, high], [X, Y, Z], look, hit);
	}
	// Relative to a spot beside the road.
	near(shape, spot, metres, size, look, hit, axes = NONE) {
		const c = cos(spot.yaw), s = sin(spot.yaw), go = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]], p = go(metres);
		this.put(shape, [spot.p[0] + p[0], spot.p[1] + p[1], spot.p[2] + p[2]], size, axes.map(go), look, hit);
	}
}
const TREE = { kind: 1, grip: 0.9 }, ROCK = { kind: 2, grip: 0.65 }, WALL = { kind: 0, grip: 0.16 };

export class World {
	constructor(map, tables, plants, say) {
		this.map = map; this.say = say; this.plants = plants;
		this.course = new Course(map, tables.track);
		this.blocks = new Map(); this.trees = []; this.sprouts = {}; this.lamps = []; this.waters = []; this.snowy = map === SNOW || map === ICE;
		this.solids = new Solids(this);
	}
	*build() { // in steps, so the page can show how far it is
		yield "SHAPING THE LAND"; this.land();
		yield "RAISING MOUNTAINS"; this.mountains();
		yield "LAYING THE ROAD"; this.roadStrip(); this.water(); this.bridges();
		yield "PLANTING TREES"; this.forest();
		yield "BUILDING"; ({ [COAST]: () => this.lighthouse(), [FIRE]: () => this.volcano(), [CITY]: () => this.city(), [ICE]: () => this.lake(), [SAND]: () => this.dunes(), [BLOOM]: () => this.blossom() })[this.map]?.();
		this.signs();
	}
	beside(i, off) { const s = this.course.at(i), x = s.p[0] + s.r[0] * off, y = s.p[1] + s.r[1] * off; return { p: [x, y, this.course.ground(x, y)], yaw: atan2(s.t[1], s.t[0]) }; }

	// ---- What can be hit, on a 12 m grid ----
	block(shape, at, size, axes, hit) {
		const round = shape === "cylinder" || shape === "sphere", b = { at, half: size.map(v => v / 2), axes, hit, round: round ? size[0] / 2 : 0, ball: shape === "sphere" };
		const reach = [0, 1].map(k => round ? size[0] / 2 : abs(axes[0][k]) * size[0] / 2 + abs(axes[1][k]) * size[1] / 2 + abs(axes[2][k]) * size[2] / 2);
		if (!round && abs(axes[2][2]) < 0.8) return; // leaning lumps are hit through their neighbours
		for (let x = floor((at[0] - reach[0] - 3) / 12); x <= floor((at[0] + reach[0] + 3) / 12); ++x) for (let y = floor((at[1] - reach[1] - 3) / 12); y <= floor((at[1] + reach[1] + 3) / 12); ++y) { const k = (x + 500) * 1000 + y + 500; (this.blocks.get(k) ?? this.blocks.set(k, []).get(k)).push(b); }
	}
	near(x, y) { return this.blocks.get((floor(x / 12) + 500) * 1000 + floor(y / 12) + 500) ?? []; }

	land() {
		const m = this.map, c = this.course, cell = m === RED ? 1.6 : m === COAST || m === VALLEY || m === FIRE ? 2 : m === SAND || m === BLOOM || m === ICE ? 2.5 : c.stream.length ? 2.5 : 4, HX = 430, HY = 370, nx = ceil(2 * HX / cell) + 1, ny = ceil(2 * HY / cell) + 1;
		const P = new Float32Array(nx * ny * 3), C = new Uint8Array(nx * ny * 4), Z = new Float32Array(nx * ny);
		for (let j = 0; j < ny; ++j) for (let i = 0; i < nx; ++i) {
			const x = i * cell - HX, y = j * cell - HY, z = c.ground(x, y), d = c.off, k = j * nx + i, away = c.stream.length ? c.river(x, y) - c.streamWidth : 99;
			Z[k] = z - 0.5 * (1 - fade(4.5, 9.5, d)); P.set([x, y, Z[k]], k * 3);
			let r = 0, g = 0.75 * (1 - fade(8, 20, d)) + 0.55 * fade(0.55, 0.8, patch(x, y, 23)), a = 1;
			if (m === RED) g *= 0.3; if (m === COAST) g = max(g, 0.7);
			if (c.stream.length) { const s = 1 - fade(1.5, 4.5, away); r = 0.9 * s; g *= 1 - s; }
			if (m === BLOOM) g = max(g, 0.85); if (m === CITY) g = 0;
			if (m === FIRE) a = fade(0, 9, away); if (m === ICE) a = fade(0.3, 1.6, z);
			C.set([r * 255, min(1, g) * 255, 0, a * 255], k * 4);
		}
		const N = new Float32Array(nx * ny * 3), at = (i, j) => Z[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)];
		for (let j = 0; j < ny; ++j) for (let i = 0; i < nx; ++i) { const a = at(i - 1, j) - at(i + 1, j), b = at(i, j - 1) - at(i, j + 1), l = hypot(a, b, 2 * cell); N.set([a / l, b / l, 2 * cell / l], (j * nx + i) * 3); }
		const I = new Uint32Array((nx - 1) * (ny - 1) * 6); let q = 0;
		for (let j = 0; j < ny - 1; ++j) for (let i = 0; i < nx - 1; ++i) { const a = j * nx + i; I[q++] = a; I[q++] = a + nx; I[q++] = a + 1; I[q++] = a + 1; I[q++] = a + nx; I[q++] = a + nx + 1; }
		this.landMesh = { P, N, C, I }; this.grid = { Z, nx, ny, cell, HX, HY };
	}
	// What the wheels stand on: the same triangles that are drawn. Fills out: height, and which way is up.
	landAt(x, y) {
		const { Z, nx, ny, cell, HX, HY } = this.grid, a = clamp((x + HX) / cell, 0, nx - 1.001), b = clamp((y + HY) / cell, 0, ny - 1.001), i = floor(a), j = floor(b), u = a - i, v = b - j, k = j * nx + i, p = Z[k + 1], q = Z[k + nx];
		return u + v <= 1 ? Z[k] + (p - Z[k]) * u + (q - Z[k]) * v : Z[k + nx + 1] + (q - Z[k + nx + 1]) * (1 - u) + (p - Z[k + nx + 1]) * (1 - v);
	}
	height(x, y, z, near) { // near: the closest place on the road
		const c = this.course, s = c.at(near), dx = x - s.p[0], dy = y - s.p[1], l = hypot(s.t[0], s.t[1]) || 1, along = near + (dx * s.t[0] + dy * s.t[1]) / l / 2, off = dx * s.r[0] + dy * s.r[1], out = abs(off);
		if (out >= 8.5) return this.landAt(x, y);
		const over = c.bridge(along); if (over && (out > 4.05 || z < s.p[2] - 1.5)) return this.landAt(x, y);
		const W = ACROSS.length, rows = c.n * 2, r = along * 2, R = floor(r), f = r - R, A = ((R % rows) + rows) % rows, B = (A + 1) % rows; let k = 0; while (k < W - 2 && ACROSS[k + 1] < off) ++k;
		const t = clamp((off - ACROSS[k]) / (ACROSS[k + 1] - ACROSS[k]), 0, 1), S = this.strip, g = q => S[(q * W + k) * 3 + 2] * (1 - t) + S[(q * W + k + 1) * 3 + 2] * t, h = over ? s.p[2] + (c.at(near + 1).p[2] - s.p[2]) * (along - near) + 0.035 : g(A) * (1 - f) + g(B) * f;
		return out > 6.8 ? max(h, this.landAt(x, y)) : h;
	}
	normal(x, y, z, near) { const e = 0.2, a = this.height(x - e, y, z, near) - this.height(x + e, y, z, near), b = this.height(x, y - e, z, near) - this.height(x, y + e, z, near), l = hypot(a, b, 2 * e); return [a / l, b / l, 2 * e / l]; }

	mountains() {
		const m = this.map, c = this.course, around = 640, rings = 150, EX = 424, EY = 364, FAR = 6500, W = around + 1, snowy = this.snowy, red = m === RED;
		const rand = new Rand(snowy ? 21 : red ? 33 : 9), count = snowy ? 17 : red ? 26 : 11, peaks = [];
		for (let i = 0; i < count; ++i) {
			const t = (i + rand.range(-0.32, 0.32)) / count * 2 * PI, out = 2100 + 2000 * rand.next(), high = (snowy ? 640 : 520) + 560 * rand.next() * out / 3000;
			if (red) { const off = 900 + 2900 * rand.next(), tall = 130 + 330 * rand.next() * min(1, off / 2000), thin = rand.next() < 0.35; peaks.push([cos(t) * off, sin(t) * off, tall, thin ? rand.range(70, 140) : rand.range(190, 520)]); }
			else peaks.push([cos(t) * out, sin(t) * out, high, high * rand.range(1.05, 1.45)]);
		}
		const raw = (x, y, b) => {
			if (red) {
				const rough = eroded(x / 260 + 4.1, y / 260 + 2.7) / 1.25; let top = 0;
				for (const p of peaks) { const d = hypot(x - p[0], y - p[1]) + (rough - 0.5) * 0.55 * p[3]; top = max(top, d < p[3] ? p[2] * (0.42 + 0.33 * fade(0, 16, p[3] - d) + 0.25 * fade(26, 40, p[3] - d)) : p[2] * 0.42 * pow(clamp(1 - (d - p[3]) / (p[2] * 1.5), 0, 1), 1.6)); }
				return c.hills(x, y) * (1 - fade(0, 700, b)) + c.wall(x, y, 200) * (1 - fade(60, 420, b)) + 34 * rough * fade(200, 1200, b) - 0.8 + top * fade(100, 500, b);
			}
			if (m === CITY) return c.hills(x, y) - 0.8 + 130 * eroded(x / 1500, y / 1500) * fade(1100, 4500, b);
			if (m === SAND) return c.hills(x, y) * (1 + 1.3 * fade(100, 900, b)) * (1 - fade(1500, 3500, b)) - 0.8 + 95 * eroded(x / 900, y / 900) / 1.25 * fade(120, 1800, b);
			let top = 40 + 1050 * pow(eroded(x / 1500 + 3.7, y / 1500 + 8.2) / 1.25, 1.6), cone = 0;
			if (top > 640) top = 640 + 260 * (1 - exp((640 - top) / 260));
			const rough = eroded(x / 430 + 1.3, y / 430 + 5.1) / 1.25;
			for (const p of peaks) {
				const dx = x - p[0], dy = y - p[1], d = hypot(dx, dy) / p[3]; if (d > 1.5) continue;
				const a = atan2(dy, dx), ridge = abs(sin(a * 2.5 + p[0] + 1.6 * rough)) * 0.20 + abs(sin(a * 5.5 + p[1])) * 0.08;
				cone = max(cone, p[2] * pow(max(0, 1 - (d * (1.10 - ridge) + (rough - 0.6) * 0.34 * min(1, d * 3))), 1.22));
			}
			top = max(top * (snowy ? 0.42 : 0.8), cone + 40);
			return mix(c.hills(x, y) - 0.8, top, max(fade(250, 3600, b), fade(150, 900, b) * min(1, cone / 200)));
		};
		const height = (x, y, b) => { const z = raw(x, y, b); if (m === COAST) return mix(min(z, c.hills(x, y) - 0.8), z, fade(60, 1500, y - shore(x))); return b < 260 ? c.carve(x, y, z) : z; };
		const P = new Float32Array(W * rings * 3), N = new Float32Array(W * rings * 3), C = new Uint8Array(W * rings * 4);
		for (let a = 0; a < W; ++a) {
			const t = 2 * PI * (a % around) / around, cx = cos(t), cy = sin(t), edge = 1 / max(abs(cx) / EX, abs(cy) / EY);
			for (let r = 0; r < rings; ++r) { const out = edge + (FAR - edge) * pow(r / (rings - 1), 2.1); P.set([cx * out, cy * out, height(cx * out, cy * out, out - edge)], (r * W + a) * 3); }
		}
		for (let r = 0; r < rings; ++r) for (let a = 0; a < W; ++a) {
			const g = (R, A) => { const k = (clamp(R, 0, rings - 1) * W + ((A % around) + around) % around) * 3; return [P[k], P[k + 1], P[k + 2]]; }, A = g(r - 1, a), B = g(r + 1, a), D = g(r, a - 1), E = g(r, a + 1);
			const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [E[0] - D[0], E[1] - D[1], E[2] - D[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n) * (n[2] < 0 ? -1 : 1) || 1; n = n.map(q => q / l);
			const k = r * W + a, x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], w = patch(x, y, 95) * 0.6 + patch(x, y, 31) * 0.4;
			const rock = red ? fade(0.93, 0.78, n[2]) : snowy ? fade(0.70, 0.50, n[2] + 0.10 * w) : max(fade(0.90, 0.74, n[2] + 0.10 * w), fade(300, 480, z + 120 * w)), snow = red || m === FIRE || m === SAND || m === CITY ? 0 : snowy ? fade(0.42, 0.62, n[2] + 0.12 * w) : fade(430, 660, z + 130 * w) * fade(0.55, 0.78, n[2]);
			N.set(n, k * 3); C.set([rock * 255, snow * 255, w * 255, 255], k * 4);
		}
		const I = new Uint32Array(around * (rings - 1) * 6); let q = 0;
		for (let r = 0; r < rings - 1; ++r) for (let a = 0; a < around; ++a) { const k = r * W + a; I.set([k, k + 1, k + W, k + 1, k + W + 1, k + W], q); q += 6; }
		this.farMesh = { P, N, C, I };
	}

	roadStrip() {
		const A = ACROSS, W = A.length, c = this.course, rows = c.n * 2, P = new Float32Array(W * rows * 3), N = new Float32Array(W * rows * 3), C = new Uint8Array(W * rows * 4), lake = this.map === ICE;
		for (let r = 0; r < rows; ++r) {
			const s = r * 0.5, p = c.place(s), a = c.place(s - 0.5), b = c.place(s + 0.5), l = hypot(b[0] - a[0], b[1] - a[1]), sx = -(b[1] - a[1]) / l, sy = (b[0] - a[0]) / l, bridge = c.bridge(s);
			for (let k = 0; k < W; ++k) {
				const o = bridge ? clamp(A[k], -3.75, 3.75) : A[k], out = abs(o), x = p[0] + sx * o, y = p[1] + sy * o;
				const on = p[2] + 0.03 - 0.004 * out * out + 0.005 * sin(r * 1.9 + o * 1.3) + 0.005 * sin(r * 0.83 - o * 2.1) - 0.025 * exp(-(((out - 0.85) / 0.35) ** 2)), bank = this.snowy && abs(out - 5.2) < 0.1 ? 0.34 + 0.12 * sin(r * 0.9 + o) : 0, verge = c.ground(x, y) + 0.05 * sin(r * 0.7 + k) + bank;
				let z = mix(on, verge, fade(3.4, 6.8, out)); if (k === 0 || k === W - 1) z = verge - 0.3; if (bridge) z = p[2] + (k === 0 || k === W - 1 ? -0.35 : 0.02);
				P.set([x, y, z], (r * W + k) * 3); C.set([(1 - fade(3.0, 4.9, out)) * 255, 0.95 * fade(3.4, 5.0, out) * 255, exp(-(((out - 0.85) / 0.5) ** 2)) * 0.85 * 255, (lake ? fade(0.3, 1.6, p[2]) : 1) * 255], (r * W + k) * 4);
			}
		}
		for (let r = 0; r < rows; ++r) for (let k = 0; k < W; ++k) {
			const a = (((r + 1) % rows) * W + k) * 3, b = (((r + rows - 1) % rows) * W + k) * 3, d = (r * W + min(k + 1, W - 1)) * 3, e = (r * W + max(k - 1, 0)) * 3, u = [0, 1, 2].map(i => P[a + i] - P[b + i]), v = [0, 1, 2].map(i => P[d + i] - P[e + i]);
			const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) * (n[2] < 0 ? -1 : 1) || 1; N.set(n.map(q => q / l), (r * W + k) * 3);
		}
		const I = new Uint32Array(rows * (W - 1) * 6); let q = 0;
		for (let r = 0; r < rows; ++r) for (let k = 0; k < W - 1; ++k) { const a = r * W + k, b = ((r + 1) % rows) * W + k; I.set([a, a + 1, b, a + 1, b + 1, b], q); q += 6; }
		this.roadMesh = { P, N, C, I }; this.strip = P;
	}

	water() {
		const c = this.course, S = c.stream, lava = this.map === FIRE;
		for (let begin = 0, end; begin + 2 < S.length; begin = end) {
			for (end = begin + 1; end < S.length && !S[end][3]; ++end);
			const W = 7, n = end - begin, P = [], C = [], I = []; let along = 0;
			for (let i = begin; i < end; ++i) {
				const a = S[max(begin, i - 1)], b = S[min(end - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / l, ry = (b[0] - a[0]) / l, steep = clamp((a[2] - b[2]) / l * 1.4 - 0.1, 0, 1), wide = c.streamWidth + 2.2;
				if (i > begin) along += hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1], S[i][2] - S[i - 1][2]);
				for (let k = 0; k < W; ++k) { const o = k / (W - 1) * 2 - 1; P.push(S[i][0] + rx * o * wide, S[i][1] + ry * o * wide, S[i][2] + (lava ? 0.25 : 0)); C.push(along, o, steep, pow(abs(o), 8)); }
			}
			for (let r = 0; r + 1 < n; ++r) for (let k = 0; k < W - 1; ++k) { const a = r * W + k; I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
			this.waters.push({ P: new Float32Array(P), C: new Float32Array(C), I: new Uint32Array(I), lava, sea: false });
		}
		if (this.map !== COAST) return;
		const P = [], C = [], I = [], nx = 160, xs = i => { const t = i / nx * 2 - 1; return Math.sign(t) * (abs(t) * 500 + pow(abs(t), 5) * 7000); }, W = 26;
		for (let i = 0; i <= nx; ++i) for (let k = 0; k < W; ++k) { const x = xs(i), out = k < 8 ? k * 2.5 : 20 + pow((k - 8) / (W - 9), 3) * 7500, y = shore(x) + 7 - out; P.push(x, y, 0); C.push(0, 0, 0, abs(x) < 520 ? exp(-max(0, out - 5) / 7) : 0); }
		for (let i = 0; i < nx; ++i) for (let k = 0; k < W - 1; ++k) { const a = i * W + k; I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
		this.waters.push({ P: new Float32Array(P), C: new Float32Array(C), I: new Uint32Array(I), lava: false, sea: true });
	}

	bridges() {
		const c = this.course, s = this.solids, m = this.map, rand = new Rand(3), wood = m === FIRE ? { c: [0.16, 0.14, 0.13], r: 0.5, m: 0.8 } : { c: [0.2, 0.13, 0.08], k: 3 }, metal = { c: [0.42, 0.44, 0.46], r: 0.45, m: 0.6 }, none = {};
		const at = (i, off, up) => { const p = c.place(i), a = c.place(i - 0.4), b = c.place(i + 0.4), l = hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * off, p[1] + (b[0] - a[0]) / l * off, p[2] + up]; };
		for (let i = 0; i < c.n; ++i) {
			if (c.bridge(i) && c.bridge(i + 0.99)) {
				for (let k = 0; k < 6; ++k) { const q = i + (k + 0.5) / 6, slack = rand.range(-0.06, 0.06), low = rand.range(-0.5, 0.5) / 100; s.beam(at(q, -4.05 + slack, -0.015 + low), at(q, 4.05 + slack, -0.015 + low), 0.315, 0.10, wood); }
				for (const o of [-2.7, 0, 2.7]) s.beam(at(i, o, -0.28), at(i + 1, o, -0.28), 0.32, 0.42, wood);
				for (const o of [-3.95, 3.95]) {
					s.beam(at(i, o, 0.10), at(i + 1, o, 0.10), 0.22, 0.20, wood); s.beam(at(i, o, 0.62), at(i + 1, o, 0.62), 0.09, 0.17, wood); s.beam(at(i, o, 1.05), at(i + 1, o, 1.05), 0.12, 0.15, wood);
					s.beam(at(i, o * 1.02, -0.5), at(i, o * 1.02, 1.16), 0.17, 0.17, wood); const e = o + (o < 0 ? -0.2 : 0.2); s.beam(at(i - 0.1, e, 0.7), at(i + 1.1, e, 0.7), 0.5, 1.8, none, WALL);
				}
				if (!c.bridge(i - 1) || !c.bridge(i + 1.99)) { const q = c.bridge(i - 1) ? i + 0.98 : i + 0.02; for (let k = 0; k < 5; ++k) s.beam(at(q, -7.6, -0.36 - k * 0.42), at(q, 7.6, -0.36 - k * 0.42), 0.35, 0.40, wood); }
				if (i % 3 === 0) {
					const lows = [-1, 1].map(side => { const top = at(i, side * 2.9, -0.5), foot = at(i, side * 3.86, 0), bed = c.ground(foot[0], foot[1]) - 0.6, e = at(i, side * (2.9 + 0.16 * max(0.6, top[2] - bed)), 0); s.beam([e[0], e[1], bed], top, 0.30, 0.30, wood); return bed; });
					s.beam(at(i, -3.7, -0.62), at(i, 3.7, -0.62), 0.34, 0.34, wood); const z = at(i, 0, 0)[2], bottom = max(...lows) + 0.8;
					for (let d = z - 0.9; d - bottom > 1.6; d -= 4.2) { const e = max(bottom, d - 4.2), w0 = 2.9 + 0.16 * (z - d), w1 = 2.9 + 0.16 * (z - e); s.beam(at(i, -w0, d - z), at(i, w1, e - z), 0.12, 0.20, wood); s.beam(at(i, w0, d - z), at(i, -w1, e - z), 0.12, 0.20, wood); s.beam(at(i, -w1, e - z), at(i, w1, e - z), 0.16, 0.22, wood); }
				}
				continue;
			}
			if (m !== COAST && m !== VALLEY) continue;
			for (const side of [-1, 1]) {
				const a = at(i, side * 14, 0), b = at(i, side * 20, 0); if (min(c.ground(a[0], a[1]), c.ground(b[0], b[1])) > at(i, 0, 0)[2] - 5) continue;
				const on = (q, up) => { const p = at(q, side * 5, 0); p[2] = c.ground(p[0], p[1]) + up; return p; };
				for (const [u, w, h] of [[0.68, 0.05, 0.13], [0.50, 0.05, 0.13], [0.59, 0.025, 0.10]]) s.beam(on(i, u), on(i + 1, u), w, h, metal);
				if (i % 2 === 0) { const p = at(i, side * 5.12, 0); s.put("cube", [p[0], p[1], c.ground(p[0], p[1]) + 0.3], [0.12, 0.12, 0.95], NONE, metal); }
				s.beam(on(i - 0.1, 0.6), on(i + 1.1, 0.6), 0.3, 1.6, none, WALL);
			}
		}
	}

	forest() {
		const c = this.course, m = this.map, rand = new Rand(7), snowy = this.snowy, grow = (kind, x, y, scale, sink, tilt) => { rand.next(); const yaw = rand.range(0, 2 * PI), z = c.ground(x, y) - sink; rand.next(); const o = [x, y, z, scale, yaw, (hash(round(x * 8), round(y * 8)) - 0.5) * tilt * RAD, 0.78 + 0.44 * hash(round(x * 9), round(y * 7)), 0]; (this.sprouts[kind] ??= []).push(o); return o; };
		const post = (o, thick, tall) => this.block("cylinder", [o[0], o[1], o[2] + 1.5], [thick, thick, tall], NONE, TREE);
		const grows = (x, y) => { const z = c.ground(x, y); return z > c.water(x, y) + 0.5 && abs(c.ground(x + 1, y) - z) + abs(c.ground(x, y + 1) - z) < 1.3; };
		if (m !== RED && m !== CITY && m !== SAND) for (let X = -425; X < 425; X += 5.4) for (let Y = -365; Y < 365; Y += 5.4) {
			const x = X + rand.range(-2.4, 2.4), y = Y + rand.range(-2.4, 2.4), d = c.away(x, y);
			if (d < 6.6 + 1.6 * patch(x, y, 9) || rand.next() > (d < 40 ? 0.86 : 0.62) * (0.65 + 0.5 * patch(x, y, 31)) * (snowy ? 0.62 * (1 - 0.94 * fade(22, 52, c.hills(x, y))) : 1)) continue;
			if (m === COAST && (y < shore(x) + 24 || (abs(x - 74) < 62 && y < -228) || rand.next() > 0.12 + 0.55 * fade(0.45, 0.75, patch(x, y, 47)))) continue;
			if (m === VALLEY && (c.river(x, y) < (y < -200 && y > -300 ? 17 : 9) || (x > -45 && x < 75 && y > -274 && y < -219 && rand.next() < 0.93))) continue;
			if (m === FIRE && (rand.next() > 0.30 || c.hills(x, y) > 62 || c.river(x, y) < 11)) continue;
			if (m === BLOOM && (d < 8.5 || rand.next() > 0.12 + 0.5 * fade(0.40, 0.72, patch(x, y, 41)))) continue;
			if (m === ICE && c.ground(x, y) < 1.6) continue;
			if (!snowy && !grows(x, y)) continue;
			const p = rand.next(), kind = d < 11 ? (p < 0.45 ? 3 : p < 0.8 ? 2 : 0) : p < 0.42 ? 0 : p < 0.75 ? 1 : p < 0.93 ? 2 : 3, scale = rand.range(0.78, 1.25), o = grow("tree", x, y, scale, 0.1, 3.2);
			o[7] = m === FIRE || m === BLOOM ? kind % 2 : kind;
			if (d < 45) post(o, (kind === 3 ? 0.20 : 0.42) * scale, 4);
		}
		this.kinds = m === FIRE ? ["burnt_a", "burnt_b"] : m === BLOOM ? ["cherry_a", "cherry_b"] : ["pine_a", "pine_b", "pine_c", "pine_d"];
		if (m === RED || m === SAND) {
			const flat = (x, y) => abs(c.ground(x + 1.5, y) - c.ground(x - 1.5, y)) + abs(c.ground(x, y + 1.5) - c.ground(x, y - 1.5)) < 1.5;
			for (let i = 0; i < c.n; ++i) for (const side of [-1, 1]) for (let k = 0; k < 9; ++k) {
				const s = c.at(i), off = side * (4.4 + 27 * pow(rand.next(), 1.3)), along = rand.range(-1, 1), x = s.p[0] + s.r[0] * off + s.t[0] * along, y = s.p[1] + s.r[1] * off + s.t[1] * along, d = c.away(x, y), p = rand.next();
				if (d < 4.3 || !flat(x, y)) continue;
				if (m === SAND && (p < 0.022 || rand.next() > 0.14)) continue;
				if (p < 0.022 && d > 7.5) { const o = grow(rand.next() < 0.6 ? "cactus_a" : "cactus_b", x, y, rand.range(0.75, 1.3), 0.05, 4); if (d < 45) post(o, 0.46, 3.4); }
				else if (p < 0.10 && d > 6) grow("shrub", x, y, rand.range(1.0, 2.4), 0.05, 8);
				else if (p < 0.24 && d > 6.4) this.harden("rock", grow("rock", x, y, rand.range(0.14, d > 11 ? 1.9 : 0.6), 0.05, 40), 0.85);
				else if (p < 0.24 + 0.55 * patch(x, y, 12) && p > 0.24) grow(p < 0.4 ? "grass_a" : "grass_b", x, y, rand.range(0.5, 1.1), 0.03, 10);
			}
		}
		const plants = !snowy && m !== FIRE; let X = 0, Y = 0;
		if (m !== RED && m !== SAND && m !== CITY) for (let i = 0; i < c.n; ++i) for (const side of [-1, 1]) {
			const s = c.at(i), spot = (near, far) => { const off = side * (near + (far - near) * pow(rand.next(), 1.35)), along = rand.range(-1, 1); X = s.p[0] + s.r[0] * off + s.t[0] * along; Y = s.p[1] + s.r[1] * off + s.t[1] * along; return c.away(X, Y) >= near - 0.1 && (snowy || grows(X, Y)); };
			for (let k = 0; k < (plants ? 13 : 0); ++k) if (spot(3.9, 15)) grow(rand.next() < 0.6 ? "grass_a" : "grass_b", X, Y, rand.range(0.7, 1.5), 0.03, 10);
			for (let k = 0; k < (!plants || m === BLOOM ? 0 : m === VALLEY ? 4 : m === COAST ? 1 : 2); ++k) if (spot(5.5, 20) && patch(X, Y, 14) > 0.42) grow("fern", X, Y, rand.range(0.8, 1.5), 0.03, 8);
			if (m === ICE && s.p[2] < 1.5) continue;
			if (plants && rand.next() < 0.10 && spot(6, 18)) grow("shrub", X, Y, rand.range(2.0, 3.6), 0.05, 6);
			if (rand.next() < (m === FIRE ? 0.75 : snowy ? 0.30 : 0.12) && spot(6.6, 18)) this.harden("rock", grow("rock", X, Y, rand.range(0.14, m === FIRE ? 1.7 : snowy ? 1.1 : 0.55), 0.04, 40), 0.85);
			if (rand.next() < 0.025 && spot(7, 18)) this.harden("stump", grow("stump", X, Y, rand.range(0.8, 1.3), 0.08, 6), 0.60);
		}
	}
	harden(name, o, fill) {
		const p = this.plants[name], ex = (p.high[0] - p.low[0]) / 2, ey = (p.high[2] - p.low[2]) / 2, ez = (p.high[1] - p.low[1]) / 2, r = min(ex, ey) * fill, R = r * o[3]; if (R <= 0.24) return;
		const x = (p.high[0] + p.low[0]) / 2 * o[3], y = (p.high[2] + p.low[2]) / 2 * o[3], z = ((p.high[1] + p.low[1]) / 2 + min(0, ez - r)) * o[3], s = sin(o[4]), c = cos(o[4]);
		this.block("sphere", [o[0] + x * c - y * s, o[1] + x * s + y * c, o[2] + z], [R * 2, R * 2, R * 2], NONE, ROCK);
	}

	lighthouse() {
		const s = this.solids, x = 74, y = shore(74) + 16, z = this.course.ground(x, y), white = { c: [0.80, 0.79, 0.76] }, red = { c: [0.55, 0.03, 0.02], r: 0.4 }, dark = { c: [0.03, 0.03, 0.03] }, glow = { c: [30, 24, 14], k: 1 };
		const ring = (l, up, tall, wide, shape = "cylinder", hit) => s.put(shape, [x, y, z + up + tall / 2], [wide, wide, tall], NONE, l, hit);
		ring(white, -1.5, 2.3, 8.6, "cylinder", WALL); for (let k = 0; k < 20; ++k) ring(floor(k / 4) % 2 ? red : white, 0.8 + k * 1.1, 1.12, 6.2 - k * 0.125); ring(dark, 22.8, 0.35, 5.6);
		for (let k = 0; k < 12; ++k) { const t = 2 * PI * k / 12; s.put("cylinder", [x + 2.6 * cos(t), y + 2.6 * sin(t), z + 23.7], [0.07, 0.07, 1.1], NONE, dark); s.put("cylinder", [x + 1.5 * cos(t), y + 1.5 * sin(t), z + 24.4], [0.08, 0.08, 2.6], NONE, dark); }
		ring(glow, 23.6, 1.6, 1.5); ring(dark, 25.7, 0.25, 3.5); ring(red, 25.9, 2, 3.6, "cone"); this.lamps.push([x, y, z + 24.5, 60, 9, 7.5, 5]);
	}
	volcano() {
		const c = this.course, rand = new Rand(17), s = this.solids, bottom = c.ground(0, 0) + 7, P = [0, 0, bottom], C = [0, 0, 0, 0], I = [], n = 40;
		for (let k = 0; k < n; ++k) { const t = 2 * PI * k / n; P.push(29 * cos(t), 29 * sin(t), bottom); C.push(29 * cos(t), sin(t) * 0.9, 0, 0); I.push(0, 1 + k, 1 + (k + 1) % n); }
		this.waters.push({ P: new Float32Array(P), C: new Float32Array(C), I: new Uint32Array(I), lava: true, sea: false }); this.smoke = [0, 0, bottom + 10];
		for (let k = 0; k < 30; ++k) { rand.next(); rand.next(); rand.next(); }
		this.lamps.push([0, 0, bottom + 24, 170, 40, 11, 2]);
		for (let i = 0; i < c.n; ++i) if (c.bridge(i) && !c.bridge(i - 1)) for (const side of [-1, 1]) { const p = this.beside(i + 2, side * 8).p; this.lamps.push([p[0], p[1], c.at(i + 2).p[2] + 1.5, 30, 9, 2.4, 0.35]); }
		const dark = { c: [0.030, 0.027, 0.026], r: 0.75 };
		for (let i = 12; i < c.n; i += 5) for (const side of [-1, 1]) {
			if (rand.next() > 0.30) continue; const q = this.beside(i, side * rand.range(8, 17)); if (c.away(q.p[0], q.p[1]) < 7.4 || c.river(q.p[0], q.p[1]) < 9) continue;
			for (let k = 0; k < 4; ++k) { const tall = rand.range(0.8, 3.6), wide = rand.range(0.5, 1.0), r = turn(rand.range(-9, 9), rand.range(0, 90), rand.range(-9, 9)), x = rand.range(-0.9, 0.9), y = rand.range(-0.9, 0.9); s.near("cube", q, [x, y, tall * 0.35], [wide, wide, tall], dark, WALL, r); }
		}
	}
	city() {
		const c = this.course, rand = new Rand(41), s = this.solids, NX = 300, NY = 260, free = new Float32Array(NX * NY);
		for (let j = 0; j < NY; ++j) for (let i = 0; i < NX; ++i) free[j * NX + i] = c.away(i * 3 - 450, j * 3 - 390);
		const room = (x, y) => free[clamp(round((y + 390) / 3), 0, NY - 1) * NX + clamp(round((x + 450) / 3), 0, NX - 1)];
		const house = { c: [0.2, 0.2, 0.2], k: 2 }, dark = { c: [0.03, 0.03, 0.033] }, neon = [[0.08, 5, 7], [8, 0.12, 1.5], [8, 2.4, 0.10], [0.15, 6, 0.7], [3.2, 0.3, 8]].map(q => ({ c: q.map(v => v * 0.55), k: 1 })), taken = [];
		for (let t = 0; t < 16000; ++t) {
			const big = t < 6000 ? 1 : t < 11000 ? 0.72 : 0.5, hx = round(rand.range(9, 15) * big), hy = round(rand.range(9, 15) * big), x = round(rand.range(-425, 425)), y = round(rand.range(-355, 355)); if (room(x, y) < 10) continue;
			let fits = true; for (let a = -1; a <= 1.01 && fits; a += 0.25) fits = min(room(x + a * hx, y - hy), room(x + a * hx, y + hy), room(x - hx, y + a * hy), room(x + hx, y + a * hy)) > 10.2;
			for (let k = 0; k < taken.length && fits; ++k) { const q = taken[k]; fits = !(x - hx - 1 <= q[2] && x + hx + 1 >= q[0] && y - hy - 1 <= q[3] && y + hy + 1 >= q[1]); } if (!fits) continue;
			taken.push([x - hx, y - hy, x + hx, y + hy]); const near = room(x, y) - min(hx, hy), tall = (rand.next() < 0.18 ? rand.range(60, 115) : rand.range(16, 52)) * sqrt(big), z = c.ground(x, y) - 3;
			s.put("cube", [x, y, z + tall / 2], [hx * 2, hy * 2, tall], NONE, house, WALL); if (tall > 40) s.put("cube", [x, y, z + tall + 4], [hx * 1.2, hy * 1.2, 8], NONE, house); s.put("cube", [x + hx * 0.3, y - hy * 0.2, z + tall + 0.8], [3.2, 2.4, 1.6], NONE, dark);
			if (near > 16) continue;
			for (let f = 0; f < 4; ++f) {
				const ox = [1, -1, 0, 0][f], oy = [0, 0, 1, -1][f], ax = -oy, ay = ox, wx = x + ox * hx, wy = y + oy * hy, half = abs(ax) * hx + abs(ay) * hy; if (room(wx + ox * 3, wy + oy * 3) > 13 || rand.next() < 0.18) continue;
				const T = [[ox, oy, 0], [ax, ay, 0], [0, 0, 1]], put = (l, side, up, off, size) => s.put("cube", [wx + ax * side + ox * off, wy + ay * side + oy * off, z + 3 + up], size, T, l), hue = neon[rand.whole(0, 4)], other = neon[rand.whole(0, 4)];
				put(hue, 0, 4.3, 0.15, [0.12, half * 1.7, 0.16]); if (tall > 24 && rand.next() < 0.5) for (const e of [-1, 1]) put(other, e * half * 0.97, tall / 2 + 0.5, 0.12, [0.10, 0.12, tall - 9]);
				const side = rand.range(-0.7, 0.7) * half, high = min(tall - 9, rand.range(7, 14));
				if (high > 6) { put(dark, side, high, 0.9, [1.5, 0.35, 6.4]); for (let k = 0; k < 5; ++k) for (const q of [-0.2, 0.2]) { const o = rand.range(-0.12, 0.12), a = rand.range(0.5, 1.0), b = rand.range(0.25, 0.75); put(other, side + q, high + 2.4 - k * 1.2, 0.9 + o, [a, 0.05, b]); } }
				if (rand.next() < 0.35 && tall > 14) { const q = -side * 0.5, w = min(half * 1.1, 7), u = rand.range(6.5, 9); put(dark, q, u, 0.2, [0.3, w, 2.6]); for (const e of [-1, 1]) { put(hue, q, u + e * 1.25, 0.38, [0.08, w, 0.09]); put(hue, q + e * w / 2, u, 0.38, [0.08, 0.09, 2.5]); } for (let k = 0; k < 6; ++k) put(other, q + (k - 2.5) * w / 7, u, 0.38, [0.08, w / 11, rand.range(0.7, 1.5)]); }
			}
		}
		for (let k = 0; k < 420; ++k) { const t = rand.next() * 2 * PI, far = (1.06 + 1.5 * rand.next() ** 2) / max(abs(cos(t)) / 440, abs(sin(t)) / 380), tall = rand.range(22, 70) + 130 * pow(rand.next(), 5); s.put("cube", [cos(t) * far, sin(t) * far, tall / 2 - 6], [rand.range(16, 34), rand.range(16, 34), tall], NONE, house); }
		const paint = { c: [0.55, 0.55, 0.52] }, stone = { c: [0.20, 0.195, 0.19], r: 0.85 }, bulb = { c: [16, 11.5, 6.5], k: 1 }, pole = { c: [0.05, 0.052, 0.055], r: 0.5, m: 0.5 }; let next = 10;
		for (let i = 0; i < c.n; ++i) {
			const a = c.at(i), b = c.at(i + 1); if (i % 4 < 2 && abs(a.bend) < 1 / 60) s.beam([a.p[0], a.p[1], a.p[2] + 0.030], [b.p[0], b.p[1], b.p[2] + 0.030], 0.14, 0.03, paint);
			for (const side of [-1, 1]) s.beam([a.p[0] + a.r[0] * side * 4.05, a.p[1] + a.r[1] * side * 4.05, a.p[2] - 0.02], [b.p[0] + b.r[0] * side * 4.05, b.p[1] + b.r[1] * side * 4.05, b.p[2] - 0.02], 0.28, 0.16, stone);
			if (i !== next || i > c.n - 8) continue; next += 17; const side = floor(i / 17) % 2 ? 1 : -1, q = this.beside(i, side * 6.2); if (c.away(q.p[0], q.p[1]) < 5.6) { next = i + 2; continue; }
			s.near("cylinder", q, [0, 0, 3.4], [0.16, 0.16, 7.2], pole, TREE); s.near("cube", q, [0, -side, 6.95], [0.14, 2.3, 0.12], dark); s.near("cube", q, [0, -side * 1.8, 6.86], [0.26, 0.75, 0.07], bulb);
			const e = this.beside(i, side * 4.4).p; this.lamps.push([e[0], e[1], q.p[2] + 6.5, 26, 8.5, 6.2, 3.6]);
		}
	}
	lake() {
		const c = this.course, rand = new Rand(29), s = this.solids, ice = { c: [0.34, 0.56, 0.66], r: 0.12 }, heap = { c: [0.80, 0.84, 0.90], r: 0.8 };
		for (let i = 10; i < c.n; i += 3) { if (c.at(i).p[2] > 1) continue; const bend = c.at(i).bend; for (const side of [-1, 1]) {
			const outer = bend * side < -1 / 60; if (rand.next() > (outer ? 0.75 : 0.22)) continue; const q = this.beside(i, side * rand.range(6.8, outer ? 8.5 : 16)); if (c.away(q.p[0], q.p[1]) < 6.3) continue;
			s.near("sphere", q, [0, 0, 0], [2.9, 2.3, 0.7], heap); for (let k = 0; k < 3; ++k) { const l = rand.range(0.7, 1.9), x = rand.range(-0.9, 0.9), y = rand.range(-0.6, 0.6), w = rand.range(0.5, 1.2), h = rand.range(0.3, 0.6), r = turn(rand.range(-55, 55), rand.range(0, 360), rand.range(-20, 20)); s.near("cube", q, [x, y, 0.25], [l, w, h], ice, null, r); }
			this.block("sphere", [q.p[0], q.p[1], q.p[2] + 0.15], [1.9, 1.9, 1.9], NONE, ROCK);
		} }
	}
	dunes() {
		const c = this.course, rand = new Rand(53), s = this.solids, stone = { c: [0.47, 0.32, 0.18], r: 0.9 }, pale = { c: [0.52, 0.37, 0.22], r: 0.9 };
		const pyramid = (x, y, half, yaw) => { const low = c.hills(x, y) - 8, r = turn(0, yaw, 0); for (let k = 0; k < round(half / 1.5); ++k) { const w = 2 * (half - k * 1.5); s.put("cube", [x, y, low + (k + 0.5) * 1.95], [w, w, 1.95], r, stone, k < 12 && abs(x) < 430 ? WALL : null); } };
		let best = [0, 0], room = 0; for (let x = -250; x <= 250; x += 12) for (let y = -200; y <= 200; y += 12) { const d = c.away(x, y); if (d > room) { room = d; best = [x, y]; } }
		pyramid(...best, min(54, (room - 14) / 1.42), 12); pyramid(620, 260, 115, 8); pyramid(780, -40, 78, 8); pyramid(-690, -240, 95, 20); pyramid(-180, 640, 88, 30);
		for (let i = 30; i < c.n - 10; i += 9) { if (sin(i * 0.021) < 0.35) continue; for (const side of [-1, 1]) {
			const q = this.beside(i, side * 8.2); if (c.away(q.p[0], q.p[1]) < 7.6 || rand.next() < 0.2) continue; const tall = rand.next() < 0.4 ? rand.range(1.2, 3) : 6.4; s.near("cube", q, [0, 0, 0.15], [1.7, 1.7, 0.9], stone, WALL);
			for (let up = 0.6; up < tall; up += 1) { const x = rand.range(-0.03, 0.03), y = rand.range(-0.03, 0.03); rand.next(); s.near("cylinder", q, [x, y, up + 0.5], [1.15 - up * 0.03, 1.15 - up * 0.03, 0.97], pale, up < 2 ? WALL : null); }
			if (tall > 6) s.near("cube", q, [0, 0, 7], [1.8, 1.8, 0.7], stone); else { const x = rand.range(-1.5, 1.5); s.near("cylinder", q, [x, side * 2.6, 0.35], [1.05, 1.05, 2.6], pale, null, turn(90, rand.range(0, 180), 0)); }
		} }
	}
	blossom() {
		const c = this.course, s = this.solids, red = { c: [0.50, 0.045, 0.018], r: 0.45 }, black = { c: [0.022, 0.020, 0.020] }, stone = { c: [0.26, 0.265, 0.25], r: 0.9 }, glow = { c: [7.5, 4.2, 1.6], k: 1 }, pale = { c: [0.62, 0.58, 0.50], r: 0.8 };
		for (let i = 60; i < c.n - 20; ++i) {
			const g = (i - 60) % 190; if (g < 1 || (g < 24 && (i - 60) % 8 === 0 && i > 400 && i < 700)) {
				if (abs(c.at(i).bend) > 1 / 45) continue; const q = this.beside(i, 0);
				for (const side of [-1, 1]) { const p = { p: this.beside(i, side * 5.3).p, yaw: q.yaw }; s.near("cylinder", p, [0, 0, 2.9], [0.46, 0.46, 7], red, TREE, turn(0, 0, -side * 2)); s.near("cylinder", p, [0, 0, 0.2], [0.72, 0.72, 0.7], black); s.near("cube", q, [0, side * 3.6, 6.55], [0.50, 7.6, 0.42], red, null, turn(0, 0, -side * 3)); s.near("cube", q, [0, side * 3.7, 6.88], [0.68, 7.9, 0.24], black, null, turn(0, 0, -side * 3)); }
				s.near("cube", q, [0, 0, 5.35], [0.30, 11.6, 0.38], red); s.near("cube", q, [0, 0, 5.95], [0.24, 0.9, 0.9], black);
			}
			if (i % 26) continue; for (const side of [-1, 1]) {
				const q = this.beside(i, side * 6.6); if (c.away(q.p[0], q.p[1]) < 6) continue; const box = (z, a, h, l = stone, hit) => s.near("cube", q, [0, 0, z], [a, a, h], l, hit);
				box(0.10, 0.85, 0.5, stone, WALL); box(0.80, 0.34, 1.0); box(1.36, 0.72, 0.14); box(1.62, 0.36, 0.36, glow); for (const a of [-0.22, 0.22]) for (const b of [-0.22, 0.22]) s.near("cube", q, [a, b, 1.62], [0.09, 0.09, 0.40], stone); box(1.90, 1.0, 0.16); box(2.05, 0.55, 0.18); this.lamps.push([q.p[0], q.p[1], q.p[2] + 1.7, 12, 4.4, 2.4, 0.9]);
			}
		}
		let best = [0, 0], room = 0; for (let x = -260; x <= 260; x += 12) for (let y = -220; y <= 220; y += 12) { const d = c.away(x, y); if (d > room && d < 75) { room = d; best = [x, y]; } }
		const z = c.ground(...best), at = (x, y, u) => [best[0] + x, best[1] + y, z + u], put = (l, p, w, d, h, hit) => s.put("cube", p, [w, d, h], NONE, l, hit); put(stone, at(0, 0, -1), 17, 17, 5, WALL);
		for (let k = 0; k < 5; ++k) { const w = 9.5 - k * 1.15, u = 1.5 + k * 5; put(pale, at(0, 0, u + 1.9), w, w, 3.8); put(glow, at(0, 0, u + 1.7), w + 0.06, w * 0.22, 1.5); put(glow, at(0, 0, u + 1.7), w * 0.22, w + 0.06, 1.5); for (const a of [-1, 1]) for (const b of [-1, 1]) put(red, at(a * w / 2, b * w / 2, u + 1.9), 0.5, 0.5, 3.9); for (let l = 0; l < 4; ++l) put(black, at(0, 0, u + 3.95 + l * 0.32), w + 4.6 - l * 1.35, w + 4.6 - l * 1.35, 0.33); }
		put(black, at(0, 0, 30.5), 0.3, 0.3, 8);
	}
	signs() {
		const c = this.course, s = this.solids, dark = { c: [0.02, 0.02, 0.02] }, pale = { c: [0.72, 0.72, 0.70] }, yellow = { c: [0.90, 0.50, 0.01] }, red = { c: [0.65, 0.02, 0.01] }, amber = { c: [14, 5.5, 0.25], k: 1 }, name = { c: [7, 7, 6.6], k: 1 };
		for (let i = 4; i < c.n; ++i) {
			if (c.bridge(i) || c.bridge(i - 1)) continue; const bend = c.at(i).bend, tight = abs(bend) > 1 / 26;
			if (i % (tight ? 4 : 9) === 0) for (const side of [-1, 1]) { const q = this.beside(i, side * 4.7); s.near("cube", q, [0, 0, 0.35], [0.07, 0.07, 0.8], pale); s.near("cube", q, [0, 0, 0.66], [0.08, 0.08, 0.12], side < 0 ? red : yellow); }
			if (tight && i % 5 === 0) {
				const out = bend > 0 ? -1 : 1, q = this.beside(i, out * 6.3); q.yaw += out * 35 * RAD; s.near("cube", q, [0, 0, 1.15], [0.06, 1.5, 0.8], yellow);
				for (const a of [-0.62, 0.62]) { s.near("cube", q, [0, a, 1.60], [0.10, 0.20, 0.10], dark); s.near("cube", q, [-0.02, a, 1.72], [0.12, 0.16, 0.16], amber); } for (const a of [-0.55, 0.55]) s.near("cube", q, [0.05, a, 0.4], [0.06, 0.07, 1.0], dark);
				for (const a of [-0.36, 0, 0.36]) for (const h of [-1, 1]) s.near("cube", q, [-0.04, a + out * 0.02, 1.15 + h * 0.13], [0.03, 0.09, 0.36], dark, null, turn(0, 0, h * out * 38));
			}
		}
		const g = this.beside(6, 0), box = (l, m, z, hit) => s.near("cube", g, m, z, l, hit);
		for (const side of [-1, 1]) { box(dark, [0, side * 5.2, 2.6], [0.7, 0.7, 6.4], TREE); box(pale, [-0.36, side * 5.2, 2.6], [0.05, 0.34, 6]); box(amber, [-0.2, side * 5.2, 6.75], [0.3, 0.3, 0.3]); }
		box(dark, [0, 0, 5.7], [0.6, 11.1, 1.7]); box(pale, [-0.31, 0, 4.92], [0.05, 10.6, 0.07]); box(pale, [-0.31, 0, 6.48], [0.05, 10.6, 0.07]);
		[["1111", "1000", "1000", "1110", "1000", "1000", "1000"], Array(7).fill("0110"), ["1001", "1101", "1101", "1011", "1011", "1001", "1001"], Array(7).fill("0110"), ["1111", "1000", "1000", "1111", "0001", "0001", "1111"], ["1001", "1001", "1001", "1111", "1001", "1001", "1001"]].forEach((l, L) => l.forEach((row, r) => [...row].forEach((v, k) => { if (v === "1") box(name, [-0.33, -3.75 + L * 1.32 + k * 0.24, 6.27 - r * 0.19], [0.06, 0.21, 0.16]); })));
		for (let k = 0; k < 14; ++k) for (let r = 0; r < 2; ++r) box((k + r) % 2 ? pale : dark, [r * 0.5 - 0.25, -3.25 + k * 0.5, 0.045], [0.5, 0.5, 0.022]);
	}
}
