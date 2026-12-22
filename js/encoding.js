/* Encodages : détection, décodage (TextDecoder) et encodage. */
'use strict';
const ENC = {
  main: [['ansi', 'ANSI'], ['utf8', 'UTF-8'], ['utf8bom', 'UTF-8-BOM'], ['utf16be', 'UCS-2 BE BOM'], ['utf16le', 'UCS-2 LE BOM']],
  sets: {
    'Arabe': [['iso-8859-6', 'ISO 8859-6'], ['windows-1256', 'Windows-1256']],
    'Balte': [['iso-8859-4', 'ISO 8859-4'], ['iso-8859-13', 'ISO 8859-13'], ['windows-1257', 'Windows-1257']],
    'Celtique': [['iso-8859-14', 'ISO 8859-14']],
    'Cyrillique': [['iso-8859-5', 'ISO 8859-5'], ['koi8-r', 'KOI8-R'], ['koi8-u', 'KOI8-U'], ['x-mac-cyrillic', 'Macintosh'], ['ibm866', 'OEM 866'], ['windows-1251', 'Windows-1251']],
    'Europe centrale': [['iso-8859-2', 'ISO 8859-2'], ['windows-1250', 'Windows-1250']],
    'Chinois': [['big5', 'Big5'], ['gbk', 'GB2312 (GBK)'], ['gb18030', 'GB18030']],
    'Europe de l\'Est': [['iso-8859-16', 'ISO 8859-16']],
    'Grec': [['iso-8859-7', 'ISO 8859-7'], ['windows-1253', 'Windows-1253']],
    'Hébreu': [['iso-8859-8', 'ISO 8859-8'], ['windows-1255', 'Windows-1255']],
    'Japonais': [['shift_jis', 'Shift-JIS'], ['euc-jp', 'EUC-JP']],
    'Coréen': [['euc-kr', 'EUC-KR']],
    'Europe du Nord': [['iso-8859-10', 'ISO 8859-10']],
    'Thaï': [['windows-874', 'TIS-620 (874)']],
    'Turc': [['windows-1254', 'Windows-1254']],
    'Europe occidentale': [['windows-1252', 'Windows-1252'], ['iso-8859-3', 'ISO 8859-3'], ['iso-8859-15', 'ISO 8859-15'], ['macintosh', 'Mac Roman']],
    'Vietnamien': [['windows-1258', 'Windows-1258']]
  },
  maps: {},
  label(e) {
    const all = [...this.main, ...Object.values(this.sets).flat()];
    return (all.find(x => x[0] === e) || [e, e])[1];
  },
  codec(e) { return e === 'ansi' ? 'windows-1252' : e.startsWith('utf8') ? 'utf-8' : e === 'utf16le' ? 'utf-16le' : e === 'utf16be' ? 'utf-16be' : e; },
  detect(b) {
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return 'utf8bom';
    if (b[0] === 0xFF && b[1] === 0xFE) return 'utf16le';
    if (b[0] === 0xFE && b[1] === 0xFF) return 'utf16be';
    try { new TextDecoder('utf-8', { fatal: true }).decode(b); return 'utf8'; } catch { return 'ansi'; }
  },
  decode(bytes, enc) { return new TextDecoder(this.codec(enc)).decode(bytes); },
  /* Table inverse construite à partir du décodeur du navigateur. */
  table(codec) {
    if (this.maps[codec]) return this.maps[codec];
    const m = new Map(), d = new TextDecoder(codec);
    for (let i = 0; i < 256; i++) { const c = d.decode(new Uint8Array([i])); if (c.length === 1 && c !== '\uFFFD') m.set(c, [i]); }
    if (/shift_jis|euc|gbk|gb18030|big5/.test(codec))
      for (let a = 0x81; a < 0xFF; a++) for (let b = 0x40; b < 0xFF; b++) {
        const c = d.decode(new Uint8Array([a, b]));
        if ([...c].length === 1 && c !== '\uFFFD' && !m.has(c)) m.set(c, [a, b]);
      }
    return this.maps[codec] = m;
  },
  /* Renvoie {bytes, lost} : lost = nombre de caractères non représentables. */
  encode(text, enc) {
    if (enc === 'utf8') return { bytes: new TextEncoder().encode(text), lost: 0 };
    if (enc === 'utf8bom') { const u = new TextEncoder().encode(text), o = new Uint8Array(u.length + 3); o.set([0xEF, 0xBB, 0xBF]); o.set(u, 3); return { bytes: o, lost: 0 }; }
    if (enc === 'utf16le' || enc === 'utf16be') {
      const le = enc === 'utf16le', o = new Uint8Array(text.length * 2 + 2), v = new DataView(o.buffer);
      v.setUint16(0, 0xFEFF, le);
      for (let i = 0; i < text.length; i++) v.setUint16(2 + i * 2, text.charCodeAt(i), le);
      return { bytes: o, lost: 0 };
    }
    const m = this.table(this.codec(enc)), out = []; let lost = 0;
    for (const c of text) { const b = m.get(c); if (b) out.push(...b); else { out.push(63); lost++; } }
    return { bytes: new Uint8Array(out), lost };
  }
};
