// The car: driving on the ground, hitting things, damage, moving parts, cameras, dust and sparks.
import { VehicleSim, Keyboard, setup, tyres, Tyre, autoDrive, assist, clamp, mix, fade, add, sub, mul, dot, cross, len, unit, HALF, SPACING, SNOW, FIRE, SAND, CITY, ICE, BLOOM } from "./core.js";
import { pose, times } from "./gfx.js";
const { sin, cos, abs, min, max, exp, sqrt, hypot, floor, atan2, PI, sign, pow, random } = Math, RAD = PI / 180, some = (a, b) => a + (b - a) * random();
export const CARS = 17;
const SHAPES = [[0.96, 1.02, -0.075, 0, -0.05, 0, -0.03, -0.02, 0, 0.02, 0.05, -0.05, 0, 0, 0, 0.2], [0.7, 0.58, 0.055, 0.05, 0.17, 0, 0.045, 0.03, 0, 0.02, 0.02, 0, 0.03, 0, 0, 0], [1.04, 0.92, -0.01, 0, 0.1, 0, 0, -0.01, 0, 0.075, 0.075, 0, 0, 0.035, 0.03, 0], [1.42, 1.12, -0.105, -0.06, -0.02, -0.08, 0, -0.03, 0, 0.05, 0.08, -0.06, 0, 0, 0, 0.12], [1.4, 1.6, -0.125, 0.1, -0.06, 0.05, -0.13, -0.09, -0.02, 0.1, 0.1, -0.2, 0, 0.05, 0.05, 0], [1.16, 1.62, -0.11, 0.07, 0, 0.05, -0.07, -0.05, 0.02, 0.07, 0.11, -0.08, 0, 0, 0.03, 0], [1.02, 1.1, -0.035, 0.03, 0.05, 0, 0, 0.035, 0.02, 0.035, 0.05, 0, 0.045, 0.045, 0.05, 0.27], [1.22, 1.1, -0.11, -0.02, 0, -0.05, -0.05, -0.05, 0, 0.035, 0.055, -0.09, 0, 0, 0, 0.1], [1.02, 1.02, -0.02, 0.02, 0.04, 0, 0, 0.01, 0, 0.085, 0.085, 0, 0.02, 0.02, 0.02, 0.25], [1.34, 1.14, -0.155, 0.1, 0, 0.02, -0.1, -0.1, 0.03, 0.02, 0.13, -0.07, 0, -0.01, 0.06, 0.1], [1.1, 1, -0.015, 0.03, 0.08, 0, 0.01, 0, 0, 0.1, 0.1, 0, 0, 0.04, 0.04, 0]];
// Where a point of the first car sits on the other cars.
export function bent(car, [X, Y, Z]) {
	const S = fade2, up = S(0.42, 0.92, Z);
	if (car >= 6) {
		const [Nose, Tail, Roof, Front, Back, Slide, Hood, NoseUp, TailUp, HipF, HipR, Top, Box, NoseW, TailW, Notch] = SHAPES[car - 6], A = abs(Y), U = S(0.41, 0.91, Z), mid = S(0.70, 0.45, A);
		let x = X > 1.66 ? 1.66 + (X - 1.66) * Nose : X < -1.72 ? -1.72 + (X + 1.72) * Tail : X; x += U * (Front * S(0.05, 0.85, X) - Back * S(-0.70, -1.70, X) + Slide) + Notch * S(-0.72, -1.42, X) * S(-1.95, -1.62, X) * S(0.455, 0.54, Z) * S(0.95, 0.62, Z);
		const z = Z + Roof * U + Hood * S(0.80, 1.30, X) * (Hood < 0 ? mid * S(-0.22, 0.30, Z) : S(0, 0.24, Z)) + NoseUp * S(1.35, 2.05, X) * (NoseUp < 0 ? S(-0.22, 0.30, Z) : S(-0.03, 0.22, Z)) + TailUp * S(-1.0, -1.9, X) * S(0.10, 0.46, Z) * S(0.75, 0.5, Z);
		let y = Y + sign(Y) * S(0.62, 0.80, A) * S(0.56, 0.28, Z) * (HipF * exp(-(((X - 1.25) / 0.45) ** 2)) + HipR * exp(-(((X + 1.33) / 0.55) ** 2))); y *= (1 + Top * U) * (1 + Box * S(0.48, 0.95, Z) * S(0.80, 0.3, A)) * (1 + NoseW * S(1.50, 2.05, X) + TailW * S(-1.55, -2.05, X));
		return [x, y, z];
	}
	if (car === 1) return [X + 0.085 * S(0.42, 0.86, Z) * S(0.25, 0.85, X) * S(0.95, 0.60, Z), Y, Z + 0.085 * S(0.40, 0.90, Z) + 0.075 * S(0.85, 1.95, X) * S(-0.02, 0.26, Z)];
	if (car === 2) return [X - 0.10 * up * S(0.75, 0, X), Y, Z - 0.085 * up];
	if (car === 3) { const u = S(0.42, 0.90, Z); return [X + 0.10 * u * S(0.15, 0.80, X), Y, Z + 0.10 * u * max(0, 1 - 0.55 * ((X + 0.45) / 1.3) ** 2) + 0.075 * S(0.80, 1.30, X) * S(0.02, 0.26, Z)]; }
	if (car === 4) return [X + 0.17 * S(0.40, 0.80, Z) * S(0.10, 0.85, X), Y, Z + 0.17 * S(0.42, 0.88, Z) + 0.105 * S(0.80, 1.10, X) * S(-0.02, 0.24, Z)];
	if (car === 5) { const u = S(0.40, 0.92, Z); return [X - 0.24 * u * S(0.85, -0.10, X), Y, Z - 0.125 * u - 0.02 * S(0.85, 1.2, X) * S(0.2, 0.4, Z)]; }
	return [X, Y, Z];
}
const fade2 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lift = car => car === 4 ? 0.12 : 0, big = car => car === 4 ? 1.16 : 1;
export const freshBuild = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // paint, stripes, wheels, rim colour, wing, lamps, engine, tyres, brakes, weight
export function tuned(T, car, b) {
	const s = setup(), t = T.tune, now = t.Mass[car] - 45 * b[9], k = now / s.mass; s.peakTorque *= t.Power[car] * (1 + 0.07 * b[6]); s.grip *= t.Grip[car] * (1 + 0.03 * b[7]); s.brakeFront *= 1 + 0.10 * b[8]; s.brakeRear *= 1 + 0.10 * b[8]; s.mass = now; s.inertia = s.inertia.map(v => v * k); s.dragArea = t.Drag[car]; return s;
}

// ---- turning ----
export const about = (axis, a) => { const [x, y, z] = axis, c = cos(a), s = sin(a), t = 1 - c; return [[c + x * x * t, y * x * t + z * s, z * x * t - y * s], [x * y * t - z * s, c + y * y * t, z * y * t + x * s], [x * z * t + y * s, y * z * t - x * s, c + z * z * t]]; }; // where X, Y and Z go
const turned = (R, v) => [0, 1, 2].map(k => R[0][k] * v[0] + R[1][k] * v[1] + R[2][k] * v[2]);
const both = (A, B) => B.map(v => turned(A, v)); // B first, then A
const put = (R, p, s = 1) => pose(p, mul(R[0], s), mul(R[1], s), mul(R[2], s));
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], ID = [X, Y, Z];
export const facing = (yaw, pitch = 0) => { const f = [cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)], r = [-sin(yaw), cos(yaw), 0]; return { f, r, u: cross(f, r) }; };

// ---- what the car looks like ----
const MATS = [[.50, .014, .008, .25, .38, 0], [.022, .022, .025, .1, .45, 0], [.92, .40, .012, .1, .38, 0], [.78, .78, .76, 0, .4, 0], [.012, .012, .013, 0, .85, 0], [.62, .60, .66, .9, .28, 0], [.018, .018, .019, 0, .62, 0], [.03, .03, .033, 0, .95, 0], [.5, .5, .53, 1, .33, 0], [.02, .02, .023, .3, .3, 0], [1, .93, .8, 0, .1, 9], [.75, .004, .004, 0, .2, 1], [.008, .008, .009, 0, .5, .4], [1, .93, .82, 0, .5, 1.6], [.8, .012, .015, 0, .35, .25], [.012, .014, .014, 0, .1, 0]];
const PIECES = [["bonnet", [1.50, 0, 0.35], [0.92, 0, 0.44], Y, 15], ["bumper_front", [2.05, 0, -0.10], [1.85, 0.70, 0.05], X, 13], ["bumper_rear", [-2.05, 0, -0.05], [-1.85, -0.70, 0.12], [-1, 0, 0], 13], ["wing", [-1.90, 0, 0.75], [-1.80, 0.48, 0.45], X, 12], ["mirror_l", [0.50, -0.90, 0.50], [0.52, -0.72, 0.47], [0, 0, -1], 5], ["mirror_r", [0.50, 0.90, 0.50], [0.52, 0.72, 0.47], Z, 5], ["door_l", [0, -0.90, 0.15], [0.77, -0.88, 0.10], Z, 12], ["door_r", [0, 0.90, 0.15], [0.77, 0.88, 0.10], [0, 0, -1], 12]];
const WIDE = { A: 7, B: 5.9, C: 6.3, D: 5.9, E: 5.4, F: 4.9, G: 6.6, H: 6.2, I: 2, J: 5.2, K: 6.8, L: 5.1, M: 7.2, N: 6.2, O: 6.7, P: 5.5, Q: 6.9, R: 6.3, S: 5.8, T: 6, U: 6.2, V: 7, W: 9, X: 7, Y: 7, Z: 6.1, 0: 5.3, 1: 3.7, 2: 5.4, 3: 5.3, 4: 5.6, 5: 5.4, 6: 5.3, 7: 5.2, 8: 5.3, 9: 5.3 };
const REAR = [[198.6, 199.4, 36.1, 27.4, 2.9], [193.3, 193.9, 36.7, 29.3, 2], [206.6, 207.6, 36.1, 28.8, 2.9], [177.7, 178, 35, 27, 1.2], [194.9, 195.5, 37.7, 28.7, 2.2], [196.5, 197.2, 36.1, 28.7, 1.8], [199.1, 199.9, 36.1, 27.4, 2.9], [187.4, 187.9, 36.1, 27.4, 1.7], [196.5, 197.2, 37.2, 27.4, 2.6], [201.8, 202.7, 36.1, 27.4, 3.2], [214.5, 215.8, 37.8, 26.5, 5], [215.1, 216.3, 37.2, 28.4, 4.3], [201.2, 202.1, 37.8, 28.4, 2.9], [201.2, 202.1, 36.1, 27.4, 3.2], [199.1, 199.9, 36.8, 27.4, 2.9], [202.3, 203.2, 38.2, 28.9, 2.9], [198.6, 199.4, 37.5, 27.4, 2.9]];
export class Models {
	constructor(gfx, unpack, tables) { this.g = gfx; this.unpack = unpack; this.T = tables; this.cars = {}; this.wait = {}; }
	async load() { this.parts = await this.fetch("parts"); }
	async fetch(name) { const h = await this.unpack(`data/${name}.pak`), o = {}; for (const [k, m] of Object.entries(h.meshes)) o[k] = this.g.carMesh(m); return o; }
	get(car, cabin = true) { const go = n => this.wait[n] ??= this.fetch(n).then(o => this.cars[n] = o); return Promise.all([go("car_" + car), ...(cabin ? [go("cabin_" + car)] : [])]); }
	letters(car, name) {
		const text = name.toUpperCase().slice(0, 14), out = [], w = c => WIDE[c] ?? 5; let long = -2; for (const c of text) long += w(c) + 2; if (long <= 0) return out;
		const size = min(1.2, 66 / long), [edge, mid, half, z, lean] = REAR[car]; let at = -long * size / 2;
		for (const c of text) { const wide = w(c) * size, y = at + wide / 2; at += wide + 2 * size; const m = this.parts["letter_" + c]; if (!m) continue; const k = clamp(abs(y) / half, 0, 1), x = -(mid - (mid - edge) * k * k * 1.02), yaw = -Math.atan(2 * (mid - edge) * k / half * sign(y)), R = both(about(Z, yaw), about(Y, lean * RAD)); out.push({ mesh: m, at: pose([x / 100, y / 100, z / 100], R[0], mul(R[1], size), mul(R[2], size)) }); }
		return out;
	}
}
// One car on the screen.
export class Shell {
	constructor(models, car, build, name = "", ghost = null) {
		Object.assign(this, { models, car, build, name, ghost, dents: new Float32Array(48), pushes: new Float32Array(48), lost: [0, 0, 0, 0], smash: [0, 0, 0], hurt: false, crack: 0, mud: 0, brake: 0, spin: [0, 0, 0, 0], steer: 0, lean: [0, 0], turn: 0, rpm: 1000, squeeze: [0.12, 0.12, 0.12, 0.12], camber: [0, 0, 0, 0], back: [0, 0, 0, 0], pieces: PIECES.map(p => ({ at: p[1], hinge: p[2], axis: p[3], tough: p[4], hurt: 0, shake: 0, off: false })), swing: [0, 0], swingV: [0, 0] });
		this.paint();
	}
	paint() {
		const T = this.models.T, b = this.build, look = (part, own, k) => b[k] ? T.items[part][b[k]].slice(2) : own, p = look(1, T.paint[this.car], 0), a = look(2, T.accent[this.car], 1), r = T.items[4][b[3]].slice(2), m = MATS.map(v => [...v]); m[0] = [...p[0], max(p[1], 0.25), min(p[2], 0.42), 0]; m[2] = [...a[0], a[1], min(a[2], .42), 0]; m[5] = [...r[0], r[1], r[2], 0];
		this.cols = new Float32Array(64); this.mats = new Float32Array(64); m.forEach((v, i) => { this.cols.set([v[0], v[1], v[2], 1], i * 4); this.mats.set([v[3], v[4], v[5], 0], i * 4); });
	}
	// p, R: the body. first: seen from the driver's seat.
	draw(p, R, first) {
		const M = this.models, c = M.cars["car_" + this.car], inside = this.ghost ? null : M.cars["cabin_" + this.car]; if (!c) return null; const parts = [], G = PIECES, wing = ["wing", "wing_lip", "wing_twin"][this.build[4]] ?? "wing";
		const tilt = both(about(Y, -this.lean[0] * RAD), about(X, this.lean[1] * -RAD)), pivot = [0, 0, -0.22], sp = add(sub(pivot, turned(tilt, pivot)), [0, 0, lift(this.car)]), sprung = put(tilt, sp), on = (mesh, R2 = ID, at = [0, 0, 0], s = 1, more) => { if (mesh) parts.push({ mesh, at: times(sprung, put(R2, at, s)), ...more }); };
		on(c.body); if (this.build[5]) on(this.build[5] === 2 ? c.lamps_roof : c.lamps_nose);
		this.pieces.forEach((q, i) => { const mesh = c[i === 3 ? wing : G[i][0]]; if (!mesh) return; if (q.off) { if (q.R) parts.push({ mesh, at: times(this.undo(p, R), put(q.R, sub(q.p, turned(q.R, q.at)))) }); return; }
			let R2 = ID, at = [0, 0, 0]; const door = i >= 6 ? i - 6 : i >= 4 ? i - 4 : -1, d = this.pieces[6 + door]; if (door >= 0 && this.swing[door] && !d.off) { R2 = about(d.axis, this.swing[door]); at = sub(d.hinge, turned(R2, d.hinge)); } if (i < 6 && q.R2) { const h = q.hinge; at = add(at, turned(R2, sub(h, turned(q.R2, h)))); R2 = both(R2, q.R2); } on(mesh, R2, at); });
		const wheel = M.parts[["wheel", "wheel_five", "wheel_fan"][this.build[2]]], s = big(this.car), mount = [1.25, 1.25, -1.30, -1.30];
		for (let i = 0; i < 4; ++i) { const right = i % 2, drop = 0.35 - this.squeeze[i], W = both(about(X, this.camber[i] * RAD * (right ? 1 : -1)), both(about(Z, (i < 2 ? this.steer : 0) + (right ? PI : 0)), about(Y, right ? -this.spin[i] : this.spin[i]))); parts.push({ mesh: wheel, at: put(W, [mount[i] + this.back[i], right ? 0.8 : -0.8, 0.10 - drop + 0.32 * (s - 1)], s), stiff: true }); }
		if (!this.ghost) { on(inside?.interior, ID, [0, 0, 0], 1, { inside: first }); on(M.parts.steering_wheel, both(about(Y, 22 * RAD), about(X, -this.turn)), [0.30, -0.36, 0.285], 1, { inside: first, stiff: true }); on(M.parts.needle, both(about(Y, 16 * RAD), about(X, -mix(-130, 130, clamp(this.rpm / 9000, 0, 1)) * RAD)), [0.512, -0.36, 0.279], 1, { inside: first, stiff: true });
			if (this.lettersFor !== this.name) { this.lettersFor = this.name; this.letters = M.letters(this.car, this.name); } for (const l of this.letters ?? []) parts.push({ mesh: l.mesh, at: times(sprung, l.at) }); }
		return { W: put(R, p), parts, dents: this.dents, pushes: this.pushes, hurt: this.hurt, cols: this.cols, mats: this.mats, mud: this.mud, crack: this.crack, lost: this.lost, smash: this.smash, brake: this.brake, ghost: this.ghost ? this.ghost.show : 0, ghostCol: this.ghost?.color, inside: false };
	}
	undo(p, R) { const T = [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]]; return put(T, mul(turned(T, p), -1)); }
}

// ---- bits in the air ----
export class Bits {
	constructor() { this.data = new Float32Array(12 * 4000); this.n = 0; this.list = []; this.colour = { dust: [0.8, 0.6, 0.4], smoke: [0.2, 0.2, 0.21] }; }
	add(b) { if (this.list.length < 900) this.list.push(Object.assign(b, { age: 0 })); }
	step(dt, eye) {
		this.n = 0; const D = this.data; let k = 0;
		this.list = this.list.filter(b => (b.age += dt) < b.life);
		for (const b of this.list) {
			const t = b.age / b.life; if (b.kind) b.v[2] -= 9.81 * dt; else b.v = mul(b.v, exp(-1.6 * dt)); b.p = add(b.p, mul(b.v, dt)); let wide, a, stretch = 0, st = [0, 0, 0], c = b.c;
			if (!b.kind) { const d = len(sub(eye, b.p)); wide = b.size * 0.5 * (0.7 + b.grow * sqrt(t)); a = b.strength * clamp((d - 1.2) / 2.6, 0, 1) * (1 - t) ** 2 * min(1, t * 12) * 1.7; } else if (b.kind === 1) { wide = 0.012 * (1 - t); a = 1; st = mul(b.v, clamp(len(b.v) * 0.0002, 0.03, 0.2) / max(0.1, len(b.v)) * 1.6); } else { wide = b.size; a = 1; }
			D.set([...b.p, wide, ...c, a, ...st, b.kind === 2 ? 3 : b.kind], k); k += 12; if (++this.n >= 1200) break;
		}
	}
	drop(p, wide, c, a, st, kind) { if (this.n < 3990) this.data.set([p[0], p[1], p[2], wide, c[0], c[1], c[2], a, st[0], st[1], st[2], kind], 12 * this.n++); }
	sparks(p, v, n) { for (let i = 0; i < n; ++i) this.add({ kind: 1, p: [...p], v: add(add(mul(v, some(0.2, 0.8)), mul(any(), some(1.2, 5.2))), [0, 0, some(0.8, 4.2)]), life: some(0.25, 0.85), c: [14, 6.5, 1.6] }); }
	glass(p, v, n) { for (let i = 0; i < n; ++i) this.add({ kind: 2, p: add(p, mul(any(), some(0, 0.28))), v: add(add(mul(v, some(0.35, 0.9)), mul(any(), some(0.6, 3.3))), [0, 0, some(0, 2.6)]), life: some(0.7, 1.8), size: some(0.006, 0.018), c: [0.75, 0.9, 0.93] }); }
}
export const any = () => { const z = some(-1, 1), a = random() * 2 * PI, r = sqrt(1 - z * z); return [cos(a) * r, sin(a) * r, z]; };

const FLAT = 0, WOOD = 1, STONE = 2, FLOOR = 3, STEP = 1 / 120;
export class Car {
	constructor(models, car, build, name) { this.models = models; this.shell = new Shell(models, car, build, name); this.car = car; this.build = build; this.sim = new VehicleSim(); this.keys = new Keyboard(); this.view = 0; this.look = { yaw: 0, pitch: 0, idle: 9 }; this.bits = new Bits(); this.hear = () => {}; this.level = { brake: 0.7, steer: 0.6, easy: true }; this.shake = 1; this.wide = 0; this.repair(); }
	fresh() { this.sim.setup = tuned(this.models.T, this.car, this.build); }
	place(world, p, yaw, pitch = 0) {
		const o = facing(yaw, pitch); this.world = world; this.p = [...p]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.R = [o.f, o.r, o.u]; this.sim = new VehicleSim(); this.fresh(); this.keys = new Keyboard(); this.near = world.course.nearest(p); this.push = [0, 0]; this.leanV = [0, 0]; this.shell.lean = [0, 0]; this.camYaw = yaw; this.lastV = [0, 0, 0]; this.head = [0, 0, 0]; this.due = 0; this.lag = 0; this.auto = -1; this.input = { throttle: 0, brake: 0, steer: 0, handbrake: true }; this.wheelWait = [0, 0, 0, 0]; this.swingWas = [0, 0, 0]; this.applyDamage(); this.before = null; this.trail = null;
	}
	get speed() { return dot(this.v, this.R[0]); }
	get damage() { return clamp(0.45 * this.engineHurt + 0.35 * this.bend + 0.2 * this.shell.crack, 0, 1); }
	repair() {
		const s = this.shell; this.engineHurt = this.bend = this.pull = this.smokeDue = this.dustDue = this.jolt = this.bump = this.hitWait = this.lastHit = 0; this.crashSpeed = 0; s.crack = 0; s.camber.fill(0); s.back.fill(0); s.lost.fill(0); s.smash.fill(0); s.swing.fill(0); s.swingV.fill(0); s.dents.fill(0); s.pushes.fill(0); s.hurt = false; for (const q of s.pieces) Object.assign(q, { hurt: 0, shake: 0, off: false, R: null, R2: null }); this.applyDamage();
	}
	applyDamage() { this.fresh(); this.sim.setup.peakTorque *= 1 - 0.38 * this.engineHurt; this.sim.setup.grip *= (1 - 0.12 * this.bend) * (this.surfaceGrip ?? 1); }

	// ---- one 120th of a second ----
	step(input, free) { // free: may move
		const w = this.world, c = w.course, sim = this.sim, [f, r, u] = this.R, b = { p: this.p, v: this.v, w: this.w, f, r, u }; this.near = c.nearest(this.p, this.near, 25); const spot = c.at(this.near), contacts = []; let road = 0, grass = 0;
		for (let i = 0; i < 4; ++i) {
			const m = sim.mount(i), top = add(this.p, turned(this.R, m)); let h = w.height(top[0], top[1], top[2], this.near), n = w.normal(top[0], top[1], top[2], this.near), k = dot(u, n), far = k > 0.15 ? (top[2] - h) * n[2] / k : 99;
			if (far < sim.ray + 0.3 && k > 0.15) { const q = sub(top, mul(u, max(0, far))); h = w.height(q[0], q[1], q[2] + 0.5, this.near); n = w.normal(q[0], q[1], q[2] + 0.5, this.near); k = dot(u, n); far = max(0, far + (q[2] - h) * n[2] / max(k, 0.15)); }
			const hit = far <= sim.ray && k > 0.15, point = sub(top, mul(u, far)), on = abs(dot(sub(point, spot.p), spot.r)) < HALF + 0.7; let surface = Tyre.gravel; if (hit) { surface = !on && point[2] < c.water(point[0], point[1]) ? Tyre.snow : tyres(w.map, on, point[2]); on ? road += 0.25 : grass += 0.25; }
			contacts.push({ hit, distance: far, point, normal: n, surface });
		}
		this.onRoad = road; this.onGrass = grass; const speed = dot(this.v, f); let go = input;
		if (!free) go = { throttle: 0, brake: 0, steer: 0, handbrake: true }; else if (this.coast) go = { throttle: 0, brake: speed > 1 ? 0.5 : 0, steer: 0, handbrake: speed <= 1 }; else if (this.self) go = autoDrive(c, b, this.near, this.pace ?? 0.95);
		else if (this.level.easy && go.throttle < 0.5) go = assist(c, b, go, 1, this.level.steer, this.near); else if (go.throttle + go.brake + abs(go.steer) > 0.01) go = assist(c, b, go, this.level.brake, this.level.steer, this.near);
		if (free && speed > 2) go.steer = clamp(go.steer + this.pull, -1, 1); this.input = go; const was = sim.wheels.map(q => q.compression); sim.step(STEP, go, b, contacts); for (let i = 0; i < 4; ++i) this.bump = max(this.bump, abs(sim.wheels[i].compression - was[i]) / STEP);
		let F = [...sim.drag], T = [...sim.assist]; for (const q of sim.wheels) { F = add(F, q.force); T = add(T, cross(sub(q.point, this.p), q.force)); }
		if (this.gust > 0 && free && speed > 6) { const t = performance.now() / 1000; F = add(F, mul(r, this.gust * 1.15 * sim.setup.mass * (0.45 + 0.35 * sin(t * 0.9) + 0.2 * sin(t * 2.3 + 1)) * (r[0] * 0.94 + r[1] * 0.34))); }
		const m = sim.setup.mass, g = 1 - exp(-STEP * 14); this.push[0] += (dot(F, f) / (m * 9.81) - this.push[0]) * g; this.push[1] += (dot(F, r) / (m * 9.81) - this.push[1]) * g;
		this.v = add(this.v, mul(add(mul(F, 1 / m), [0, 0, -9.81]), STEP)); const I = sim.setup.inertia; for (let k = 0; k < 3; ++k) this.w = add(this.w, mul(this.R[k], dot(T, this.R[k]) / I[k] * STEP));
		this.collide(free); this.p = add(this.p, mul(this.v, STEP)); const a = len(this.w); if (a > 1e-7) { const Q = about(mul(this.w, 1 / a), a * STEP); let q = both(Q, this.R); const F2 = unit(q[0]), R2 = unit(sub(q[1], mul(F2, dot(q[1], F2)))); this.R = [F2, R2, cross(F2, R2)]; }
		if (free) this.hitWheels(); this.hitWait -= STEP;
	}
	invert(J, at) { const I = this.sim.setup.inertia, T = cross(at, J); let o = [0, 0, 0]; for (let k = 0; k < 3; ++k) o = add(o, mul(this.R[k], dot(T, this.R[k]) / I[k])); return o; }
	collide(free) {
		const H = this.models.T.hull[this.car], w = this.world, R = this.R, found = [], local = v => { const d = sub(v, this.p); return [dot(d, R[0]), dot(d, R[1]), dot(d, R[2])]; }, near = w.near(this.p[0], this.p[1]), out = l => add(this.p, turned(R, l));
		// The ground, only when the body could touch it.
		const low = this.p[2] - (0.2 * abs(R[2][2]) + 1.1 * abs(R[1][2]) + 2.4 * abs(R[0][2])) - (R[2][2] < 0.3 ? 1 : 0), steep = w.map === 2 || this.offRoad > 3 || R[2][2] < 0.9;
		if (steep || low < w.height(this.p[0], this.p[1], this.p[2], this.near) + 0.25) { const all = []; for (const h of H) for (const l of h.p) { const q = out(l), g = w.height(q[0], q[1], q[2] + 0.4, this.near); if (q[2] < g + 0.02) all.push([q, g]); } all.sort((a, b) => a[0][2] - a[1] - b[0][2] + b[1]); if (all.length) { const one = { kind: FLOOR, grip: 0.4, list: [] }; for (const [q, g] of all.slice(0, 8)) { const n = w.normal(q[0], q[1], q[2] + 0.4, this.near); one.list.push({ p: q, n, deep: (g - q[2]) * n[2] }); } found.push(one); } }
		const inside = (l, r) => { let best = null; for (const h of H) { let d = -1e9, n = null; for (const f of h.f) { const e = f[0] * l[0] + f[1] * l[1] + f[2] * l[2] - f[3]; if (e > d) { d = e; n = f; if (d > r) break; } } if (d < r && (!best || d < best.d)) best = { d, n }; } return best; };
		for (const b of near) {
			const dx = b.at[0] - this.p[0], dy = b.at[1] - this.p[1], one = { kind: b.hit.kind, grip: b.hit.grip, list: [] };
			if (b.round) {
				if (hypot(dx, dy) > 3 + b.round) continue; const up = b.ball ? [0] : [], from = max(b.at[2] - b.half[2], this.p[2] - 1.6), to = min(b.at[2] + b.half[2], this.p[2] + 1.8); if (!b.ball) for (let z = from; z <= to; z += 0.25) up.push(z - b.at[2]);
				for (const z of up) { const axis = [b.at[0], b.at[1], b.at[2] + z], k = inside(local(axis), b.round); if (!k) continue; let n = turned(R, k.n); if (!b.ball) { const h = hypot(n[0], n[1]); if (h < 0.3) continue; n = [n[0] / h, n[1] / h, 0]; } one.list.push({ p: sub(axis, mul(n, k.d)), n: mul(n, -1), deep: b.round - k.d }); }
				one.list.sort((a, c) => c.deep - a.deep); one.list.length = min(one.list.length, 3);
			} else {
				const d = sub(this.p, b.at), c = b.axes.map(a => dot(d, a)); if (abs(c[0]) > b.half[0] + 3 || abs(c[1]) > b.half[1] + 3 || abs(c[2]) > b.half[2] + 3) continue;
				let ax = 0, most = -1e9; for (let k = 0; k < 2; ++k) { const e = abs(c[k]) - b.half[k]; if (e > most) { most = e; ax = k; } } const s = sign(c[ax]) || 1, n = mul(b.axes[ax], s), reach = max(2 * b.half[ax], 1.4), o = 1 - ax;
				for (const h of H) for (const l of h.p) { const q = sub(out(l), b.at), e = b.half[ax] - s * dot(q, b.axes[ax]); if (e > 0 && e < reach && abs(dot(q, b.axes[o])) < b.half[o] && abs(dot(q, b.axes[2])) < b.half[2]) one.list.push({ p: add(b.at, q), n, deep: e }); }
				if (!one.list.length && b.half[o] < 40) for (const e of [-1, 1]) for (let z = max(-b.half[2], this.p[2] - b.at[2] - 0.6); z < min(b.half[2], this.p[2] - b.at[2] + 1.2); z += 0.3) { const q = add(add(add(b.at, mul(b.axes[ax], s * b.half[ax])), mul(b.axes[o], e * b.half[o])), mul(b.axes[2], z)), k = inside(local(q), 0); if (k && k.d > -0.5) one.list.push({ p: q, n: mul(turned(R, k.n), -1), deep: -k.d }); }
				one.list.sort((a, c2) => c2.deep - a.deep); one.list.length = min(one.list.length, 4);
			}
			if (one.list.length) found.push(one);
		}
		if (!found.length) return; const M = this.sim.setup.mass;
		for (const q of found) for (const k of q.list) {
			k.r = sub(k.p, this.p); const v = add(this.v, cross(this.w, k.r)); k.vn = dot(v, k.n); k.t1 = unit(sub(v, mul(k.n, k.vn))); if (len(k.t1) < 0.5) k.t1 = unit(cross(k.n, abs(k.n[2]) < 0.9 ? Z : X)); k.t2 = cross(k.n, k.t1);
			const eff = d => 1 / (1 / M + dot(cross(this.invert(d, k.r), k.r), d)); k.en = eff(k.n); k.e1 = eff(k.t1); k.e2 = eff(k.t2); k.want = k.vn < -1 ? -0.05 * k.vn : 0; k.jn = k.j1 = k.j2 = 0;
		}
		const hit = (k, d, j) => { const J = mul(d, j); this.v = add(this.v, mul(J, 1 / M)); this.w = add(this.w, this.invert(J, k.r)); };
		for (let it = 0; it < 8; ++it) for (const q of found) for (const k of q.list) {
			let v = add(this.v, cross(this.w, k.r)), j = max(k.jn + (k.want - dot(v, k.n)) * k.en, 0); hit(k, k.n, j - k.jn); k.jn = j;
			for (const [t, e, n] of [[k.t1, k.e1, "j1"], [k.t2, k.e2, "j2"]]) { v = add(this.v, cross(this.w, k.r)); j = clamp(k[n] - dot(v, t) * e, -q.grip * k.jn, q.grip * k.jn); hit(k, t, j - k[n]); k[n] = j; }
		}
		for (const q of found) {
			const deep = q.list.reduce((a, b) => b.deep > a.deep ? b : a); if (deep.deep > 0.005) this.p = add(this.p, mul(deep.n, min(0.12, (deep.deep - 0.005) * (q.kind === FLOOR ? 0.4 : 0.6))));
			let J = [0, 0, 0], P = [0, 0, 0], N = [0, 0, 0], sum = 0; for (const k of q.list) { J = add(J, add(mul(k.n, k.jn), add(mul(k.t1, k.j1), mul(k.t2, k.j2)))); P = add(P, mul(k.p, k.jn)); N = add(N, mul(k.n, k.jn)); sum += k.jn; } if (sum > 0) this.onHit(q.kind, mul(P, 1 / sum), unit(N), J, free);
		}
	}
	onHit(kind, at, normal, J, free) {
		const strength = len(J) / this.sim.setup.mass, fast = len(this.v), ground = kind === FLOOR; if (strength < 0.05) return; const here = v => [dot(v, this.R[0]), dot(v, this.R[1]), dot(v, this.R[2])], where = here(sub(at, this.p));
		if (free) {
			if (strength > 0.5 && fast > 5) this.bits.sparks(at, mul(this.v, 0.5), clamp(floor(strength * 4), 2, 40)); const wheels = ground && this.R[2][2] > 0.75, felt = strength * (wheels ? 0.35 : 1); if (!wheels) this.crashSpeed = max(this.crashSpeed, strength); const scrape = fast > 3 && !wheels;
			if (felt > (scrape ? 0.25 : 1.2) && (this.hitWait <= 0 || felt > this.lastHit * 1.5)) {
				this.hitWait = 0.1; this.lastHit = felt; let way = here(normal); if (way[0] * where[0] * 0.4 + way[1] * where[1] + way[2] * (where[2] - 0.2) > 0) way = mul(way, -1); let drag = unit(here(J)); if (dot(way, drag) < 0) drag = mul(drag, -1); this.crash(where, unit(add(mul(way, 0.75), mul(drag, 0.25))), felt, kind);
			}
		}
		this.jolt = max(this.jolt, min(1.6, (strength - 0.6) * 0.16)); this.hear("hit", strength, kind === WOOD);
	}
	crash(where, way, hit, kind) { // where in metres, kept in centimetres like the PC game
		const s = this.shell, W = mul(where, 100), strength = W[2] > 55 ? hit * 0.55 : hit, into = unit(way), sh = into.map(abs), most = (47 * sh[0] + 27 * sh[1] + 15 * sh[2]) / max(sh[0] + sh[1] + sh[2], 0.1);
		const depth = strength < 1.6 ? 0 : min((kind === WOOD ? 3 : 2.2) * (strength - 1.1) * (1 + 0.35 * sh[1]), most), wide = kind === WOOD ? 27 + depth * 0.45 : kind === STONE ? 34 + depth * 0.6 : kind === FLOOR ? 58 : 46 + depth * 1.1, D = s.dents, P = s.pushes;
		let slot = 0, same = false, least = 1e9; for (let i = 0; i < 12; ++i) { const k = i * 4, deep = hypot(P[k], P[k + 1], P[k + 2]) + 4 * P[k + 3]; if (P[k + 3] > 0 && hypot(D[k] - W[0], D[k + 1] - W[1], D[k + 2] - W[2]) < max(24, D[k + 3] * 0.55)) { slot = i; same = true; break; } if (deep < least) { least = deep; slot = i; } }
		const k = slot * 4; if (!same) { D.set([...W, wide], k); P.set([0, 0, 0, 0], k); } else D[k + 3] = max(D[k + 3], wide); const before = hypot(P[k], P[k + 1], P[k + 2]); let q = add([P[k], P[k + 1], P[k + 2]], mul(into, max(depth - before * 0.4, depth * 0.3))); const l = len(q), cap = max(before, most); if (l > cap) q = mul(q, cap / l); P.set([...q, min(1, P[k + 3] + clamp(strength * 0.16, 0.22, 0.8))], k); s.hurt = true;
		const hard = max(0, strength - 1.5), crackWas = s.crack, side = W[1] > 0 ? 1 : 0, world = l => add(this.p, turned(this.R, l)); if (W[0] > 90) this.engineHurt = min(1, this.engineHurt + hard * 0.045); if (strength > 3.5) s.crack = min(1, s.crack + (strength - 3) * (W[2] > 30 ? 0.09 : 0.045));
		const burst = (list, i, at, n) => { if (list[i]) return; list[i] = 1; this.bits.glass(world(at), this.v, n); this.hear("play", "glass_break", 0.6); };
		if ((sh[1] > 0.5 && abs(W[0]) < 130 && hit > 5) || (W[2] > 60 && hit > 4)) burst(s.smash, side, [-0.1, side ? 0.72 : -0.72, 0.62], 60); if (W[0] < -120 && hit > 7) burst(s.smash, 2, [-1.35, 0, 0.65], 60);
		if (abs(W[0]) > 150 && hit > 3.5) for (let i = 0; i < 2; ++i) if (abs(W[1] - (i ? 62 : -62)) < (kind === FLAT && hit > 7 ? 200 : 48)) burst(s.lost, (W[0] > 0 ? 0 : 2) + i, [where[0], i ? 0.62 : -0.62, 0.14], 14);
		if (s.crack > crackWas + 0.05) this.hear("play", "glass_break", clamp(strength / 12, 0.25, 0.9)); this.bend = min(1, this.bend + hard * 0.04); this.pull = clamp(this.pull + (W[1] > 0 ? 1 : -1) * min(abs(W[1]) / 80, 1) * hard * 0.008, -0.1, 0.1);
		for (let i = 0; i < 4; ++i) { const m = this.sim.mount(i), near = exp(-((hypot(m[0] * 100 - W[0], m[1] * 100 - W[1]) / 85) ** 2)); s.camber[i] = clamp(s.camber[i] + near * hard * 1.3, 0, 13); s.back[i] = clamp(s.back[i] + into[0] * near * hard * 0.008, -0.08, 0.08); }
		s.pieces.forEach((q, i) => { if (q.off) return; const gap = sub(W, mul(q.at, 100)); if (i < 4) gap[1] *= 0.3; if (i >= 6) gap[0] *= 0.5; q.hurt += strength * exp(-((len(gap) / 62) ** 2)); q.shake = 1; if (q.hurt < q.tough) return; q.off = true; q.R = this.R.map(v => [...v]); q.p = world(q.at); q.v = add(add(mul(this.v, 0.75), turned(this.R, mul(unit(q.at), 2.3))), [0, 0, some(2.6, 4.8)]); q.spin = mul(any(), some(2.5, 7)); this.hear("play", "metal_drag", 0.6); });
		this.applyDamage();
	}
	hitWheels() {
		const fast = len(this.v); if (fast < 5) return; const near = this.world.near(this.p[0], this.p[1]).filter(b => b.hit.kind === STONE); if (!near.length) return;
		for (let i = 0; i < 4; ++i) { if ((this.wheelWait[i] -= STEP) > 0) continue; const m = this.sim.mount(i), l = [m[0], m[1], m[2] - 0.35 + this.sim.wheels[i].compression], at = add(this.p, turned(this.R, l)); if (!near.some(b => len(sub(at, b.at)) < 0.27 + b.round)) continue; this.wheelWait[i] = 0.4;
			const kick = min(fast * 0.045, 1.1), J = mul(sub([0, 0, kick], mul(unit(this.v), kick * 0.4)), this.sim.setup.mass * 0.5); this.v = add(this.v, mul(J, 1 / this.sim.setup.mass)); this.w = add(this.w, this.invert(J, sub(at, this.p))); this.bits.sparks(sub(at, [0, 0, 0.24]), mul(this.v, 0.4), 10); this.hear("hit", kick * 2.5, false); this.jolt = max(this.jolt, kick * 0.5); if (fast > 14) this.crash(l, [-1, 0, 0.2], min(1.5 + fast * 0.05, 3), STONE); }
	}

	// ---- once per picture ----
	update(dt, keys, free) {
		this.lag = min(this.lag + dt, 0.1); while (this.lag >= STEP) { this.lag -= STEP; const go = this.keys.update(STEP, keys.up, keys.down, keys.left, keys.right, keys.hand, this.speed); this.old = { p: this.p, R: this.R }; this.step(go, free); this.offRoad = abs(dot(sub(this.p, this.world.course.at(this.near).p), this.world.course.at(this.near).r)) - HALF; }
		this.show(dt);
	}
	get seen() { if (!this.old) return { p: this.p, R: this.R }; const t = this.lag / STEP, R = this.R.map((v, i) => unit(add(mul(this.old.R[i], 1 - t), mul(v, t)))); return { p: add(mul(this.old.p, 1 - t), mul(this.p, t)), R }; }
	show(dt) {
		const s = this.shell, sim = this.sim, fast = len(this.v), here = v => [dot(v, this.R[0]), dot(v, this.R[1]), dot(v, this.R[2])]; for (let i = 0; i < 4; ++i) { s.spin[i] = (s.spin[i] + sim.wheelSpeed[i] * dt) % (2 * PI); s.squeeze[i] = sim.wheels[i].compression; } s.steer = sim.steerAngle; s.turn += (sim.steerAngle * 8 - s.turn) * min(1, dt * 18); s.rpm += (sim.rpm - s.rpm) * min(1, dt * 22); s.brake = (sim.gear < 0 ? this.input.throttle : this.input.brake) > 0.1 ? 1 : 0;
		const want = [clamp(this.push[0], -1.2, 1.2) * 2.4, clamp(this.push[1], -1.3, 1.3) * 5]; for (let left = min(dt, 0.1); left > 0; left -= 0.005) { const h = min(left, 0.005); for (let k = 0; k < 2; ++k) { this.leanV[k] += ((want[k] - s.lean[k]) * 95 - this.leanV[k] * 11) * h; s.lean[k] += this.leanV[k] * h; } }
		// Doors without a latch.
		if (dt > 0) { let felt = here(sub(this.v, this.swingWas)); const l = len(felt); if (l > 30 * dt) felt = mul(felt, 30 * dt / l); felt = mul(felt, 1 / dt); this.swingWas = this.v; const wind = max(0, this.speed);
			for (let i = 0; i < 2; ++i) { const q = s.pieces[6 + i]; if (q.off || q.hurt < q.tough * 0.45) continue; const o = i ? 1 : -1, a = s.swing[i]; s.swingV[i] += dt * (1.5 * (-felt[0] * sin(a + 0.12) - felt[1] * o * cos(a)) - 0.0035 * wind * wind * sin(a) + 0.5 * q.shake - 0.9 * s.swingV[i]); q.shake *= exp(-2 * dt); s.swing[i] += s.swingV[i] * dt; if (s.swing[i] < 0.05) { s.swing[i] = 0.05; s.swingV[i] = s.swingV[i] < -0.4 ? -0.35 * s.swingV[i] : 0; } if (s.swing[i] > 1.15) { s.swing[i] = 1.15; s.swingV[i] *= -0.3; } } }
		const time = performance.now() / 1000; s.pieces.forEach((q, i) => {
			if (!q.off) { if (i >= 6) return; const loose = clamp((q.hurt / q.tough - 0.35) / 0.65, 0, 1); if (loose <= 0) return; q.shake = max(q.shake * exp(-3 * dt), min(1, fast / 30)); const hang = i === 0 ? -(4 + 14 * min(1, fast / 25)) : i < 4 ? 9 : 24; q.R2 = about(q.axis, loose * (hang + q.shake * sin(time * (17 + i * 3)) * 1.6) * RAD); return; }
			if (!q.v) return; q.v[2] -= 9.81 * dt; q.p = add(q.p, mul(q.v, dt)); const g = this.world.height(q.p[0], q.p[1], q.p[2] + 1, this.world.course.nearest(q.p, this.near, 60)) + 0.12; if (q.p[2] < g) { q.p[2] = g; if (len(q.v) > 5) this.bits.sparks(q.p, mul(q.v, 0.5), 4); q.v = [q.v[0] * 0.62, q.v[1] * 0.62, abs(q.v[2]) * 0.34]; q.spin = mul(q.spin, 0.62); if (len(q.v) < 0.6) { q.v = null; return; } } const a = len(q.spin); if (a > 0.01) q.R = both(about(mul(q.spin, 1 / a), a * dt), q.R);
		});
		// Dust and smoke.
		let rate = 0; const wt = sim.wheels.map((q, i) => { const spin = clamp(q.slip - 0.5, 0, 2), k = q.load > 100 ? (i > 1 ? 1 : 0.35) * (clamp((fast - 5) / 22, 0, 1) * 0.8 + spin * clamp((fast + abs(sim.wheelSpeed[i]) * 0.3) / 7, 0, 1)) : 0; rate += k; return k; }), air = this.air ?? { dust: [0.6, 0.45, 0.3], wet: false }; this.dustDue = min(this.dustDue + rate * 26 * dt * (this.world.map === CITY && !air.wet ? 0.3 : 1), 8);
		while (this.dustDue >= 1) { this.dustDue -= 1; let pick = random() * rate, i = 0; while (i < 3 && pick > wt[i]) pick -= wt[i++]; const b = { kind: 0, p: add(add(sim.wheels[i].point, mul(any(), 0.14)), [0, 0, 0.16]), v: add(add(mul(this.v, 0.16), mul(any(), 0.7)), [0, 0, 0.7]), life: some(0.9, 2.1), size: some(0.55, 1), grow: 3.4, strength: clamp(0.12 + 0.2 * wt[i], 0.08, 0.42) * (this.onGrass > 0.5 && !air.wet ? 0.45 : 1), c: air.dust }; if (air.wet) { b.life *= 0.7; b.v[2] += 0.6; b.strength *= 1.25; } this.bits.add(b); }
		this.smokeDue += dt * max(0, this.engineHurt - 0.25) * 22; while (this.smokeDue >= 1) { this.smokeDue -= 1; this.bits.add({ kind: 0, p: add(this.p, turned(this.R, [some(1.2, 1.8), some(-0.4, 0.4), 0.42])), v: add(add(mul(this.v, 0.35), mul(any(), 0.4)), [0, 0, 1.3]), life: some(1, 2.2), size: some(0.4, 0.8), grow: 2.8, strength: 0.1 + 0.22 * this.engineHurt, c: [0.16, 0.16, 0.17] }); }
		s.mud = min(this.air?.mud ?? 0.45, s.mud + dt * fast * (air.rain ? 0.00055 : 0.00022)); this.jolt = max(0, this.jolt - dt * (1.2 + this.jolt * 2.2));
	}
	camera(dt, back) {
		const { p, R } = this.seen, s = this.shell, fast = len(this.v), L = this.look; let aim = R[0]; if (this.speed > 2.8) aim = add(mul(R[0], 0.5), mul(unit(this.v), 0.5)); const yaw = atan2(aim[1], aim[0]); let d = (yaw - this.camYaw) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; this.camYaw += d * (1 - exp(-6 * dt));
		L.idle += dt; if (L.idle > 0.5) { const k = exp(-4.5 * clamp((L.idle - 0.5) / 0.4, 0, 1) * dt); L.yaw *= k; L.pitch *= k; } const side = L.yaw * RAD + (back ? PI : 0); let cam;
		if (this.view === 0) { const o = facing(this.camYaw + side), slope = clamp(R[0][2], -0.35, 0.35), eye = add(sub(p, mul(add(o.f, [0, 0, slope * 0.6]), 5.9)), [0, 0, 2.15 + clamp(-L.pitch * 0.07, -1.1, 2.8)]), at = add(add(p, mul(add(o.f, [0, 0, slope]), 1.7)), [0, 0, 0.25]); const near = this.world.course.nearest(eye, this.near, 30); eye[2] = max(eye[2], this.world.height(eye[0], eye[1], eye[2], near) + 0.5); cam = seeing(eye, at, 80 + this.wide + clamp(fast * 0.35, 0, 18)); }
		else {
			const tilt = both(about(Y, -s.lean[0] * RAD), about(X, -s.lean[1] * RAD)), B = both(R, tilt), pivot = [0, 0, -0.22], seat = add(p, turned(R, add(sub(pivot, turned(tilt, pivot)), [0, 0, lift(this.car)]))); let l, pitch, y;
			if (this.view === 1) { let pull = dt > 0 ? [0, 1, 2].map(k => dot(sub(this.v, this.lastV), B[k]) / dt) : [0, 0, 0]; const q = len(pull); if (q > 14) pull = mul(pull, 14 / q); this.lastV = this.v; const nod = [clamp(-0.0022 * pull[0], -0.03, 0.03), clamp(-0.0024 * pull[1], -0.03, 0.03), clamp(-0.0016 * pull[2], -0.03, 0.03)]; this.head = add(this.head, mul(sub(nod, this.head), min(1, dt * 7))); l = add(bent(this.car, [-0.30, -0.36, 0.64]), this.head); pitch = -13 + L.pitch; y = clamp(this.sim.steerAngle / RAD * 0.28, -9, 9) + 3 + side / RAD; }
			else { l = [this.car === 16 ? 2.45 : max(2.16, bent(this.car, [2.08, 0, 0.14])[0] + 0.08), 0, 0.16]; pitch = L.pitch; y = side / RAD; }
			const o = facing(y * RAD, pitch * RAD), T = [o.f, o.r, o.u].map(v => turned(B, v)); cam = { eye: add(seat, turned(B, l)), f: T[0], r: T[1], u: T[2], fov: this.view === 1 ? 90 + this.wide : 84 + this.wide + clamp(fast * 0.3, 0, 12), near: this.view === 1 ? 0.06 : 0.15 };
		}
		// Rough ground, speed and crashes shake the picture.
		const F = clamp(fast / 45, 0, 1); this.shakeT = (this.shakeT ?? 0) + dt * (9 + 9 * F); const rough = min(0.35, this.bump * 0.1) + F * F * (this.onRoad + this.onGrass > 0 ? 0.16 + 0.22 * this.onGrass : 0.03), power = (rough + this.jolt) * this.shake * (this.view === 1 ? 0.55 : 1);
		if (power > 0.002) { const n = (a, r) => wave(this.shakeT * r + a), T = facing(n(37, 0.9) * 1.6 * power * RAD, n(11, 1) * 2 * power * RAD), roll = about(X, n(71, 0.8) * 2.4 * power * RAD), B = [cam.f, cam.r, cam.u], Q = both(B, both([T.f, T.r, T.u], roll)); cam.eye = add(add(cam.eye, mul(cam.r, n(5, 1.1) * 0.07 * power)), mul(cam.u, n(23, 1.2) * 0.09 * power)); [cam.f, cam.r, cam.u] = Q; }
		return cam;
	}
	beams(power, colour = [1, 0.86, 0.70]) { const { p, R } = this.seen, x = bent(this.car, [2.06, 0.5, 0.14])[0] + 0.05, on = power * (this.build[5] ? 1.7 : 1), at = new Float32Array(6), col = new Float32Array(6); for (let i = 0; i < 2; ++i) { at.set(add(p, turned(R, [x, i ? 0.5 : -0.5, 0.14 + lift(this.car)])), i * 3); col.set(colour.map(c => c * on * (this.shell.lost[i] ? 0.3 : 1)), i * 3); } return { beamAt: at, beamDir: turned(R, facing(0, -3.5 * RAD).f), beamCol: col }; }
}
const wave = x => { const i = floor(x), f = x - i, h = k => { const s = sin(k * 127.1 + 3.7) * 43758.5453; return (s - floor(s)) * 2 - 1; }, u = f * f * f * (f * (f * 6 - 15) + 10); return mix(h(i) * f, h(i + 1) * (f - 1), u) * 1.4; };
export const seeing = (eye, at, fov, near) => { const f = unit(sub(at, eye)), r = unit(cross(Z, f)), u = cross(f, r); return { eye, f, r, u, fov, near }; };

// ---- other cars: bots, ghosts and friends. Always see-through. ----
export const BOTS = [["NOVA", [0.02, 0.18, 1]], ["BLITZ", [1, 0.22, 0.01]], ["DUSTY", [0.95, 0.62, 0.01]], ["VOLT", [0.05, 0.8, 0.08]], ["ECHO", [0, 0.7, 0.75]], ["ROOK", [0.75, 0.75, 0.8]], ["SKYE", [0.9, 0.08, 0.45]]];
export class Other {
	constructor(models, course, name, color, car) { this.course = course; this.name = name; this.color = color; this.car = car; this.shell = new Shell(models, car, freshBuild(), name, { show: 0, color }); this.shell.build[2] = car % 3; models.get(car, false); this.travelled = 0; this.speed = 0; this.finish = -1; this.p = [0, 0, -50]; this.R = ID; }
	static bot(models, course, i, pace) { const [n, c] = BOTS[i % 7], b = new Other(models, course, n, c, (i * 5 + 6) % CARS); b.pace = pace; b.phase = i * 1.9; b.side = (i % 3 - 1) * 0.55; return b; }
	restart(line, from) { this.origin = line; this.travelled = from - line; this.speed = 0; this.finish = -1; this.move(0); }
	step(dt, clock, goal, go) {
		if (this.trail) return this.follow(dt, clock); if (this.live) return this.friend(dt); const c = this.course, here = this.origin + this.travelled, i = floor(here);
		if (go && dt > 0) { const form = this.pace * (1 + 0.035 * sin(clock * 0.21 + this.phase) + 0.02 * sin(clock * 0.53 + this.phase * 2)), want = this.finish >= 0 ? 0 : form * mix(c.at(i).speed, c.at(i + 1).speed, here - i), pull = clamp(8 - 0.13 * this.speed, 1.5, 6.5) * min(1, 0.45 + 0.6 * this.pace); this.speed = this.speed < want ? min(want, this.speed + pull * dt) : max(want, this.speed - 11 * dt); const was = this.travelled; this.travelled += this.speed * dt / SPACING; if (this.finish < 0 && this.travelled >= goal) this.finish = clock - dt * (this.travelled - goal) / max(1e-6, this.travelled - was); }
		this.move(dt);
	}
	move(dt) {
		const c = this.course, S = this.origin + this.travelled, on = a => { const k = floor(a), t = a - k, p = c.place(a), off = mix(c.at(k).offset, c.at(k + 1).offset, t) * 0.8 + this.side, r = add(mul(c.at(k).r, 1 - t), mul(c.at(k + 1).r, t)); return [p[0] + r[0] * off, p[1] + r[1] * off, p[2] + 0.03]; }, bend = c.at(floor(S)).bend, d = sub(on(S + 1.2), on(S - 1.2)), o = facing(atan2(d[1], d[0]), atan2(d[2], hypot(d[0], d[1])));
		this.p = add(on(S), [0, 0, 0.45]); this.R = both([o.f, o.r, o.u], about(X, clamp(bend * this.speed ** 2 / 9.81, -1, 1) * 3.5 * RAD)); this.shell.steer = Math.atan(2.6 * bend); this.roll(dt);
	}
	roll(dt) { const s = this.shell; for (let i = 0; i < 4; ++i) { s.spin[i] = (s.spin[i] + this.speed / 0.32 * dt) % (2 * PI); s.squeeze[i] = 0.12; } }
	follow(dt, clock) { // trail: t, p, f, u, a (how far)
		const T = this.trail, n = T.t.length - 1; let i = 0; if (this.at && T.t[this.at] <= clock) i = this.at; while (i < n - 1 && T.t[i + 1] <= clock) ++i; this.at = i; const k = clamp((clock - T.t[i]) / max(1e-3, T.t[i + 1] - T.t[i]), 0, 1), over = clock >= T.t[n];
		this.p = curve(T.p, i, k, n); const f = unit(add(mul(T.f[i], 1 - k), mul(T.f[i + 1], k))), u = unit(add(mul(T.u[i], 1 - k), mul(T.u[i + 1], k))), r = unit(cross(u, f)); this.R = [f, r, cross(f, r)]; this.travelled = mix(T.a[i], T.a[i + 1], k); this.speed = over ? 0 : len(sub(T.p[i + 1], T.p[i])) / max(1e-3, T.t[i + 1] - T.t[i]); this.finish = over ? T.t[n] : -1; this.roll(dt);
	}
	friend(dt) { // the newest message, moved on by its speed and smoothed
		const L = this.live, age = min(0.6, (performance.now() - L.when) / 1000), want = add(L.p, mul(L.v, age)), k = len(sub(want, this.p)) > 15 ? 1 : 1 - exp(-10 * dt); this.p = add(add(this.p, mul(L.v, dt)), mul(sub(want, add(this.p, mul(L.v, dt))), k)); const f = unit(add(mul(this.R[0], 1 - k), mul(L.f, k))), u0 = unit(add(mul(this.R[2], 1 - k), mul(L.u, k))), r = unit(cross(u0, f)); this.R = [f, r, cross(f, r)]; this.speed = dot(L.v, f); this.shell.steer = L.steer ?? 0; this.travelled = L.a + this.speed * age / SPACING; this.roll(dt);
	}
	see(player, eye) { const gap = min(len(sub(player, this.p)), len(sub(eye, this.p))); this.shell.ghost.show = mix(0.07, 0.8, fade(5, 42, gap)) * fade(2.5, 6, gap) * (this.finish >= 0 && this.speed < 1 && !this.live ? 0 : 1); return this.shell.ghost.show > 0.012 ? this.shell.draw(this.p, this.R) : null; }
}
function curve(P, i, t, n) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(n, i + 2)]; if (len(sub(b, c)) > 25) return b; return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); }
