// Reine JS-Hilfsfunktionen fuer Base64 (React Native / Hermes hat kein Buffer).

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP: number[] = (() => {
  const table = new Array<number>(256).fill(-1);
  for (let i = 0; i < ALPHABET.length; i++) {
    table[ALPHABET.charCodeAt(i)] = i;
  }
  table['-'.charCodeAt(0)] = 62;
  table['_'.charCodeAt(0)] = 63;
  return table;
})();

export const base64ToBytes = (b64: string): Uint8Array => {
  let len = b64.length;
  while (len > 0 && (b64.charCodeAt(len - 1) === 61 || b64.charCodeAt(len - 1) <= 32)) {
    len--;
  }
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let pos = 0;
  for (let i = 0; i < len; i++) {
    const v = LOOKUP[b64.charCodeAt(i)];
    if (v === undefined || v < 0) continue;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[pos++] = (buffer >> bits) & 0xff;
    }
  }
  return pos === out.length ? out : out.subarray(0, pos);
};

export const bytesToBase64 = (bytes: Uint8Array): string => {
  const parts: string[] = [];
  const CHUNK = 3 * 4096; // Vielfaches von 3, damit kein Padding in der Mitte entsteht
  for (let start = 0; start < bytes.length; start += CHUNK) {
    const end = Math.min(start + CHUNK, bytes.length);
    let s = '';
    let i = start;
    for (; i + 2 < end; i += 3) {
      const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      s +=
        ALPHABET[(n >> 18) & 63] +
        ALPHABET[(n >> 12) & 63] +
        ALPHABET[(n >> 6) & 63] +
        ALPHABET[n & 63];
    }
    if (i < end) {
      const rem = end - i;
      const n = (bytes[i] << 16) | ((rem === 2 ? bytes[i + 1] : 0) << 8);
      s += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63];
      s += rem === 2 ? ALPHABET[(n >> 6) & 63] + '=' : '==';
    }
    parts.push(s);
  }
  return parts.join('');
};
