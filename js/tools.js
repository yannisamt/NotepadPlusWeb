/* Outils (empreintes), modules intégrés (MIME, convertisseur, comparaison, JSON/XML) et Exécution. */
'use strict';
const Tools = {
  /* Markdown minimal pour l'aperçu. */
  markdown(src) {
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
    let out = '', code = false, list = false;
    for (const l of src.split(/\r?\n/)) {
      if (l.startsWith('```')) { code = !code; out += code ? '<pre>' : '</pre>'; continue; }
      if (code) { out += esc(l) + '\n'; continue; }
      const li = l.match(/^\s*[-*+]\s+(.*)/), h = l.match(/^(#{1,6})\s+(.*)/);
      if (list && !li) { out += '</ul>'; list = false; }
      if (li) { if (!list) out += '<ul>'; list = true; out += `<li>${inline(li[1])}</li>`; }
      else if (h) out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
      else if (l.trim()) out += `<p>${inline(l)}</p>`;
    }
    return '<style>body{font:16px/1.6 system-ui;max-width:800px;margin:2em auto;padding:0 1em}pre{background:#eee;padding:1em}</style>' + out;
  }
};
async function showHash(algo, value) {
  const out = el('textarea', { rows: 6, readonly: 'readonly' }, value);
  if (await dialog('Empreinte ' + algo, out, [['Copier', true], ['Fermer', false]])) NPP.toClipboard(out.value);
}
async function hashText(algo) {
  const t = el('textarea', { rows: 6, placeholder: 'Texte à hacher…' }, NPP.ed().getSelectedText());
  const out = el('textarea', { rows: 4, readonly: 'readonly', placeholder: 'Empreinte' });
  const each = el('input', { type: 'checkbox' });
  const calc = async () => {
    try {
      const parts = each.checked ? t.value.split('\n') : [t.value];
      out.value = (await Promise.all(parts.map(p => digest(algo, new TextEncoder().encode(p))))).join('\n');
    } catch (e) { out.value = e.message; }
  };
  t.oninput = each.onchange = calc; calc();
  if (await dialog('Générer ' + algo, el('div', {}, t, el('label', { class: 'choice' }, each, 'Une empreinte par ligne'), out), [['Copier le résultat', true], ['Fermer', false]])) NPP.toClipboard(out.value);
}
async function hashFiles(algo) {
  const files = await pickFiles(); if (!files.length) return;
  try {
    const lines = [];
    for (const f of files) lines.push(`${await digest(algo, new Uint8Array(await f.arrayBuffer()))}  ${f.name}`);
    showHash(algo, lines.join('\n'));
  } catch (e) { toast(e.message, true); }
}
for (const [id, algo] of [['md5', 'MD5'], ['sha1', 'SHA-1'], ['sha256', 'SHA-256'], ['sha512', 'SHA-512']]) {
  cmd(`tools.${id}.text`, 'Générer…', () => hashText(algo));
  cmd(`tools.${id}.files`, 'Générer à partir de fichiers…', () => hashFiles(algo));
  cmd(`tools.${id}.sel`, 'Générer depuis la sélection vers le presse-papiers', async () => { try { await NPP.toClipboard(await digest(algo, new TextEncoder().encode(NPP.ed().getSelectedText()))); toast('Empreinte copiée'); } catch (e) { toast(e.message, true); } });
}
const safe = fn => t => { try { return fn(t); } catch (e) { toast('Conversion impossible : ' + e.message, true); return t; } };
const bytesToBin = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return s; };
const utf8d = s => new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)));
const b64 = t => btoa(bytesToBin(new TextEncoder().encode(t)));
const conv = (id, label, fn) => cmd('plug.' + id, label, () => NPP.mapSelections(safe(fn)), { rec: true });
conv('b64e', 'Encoder en Base64', b64);
conv('b64d', 'Décoder du Base64', t => utf8d(atob(t.replace(/\s/g, ''))));
conv('b64ue', 'Encoder en Base64 URL', t => b64(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
conv('b64ud', 'Décoder du Base64 URL', t => utf8d(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));
conv('urle', 'Encoder URL', encodeURIComponent);
conv('urld', 'Décoder URL', decodeURIComponent);
conv('qpe', 'Encoder Quoted-Printable', t => [...new TextEncoder().encode(t)].map(b => (b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 10 ? String.fromCharCode(b) : '=' + b.toString(16).toUpperCase().padStart(2, '0')).join(''));
conv('qpd', 'Décoder Quoted-Printable', t => utf8d(t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/[\u0100-\uffff]/g, c => bytesToBin(new TextEncoder().encode(c)))));
conv('a2h', 'ASCII → Hexadécimal', t => [...new TextEncoder().encode(t)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase());
conv('h2a', 'Hexadécimal → ASCII', t => { const h = t.replace(/\s/g, ''); if (!/^([0-9a-f]{2})*$/i.test(h)) throw new Error('hexadécimal invalide'); return new TextDecoder().decode(Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16))); });
conv('rot13', 'ROT13', t => t.replace(/[a-z]/gi, c => String.fromCharCode((c <= 'Z' ? 90 : 122) >= c.charCodeAt(0) + 13 ? c.charCodeAt(0) + 13 : c.charCodeAt(0) - 13)));
const fmt = (id, label, fn) => cmd('plug.' + id, label, () => NPP.mapSelections(safe(fn), true), { rec: true });
fmt('jsonFmt', 'JSON : formater', t => JSON.stringify(JSON.parse(t), null, NPP.cfg.softTabs ? NPP.cfg.tabSize : '\t'));
fmt('jsonMin', 'JSON : compacter', t => JSON.stringify(JSON.parse(t)));
function xmlCheck(t) { const doc = new DOMParser().parseFromString(t, 'application/xml'), err = doc.querySelector('parsererror'); if (err) throw new Error(err.textContent.split('\n').slice(0, 3).join(' ')); }
function xmlPretty(t) {
  xmlCheck(t);
  const tokens = t.match(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<[^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>|[^<]+/g) || [];
  let depth = 0; const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const k = tokens[i].trim(); if (!k) continue;
    if (/^<\//.test(k)) depth--;
    const pad = '  '.repeat(Math.max(0, depth));
    if (/^<[^!?/]/.test(k) && !k.endsWith('/>')) {
      const next = tokens[i + 1] || '', close = tokens[i + 2] || '';
      if (next[0] !== '<' && close.startsWith('</')) { out.push(pad + k + next + close); i += 2; continue; }
      out.push(pad + k); depth++;
    } else out.push(pad + k);
  }
  return out.join('\n');
}
fmt('xmlFmt', 'XML : formater', xmlPretty);
fmt('xmlMin', 'XML : compacter', t => { xmlCheck(t); return t.replace(/>\s+</g, '><').trim(); });
cmd('plug.xmlCheck', 'XML : vérifier la syntaxe', () => { try { xmlCheck(NPP.text()); toast('XML bien formé'); } catch (e) { alertBox('Erreur XML', e.message); } });
cmd('plug.jsonCheck', 'JSON : vérifier la syntaxe', () => { try { JSON.parse(NPP.text()); toast('JSON valide'); } catch (e) { alertBox('Erreur JSON', e.message); } });

/* Comparaison ligne à ligne (plus longue sous-séquence commune). */
let compareMarks = [];
function clearCompare() { compareMarks.forEach(([s, id]) => s.removeMarker(id)); compareMarks = []; }
function lcsDiff(a, b) {
  let start = 0; while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let ea = a.length, eb = b.length; while (ea > start && eb > start && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const x = a.slice(start, ea), y = b.slice(start, eb), da = [], db = [];
  if (x.length * y.length > 2.5e7) return { da: x.map((_, i) => i + start), db: y.map((_, i) => i + start) };
  const w = y.length + 1, t = new Uint32Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i * w + j] = x[i] === y[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
    else if (j >= y.length || (i < x.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) da.push(start + i++);
    else db.push(start + j++);
  }
  return { da, db };
}
cmd('plug.compare', 'Comparer les deux vues', () => {
  clearCompare();
  if (!NPP.views[1].docs.length) return alertBox('Comparer', 'Placez le second fichier dans l\'autre vue (Affichage › Déplacer vers l\'autre vue), puis relancez la comparaison.');
  const [a, b] = NPP.views.map(v => v.doc.session);
  const { da, db } = lcsDiff(a.getDocument().getAllLines(), b.getDocument().getAllLines());
  for (const [s, rows, cls] of [[a, da, 'diff-del'], [b, db, 'diff-add']]) for (const r of rows) compareMarks.push([s, s.addMarker(mkRange(r, 0, r, 1), cls, 'fullLine')]);
  toast(da.length || db.length ? `${da.length} ligne(s) propre(s) à gauche, ${db.length} à droite` : 'Les deux documents sont identiques');
});
cmd('plug.compareClear', 'Effacer la comparaison', clearCompare);
cmd('plug.date', 'Insérer la date et l\'heure (courte)', () => NPP.ed().insert(new Date().toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })), { rec: true });
cmd('plug.dateLong', 'Insérer la date et l\'heure (longue)', () => NPP.ed().insert(new Date().toLocaleString('fr', { dateStyle: 'full', timeStyle: 'medium' })), { rec: true });
cmd('plug.uuid', 'Insérer un UUID', () => NPP.ed().insert(crypto.randomUUID()), { rec: true });

/* Exécution */
function expand(t) {
  const d = NPP.doc(), ed = NPP.ed(), p = ed.getCursorPosition();
  const vars = { FULL_CURRENT_PATH: d.path || d.name, FILE_NAME: d.name, NAME_PART: d.name.replace(/\.[^.]*$/, ''), EXT_PART: (d.name.match(/\.[^.]*$/) || [''])[0], CURRENT_WORD: ed.getSelectedText() || ed.session.getTextRange(ed.session.getWordRange(p.row, p.column)).trim(), CURRENT_LINE: p.row + 1, CURRENT_COLUMN: p.column + 1 };
  return t.replace(/\$\((\w+)\)/g, (m, k) => k in vars ? encodeURIComponent(vars[k]) : m);
}
NPP.runUrl = t => { const u = expand(t); if (!/^(https?|mailto):/i.test(u)) return toast('Seules les adresses http, https et mailto sont autorisées', true); window.open(u, '_blank', 'noopener'); };
cmd('run.run', 'Exécuter…', async () => {
  const r = await ask('Exécuter (ouvre une adresse web)', [{ k: 'url', label: 'Adresse — variables : $(CURRENT_WORD) $(FILE_NAME) $(NAME_PART) $(CURRENT_LINE)', value: 'https://fr.wikipedia.org/wiki/$(CURRENT_WORD)' }, { k: 'name', label: 'Enregistrer sous le nom (facultatif)' }]);
  if (!r) return;
  if (r.name) store.set('runs', [...store.get('runs', []).filter(x => x.name !== r.name), r]);
  NPP.runUrl(r.url);
}, { key: 'F5' });
cmd('run.manage', 'Supprimer les commandes enregistrées', () => { store.set('runs', []); toast('Commandes supprimées'); });
/* JavaScript exécuté dans un bac à sable isolé (aucun accès à l'application). */
cmd('run.js', 'Exécuter le JavaScript (bac à sable)', () => {
  const code = NPP.ed().getSelectedText() || NPP.text();
  const out = el('pre', { class: 'console' });
  const frame = el('iframe', { sandbox: 'allow-scripts', hidden: true });
  const onMsg = e => { if (e.source === frame.contentWindow) out.append(String(e.data) + '\n'); };
  addEventListener('message', onMsg);
  frame.srcdoc = `<script>const s=a=>parent.postMessage(a.map(x=>{try{return typeof x==='object'?JSON.stringify(x):String(x)}catch{return String(x)}}).join(' '),'*');for(const k of['log','info','warn','error'])console[k]=(...a)=>s(a);onerror=m=>s(['Erreur : '+m]);<\/script><script>${code.replace(/<\/script/gi, '<\\/script')}<\/script>`;
  alertBox('Console', el('div', {}, out, frame)).then(() => removeEventListener('message', onMsg));
}, { key: 'Ctrl+F5' });
for (const [id, label, url] of [['google', 'Rechercher sur Google', 'https://www.google.com/search?q=$(CURRENT_WORD)'], ['wiki', 'Rechercher sur Wikipédia', 'https://fr.wikipedia.org/w/index.php?search=$(CURRENT_WORD)'], ['mdn', 'Rechercher sur MDN', 'https://developer.mozilla.org/fr/search?q=$(CURRENT_WORD)'], ['mail', 'Envoyer le mot par e-mail', 'mailto:?subject=$(FILE_NAME)&body=$(CURRENT_WORD)']])
  cmd('run.' + id, label, () => NPP.runUrl(url));
