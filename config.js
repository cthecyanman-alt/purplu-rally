// The online service (the same one as the PC game, this number is public) and the server friends race through.
const q = new URLSearchParams(location.search), here = location.hostname === "localhost" || location.hostname === "127.0.0.1";
export const TITLE = "1DE3F9";
export const API = here && q.has("api") ? `http://127.0.0.1:${+q.get("api")}` : `https://${TITLE}.playfabapi.com`;
export const RELAY = here ? `ws://127.0.0.1:${+(q.get("relay") ?? 8766)}` : "wss://purplu-rally.eb-erver.workers.dev"; // filled in once the address is chosen
