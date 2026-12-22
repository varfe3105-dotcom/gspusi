// Verschlüsselung für private Daten (Sport, Schlaf). Gegenstück zu src/private.js in der PC-App, beide gleich halten.
// Der Schlüssel entsteht aus dem Code, den der PC anzeigt. Supabase sieht nur verschlüsselten Text.
const enc = new TextEncoder(), dec = new TextDecoder();
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: ohne I, L, O, U

const toB64 = (u) => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Eingabe in Vierergruppen zeigen */
export const prettyCode = (t) => (String(t).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 28).match(/.{1,4}/g) || []).join('-');

export async function readCode(text) {
  const c = String(text || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (c.length !== 28 || [...c].some((x) => !ABC.includes(x))) throw new Error('Der Code hat 28 Zeichen.');
  const bits = [...c.slice(0, 26)].map((x) => ABC.indexOf(x).toString(2).padStart(5, '0')).join('');
  const raw = Uint8Array.from({ length: 16 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2));
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  if (ABC[sum[0] & 31] + ABC[sum[1] & 31] !== c.slice(26)) throw new Error('Der Code stimmt nicht. Bitte noch einmal vergleichen.');
  return raw;
}

/** Neuer Code für jemanden ohne PC (Leas Sport-Coach): 128 Bit Zufall + 2 Prüfzeichen, gleiches Format wie vom PC */
export async function newCode() {
  const raw = crypto.getRandomValues(new Uint8Array(16));
  const bits = [...raw].map((b) => b.toString(2).padStart(8, '0')).join('') + '00';
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  return prettyCode(bits.match(/.{5}/g).map((x) => ABC[parseInt(x, 2)]).join('') + ABC[sum[0] & 31] + ABC[sum[1] & 31]);
}

/** Nicht auslesbarer Schlüssel (extractable: false) */
export async function keyFrom(code, uid) {
  const base = await crypto.subtle.importKey('raw', await readCode(code), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('gspusi-privat-v1'), info: enc.encode(uid) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const bind = (uid, name) => enc.encode(`${uid}|${name}`);
export async function seal(key, uid, name, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bind(uid, name) }, key, enc.encode(JSON.stringify(value)));
  return `v1.${toB64(iv)}.${toB64(new Uint8Array(ct))}`;
}
export async function open(key, uid, name, text) {
  const [v, iv, ct] = String(text).split('.');
  if (v !== 'v1' || !iv || !ct) throw new Error('Unbekanntes Format');
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv), additionalData: bind(uid, name) }, key, fromB64(ct))));
}
