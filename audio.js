// Sounds: loops that follow the car, single sounds and the lobby music.
import { clamp } from "./core.js";
const { sin, pow, abs, max, min, PI, random, exp } = Math, ENGINE = [["engine_idle", 1080], ["engine_low", 2400], ["engine_mid", 4000], ["engine_high", 6200]];
export const SONGS = [["GARAGE", "lobby_garage"], ["NEON", "lobby_neon"], ["SUNSET", "lobby_sunset"], ["MOUNTAIN KING", "lobby_king"], ["WILLIAM TELL", "lobby_tell"], ["ELISE", "lobby_elise"], ["WINTER", "lobby_winter"], ["TOCCATA", "lobby_toccata"]];
// The six songs the maker of this game made. The mix plays only these.
export const OLD_MIX = SONGS.length, OWN = ["01", "02", "04", "05", "07", "09"].map(n => ["MY SONG " + +n, "my_song_" + n]);
SONGS.push(...OWN);
export class Sound {
	constructor(info) { this.info = info; this.bufs = {}; this.loops = {}; this.level = 0; this.load = 0; this.boost = 0; this.last = {}; this.wait = { pop: 0, bump: 0, stone: 0, hit: 0 }; this.airTime = 0; this.vol = { all: 0.7, car: 0.8, music: 0.5, menu: 0.5 }; }
	// Browsers only allow sound after a click or a key.
	start() {
		if (this.c) { this.c.resume(); return; } const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.connect(c.destination); this.car = c.createGain(); this.car.connect(this.out); this.menu = c.createGain(); this.menu.connect(this.out); this.music = c.createGain(); this.music.connect(this.out); this.look = c.createAnalyser(); this.look.fftSize = 512; this.look.smoothingTimeConstant = 0.72; this.music.connect(this.look); this.bars = new Uint8Array(256); this.volumes();
		this.dull = c.createBiquadFilter(); this.dull.type = "lowpass"; this.dull.frequency.value = 20000; this.dull.connect(this.car); this.dullE = c.createBiquadFilter(); this.dullE.type = "lowpass"; this.dullE.frequency.value = 20000; this.dullE.connect(this.car);
		for (const n of this.info.shots) this.get(n); for (const n of Object.keys(this.info.loops)) if (!n.startsWith("lobby")) this.get(n);
	}
	volumes() { if (!this.c) return; const v = this.vol; this.out.gain.value = v.all; this.car.gain.value = v.car; this.menu.gain.value = v.menu; }
	get(n) { return this.bufs[n] ??= fetch(`data/${n}.mp3`).then(r => r.arrayBuffer()).then(b => this.c.decodeAudioData(b)).then(b => this.bufs[n] = b).catch(() => null); }
	play(n, v = 1, menu = false, rate = 1) { const b = this.bufs[n]; if (!this.c || !(b instanceof AudioBuffer) || v <= 0.01) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(menu ? this.menu : this.car); s.start(); }
	one(n, k, v) { this.play(`${n}_${1 + Math.floor(random() * k)}`, v, false, 0.95 + random() * 0.1); }
	loop(n, v, rate = 1) {
		let l = this.loops[n]; const b = this.bufs[n]; if (!l) { if (v < 0.002 || !(b instanceof AudioBuffer)) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.12; s.loopEnd = min(b.duration, 0.12 + this.info.loops[n]); g.gain.value = 0; s.connect(g).connect(n.startsWith("engine") ? this.dullE : this.dull); s.start(0, 0.12); l = this.loops[n] = { s, g }; }
		const t = this.c.currentTime; l.g.gain.setTargetAtTime(v * this.level, t, 0.03); l.s.playbackRate.setTargetAtTime(clamp(rate, 0.3, 3), t, 0.02);
	}
	hush() { if (!this.c) return; for (const l of Object.values(this.loops)) l.g.gain.setTargetAtTime(0, this.c.currentTime, 0.08); this.level = 0; }
	step(dt, n) { // n: what the car is doing
		if (!this.c || dt <= 0) return; const to = (a, b, k) => a + (b - a) * min(1, dt * k); this.level = to(this.level, n.volume ?? 1, 6); this.load = to(this.load, n.throttle, 12); const speed = abs(n.speed), rpm = max(n.rpm, 700), last = ENGINE.length - 1, inside = n.inside, L = (a, b, c) => this.loop(a, b, c);
		ENGINE.forEach(([name, r], i) => { let w = 1; if (i > 0 && rpm < r) w = clamp((rpm - ENGINE[i - 1][1]) / (r - ENGINE[i - 1][1]), 0, 1); if (i < last && rpm > r) w = clamp((ENGINE[i + 1][1] - rpm) / (ENGINE[i + 1][1] - r), 0, 1); L(name, sin(w * PI / 2) * (i ? 0.34 + 0.46 * this.load : 0.55) * (inside ? 0.8 : 1), rpm / r); });
		this.boost = to(this.boost, this.load * clamp((rpm - 2500) / 3000, 0, 1), 2.5); L("turbo_whistle", 0.16 * this.boost, 0.7 + 0.6 * this.boost); L("horn", n.horn ? 0.55 : 0); const roll = clamp(speed / 28, 0, 1), rain = n.rain ?? 0, time = performance.now() / 1000, ears = inside ? 0.45 : 1;
		L("gravel_roll", 0.6 * n.onRoad * pow(roll, 0.7), 0.75 + 0.45 * roll); L("grass_roll", 0.55 * n.onGrass * pow(roll, 0.7), 0.8 + 0.4 * roll); L("gravel_slide", 0.75 * n.slip * (n.onRoad + 0.6 * n.onGrass) * clamp(speed / 6, 0, 1), 0.85 + 0.25 * roll); L("wind", (0.4 * roll * roll + (n.storm ?? 0) * (0.16 + 0.1 * sin(time * 0.7) * sin(time * 0.31))) * (inside ? 0.7 : 1), 0.8 + 0.5 * roll); L("rain", 0.34 * rain * (inside ? 0.45 : 1)); L("rain_roof", (inside ? 0.42 : 0.05) * rain); L("wet_road", rain > 0 ? 0.3 * n.onRoad * roll : 0, 0.8 + 0.4 * roll); L("forest_ambience", 0.3 * (n.birds ?? 1) * (1 - rain) * (1 - 0.8 * roll) * (inside ? 0.5 : 1)); const w = n.water ?? [0, 0, 0]; L("river", 0.5 * w[0] * ears); L("waterfall", 0.85 * w[1] * ears); L("waves", 0.6 * w[2] * ears);
		this.dull.frequency.setTargetAtTime(inside ? 2600 : 20000, this.c.currentTime, 0.05); this.dullE.frequency.setTargetAtTime(inside ? 4200 : 20000, this.c.currentTime, 0.05);
		const W = this.wait, P = this.last; for (const k in W) W[k] -= dt; if (n.quiet) { this.last = n; return; }
		if (P.gear !== undefined && n.gear !== P.gear) { this.one("gear_shift", 3, inside ? 0.75 : 0.5); if (n.gear > P.gear && rpm > 5500 && this.load > 0.6) this.one("backfire", 3, 0.5); }
		if (P.throttle > 0.7 && n.throttle <= 0.7 && rpm > 3800 && W.pop <= 0) { W.pop = 0.7; this.one("turbo_blowoff", 2, 0.45 * this.boost + 0.1); if (rpm > 5200 && random() < 0.6) this.one("backfire", 3, 0.65); }
		if (P.hand !== undefined && n.hand !== P.hand) this.play(n.hand ? "handbrake_pull" : "handbrake_release", inside ? 0.8 : 0.45);
		if (n.air) this.airTime += dt; else { if (this.airTime > 0.28) this.one("land_heavy", 2, clamp(this.airTime * 1.3, 0.3, 1)); this.airTime = 0; }
		if (n.bump > 0.55 && W.bump <= 0 && speed > 3) { W.bump = 0.22; this.one("suspension", 3, clamp(n.bump * 0.35, 0.12, 0.6)); } if (W.stone <= 0 && speed > 7 && n.onRoad > 0.2 && !n.city) { W.stone = (0.12 + random() * 0.68) * (1.6 - roll) * (1.2 - 0.7 * n.slip); this.one("stones", 4, (0.08 + random() * 0.22) * (0.5 + 0.7 * roll)); }
		this.last = n;
	}
	hit(strength, tree) { if (this.wait.hit > 0 || strength < 0.6) return; this.wait.hit = 0.15; const v = clamp(strength / 9, 0.12, 1); if (tree && strength > 1.5) this.one("tree_hit", 2, v); this.one(strength > 4.5 ? "crash_heavy" : "crash_light", 3, v); }
	async song(i) { // -1: stop
		const id = this.songId = (this.songId ?? 0) + 1, old = this.now; if (!this.c) return; const t = this.c.currentTime; if (i < 0) { this.now = null; if (old) { old.g.gain.setTargetAtTime(0, t, 0.12); old.s.stop(t + 0.8); } return; }
		const n = SONGS[i][1], b = await this.get(n); if (id !== this.songId || !b) return; if (old) { old.g.gain.setTargetAtTime(0, t, 0.12); old.s.stop(t + 0.8); } const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.12; s.loopEnd = min(b.duration, 0.12 + (this.info.loops[n] ?? 1e9)); s.boost = n.startsWith("my_song") ? 1.5 : 1; g.gain.value = this.vol.music * s.boost; s.connect(g).connect(this.music); s.start(0, 0.12); this.now = { s, g, i }; if (this.old && this.old !== n) delete this.bufs[this.old]; this.old = n;
	}
	musicLevel() { if (this.now) this.now.g.gain.value = this.vol.music * this.now.s.boost; }
	beat() { if (!this.now) return null; this.look.getByteFrequencyData(this.bars); return this.bars; }
}
