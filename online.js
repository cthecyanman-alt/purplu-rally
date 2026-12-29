// Accounts, friends and shared progress, with the same service as the PC game (see RallyOnline.cpp), and racing friends live.
import { API, TITLE, RELAY } from "./config.js";
const WORDS = { UsernameNotAvailable: "THAT USERNAME IS TAKEN. TRY ANOTHER ONE", NameNotAvailable: "THAT USERNAME IS TAKEN. TRY ANOTHER ONE", InvalidUsernameOrPassword: "WRONG USERNAME OR PASSWORD", AccountNotFound: "WRONG USERNAME OR PASSWORD", InvalidUsername: "PICK ANOTHER USERNAME", ProfaneDisplayName: "PICK ANOTHER USERNAME", InvalidPassword: "PICK ANOTHER PASSWORD", UsersAlreadyFriends: "YOU ARE FRIENDS ALREADY", AccountBanned: "THIS ACCOUNT IS BLOCKED", NoAnswer: "NO CONNECTION. CHECK YOUR INTERNET" };
export const explain = e => WORDS[e] ?? "THAT DID NOT WORK. TRY AGAIN LATER";
const keep = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }, kept = k => { try { return localStorage.getItem(k); } catch { return null; } };
export class Online {
	constructor(changed) { this.changed = changed; this.name = kept("purplu.name") ?? ""; this.key = kept("purplu.key") ?? ""; this.ticket = ""; this.id = ""; this.friends = []; this.note = ""; this.bad = false; this.busy = false; }
	get in() { return !!this.ticket; }
	tell(t, bad = false) { this.note = t; this.bad = bad; this.changed?.("note"); }
	async call(method, body) { // gives { data } or { error }
		const stop = new AbortController(), late = setTimeout(() => stop.abort(), 15000);
		try { const r = await fetch(`${API}/Client/${method}`, { method: "POST", signal: stop.signal, headers: { "Content-Type": "application/json", ...(this.ticket ? { "X-Authorization": this.ticket } : {}) }, body: JSON.stringify(body) }), j = await r.json(); return r.ok && !j.error ? { data: j.data ?? j } : { error: j.error || "Unknown" }; } catch { return { error: "NoAnswer" }; } finally { clearTimeout(late); }
	}
	async enter(method, body, user, remember) {
		if (this.busy) return false; this.busy = true; this.tell(method === "RegisterPlayFabUser" ? "MAKING YOUR ACCOUNT" : "LOGGING IN"); const { data, error } = await this.call(method, { TitleId: TITLE, ...body }); this.busy = false;
		if (!data?.SessionTicket) { if (!remember && error !== "NoAnswer") { this.key = ""; keep("purplu.key"); this.tell("PLEASE LOG IN AGAIN", true); } else this.tell(explain(error), true); return false; }
		this.ticket = data.SessionTicket; this.id = data.PlayFabId; this.name = user; keep("purplu.name", user); this.tell("WELCOME, " + user);
		if (remember) { const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map(v => v.toString(16).padStart(2, "0")).join(""), l = await this.call("LinkCustomID", { CustomId: fresh, ForceLink: true }); if (l.data) { this.key = fresh; keep("purplu.key", fresh); } } // a random key for this browser, never the password
		this.changed?.("in"); await this.loadFriends(); return true;
	}
	signUp(user, password) { return this.enter("RegisterPlayFabUser", { Username: user, Password: password, DisplayName: user, RequireBothUsernameAndEmail: false }, user, true); }
	logIn(user, password) { return this.enter("LoginWithPlayFab", { Username: user, Password: password }, user, true); }
	again() { return this.key && this.name ? this.enter("LoginWithCustomID", { CustomId: this.key, CreateAccount: false }, this.name, false) : Promise.resolve(false); }
	async logOut() { if (this.busy) return; if (this.in && this.key) await this.call("UnlinkCustomID", { CustomId: this.key }); this.ticket = this.key = this.name = this.id = ""; this.friends = []; keep("purplu.key"); keep("purplu.name"); this.tell("YOU ARE LOGGED OUT"); this.changed?.("out"); }
	async addFriend(user) { if (this.busy || !this.in) return false; if (user === this.name) { this.tell("THAT IS YOU", true); return false; } this.busy = true; const { data, error } = await this.call("AddFriend", { FriendUsername: user }); this.busy = false; if (!data) { this.tell(error === "AccountNotFound" ? "NOBODY HAS THAT USERNAME" : explain(error), true); return false; } this.tell(user + " IS ON YOUR LIST NOW"); await this.loadFriends(); return true; }
	async loadFriends() { const { data } = await this.call("GetFriendsList", {}); if (data?.Friends) this.friends = data.Friends.map(f => ({ id: f.FriendPlayFabId, name: (f.TitleDisplayName || f.Username || "").toUpperCase().slice(0, 12) })).filter(f => f.name).sort((a, b) => a.name < b.name ? -1 : 1); this.changed?.("friends"); }
	async read(keys, who) { const { data } = await this.call("GetUserData", who ? { PlayFabId: who, Keys: keys } : { Keys: keys }); if (!data) return null; const o = {}; for (const [k, v] of Object.entries(data.Data ?? {})) o[k] = v.Value; return o; }
	async write(values, open) { return !!(await this.call("UpdateUserData", { Data: values, Permission: open ? "Public" : "Private" })).data; }
}

// ---- progress that follows the account ----
const parse = t => { try { return JSON.parse(t); } catch { return null; } };
// mine: this browser. cloud: the account. base: what this browser last agreed with the account.
export function merge(mine, cloud, base, id) {
	const other = base?.id && base.id !== id; if (!cloud) return other ? null : mine; if (other) return cloud; const from = base?.id === id ? base : { coins: 0, free: 0 };
	return { coins: Math.max(0, (cloud.coins | 0) + (mine.coins | 0) - (from.coins | 0)), free: Math.max(0, (cloud.free | 0) + (mine.free | 0) - (from.free | 0)), owned: [...new Set([...(cloud.owned ?? []), ...(mine.owned ?? [])])], daily: Math.max(cloud.daily | 0, mine.daily | 0), learned: !!(cloud.learned || mine.learned), ...((mine.at | 0) >= (cloud.at | 0) ? { car: mine.car, builds: mine.builds, at: mine.at } : { car: cloud.car, builds: cloud.builds, at: cloud.at }) };
}
export function fastest(a = {}, b = {}) { const o = { ...a }; for (const [k, v] of Object.entries(b)) if (!o[k] || v[0] < o[k][0]) o[k] = v; return o; }

// A drive in few letters: place every step seconds. Used for ghosts of friends, and read by the PC game too.
export function packTrail(t) {
	const end = t.t.at(-1), step = Math.max(0.25, end / 880), n = Math.max(2, Math.ceil(end / step) + 1), b = new DataView(new ArrayBuffer(20 + n * 8)); let i = 0; const at = s => { while (i < t.t.length - 2 && t.t[i + 1] < s) ++i; const k = Math.min(1, Math.max(0, (s - t.t[i]) / Math.max(1e-3, t.t[i + 1] - t.t[i]))); return { p: t.p[i].map((v, q) => v + (t.p[i + 1][q] - v) * k), f: k < 0.5 ? t.f[i] : t.f[i + 1], u: k < 0.5 ? t.u[i] : t.u[i + 1] }; };
	const first = at(0).p, was = first.map((v, k) => Math.round(v * (k < 2 ? 50 : 20))); b.setUint8(0, 1); b.setUint8(1, t.car); b.setUint16(2, n, true); b.setFloat32(4, end, true); first.forEach((v, k) => b.setFloat32(8 + k * 4, v, true));
	const small = v => Math.max(-127, Math.min(127, Math.round(v)));
	for (let k = 0, o = 20; k < n; ++k, o += 8) { const s = at(Math.min(end, k * end / (n - 1))), dx = Math.round(s.p[0] * 50) - was[0], dy = Math.round(s.p[1] * 50) - was[1], dz = small(Math.round(s.p[2] * 20) - was[2]); was[0] += dx; was[1] += dy; was[2] += dz; const yaw = Math.atan2(s.f[1], s.f[0]), side = [-s.f[1], s.f[0], 0], l = Math.hypot(...side) || 1; b.setInt16(o, Math.max(-32767, Math.min(32767, dx)), true); b.setInt16(o + 2, Math.max(-32767, Math.min(32767, dy)), true); b.setInt8(o + 4, dz); b.setInt8(o + 5, small(yaw / Math.PI * 127)); b.setInt8(o + 6, small(s.f[2] * 127)); b.setInt8(o + 7, small((s.u[0] * side[0] + s.u[1] * side[1]) / l * 127)); }
	let text = ""; for (const v of new Uint8Array(b.buffer)) text += String.fromCharCode(v); return btoa(text);
}
export function openTrail(text, course) {
	try {
		const raw = atob(text), b = new DataView(new ArrayBuffer(raw.length)); for (let i = 0; i < raw.length; ++i) b.setUint8(i, raw.charCodeAt(i)); const n = b.getUint16(2, true), end = b.getFloat32(4, true); if (b.getUint8(0) !== 1 || n < 2 || raw.length < 20 + n * 8 || !(end > 0)) return null;
		const T = { car: Math.min(16, b.getUint8(1)), t: [], p: [], f: [], u: [], a: [] }, w = [0, 1, 2].map(k => Math.round(b.getFloat32(8 + k * 4, true) * (k < 2 ? 50 : 20))); let near = course.nearest([w[0] / 50, w[1] / 50, w[2] / 20]), gone = near - 6; if (gone > course.n / 2) gone -= course.n;
		for (let k = 0, o = 20; k < n; ++k, o += 8) { w[0] += b.getInt16(o, true); w[1] += b.getInt16(o + 2, true); w[2] += b.getInt8(o + 4); const p = [w[0] / 50, w[1] / 50, w[2] / 20], yaw = b.getInt8(o + 5) / 127 * Math.PI, z = b.getInt8(o + 6) / 127, c = Math.sqrt(Math.max(0, 1 - z * z)), f = [Math.cos(yaw) * c, Math.sin(yaw) * c, z], s = [-Math.sin(yaw), Math.cos(yaw), 0], up = [-Math.cos(yaw) * z, -Math.sin(yaw) * z, c], r = b.getInt8(o + 7) / 127, q = Math.sqrt(Math.max(0, 1 - r * r)); const next = course.nearest(p, near, 30); let d = next - near; if (d > course.n / 2) d -= course.n; if (d < -course.n / 2) d += course.n; gone += d; near = next; T.t.push(end * k / (n - 1)); T.p.push(p); T.f.push(f); T.u.push(up.map((v, i) => v * q + s[i] * r)); T.a.push(gone); }
		return T;
	} catch { return null; }
}
export const readJson = parse;

// ---- racing friends live ----
export class Room {
	constructor(on) { this.on = on; this.players = new Map(); this.code = ""; this.host = false; this.me = 0; this.loaded = new Set(); }
	static get ready() { return !!RELAY; }
	open(code, hello) { // code "" makes a new room
		return new Promise(done => {
			let s; try { s = this.s = new WebSocket(RELAY); } catch { done("NO CONNECTION. TRY AGAIN LATER"); return; } const late = setTimeout(() => { s.close(); done("NO CONNECTION. TRY AGAIN LATER"); }, 8000);
			s.onopen = () => s.send(JSON.stringify({ k: "join", room: code, ...hello }));
			s.onclose = () => { clearTimeout(late); done("NO CONNECTION. TRY AGAIN LATER"); if (this.code) { this.code = ""; this.on("closed"); } };
			s.onmessage = e => {
				const m = parse(e.data); if (!m) return;
				if (m.k === "in") { clearTimeout(late); this.code = m.room; this.me = m.you; this.host = m.host === m.you; this.players = new Map(m.players.map(p => [p.id, p])); done(""); this.on("players"); } else if (m.k === "no") { clearTimeout(late); done(m.why === "full" ? "THAT ROOM IS FULL" : m.why === "busy" ? "THAT ROOM IS RACING. TRY AGAIN IN A MINUTE" : "NO ROOM HAS THAT CODE"); s.close(); }
				else if (m.k === "new") { this.players.set(m.p.id, m.p); this.on("players"); } else if (m.k === "bye") { const p = this.players.get(m.id); this.players.delete(m.id); this.host = m.host === this.me; this.on("players", p); } else this.on(m.k, m);
			};
		});
	}
	send(m) { if (this.s?.readyState === 1 && this.s.bufferedAmount < 20000) this.s.send(JSON.stringify(m)); }
	leave() { this.code = ""; this.s?.close(); this.s = null; this.players.clear(); }
}
