// Draws everything with WebGL 2. No outside library.
import * as S from "./shaders.js";
import { clamp, mix, unit, cross, dot, sub, SNOW, RED, VALLEY, FIRE, CITY, ICE, SAND, BLOOM } from "./core.js";
const { sin, cos, tan, abs, min, max, floor, PI, hypot, round } = Math;

export async function unpack(url) {
	const r = await fetch(url); if (!r.ok) throw new Error("could not load " + url);
	const b = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
	for (const m of Object.values(head.meshes)) { const at = 4 + n; m.vb = new Uint8Array(b, at + m.v, m.verts * (m.low ? 28 : 12)); m.ib = m.wide ? new Uint32Array(b, at + m.i, m.count) : new Uint16Array(b, at + m.i, m.count); }
	return head;
}
export const picture = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("could not load " + url)); i.src = url; });

export function mat(rows) { const [a, b, c] = rows; return new Float32Array([a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, a[3], b[3], c[3], 1]); } // rows of 4 numbers
// f, r, u: where the thing's own axes point. p: where it stands.
export const pose = (p, f, r, u) => new Float32Array([f[0], f[1], f[2], 0, r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, p[0], p[1], p[2], 1]);
export function times(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; ++c) for (let r = 0; r < 4; ++r) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
function inverse(m) {
	const a = Array.from(m), o = Array.from({ length: 16 }, (_, i) => i % 5 ? 0 : 1);
	for (let c = 0; c < 4; ++c) { let p = c; for (let r = c; r < 4; ++r) if (abs(a[c * 4 + r]) > abs(a[c * 4 + p])) p = r; for (let k = 0; k < 4; ++k) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; }
		const d = a[c * 4 + c]; for (let k = 0; k < 4; ++k) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; } for (let r = 0; r < 4; ++r) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; ++k) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } } }
	return new Float32Array(o);
}

export const LOOK = [ // how good it looks: picture size, shadows, smooth edges, tree distance, grass distance
	{ name: "LOW", scale: 0.6, shadow: 0, msaa: 0, near: 24, grass: 24, blur: 0 }, { name: "MEDIUM", scale: 0.8, shadow: 1024, msaa: 2, near: 42, grass: 42, blur: 0 }, { name: "HIGH", scale: 1, shadow: 2048, msaa: 4, near: 62, grass: 62, blur: 0.5 }, { name: "ULTRA", scale: 1, shadow: 4096, msaa: 4, near: 95, grass: 85, blur: 0.6 }];

export class Gfx {
	constructor(canvas) {
		const gl = this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
		if (!gl) throw new Error("This browser cannot show 3D. Try Chrome or Edge.");
		this.canvas = canvas; this.float = !!gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear"); this.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
		this.programs = {}; this.slots = {}; this.time = 0; this.meshes = {}; this.scaleNow = 1;
		for (const [k, s] of Object.entries(S)) if (s.v) { this.programs[k] = this.compile(k, s.v, s.f); if (s.sf) this.programs[k + "S"] = this.compile(k + " shadow", s.sv ?? s.v, s.sf); }
		this.quad = this.vao([[0, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2, gl.FLOAT, false, 8, 0]]);
		this.shapes = Object.fromEntries(Object.entries(shapes()).map(([k, m]) => [k, { ...m, vb: this.buffer(m.P), nb: this.buffer(m.N), ib: this.buffer(m.I, gl.ELEMENT_ARRAY_BUFFER) }]));
		this.blank = this.flat([255, 255, 255, 255]); this.puffBuffer = this.buffer(new Float32Array(12 * 4000), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); this.puffVao = this.vao([[0, this.quadBuffer = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])), 2, gl.FLOAT, false, 8, 0], [4, this.puffBuffer, 4, gl.FLOAT, false, 48, 0, 1], [5, this.puffBuffer, 4, gl.FLOAT, false, 48, 16, 1], [6, this.puffBuffer, 4, gl.FLOAT, false, 48, 32, 1]]);
		this.setLook(2);
	}
	compile(name, v, f) {
		const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); (p.parts ??= []).push(o); }
		gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`shader ${name}: ${p.parts.map(o => gl.getShaderInfoLog(o)).join(" ")} ${gl.getProgramInfoLog(p)}`);
		p.u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); ++i) { const a = gl.getActiveUniform(p, i), n = a.name.replace("[0]", ""); p.u[n] = [gl.getUniformLocation(p, a.name), a.type, a.size]; } return p;
	}
	use(name, values) { const gl = this.gl, p = this.p = this.programs[name]; gl.useProgram(p); p.unit = 0; this.set(this.shared); this.set(values); return p; }
	set(values) {
		const gl = this.gl, p = this.p; for (const k in values) { const u = p.u[k]; if (!u) continue; const v = values[k], [at, t] = u;
			if (t === gl.FLOAT) v.length ? gl.uniform1fv(at, v) : gl.uniform1f(at, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(at, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(at, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(at, v); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(at, false, v); else if (t === gl.INT) gl.uniform1i(at, v);
			else { const n = (p.slots ??= {})[k] ??= Object.keys(p.slots ?? {}).length; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(v.kind, v.t); gl.uniform1i(at, n); } }
	}
	buffer(data, kind = this.gl.ARRAY_BUFFER, how = this.gl.STATIC_DRAW) { const gl = this.gl, b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(kind, b); gl.bufferData(kind, data, how); return b; }
	vao(list, index) { // slot, data or buffer, numbers, type, normalised, step, start, per instance
		const gl = this.gl, made = list.map(l => l[1] instanceof WebGLBuffer ? l[1] : this.buffer(l[1])), v = gl.createVertexArray(), ib = index && !(index instanceof WebGLBuffer) ? this.buffer(index, gl.ELEMENT_ARRAY_BUFFER) : index; gl.bindVertexArray(v);
		list.forEach(([slot, , n, type, norm, step, start, each], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, made[i]); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, type, !!norm, step, start); if (each) gl.vertexAttribDivisor(slot, 1); });
		if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); v.made = [...made.filter((b, i) => !(list[i][1] instanceof WebGLBuffer)), ...(ib && ib !== index ? [ib] : [])]; return v;
	}
	drop(v) { if (!v) return; for (const b of v.made ?? []) this.gl.deleteBuffer(b); this.gl.deleteVertexArray(v); }
	flat(c) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); return { t, kind: gl.TEXTURE_2D }; }
	texture(img, srgb = true, clampEdge = false) {
		const gl = this.gl, t = gl.createTexture(), k = gl.TEXTURE_2D; gl.bindTexture(k, t); gl.texImage2D(k, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(k); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (clampEdge) for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(k, w, gl.CLAMP_TO_EDGE); return { t, kind: k };
	}
	layers(imgs, srgb) {
		const gl = this.gl, t = gl.createTexture(), k = gl.TEXTURE_2D_ARRAY, n = imgs[0].width; gl.bindTexture(k, t); gl.texStorage3D(k, 11, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, n, n, imgs.length); imgs.forEach((m, i) => gl.texSubImage3D(k, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, m)); gl.generateMipmap(k); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameterf(k, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return { t, kind: k };
	}
	async load() {
		const names = ["gravel_road", "rocky_trail", "forrest_ground_01", "leafy_grass", "forest_ground_04"], D = "data/", [plants, bark, needle, rock, stump, fern, shrub, ...ground] = await Promise.all([unpack(D + "plants.pak"), picture(D + "pine_bark.jpg"), picture(D + "pine_branch.png"), ...["rock", "stump", "fern", "shrub"].map(n => picture(D + n + ".jpg")), ...names.map(n => picture(D + n + ".jpg")), ...names.map(n => picture(D + n + "_n.jpg"))]);
		this.groundD = this.layers(ground.slice(0, 5), true); this.groundM = this.layers(ground.slice(5), false); this.bark = this.texture(bark); this.leaf = this.texture(needle, true, true); this.pics = { rock: this.texture(rock), stump: this.texture(stump), fern: this.texture(fern), shrub: this.texture(shrub) };
		const gl = this.gl; this.plants = plants.meshes;
		for (const m of Object.values(this.plants)) { const vb = this.buffer(m.vb), room = this.buffer(new Float32Array(8), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); m.room = room; m.size = 1; m.vao = this.vao([[0, vb, 3, gl.FLOAT, false, 28, 0], [1, vb, 3, gl.BYTE, true, 28, 12], [2, vb, 2, gl.FLOAT, false, 28, 16], [3, vb, 4, gl.UNSIGNED_BYTE, true, 28, 24], [4, room, 4, gl.FLOAT, false, 32, 0, 1], [5, room, 4, gl.FLOAT, false, 32, 16, 1]], m.ib); }
	}
	carMesh(m) { const gl = this.gl, vb = this.buffer(m.vb); return { solid: m.solid, count: m.count, type: m.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size: m.wide ? 4 : 2, vao: this.vao([[0, m.own = vb, 3, gl.SHORT, true, 12, 0], [1, vb, 1, gl.SHORT, false, 12, 6], [2, vb, 3, gl.BYTE, true, 12, 8]], m.ib) }; }

	setLook(k) { this.look = LOOK[k]; this.lookIndex = k; this.wide = 0; if (this.shadow) { this.gl.deleteTexture(this.shadow.t); this.shadowFbo.forEach(f => this.gl.deleteFramebuffer(f)); this.shadow = null; } this.shadowMap(); }
	shadowMap() {
		const gl = this.gl, n = this.look.shadow || 4, t = gl.createTexture(), k = gl.TEXTURE_2D_ARRAY; gl.bindTexture(k, t); gl.texStorage3D(k, 1, gl.DEPTH_COMPONENT24, n, n, 2);
		for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(k, a, b);
		this.shadow = { t, kind: k }; this.shadowSize = n; this.shadowFbo = [0, 1].map(i => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, t, 0, i); gl.drawBuffers([gl.NONE]); return f; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	}
	target(w, h, depth) {
		const gl = this.gl, k = gl.TEXTURE_2D, make = (a, b, c) => { const t = gl.createTexture(); gl.bindTexture(k, t); gl.texStorage2D(k, 1, a, w, h); for (const [x, y] of [[gl.TEXTURE_MIN_FILTER, b], [gl.TEXTURE_MAG_FILTER, b], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(k, x, y); gl.framebufferTexture2D(gl.FRAMEBUFFER, c, k, t, 0); return { t, kind: k }; };
		const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const tex = make(this.float ? gl.RGBA16F : gl.RGBA8, gl.LINEAR, gl.COLOR_ATTACHMENT0), z = depth ? make(gl.DEPTH_COMPONENT24, gl.NEAREST, gl.DEPTH_ATTACHMENT) : null; return { f, tex, z, w, h };
	}
	sized() {
		const gl = this.gl, c = this.canvas, dpr = min(window.devicePixelRatio || 1, 1.5), W = max(320, round(c.clientWidth * dpr)), H = max(180, round(c.clientHeight * dpr)), s = this.look.scale * this.scaleNow, w = round(W * s / 8) * 8, h = round(H * s / 8) * 8;
		if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } if (this.wide === w && this.high === h) return;
		for (const t of [this.main, ...(this.blooms ?? [])]) if (t) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.tex.t); if (t.z) gl.deleteTexture(t.z.t); } if (this.multi) { gl.deleteFramebuffer(this.multi.f); this.multi.r.forEach(r => gl.deleteRenderbuffer(r)); this.multi = null; }
		this.wide = w; this.high = h; this.main = this.target(w, h, true); this.blooms = [2, 4, 8, 16, 32].map(k => this.target(max(2, w / k | 0), max(2, h / k | 0)));
		if (this.look.msaa) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); this.multi = { f, r: [[this.float ? gl.RGBA16F : gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([k, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.look.msaa, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; }) }; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(f); this.multi = null; } }
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	}

	setWorld(w) {
		const gl = this.gl, old = this.world; if (old) { for (const v of [old.vLand, old.vRoad, old.vFar, old.vCards, ...old.vWater.map(q => q.vao), ...old.vSolid.map(q => q.vao)]) this.drop(v); }
		const land = m => this.vao([[0, m.P, 3, gl.FLOAT, false, 12, 0], [1, m.N, 3, gl.FLOAT, false, 12, 0], [2, m.C, 4, gl.UNSIGNED_BYTE, true, 4, 0]], m.I); this.world = w;
		w.vLand = land(w.landMesh); w.nLand = w.landMesh.I.length; w.vRoad = land(w.roadMesh); w.nRoad = w.roadMesh.I.length; w.vFar = land(w.farMesh); w.nFar = w.farMesh.I.length; w.landMesh = w.roadMesh = w.farMesh = null;
		w.vWater = w.waters.map(q => ({ lava: q.lava, sea: q.sea, n: q.I.length, vao: this.vao([[0, q.P, 3, gl.FLOAT, false, 12, 0], [1, q.C, 4, gl.FLOAT, false, 16, 0]], q.I) }));
		w.vSolid = Object.entries(w.solids.lists).filter(([, l]) => l.length).map(([k, l]) => { const s = this.shapes[k], b = new Float32Array(l), f = gl.FLOAT, i = this.buffer(b), v = this.vao([[0, s.vb, 3, f, false, 12, 0], [1, s.nb, 3, f, false, 12, 0], ...[[4, 4, 0], [5, 4, 16], [6, 4, 32], [7, 4, 48], [8, 2, 64]].map(([a, n, o]) => [a, i, n, f, false, 72, o, 1])], s.ib); v.made.push(i); return { vao: v, n: s.I.length, count: l.length / 18 }; }); w.solids.lists = null;
		// Plants in squares of 24 m, so only the ones nearby are sent.
		const split = list => { const m = new Map(); for (const o of list) { const k = (floor(o[0] / 24) + 100) * 1000 + floor(o[1] / 24) + 100; (m.get(k) ?? m.set(k, []).get(k)).push(o); } for (const [k, l] of m) m.set(k, new Float32Array(l.flat())); return m; };
		w.fields = []; const trees = w.sprouts.tree ?? []; w.kinds.forEach((n, i) => { const l = trees.filter(o => o[7] === i); if (l.length) w.fields.push({ name: n, tree: true, cells: split(l) }); }); for (const [n, l] of Object.entries(w.sprouts)) if (n !== "tree") w.fields.push({ name: n, tree: false, cells: split(l) });
		w.nCards = trees.length; w.sprouts = null; if (trees.length) { const b = this.buffer(new Float32Array(trees.flat())); w.vCards = this.vao([[0, this.quadBuffer, 2, gl.FLOAT, false, 8, 0], [4, b, 4, gl.FLOAT, false, 32, 0, 1], [5, b, 4, gl.FLOAT, false, 32, 16, 1]]); w.vCards.made.push(b); this.bake(w); }
	}
	// Takes a picture of each kind of tree, for the ones far away.
	bake(w) {
		const gl = this.gl, k = gl.TEXTURE_2D; this.pic ??= [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(k, t); gl.texStorage2D(k, 7, gl.RGBA8, 1024, 512); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(k, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(k, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, kind: k }; });
		this.cards = new Float32Array(16); const f = gl.createFramebuffer(), z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 1024, 512); this.shared = {}; gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
		for (let pass = 0; pass < 2; ++pass) {
			gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, k, this.pic[pass].t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.viewport(0, 0, 1024, 512); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			w.kinds.forEach((n, i) => { const m = this.plants[n], hw = max(abs(m.low[0]), m.high[0], abs(m.low[2]), m.high[2]) * 1.02, h = m.high[1] - m.low[1]; this.cards.set([hw, h, m.low[1], i], i * 4); gl.viewport(i * 256, 0, 256, 512);
				gl.bindBuffer(gl.ARRAY_BUFFER, m.room); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 0, 0, 1, 0]), gl.DYNAMIC_DRAW); this.use("plant", { uVP: mat([[1 / hw, 0, 0, 0], [0, 0, 2 / h, -1 - 2 * m.low[1] / h], [0, 1 / 20, 0, 0]]), uTex: this.leaf, uBark: this.bark, uBake: pass + 1, uWind: [0, 0, 0, 0], uSnow: w.snowy ? 1 : 0, uKind: w.map, uCut: [0, 0], uShadowMap: this.shadow }); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, 1); });
			gl.bindTexture(k, this.pic[pass].t); gl.generateMipmap(k);
		}
		gl.deleteFramebuffer(f); gl.deleteRenderbuffer(z); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	}

	// cam: eye, f, r, u, fov, near. env: light and air. things: cars, puffs, line
	draw(cam, env, things, dt) {
		const gl = this.gl, w = this.world; this.sized(); this.time += dt; const W = this.wide, H = this.high, lx = tan(cam.fov * PI / 360), ly = lx * H / W, far = 9000, near = cam.near ?? 0.25, { eye, f, r, u } = cam;
		const VP = mat([[r[0] / lx, r[1] / lx, r[2] / lx, -dot(r, eye) / lx], [u[0] / ly, u[1] / ly, u[2] / ly, -dot(u, eye) / ly], [0, 0, 0, 0]]), k = (far + near) / (far - near); for (let c = 0; c < 3; ++c) { VP[c * 4 + 2] = f[c] * k; VP[c * 4 + 3] = f[c]; } VP[14] = -dot(f, eye) * k - 2 * far * near / (far - near); VP[15] = -dot(f, eye);
		// Shadows: a sharp square near the car and a wide one around it.
		const L = env.sun, R = unit(cross([0, 0, 1], L)), U = cross(L, R), on = this.look.shadow > 0 && env.shadows, mats = [0, 1].map(i => { const half = i ? 165 : 27, c = [0, 1, 2].map(a => things.focus[a] + f[a] * (i ? 90 : 12) * (a < 2 ? 1 : 0)), t = 2 * half / this.shadowSize, x = floor(dot(R, c) / t) * t, y = floor(dot(U, c) / t) * t, z = dot(L, c), d = i ? 420 : 160; return mat([[R[0] / half, R[1] / half, R[2] / half, -x / half], [U[0] / half, U[1] / half, U[2] / half, -y / half], [-L[0] / d, -L[1] / d, -L[2] / d, z / d]]); }), both = new Float32Array(32); both.set(mats[0]); both.set(mats[1], 16);
		const wind = [this.time, env.wind, things.focus[0], things.focus[1]], lamps = [...w.lamps].map(q => [hypot(q[0] - things.focus[0] - f[0] * 25, q[1] - things.focus[1] - f[1] * 25), q]).filter(q => env.night > 0.02 || w.map === FIRE).sort((a, b) => a[0] - b[0]).slice(0, 10).map(q => q[1]), lampAt = new Float32Array(40), lampCol = new Float32Array(30), glow = w.map === FIRE ? 1 : env.night; lamps.forEach((q, i) => { lampAt.set(q.slice(0, 4), i * 4); lampCol.set(q.slice(4).map(v => v * glow), i * 3); });
		this.shared = { uVP: VP, uEye: eye, uSun: L, uSunCol: env.sunCol, uSkyTop: env.top, uSkyLow: env.low, uGround: env.ground, uFogCol: env.fogCol, uFog: [env.fog, env.thin, env.rain, this.time], uShadow: both, uShadowMap: this.shadow, uShadowOn: on ? 1 : 0, uLamp: lampAt, uLampCol: lampCol, uLamps: lamps.length, uBeamAt: things.beamAt ?? new Float32Array(6), uBeamDir: things.beamDir ?? [1, 0, 0], uBeamCol: things.beamCol ?? new Float32Array(6), uWind: wind, uSnow: w.snowy ? 1 : 0, uKind: w.map, uNight: env.night, uWet: env.wet, uRight: r, uUp: u, uFwd: f };
		gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
		if (on) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); for (let i = 0; i < 2; ++i) {
			gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo[i]); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT); const M = { uVP: mats[i], uEye: [0, 0, 0] };
			if (w.nCards) { this.use("cardS", { ...M, uPic: this.pic[0], uCards: this.cards, uCut: [0, 0], uSide: R }); gl.bindVertexArray(w.vCards); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, w.nCards); }
			this.use("solidS", M); for (const s of w.vSolid) { gl.bindVertexArray(s.vao); gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, s.count); }
			this.use("carS", M); for (const c of things.cars) if (!c.ghost) this.car(c, 0, true);
		} gl.disable(gl.POLYGON_OFFSET_FILL); }
		gl.bindFramebuffer(gl.FRAMEBUFFER, (this.multi ?? this.main).f); gl.viewport(0, 0, W, H); gl.clearColor(...env.fogCol, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		this.use("car", {}); for (const c of things.cars) this.car(c, 0);
		this.use("ground", { uD: this.groundD, uM: this.groundM, uFar: 0 }); gl.bindVertexArray(w.vRoad); gl.drawElements(gl.TRIANGLES, w.nRoad, gl.UNSIGNED_INT, 0); gl.bindVertexArray(w.vLand); gl.drawElements(gl.TRIANGLES, w.nLand, gl.UNSIGNED_INT, 0); this.set({ uFar: 1 }); gl.bindVertexArray(w.vFar); gl.drawElements(gl.TRIANGLES, w.nFar, gl.UNSIGNED_INT, 0);
		this.use("solid", {}); for (const s of w.vSolid) { gl.bindVertexArray(s.vao); gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, s.count); }
		this.plantsNear(w, eye, f, lx); const cut = [this.look.near - 8, 8];
		if (w.nCards) { this.use("card", { uPic: this.pic[0], uPicN: this.pic[1], uCards: this.cards, uCut: cut, uSide: [0, 0, 0] }); gl.bindVertexArray(w.vCards); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, w.nCards); }
		for (const q of w.vWater) { this.use("water", { uLava: q.lava ? 1 : 0, uSea: q.sea ? 1 : 0 }); gl.bindVertexArray(q.vao); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); }
		this.use("skydome", { uLens: [lx, ly], uCloud: env.cloud, uStars: env.night, uAurora: w.map === ICE ? env.night : 0 }); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); // the see-through value marks the car, which moves with the camera and is not blurred
		for (const q of things.lines ?? []) if (q.n) { this.use("line", { uGain: q.gain, uSoft: q.soft ?? 0 }); q.buffer ??= this.buffer(q.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); q.vao ??= this.vao([[0, q.buffer, 4, gl.FLOAT, false, 32, 0], [1, q.buffer, 4, gl.FLOAT, false, 32, 16]]); if (q.changed !== false) { gl.bindBuffer(gl.ARRAY_BUFFER, q.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q.data, 0, q.n * 8); q.changed = false; } gl.bindVertexArray(q.vao); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1.5, -3); gl.drawArrays(gl.TRIANGLES, 0, q.n); gl.disable(gl.POLYGON_OFFSET_FILL); }
		this.use("car", {}); for (const c of things.cars) if (!c.ghost) this.car(c, 1);
		if (things.puffs.n) { this.use("puff", {}); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, things.puffs.data, 0, things.puffs.n * 12); gl.bindVertexArray(this.puffVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, things.puffs.n); }
		gl.disable(gl.BLEND); gl.depthMask(true); if (this.multi) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.multi.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
		gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); let from = this.main; this.shared = {};
		this.blooms.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use("down", { uTex: from.tex, uPx: [0.5 / b.w, 0.5 / b.h], uFirst: i ? 0 : 1 }); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); from = b; });
		gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 4; i > 0; --i) { const b = this.blooms[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use("up", { uTex: this.blooms[i].tex, uPx: [1 / this.blooms[i].w, 1 / this.blooms[i].h] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.disable(gl.BLEND);
		gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.use("post", { uTex: this.main.tex, uBloom: this.blooms[0].tex, uDepth: this.main.z, uExp: env.exposure, uClock: this.time % 10, uFade: things.fade ?? 1, uBlur: this.last && things.blur !== false && dt > 0 ? this.look.blur * min(1.5, 1 / 60 / dt) : 0, uBack: inverse(VP), uPrev: this.last ?? VP }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); this.last = VP;
	}
	plantsNear(w, eye, f, lx) {
		const gl = this.gl, wide = Math.atan(lx) + 0.12, side = Math.sin(wide), front = Math.cos(wide), fl = hypot(f[0], f[1]) || 1, fx = f[0] / fl, fy = f[1] / fl; this.pile ??= new Float32Array(8 * 30000);
		for (const q of w.fields) { const m = this.plants[q.name], big = q.name === "rock" || q.name === "stump" || q.name.startsWith("cactus"), reach = q.tree ? this.look.near : big ? 260 : q.name === "shrub" || q.name === "fern" ? this.look.grass * 1.25 : this.look.grass, C = Math.ceil(reach / 24), cx = floor(eye[0] / 24), cy = floor(eye[1] / 24); let n = 0;
			for (let a = -C; a <= C; ++a) for (let b = -C; b <= C; ++b) { const X = (cx + a + 0.5) * 24 - eye[0], Y = (cy + b + 0.5) * 24 - eye[1], d = X * fx + Y * fy; if (hypot(X, Y) > reach + 17 || d < -20 || abs(X * fy - Y * fx) * front > d * side + 24) continue; const l = q.cells.get((cx + a + 100) * 1000 + cy + b + 100); if (l && n + l.length <= this.pile.length) { this.pile.set(l, n); n += l.length; } }
			if (!n) continue; this.use("plant", { uTex: this.pics[q.name] ?? this.leaf, uBark: this.bark, uBake: 0, uCut: [reach - 8, 8], uFrom: eye }); gl.bindBuffer(gl.ARRAY_BUFFER, m.room); if (m.size < n) { m.size = n * 1.5 | 0; gl.bufferData(gl.ARRAY_BUFFER, m.size * 4, gl.DYNAMIC_DRAW); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pile, 0, n); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, n / 8); }
	}
	car(c, glass, shadow) {
		const gl = this.gl; this.set({ uW: c.W, uDent: c.dents, uPush: c.pushes, uDents: c.hurt ? 12 : 0, uCol: c.cols, uMat: c.mats, uMud: c.mud ?? 0, uGhost: c.ghost ?? 0, uGhostCol: c.ghostCol ?? [0.4, 0.1, 1], uGlassHurt: c.crack ?? 0, uLost: c.lost, uSmash: c.smash, uBrake: c.brake ?? 0, uIsGlass: glass });
		for (const p of c.parts) { const m = p.mesh; if (!m || (shadow && p.inside)) continue; const n = glass ? m.count - m.solid : m.solid; if (!n) continue; this.set({ uPart: p.at, uBend: p.stiff ? 0 : 1, uInside: p.inside || c.inside ? 1 : 0 }); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, n, m.type, glass ? m.solid * m.size : 0); }
	}
}

function shapes() {
	const cube = { P: [], N: [], I: [] }, add = (m, p, n) => { m.P.push(...p); m.N.push(...n); return m.P.length / 3 - 1; };
	for (const [n, a, b] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]]) { const k = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([s, t]) => add(cube, [0, 1, 2].map(i => (n[i] + a[i] * s + b[i] * t) / 2), n)); cube.I.push(k[0], k[1], k[2], k[1], k[3], k[2]); }
	const round1 = (top) => { const m = { P: [], N: [], I: [] }, n = 16; for (let i = 0; i < n; ++i) { const t = [i, i + 1].map(k => k / n * 2 * PI), s = top ? 0 : 0.7, q = t.map(a => [add(m, [cos(a) / 2, sin(a) / 2, -0.5], [cos(a), sin(a), s]), add(m, [cos(a) / 2 * top, sin(a) / 2 * top, 0.5], [cos(a), sin(a), s])]); m.I.push(q[0][0], q[1][0], q[0][1], q[1][0], q[1][1], q[0][1]); for (const [z, r] of [[-1, 1], [1, top]]) if (r) { const c = add(m, [0, 0, z / 2], [0, 0, z]), a = add(m, [cos(t[0]) / 2, sin(t[0]) / 2, z / 2], [0, 0, z]), b = add(m, [cos(t[1]) / 2, sin(t[1]) / 2, z / 2], [0, 0, z]); m.I.push(c, a, b); } } return m; };
	const ball = { P: [], N: [], I: [] }, A = 18, B = 10; for (let j = 0; j <= B; ++j) for (let i = 0; i <= A; ++i) { const t = j / B * PI, p = i / A * 2 * PI, n = [Math.sin(t) * cos(p), Math.sin(t) * sin(p), cos(t)]; add(ball, n.map(v => v / 2), n); } for (let j = 0; j < B; ++j) for (let i = 0; i < A; ++i) { const k = j * (A + 1) + i; ball.I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
	return Object.fromEntries(Object.entries({ cube, cylinder: round1(1), cone: round1(0), sphere: ball }).map(([k, m]) => [k, { P: new Float32Array(m.P), N: new Float32Array(m.N), I: new Uint16Array(m.I) }]));
}

const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export const TIMES = ["SUNNY", "GOLDEN", "SUNSET", "NIGHT"];
// Light and air for a time of day and a weather: 0 clear, 1 rain, 2 storm.
export function air(map, time, weather) {
	const T = [ { h: 47, y: 128, sun: [3.5, 3.2, 2.7], top: [0.10, 0.23, 0.52], low: [0.36, 0.50, 0.68], fog: [0.40, 0.51, 0.64], ground: [0.085, 0.080, 0.055], thick: 0.00055, exp: 0.95, night: 0 }, { h: 15, y: 150, sun: [3.6, 2.25, 1.15], top: [0.12, 0.23, 0.48], low: [0.66, 0.55, 0.46], fog: [0.62, 0.50, 0.40], ground: [0.08, 0.06, 0.04], thick: 0.0011, exp: 1.02, night: 0 },
		{ h: 8, y: 172, sun: [4.2, 2.35, 1.05], top: [0.11, 0.17, 0.36], low: [0.80, 0.52, 0.34], fog: [0.66, 0.44, 0.29], ground: [0.065, 0.048, 0.036], thick: 0.0014, exp: 1.25, night: 0.26 }, { h: 38, y: 60, sun: [0.16, 0.22, 0.36], top: [0.006, 0.012, 0.032], low: [0.020, 0.032, 0.062], fog: [0.014, 0.022, 0.042], ground: [0.008, 0.009, 0.012], thick: 0.0011, exp: 2.1, night: 1 } ][time], a = T.h * PI / 180, y = T.y * PI / 180;
	const e = { sun: [-cos(a) * cos(y), -cos(a) * sin(y), sin(a)], sunCol: T.sun, top: T.top, low: T.low, ground: T.ground, fogCol: T.fog, fog: T.thick, thin: 0.006, rain: 0, wind: 1, cloud: [0.50, 0.55, 0.60, 0.42][time], night: T.night, wet: 0, exposure: T.exp, shadows: true };
	const grey = v => { const g = v[0] * 0.3 + v[1] * 0.5 + v[2] * 0.2; return v.map((q, i) => mix(q, g * [0.93, 1, 1.08][i], 0.8)); };
	if (weather) { const k = weather === 2 ? 0.62 : 0.8; e.top = grey(T.top.map((q, i) => mix(q, T.low[i], 0.5) * k)); e.low = grey(T.low).map(v => v * k); e.fogCol = grey(T.fog).map(v => v * k * 0.95); e.sunCol = T.sun.map(v => v * (weather === 2 ? 0.10 : 0.22)); e.fog = T.thick * (weather === 2 ? 4.5 : 3); e.cloud = 0.98; e.rain = weather === 2 ? 1 : 0.55; e.wet = weather === 2 ? 1 : 0.8; e.wind = weather === 2 ? 3 : 1.7; e.exposure *= 1.12; }
	if (map === SNOW || map === ICE) { e.wet = 0; e.ground = e.ground.map((v, i) => v + e.low[i] * 0.22); e.low = e.low.map(v => v * 0.8); e.exposure *= time === 2 ? 0.44 : 0.29; } if (map === RED) { e.wet = 0; e.exposure *= 0.80; e.ground = [0.16, 0.075, 0.035].map(v => v * (e.night > 0.9 ? 0.06 : 1)); } if (map === SAND) { e.wet = 0; e.ground = [0.20, 0.135, 0.07].map(v => v * (e.night > 0.9 ? 0.06 : 1)); e.exposure *= 0.66; if (weather) { e.fogCol = e.fogCol.map((v, i) => v * [1.35, 1.0, 0.62][i]); e.low = e.low.map((v, i) => v * [1.35, 1, 0.65][i]); e.top = e.top.map((v, i) => v * [1.3, 1, 0.7][i]); } }
	if (map === FIRE) { e.wet = 0; e.fogCol = e.fogCol.map((v, i) => v * [0.75, 0.58, 0.52][i]); e.low = e.low.map((v, i) => v * [0.82, 0.62, 0.55][i]); e.fog *= 1.6; e.cloud = max(e.cloud, 0.75); } if (map === VALLEY) { e.wet = max(e.wet, 0.6); e.fog *= 1.4; } if (map === CITY) { e.wet = max(e.wet, 0.62); if (e.night > 0.9) { e.low = [0.050, 0.036, 0.062]; e.fogCol = [0.034, 0.026, 0.044]; e.ground = [0.022, 0.020, 0.026]; e.exposure = 1.7; } }
	return e;
}
