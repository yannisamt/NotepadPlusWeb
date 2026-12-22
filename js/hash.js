/* MD5 (RFC 1321), SHA-1 et SHA-2 (Web Crypto). */
'use strict';
function md5(data) {
  const n = data.length, len = ((n + 72) >>> 6) << 6, b = new Uint8Array(len), v = new DataView(b.buffer);
  b.set(data); b[n] = 0x80;
  v.setUint32(len - 8, (n * 8) >>> 0, true); v.setUint32(len - 4, Math.floor(n / 536870912), true);
  const S = [7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21], K = [...Array(64)].map((_, i) => (Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < len; o += 64) {
    let [a, x, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const f = r === 0 ? (x & c) | (~x & d) : r === 1 ? (d & x) | (~d & c) : r === 2 ? x ^ c ^ d : c ^ (x | ~d);
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const s = S[r * 4 + i % 4], t = (a + f + K[i] + v.getUint32(o + g * 4, true)) | 0;
      a = d; d = c; c = x; x = (x + ((t << s) | (t >>> (32 - s)))) | 0;
    }
    h = [(h[0] + a) | 0, (h[1] + x) | 0, (h[2] + c) | 0, (h[3] + d) | 0];
  }
  const out = new DataView(new ArrayBuffer(16));
  h.forEach((w, i) => out.setUint32(i * 4, w >>> 0, true));
  return [...new Uint8Array(out.buffer)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function digest(algo, data) {
  if (algo === 'MD5') return md5(data);
  if (!crypto.subtle) throw new Error('SHA indisponible hors contexte sécurisé');
  return [...new Uint8Array(await crypto.subtle.digest(algo, data))].map(x => x.toString(16).padStart(2, '0')).join('');
}
