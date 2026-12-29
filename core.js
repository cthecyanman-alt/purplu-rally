// Tracks and driving, the same as RallyCore/Course.h and RallyCore/VehicleSim.h in the PC game.
// Metres, X forward, Y right, Z up. When one side changes, change the other as well (Web/test.html compares them).
const { sin, cos, abs, exp, sqrt, min, max, floor, ceil, pow, atan2, atan, tan, hypot, PI } = Math;
export const clamp = (v, a, b) => max(a, min(v, b));
export const mix = (a, b, t) => a + (b - a) * t;
export const fade = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const patch = (x, y, s) => 0.5 + 0.25 * (sin(x / s + 1.3 * sin(y / s * 0.7)) + sin(y / s * 1.1 + 1.7 * sin(x / s * 0.6)));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => hypot(a[0], a[1], a[2]), unit = a => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 0, 0]; };

// The random numbers of Unreal, so every tree stands in the same place as in the PC game.
const bits = new DataView(new ArrayBuffer(4));
export class Rand {
	constructor(seed) { this.s = seed >>> 0; }
	next() { this.s = (Math.imul(this.s, 196314165) + 907633515) >>> 0; bits.setUint32(0, 0x3F800000 | (this.s >>> 9)); return bits.getFloat32(0) - 1; }
	range(a, b) { return a + (b - a) * this.next(); }
	whole(a, b) { return a + floor(this.next() * (b - a + 1)); }
}

export const MAPS = ["PINEWOOD", "SNOW PEAK", "RED CANYON", "WATERFALL VALLEY", "COAST ROAD", "VOLCANO", "NEON CITY", "FROZEN LAKE", "GIANT DUNES", "BLOSSOM HILLS"];
export const [PINE, SNOW, RED, VALLEY, COAST, FIRE, CITY, ICE, SAND, BLOOM] = MAPS.map((_, i) => i);
export const HALF = 3.4, SPACING = 2;
const spline = (a, b, c, d, t) => { const o = [0, 0, 0]; for (let k = 0; k < 3; ++k) o[k] = (b[k] * 2 + (c[k] - a[k]) * t + (a[k] * 2 - b[k] * 5 + c[k] * 4 - d[k]) * t * t + (b[k] * 3 - a[k] - c[k] * 3 + d[k]) * t * t * t) * 0.5; return o; };
export const shore = x => -288 + 9 * sin(x * 0.021 + 1.0) + 4 * sin(x * 0.061) - 24 * exp(-(x - 72) * (x - 72) / 1500);
const bendOf = (a, b, c) => {
	const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], wx = c[0] - a[0], wy = c[1] - a[1];
	const p = sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy) * (wx * wx + wy * wy));
	return p > 1e-9 ? 2 * (ux * vy - uy * vx) / p : 0;
};

export class Course {
	constructor(map, tracks) {
		this.map = map;
		this.roadGrip = { [SNOW]: 0.82, [VALLEY]: 0.93, [ICE]: 0.62, [SAND]: 0.92, [CITY]: 1.05 }[map] ?? 1;
		this.stream = []; this.fall = [0, 0, 0]; this.fallHeight = 0; this.streamWidth = 0; this.sea = map === COAST ? 0 : -1e9;
		this.cornerGrip = 5.5; this.brakeGrip = 6.5;
		const river = (P, w, b) => this.river1(P, w, b);
		if (map === PINE) river(tracks.PineRiver, 4.5, 2.6);
		if (map === VALLEY) river(tracks.ValleyRiver, 6.5, 2.4);
		if (map === FIRE) { for (const k of ["LavaA", "LavaB", "LavaC"]) river(tracks[k], 4.2, 1.5); this.fallHeight = 0; }
		const [P, scale, smooth, level] = [[tracks.Pine, 0.82, 8, 160], [tracks.Snow, 1, 30, 4500], [tracks.Red, 1, 24, 160], [tracks.Valley, 1, 16, 160], [tracks.Coast, 1, 20, 160], [tracks.Fire, 1, 26, 200], [tracks.City, 1, 5, 160], [tracks.Ice, 1, 30, 260], [tracks.Sand, 1, 30, 84], [tracks.Bloom, 1, 26, 130]][map];
		const n = P.length, at = j => [P[(j + n) % n][0] * scale, P[(j + n) % n][1] * scale, 0], dense = [], along = [0];
		for (let i = 0; i < n; ++i) for (let k = 0; k < 100; ++k) dense.push(spline(at(i - 1), at(i), at(i + 1), at(i + 2), k / 100));
		for (let i = 0; i < dense.length; ++i) along.push(along[i] + len(sub(dense[(i + 1) % dense.length], dense[i])));
		this.length = along[along.length - 1];
		const count = this.n = floor(this.length / SPACING);
		const X = new Float64Array(count), Y = new Float64Array(count), Z = new Float64Array(count);
		for (let i = 0, k = 0; i < count; ++i) {
			const d = this.length * i / count;
			while (along[k + 1] < d) ++k;
			const t = (d - along[k]) / (along[k + 1] - along[k]), b = dense[(k + 1) % dense.length];
			X[i] = dense[k][0] * (1 - t) + b[0] * t; Y[i] = dense[k][1] * (1 - t) + b[1] * t;
		}
		this.even(X, smooth); this.even(Y, smooth);
		for (let i = 0; i < count; ++i) Z[i] = this.hills(X[i], Y[i]);
		this.even(Z, level);
		this.X = X; this.Y = Y; this.Z = Z;
		this.s = Array.from({ length: count }, (_, i) => ({ p: [X[i], Y[i], Z[i]], offset: 0, speed: 0, lineBend: 0 }));
		this.length = 0;
		for (let i = 0; i < count; ++i) this.length += len(sub(this.at(i + 1).p, this.s[i].p));
		for (let i = 0; i < count; ++i) { const s = this.s[i]; s.t = unit(sub(this.at(i + 1).p, this.at(i - 1).p)); s.r = unit([-s.t[1], s.t[0], 0]); }
		for (let i = 0; i < count; ++i) this.s[i].bend = bendOf(this.at(i - 2).p, this.s[i].p, this.at(i + 2).p);
		// Which samples lie near a place, on a 20 m grid. Only makes the search quicker.
		this.cells = new Map();
		for (let i = 0; i < count; ++i) { const k = this.key(X[i], Y[i]); (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push(i); }
		this.close = new Map();
		this.bridges = new Uint8Array(count);
		for (let i = 0; i < count && this.stream.length; ++i)
			for (let a = -5; a <= 5; a += 2.5) {
				const s = this.s[i], x = s.p[0] + s.r[0] * a, y = s.p[1] + s.r[1] * a;
				if (this.carve(x, y, 1e9) < s.p[2] - 0.9) for (let k = -1; k <= 1; ++k) this.bridges[(i + k + count) % count] = 1;
			}
		this.buildLine();
		this.setLevel(0);
	}
	key(x, y) { return (floor(x / 20) + 500) * 1000 + floor(y / 20) + 500; }
	at(i) { const n = this.n; return this.s[((i % n) + n) % n]; }
	line(i) { const s = this.at(i); return add(s.p, mul(s.r, s.offset)); }
	place(i) { const k = floor(i); return spline(this.at(k - 1).p, this.at(k).p, this.at(k + 1).p, this.at(k + 2).p, i - k); }
	nearest(p, hint = -1, span = 40) {
		const n = this.n, from = hint < 0 ? 0 : hint - span, to = hint < 0 ? n - 1 : hint + span;
		let best = 0, least = 1e18;
		for (let i = from; i <= to; ++i) { const k = ((i % n) + n) % n, dx = this.X[k] - p[0], dy = this.Y[k] - p[1], q = dx * dx + dy * dy; if (q < least) { least = q; best = k; } }
		return best;
	}
	bridge(i) { const n = this.n, k = floor(i); return !!(this.bridges[((k % n) + n) % n] || this.bridges[(((k + 1) % n) + n) % n]); }
	// How far the middle of the river is, and how high the water is there (in riverLevel).
	river(x, y) {
		let best = 1e18, h = -1e9; const S = this.stream;
		for (let i = 0; i + 1 < S.length; ++i) {
			const a = S[i], b = S[i + 1];
			if (b[3]) continue;
			const ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy), 0, 1), dx = a[0] + ux * t - x, dy = a[1] + uy * t - y, q = dx * dx + dy * dy;
			if (q < best) { best = q; h = a[2] + (b[2] - a[2]) * t; }
		}
		this.riverLevel = h;
		return sqrt(best);
	}
	carve(x, y, land) { if (!this.stream.length) return land; const off = this.river(x, y); return min(land, this.riverLevel - 1.6 + max(0, off - this.streamWidth) * 0.8); }
	water(x, y) { return this.stream.length && this.river(x, y) < this.streamWidth + 4 ? this.riverLevel : this.sea; }
	hills(x, y) {
		switch (this.map) {
			case SNOW: return 95 * exp(-pow(hypot(x - 118, y - 52) / 175, 1.35)) + 46 * exp(-pow(hypot(x + 205, y + 92) / 110, 1.6)) + 7 * sin(x * 0.021 + 0.4) * cos(y * 0.024 - 0.7) + 4.5 * sin(x * 0.047 - y * 0.031 + 1.2) + 1.6 * sin(x * 0.11 + 1) * sin(y * 0.097);
			case VALLEY: { const t = clamp((-292 + 14 * sin(x * 0.021 + 1) + 6 * sin(x * 0.06) - y) / 9, 0, 1); return 36 * t * t * (3 - 2 * t) + 9 * sin(x * 0.0095 + 1.4) * cos(y * 0.010 + 0.5) + 3.6 * sin(x * 0.021 + y * 0.018 + 0.3) + 1.2 * sin(x * 0.05 + 0.6) * sin(y * 0.055) - 0.012 * (clamp(y, -400, 400) + 230); }
			case COAST: {
				const i = y - shore(x) + 1.6 * sin(x * 0.21 + 1.3 * sin(x * 0.09)), t = clamp(i / 9, 0, 1);
				return -12 + (24 + 0.055 * clamp(i, 0, 620) + clamp(i / 90, 0, 1) * (8 * sin(x * 0.011 + 0.4) * cos(y * 0.012 + 0.9) + 3.4 * sin(x * 0.022 - y * 0.02 + 2)) + 1.1 * sin(x * 0.047 + 1) * sin(y * 0.05 + 0.4) + 12) * t * t * (3 - 2 * t);
			}
			case FIRE: {
				const r = hypot(x, y * 1.12) + 5 * sin(atan2(y, x) * 9) + 3 * sin(x * 0.09) * cos(y * 0.08), c = clamp((122 - r) / 92, 0, 1), k = clamp((33 - r) / 13, 0, 1);
				return 50 * exp(-r * r / 62000) + 88 * c * c * (3 - 2 * c) - 26 * k * k * (3 - 2 * k) + 3.4 * sin(x * 0.024 + 0.8) * cos(y * 0.026) + 1.3 * sin(x * 0.061 - y * 0.049 + 1);
			}
			case CITY: return 2.2 * sin(x * 0.0145 + 0.6) * cos(y * 0.0135 - 0.4);
			case ICE: {
				const r = hypot(x / 1.25, y) + 16 * sin(atan2(y, x) * 4 + 1) + 7 * sin(x * 0.043) * cos(y * 0.047), t = clamp((r - 226) / 190, 0, 1), i = clamp((52 - hypot(x - 20, y + 10)) / 40, 0, 1);
				return t * t * (3 - 2 * t) * (24 + 6 * sin(x * 0.026 + 0.5) * cos(y * 0.024) + 2 * sin(x * 0.07 + y * 0.05)) + 11 * i * i * (3 - 2 * i);
			}
			case SAND: { const u = x * 0.041 + y * 0.017 + 1.1 * sin(y * 0.012 + 0.4), v = y * 0.034 - x * 0.012 + 0.9 * sin(x * 0.015); return 11.5 * pow(0.5 + 0.5 * sin(u + 0.55 * cos(u)), 1.7) + 6.5 * pow(0.5 + 0.5 * sin(v + 0.5 * cos(v) + 1), 1.8); }
			case BLOOM: { const h = 13 * sin(x * 0.0145 + 0.5) * cos(y * 0.0150 - 0.6) + 5.5 * sin(x * 0.027 - y * 0.021 + 1.4) + 1.2 * sin(x * 0.06) * sin(y * 0.055 + 1), s = h / 3.2, w = floor(s), t = clamp((s - w - 0.55) / 0.45, 0, 1); return 3.2 * (w + 0.35 * (s - w) + 0.65 * t * t * (3 - 2 * t)); }
			case RED: return 7 * sin(x * 0.012 + 0.9) * cos(y * 0.013 - 0.3) + 3.5 * sin(x * 0.024 - y * 0.019 + 0.4) + sin(x * 0.06 + 1) * sin(y * 0.052);
		}
		return 7.0 * sin(x * 0.0105 + 0.6) * cos(y * 0.0120 - 0.4) + 3.2 * sin(x * 0.023 - y * 0.017 + 1.1) + 1.1 * sin(x * 0.051 + 2.0) * sin(y * 0.047 + 0.7);
	}
	wall(x, y, d) {
		if (this.map !== RED) return 0;
		const wander = 0.5 + 0.28 * sin(x * 0.041 + 1.7 * sin(y * 0.023)) + 0.22 * sin(y * 0.057 - 1.3 * sin(x * 0.031) + 2), gully = 0.6 * sin(x * 0.19 + 2 * sin(y * 0.11)) + 0.6 * sin(y * 0.23 + 1.5 * sin(x * 0.13)), i = d - 11.5 - 13 * wander - gully;
		if (i <= 0) return 0;
		const steps = min(4.6, i / 7.5) + 0.10 * gully * min(1, i / 8), whole = floor(max(0, steps)), part = max(0, steps) - whole, r = clamp(part / 0.66, 0, 1);
		return 10.5 * (whole + r * r * (3 - 2 * r) * 0.93 + 0.07 * part) * (0.86 + 0.14 * sin(x * 0.017 - y * 0.013));
	}
	// Height of the ground with the road cut in. The distance to the road is left in .off
	ground(x, y) {
		// Everything within 80 m of this 20 m square, remembered for the next question.
		const k = this.key(x, y); let near = this.close.get(k);
		if (!near) {
			const cx = floor(x / 20), cy = floor(y / 20); near = [];
			for (let a = -5; a <= 5; ++a) for (let b = -5; b <= 5; ++b) { const c = this.cells.get((cx + a + 500) * 1000 + cy + b + 500); if (c) near.push(...c); }
			this.close.set(k, near = Int32Array.from(near));
		}
		let w = 0, h = 0, q0 = 1e18; const X = this.X, Y = this.Y, Z = this.Z;
		for (let j = 0; j < near.length; ++j) {
			const i = near[j], dx = X[i] - x, dy = Y[i] - y, q = dx * dx + dy * dy;
			if (q < q0) q0 = q;
			if (q > 6400) continue;
			const g = 1 / ((q + 1) * (q + 1)); w += g; h += g * Z[i];
		}
		if (q0 > 6400) for (let i = 0; i < this.n; ++i) { const dx = X[i] - x, dy = Y[i] - y, q = dx * dx + dy * dy; if (q < q0) q0 = q; }
		const d = this.off = sqrt(q0), natural = this.hills(x, y) + this.wall(x, y, d);
		if (w <= 0) return this.carve(x, y, natural);
		const b = fade(0, 1, (d - 6) / ({ [SNOW]: 14, [RED]: 9, [COAST]: 11, [FIRE]: 15, [ICE]: 18, [SAND]: 13, [BLOOM]: 14 }[this.map] ?? 34));
		return this.carve(x, y, h / w * (1 - b) + natural * b);
	}
	away(x, y) { this.ground(x, y); return this.off; }
	setLevel(level) {
		this.cornerGrip = (level === 0 ? 8.5 : level === 1 ? 6.7 : 5.5) * this.roadGrip;
		this.brakeGrip = (level === 0 ? 10 : level === 1 ? 7.9 : 6.5) * this.roadGrip;
		this.buildSpeeds();
	}
	brakeAt(i, v) { const s = this.at(i), used = clamp(v * v * s.lineBend / this.cornerGrip, 0, 0.95); return max(1.5, this.brakeGrip * sqrt(1 - used * used) + 9.81 * s.t[2]); }
	// What to do at each of the next points for the speed of now: 0 go, 1 ease off, 2 brake.
	advise(from, count, speed, gas) {
		const out = new Uint8Array(count); let v = max(speed, 1);
		for (let i = 0; i < count; ++i) {
			const most = this.at(from + i).speed;
			if (v > most + 0.3) { out[i] = v > most + 1.5 || this.at(from + i + 1).speed < most - 0.05 ? 2 : 1; v = max(most, sqrt(max(1, v * v - 2 * this.brakeAt(from + i, v) * SPACING))); }
			else if (gas) v = sqrt(v * v + 2 * clamp(8 - 0.13 * v, 1.5, 6.5) * SPACING);
		}
		return out;
	}
	even(a, passes) { const n = a.length, b = new Float64Array(n); for (let p = 0; p < passes; ++p) { for (let i = 1; i < n - 1; ++i) b[i] = 0.25 * a[i - 1] + 0.5 * a[i] + 0.25 * a[i + 1]; b[0] = 0.25 * a[n - 1] + 0.5 * a[0] + 0.25 * a[1]; b[n - 1] = 0.25 * a[n - 2] + 0.5 * a[n - 1] + 0.25 * a[0]; a.set(b); } }
	river1(P, width, below) {
		this.streamWidth = width;
		const S = this.stream, begin = S.length, n = P.length, at = j => { j = clamp(j, 0, n - 1); return [P[j][0], P[j][1], 0]; };
		let last = at(0);
		for (let i = 0; i + 1 < n; ++i) for (let k = 0; k < 200; ++k) {
			const p = spline(at(i - 1), at(i), at(i + 1), at(i + 2), k / 200), first = S.length === begin;
			if (!first && len(sub(p, last)) < 2) continue;
			const level = this.hills(p[0], p[1]) - below;
			S.push([p[0], p[1], first ? level : min(level, S[S.length - 1][2] - 0.004), first]);
			last = p;
		}
		for (let i = 0; i + 8 < S.length; ++i) if (S[i][2] - S[i + 8][2] > max(12, this.fallHeight)) { this.fallHeight = S[i][2] - S[i + 8][2]; this.fall = S[i + 8].slice(0, 3); }
	}
	buildLine() {
		const limit = HALF - 1.3, n = this.n, S = this.s, O = new Float64Array(n);
		for (let pass = 0; pass < 600; ++pass) for (let i = 0; i < n; ++i) {
			const a = (i - 3 + n) % n, b = (i + 3) % n, A = S[a], B = S[b], s = S[i];
			const mx = (A.p[0] + A.r[0] * O[a] + B.p[0] + B.r[0] * O[b]) * 0.5 - s.p[0], my = (A.p[1] + A.r[1] * O[a] + B.p[1] + B.r[1] * O[b]) * 0.5 - s.p[1];
			O[i] = clamp(O[i] + 0.5 * (mx * s.r[0] + my * s.r[1] - O[i]), -limit, limit);
		}
		this.even(O, 4);
		for (let i = 0; i < n; ++i) S[i].offset = O[i];
	}
	buildSpeeds() {
		const n = this.n;
		for (let i = 0; i < n; ++i) { const b = abs(bendOf(this.line(i - 3), this.line(i), this.line(i + 3))); this.s[i].lineBend = b; this.s[i].speed = min(50, sqrt(this.cornerGrip / max(b, 1e-4))); }
		for (let i = 2 * n; i >= 0; --i) { const s = this.s[i % n], next = this.at(i + 1).speed; s.speed = min(s.speed, sqrt(next * next + 2 * this.brakeAt(i % n, next) * SPACING)); }
	}
	// The ground the wheels roll on: the road strip where there is one, the land everywhere else. Same shapes as RallyWorld.cpp.
	surface(x, y, hint) {
		const g = this.ground(x, y), n = this.n, i = this.nearest([x, y], hint, 12), s = this.s[i];
		if (this.off > 9) return g - 0.5 * (1 - fade(4.5, 9.5, this.off));
		const on = i + clamp(((x - s.p[0]) * s.t[0] + (y - s.p[1]) * s.t[1]) / SPACING, -1, 1), k = floor(on), f = on - k, a = this.at(k), b = this.at(k + 1);
		const p = this.place(on), rx = mix(a.r[0], b.r[0], f), ry = mix(a.r[1], b.r[1], f), A = (x - p[0]) * rx + (y - p[1]) * ry, out = abs(A), R = on * 2;
		if (this.bridge(on) && out < 4.1) return p[2] + 0.02;
		const road = p[2] + 0.03 - 0.004 * out * out + 0.005 * sin(R * 1.9 + A * 1.3) + 0.005 * sin(R * 0.83 - A * 2.1) - 0.025 * exp(-(((out - 0.85) / 0.35) ** 2));
		const bank = (this.map === SNOW || this.map === ICE) ? (0.34 + 0.12 * sin(R * 0.9 + A)) * max(0, 1 - abs(out - 5.2)) : 0;
		return mix(road, g + 0.05 * sin(R * 0.7 + A) + bank, fade(3.4, 6.8, out)) - (out > 8.5 ? 0.3 * min(1, out - 8.5) : 0);
	}
}

// ---- The car ----
const S = (grip, slide, ratio, tangent, roll) => ({ grip, slide, ratio, tangent, roll });
export const Tyre = { city: S(0.92, 0.84, 0.16, 0.21, 0.016), ice: S(0.47, 0.92, 0.22, 0.28, 0.022), hardSand: S(0.74, 0.90, 0.22, 0.28, 0.042), looseSand: S(0.56, 0.92, 0.26, 0.32, 0.105), gravel: S(0.78, 0.88, 0.20, 0.26, 0.030), grass: S(0.62, 0.90, 0.24, 0.28, 0.060), packedSnow: S(0.64, 0.92, 0.22, 0.28, 0.034), snow: S(0.42, 0.90, 0.22, 0.28, 0.035) };
export function tyres(map, onRoad, height) {
	if (map === ICE && height < 1.2) return Tyre.ice;
	if (map === SNOW || map === ICE) return onRoad ? Tyre.packedSnow : Tyre.snow;
	if (map === CITY) return Tyre.city;
	if (map === SAND) return onRoad ? Tyre.hardSand : Tyre.looseSand;
	return onRoad ? Tyre.gravel : Tyre.grass;
}
export const setup = () => ({
	mass: 1300, inertia: [550, 1900, 2100], frontX: 1.25, rearX: -1.30, halfTrack: 0.80, mountZ: 0.10, wheelRadius: 0.32, droop: 0.35, travel: 0.25, spring: 32000, damper: 3600, bumpStop: 160000, barFront: 9000, barRear: 11000,
	wheelInertia: 1.3, engineInertia: 0.18, peakTorque: 480 * 0.65, engineBraking: 70, idleRpm: 1100, limiterRpm: 7400, upRpm: 6700, downRpm: 3300, gears: [2.90, 2.10, 1.60, 1.28, 1.05, 0.88], reverseGear: 2.9, finalDrive: 4.3, shiftTime: 0.12, clutchMax: 750,
	centreLock: 250, axleLock: 120, centreMax: 900, axleMax: 500, brakeFront: 1500, brakeRear: 1000, handbrakeTorque: 3200, antiLock: true, reverseSpeed: 8, dragArea: 0.85, maxSteer: 0.60, highSteer: 0.20, highSpeed: 35, steerRate: 2.6, counterHelp: 0.75, spinHelp: 3,
	grip: 1.55, slideHold: 0.8, traction: 1, stability: 6 }); // the easy level: everyone drives this way
const RPM = PI / 30, CURVE = [[0, 0.45], [1500, 0.60], [3000, 0.98], [4000, 1.0], [5500, 0.93], [7000, 0.76], [8000, 0.55]];

export class VehicleSim {
	constructor() {
		this.setup = setup(); this.wheels = [0, 1, 2, 3].map(() => ({ force: [0, 0, 0], point: [0, 0, 0], compression: 0, load: 0, slip: 0 }));
		this.wheelSpeed = [0, 0, 0, 0]; this.driveSlip = [0, 0, 0, 0]; this.surfaceGrip = [0, 0, 0, 0]; this.drag = [0, 0, 0]; this.assist = [0, 0, 0];
		this.steerAngle = 0; this.rpm = 1100; this.gear = 1; this.asked = 0; this.shiftTimer = 0; this.shiftCool = 0;
	}
	mount(i) { const s = this.setup; return [i < 2 ? s.frontX : s.rearX, i % 2 ? s.halfTrack : -s.halfTrack, s.mountZ]; }
	get ray() { return this.setup.droop + this.setup.wheelRadius; }
	// body: p, v, w (turning), f, r, u. contacts: { hit, distance, point, normal, surface }
	step(dt, input, body, contacts) {
		const c = this.setup, speed = dot(body.v, body.f); let gas = clamp(input.throttle, 0, 1), brake = clamp(input.brake, 0, 1);
		if (this.gear > 0 && speed < 0.5 && brake > 0.1 && gas < 0.05) this.gear = -1; else if (this.gear < 0 && speed > -0.5 && gas > 0.1) this.gear = 1;
		if (this.gear < 0) { [gas, brake] = [brake, gas]; gas *= clamp(c.reverseSpeed + speed, 0, 1); }
		// Steering, with help to catch a slide.
		const limit = c.maxSteer + (c.highSteer - c.maxSteer) * sqrt(clamp(abs(speed) / c.highSpeed, 0, 1)); let target = this.asked = clamp(input.steer, -1, 1) * limit;
		if (speed > 0) target += c.counterHelp * atan2(dot(body.v, body.r), speed) * clamp((len(body.v) - 4) / 6, 0, 1);
		this.steerAngle += clamp(clamp(target, -c.maxSteer, c.maxSteer) - this.steerAngle, -c.steerRate * dt, c.steerRate * dt);
		this.gears(dt, gas, speed);
		const frames = this.suspension(body, contacts), steps = max(1, ceil(dt / 0.001 - 1e-9)), h = dt / steps, force = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], drive = [0, 0, 0, 0];
		for (let s = 0; s < steps; ++s) {
			this.drivetrain(h, gas, input.handbrake, drive);
			for (let i = 0; i < 4; ++i) this.wheel(h, i, frames[i], drive[i], brake * (i < 2 ? c.brakeFront : c.brakeRear), input.handbrake && i >= 2 ? c.handbrakeTorque : 0, force[i], 1 / steps);
		}
		for (let i = 0; i < 4; ++i) this.wheels[i].force = add(mul(frames[i].n, this.wheels[i].load), force[i]);
		this.calm(input.handbrake, body, speed);
		this.drag = mul(body.v, -0.6 * c.dragArea * len(body.v));
	}
	gears(dt, gas, speed) {
		const c = this.setup; this.shiftTimer = max(0, this.shiftTimer - dt); this.shiftCool = max(0, this.shiftCool - dt);
		if (this.gear < 0 || this.shiftCool > 0) return;
		const rpm = g => abs(speed) / c.wheelRadius * c.gears[g - 1] * c.finalDrive / RPM, old = this.gear;
		if (this.gear < 6 && rpm(this.gear) > c.upRpm) ++this.gear; else if (this.gear > 1 && rpm(this.gear) < c.downRpm + 900 * gas && rpm(this.gear - 1) < c.upRpm - 500) --this.gear;
		if (this.gear !== old) { this.shiftTimer = c.shiftTime; this.shiftCool = 0.35; }
	}
	suspension(b, contacts) {
		const c = this.setup, W = this.wheels, steered = add(mul(b.f, cos(this.steerAngle)), mul(b.r, sin(this.steerAngle)));
		for (let i = 0; i < 4; ++i) W[i].compression = contacts[i].hit ? max(0, this.ray - contacts[i].distance) : 0;
		return contacts.map((k, i) => {
			const w = W[i], s = k.surface, f = { n: k.normal, f: [0, 0, 0], s: [0, 0, 0], vf: 0, vs: 0, grip: s.grip * c.grip, slide: s.slide + (1 - s.slide) * c.slideHold, ratio: s.ratio, tangent: s.tangent, roll: s.roll };
			w.load = 0; w.point = k.point; this.surfaceGrip[i] = k.hit ? f.grip : 0;
			if (w.compression <= 0) return f;
			const v = add(b.v, cross(b.w, sub(w.point, b.p)));
			let load = c.spring * w.compression - c.damper * dot(v, f.n) + (i < 2 ? c.barFront : c.barRear) * (w.compression - W[i ^ 1].compression);
			if (w.compression > c.travel) load += c.bumpStop * (w.compression - c.travel);
			w.load = max(0, load);
			const head = i < 2 ? steered : b.f; f.f = unit(sub(head, mul(f.n, dot(head, f.n)))); f.s = cross(f.n, f.f); f.vf = dot(v, f.f); f.vs = dot(v, f.s);
			return f;
		});
	}
	torque(rpm) { for (let i = 1; i < 7; ++i) if (rpm < CURVE[i][0]) { const [a, b] = [CURVE[i - 1], CURVE[i]]; return this.setup.peakTorque * mix(a[1], b[1], (rpm - a[0]) / (b[0] - a[0])); } return this.setup.peakTorque * CURVE[6][1]; }
	drivetrain(h, gas, hand, drive) {
		const c = this.setup, w = this.wheelSpeed;
		if (c.traction > 0) gas *= 1 - c.traction * clamp((max(...this.driveSlip) - 0.6) / 0.5, 0, 1);
		const ratio = (this.gear < 0 ? -c.reverseGear : c.gears[this.gear - 1]) * c.finalDrive, front = 0.5 * (w[0] + w[1]), rear = 0.5 * (w[2] + w[3]), box = (hand ? front : 0.5 * (front + rear)) * ratio;
		let engine = this.rpm * RPM, t = this.rpm < c.limiterRpm ? gas * this.torque(this.rpm) : 0;
		t -= (1 - gas) * c.engineBraking * clamp((this.rpm - c.idleRpm) / 2000, 0, 1);
		if (this.rpm < c.idleRpm) t += (c.idleRpm - this.rpm) * 0.6;
		let clutch = 0;
		if (this.shiftTimer <= 0) { const most = c.clutchMax * max(clamp((this.rpm - c.idleRpm - 200) / 2000, 0, 1), clamp((box / RPM - c.idleRpm) / 800, 0, 1)); clutch = clamp(40 * (engine - box), -most, most); }
		engine = max(0, engine + h * (t - clutch) / c.engineInertia); this.rpm = engine / RPM;
		const axle = clutch * ratio, centre = hand ? 0 : clamp(c.centreLock * (front - rear), -c.centreMax, c.centreMax), F = (hand ? 1 : 0.5) * axle - centre, R = (hand ? 0 : 0.5) * axle + centre;
		const lf = clamp(c.axleLock * (w[0] - w[1]), -c.axleMax, c.axleMax), lr = clamp(c.axleLock * (w[2] - w[3]), -c.axleMax, c.axleMax);
		drive[0] = 0.5 * F - lf; drive[1] = 0.5 * F + lf; drive[2] = 0.5 * R - lr; drive[3] = 0.5 * R + lr;
	}
	wheel(h, i, f, drive, foot, hand, out, part) {
		const c = this.setup, r = c.wheelRadius, W = this.wheels[i]; let force = 0, slope = 0, side = 0, rolling = 0;
		if (W.load > 0) {
			const ref = max(abs(f.vf), 3), sx = (this.wheelSpeed[i] * r - f.vf) / ref / f.ratio, sy = -f.vs / ref / f.tangent, slip = sqrt(sx * sx + sy * sy);
			W.slip = slip; this.driveSlip[i] = this.gear < 0 ? -sx : sx;
			const hump = 2 / (1 + slip * slip), k = f.grip * W.load * (slip < 1 ? hump : f.slide / slip + (1 - f.slide) * hump);
			force = k * sx; side = k * sy; slope = k * r / (ref * f.ratio); rolling = f.roll * W.load * r;
			if (c.antiLock && abs(f.vf) > 2) foot *= 1 - clamp(((f.vf > 0 ? -sx : sx) - 0.6) / 0.5, 0, 1);
		} else W.slip = this.driveSlip[i] = 0;
		const inertia = c.wheelInertia + h * slope * r, before = this.wheelSpeed[i]; let w = before + h * (drive - force * r) / inertia; const most = h * (foot + hand + rolling) / inertia;
		w -= clamp(w, -most, most); this.wheelSpeed[i] = w; force += slope * (w - before);
		for (let k = 0; k < 3; ++k) out[k] += (f.f[k] * force + f.s[k] * side) * part;
	}
	// Calms a growing slide and turns the car the way it is steered.
	calm(hand, b, speed) {
		const c = this.setup, total = len(b.v), W = this.wheels, load = W[0].load + W[1].load + W[2].load + W[3].load, yaw = dot(b.w, b.u), held = clamp(load / (c.mass * 9.81), 0, 1); let turn = 0;
		{ const slide = atan2(dot(b.v, b.r), abs(speed)); if (!hand && slide * yaw < 0 && total >= 3) turn -= c.spinHelp * clamp((abs(slide) - 0.2) / 0.35, 0, 1) * held * yaw; }
		if (c.stability > 0 && this.gear > 0 && total >= 3 && speed >= 0) {
			const g = this.surfaceGrip, grip = (g[0] + g[1] + g[2] + g[3]) * 0.25, slide = atan2(dot(b.v, b.r), speed), most = 0.9 * 9.81 * grip / total, free = hand ? 0.6 : 0.10;
			const want = clamp(speed * tan(this.asked) / (c.frontX - c.rearX), -most, most) + 3 * (slide - clamp(slide, -free, free));
			if (!(hand && abs(slide) < free)) turn += clamp(c.stability * (want - yaw), -9, 9) * held * clamp((total - 3) / 5, 0, 1);
		}
		this.assist = mul(b.u, turn * c.inertia[2]);
	}
}

// Keys into smooth pedals and steering.
export class Keyboard {
	constructor() { this.s = { throttle: 0, brake: 0, steer: 0, handbrake: false }; }
	update(dt, up, down, left, right, hand, speed) {
		const s = this.s, go = (k, to, by) => { s[k] += clamp(to - s[k], -by, by); };
		go("throttle", up ? 1 : 0, 7 * dt); go("brake", down ? 1 : 0, 7 * dt);
		const to = (right ? 1 : 0) - (left ? 1 : 0), into = to !== 0 && to * s.steer >= 0;
		go("steer", to, dt * (into ? 4.5 + (2.4 - 4.5) * clamp(abs(speed) / 35, 0, 1) : 6)); s.handbrake = hand;
		return { ...s };
	}
}
const aimAt = (c, b, at, speed) => { const a = sub(c.line(at + 2 + floor((3 + speed * 0.45) / SPACING)), b.p); return atan2(dot(a, b.r), dot(a, b.f)); };
export function autoDrive(c, b, at, pace = 0.95) {
	const speed = max(0, dot(b.v, b.f)), target = pace * c.at(at + 2).speed;
	return { steer: clamp(aimAt(c, b, at, speed) * 2.4, -1, 1), throttle: clamp((target - speed) * 0.5, 0, 1), brake: clamp((speed - target - 0.5) * 0.35, 0, 1), handbrake: false };
}
export function assist(c, b, input, brakeHelp, steerHelp, at) {
	const speed = dot(b.v, b.f), o = { ...input };
	if (o.handbrake || speed < 3) return o;
	const s = c.at(at), on = clamp((HALF + 3 - abs(dot(sub(b.p, s.p), s.r))) / 2, 0, 1) * clamp((dot(b.f, s.t) - 0.4) / 0.3, 0, 1);
	if (on <= 0) return o;
	if (steerHelp > 0) { const h = steerHelp * on; o.steer = clamp(o.steer * (1 - 0.5 * h) + clamp(aimAt(c, b, at, speed) * 2.4, -1, 1) * h, -1, 1); }
	if (brakeHelp > 0) { const safe = c.at(at + 1 + floor(speed * 0.15 / SPACING)).speed * (1.12 - 0.12 * brakeHelp); o.throttle *= 1 - clamp((speed - safe + 1) * 0.7, 0, 1) * on; o.brake = max(o.brake, clamp((speed - safe) * 0.5, 0, 1) * on); }
	return o;
}
