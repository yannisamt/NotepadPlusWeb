/* Menu Édition : casse, lignes, commentaires, blancs, colonnes, presse-papiers. */
'use strict';
const Range = () => ace.require('ace/range').Range;
const mkRange = (a, b, c, d) => new (Range())(a, b, c, d);

/* Remplace le texte de chaque sélection (ou tout le document si all et sélection vide). */
function mapSelections(fn, all) {
  const ed = NPP.ed(), s = ed.session;
  if (ed.getReadOnly()) return toast('Document en lecture seule', true);
  let rs = s.selection.getAllRanges().filter(r => !r.isEmpty());
  if (!rs.length) {
    if (!all) return toast('Sélectionnez d\'abord du texte');
    rs = [mkRange(0, 0, s.getLength() - 1, s.getLine(s.getLength() - 1).length)];
  }
  const single = rs.length === 1;
  rs.sort((a, b) => b.start.row - a.start.row || b.start.column - a.start.column).forEach(r => {
    const end = s.replace(r, fn(s.getTextRange(r)));
    if (single) s.selection.setSelectionRange(mkRange(r.start.row, r.start.column, end.row, end.column));
  });
}
NPP.mapSelections = mapSelections;
/* Applique fn(lignes) aux lignes sélectionnées, ou à tout le document. */
function mapLines(fn, { all = true, d = NPP.doc() } = {}) {
  if (d.readOnly) return toast('Document en lecture seule', true);
  const s = d.session, ed = NPP.views[NPP.viewOf(d)].ed, r = ed.session === s ? ed.getSelectionRange() : null;
  let a = 0, b = s.getLength() - 1;
  if (r && !r.isEmpty() && (r.end.row > r.start.row || !all)) { a = r.start.row; b = r.end.column ? r.end.row : Math.max(a, r.end.row - 1); }
  else if (!all && r) a = b = r.start.row;
  else if (b > 0 && s.getLine(b) === '') b--;
  const before = s.getLines(a, b), after = fn(before.slice());
  if (after.join('\n') !== before.join('\n')) s.replace(mkRange(a, 0, b, s.getLine(b).length), after.join('\n'));
}
NPP.mapLines = mapLines;
const caseFns = {
  upper: t => t.toLocaleUpperCase(),
  lower: t => t.toLocaleLowerCase(),
  proper: t => t.toLocaleLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase()),
  sentence: t => t.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase()),
  invert: t => [...t].map(c => c === c.toLocaleUpperCase() ? c.toLocaleLowerCase() : c.toLocaleUpperCase()).join(''),
  random: t => [...t].map(c => Math.random() < .5 ? c.toLocaleUpperCase() : c.toLocaleLowerCase()).join('')
};
const tabW = () => NPP.doc().session.getTabSize();
function expandTabs(l, n) { let o = ''; for (const c of l) o += c === '\t' ? ' '.repeat(n - o.length % n) : c; return o; }
function unexpand(l, n, leadingOnly) {
  l = expandTabs(l, n);
  if (leadingOnly) return l.replace(/^ +/, m => '\t'.repeat(Math.floor(m.length / n)) + ' '.repeat(m.length % n));
  let o = '';
  for (let i = 0; i < l.length; i += n) { const c = l.slice(i, i + n); o += c.length === n && / {2,}$/.test(c) ? c.replace(/ +$/, '\t') : c; }
  return o;
}
NPP.trim = (d, how) => mapLines(ls => ls.map(l => how === 'end' ? l.replace(/[ \t]+$/, '') : how === 'start' ? l.replace(/^[ \t]+/, '') : l.trim()), { d });
const num = (s, dec) => { const m = s.trim().match(dec === ',' ? /^-?\d+(,\d+)?/ : dec === '.' ? /^-?\d+(\.\d+)?/ : /^-?\d+/); return m ? parseFloat(m[0].replace(',', '.')) : -Infinity; };
const coll = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sorts = [
  ['lex', 'lexicographique', coll], ['ci', 'lexicographique sans casse', (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })],
  ['int', 'des entiers', (a, b) => num(a) - num(b)], ['comma', 'des décimaux (virgule)', (a, b) => num(a, ',') - num(b, ',')],
  ['dot', 'des décimaux (point)', (a, b) => num(a, '.') - num(b, '.')], ['len', 'par longueur', (a, b) => a.length - b.length]
];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* Presse-papiers */
NPP.clips = [];
function remember(t) { if (t) NPP.clips = [t, ...NPP.clips.filter(x => x !== t)].slice(0, 30); NPP.hooks.clips && NPP.hooks.clips(); }
async function toClipboard(t) {
  remember(t);
  try { await navigator.clipboard.writeText(t); }
  catch { const a = el('textarea', {}, t); document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
}
NPP.toClipboard = toClipboard;
async function fromClipboard() {
  try { return await navigator.clipboard.readText(); }
  catch { toast('Le navigateur bloque la lecture du presse-papiers : utilisez Ctrl+V.', true); return null; }
}
async function cutCopy(cut) {
  const ed = NPP.ed();
  const t = ed.getCopyText() || ed.session.getLine(ed.getCursorPosition().row) + '\n';
  await toClipboard(t);
  if (cut && !ed.getReadOnly()) ed.getSelectedText() ? ed.execCommand('cut') : ed.removeLines();
}
async function paste() { const t = await fromClipboard(); if (t != null && !NPP.ed().getReadOnly()) NPP.ed().execCommand('paste', { text: t }); }

async function columnEditor(args) {
  const r = args || await ask('Éditeur de colonne (sélection rectangulaire ou multi-curseur)', [
    { k: 'mode', label: 'Insérer', type: 'select', value: 'text', options: [['text', 'Un texte'], ['num', 'Des nombres']] },
    { k: 'text', label: 'Texte à insérer' }, { k: 'start', label: 'Nombre initial', type: 'number', value: 1 },
    { k: 'step', label: 'Augmenter de', type: 'number', value: 1 }, { k: 'repeat', label: 'Répéter', type: 'number', value: 1 },
    { k: 'base', label: 'Format', type: 'select', value: '10', options: [['10', 'Décimal'], ['16', 'Hexadécimal'], ['8', 'Octal'], ['2', 'Binaire']] },
    { k: 'zero', label: 'Zéros de tête', type: 'checkbox' }]);
  if (!r) return;
  const ed = NPP.ed(), s = ed.session;
  let rs = s.selection.getAllRanges();
  /* Sans sélection multiple : de la ligne courante jusqu'à la fin, même colonne. */
  if (rs.length === 1 && rs[0].isEmpty()) { const c = rs[0].start; rs = []; for (let i = c.row; i < s.getLength(); i++) rs.push(mkRange(i, c.column, i, c.column)); }
  rs.sort((a, b) => a.start.row - b.start.row || a.start.column - b.start.column);
  const vals = rs.map((_, i) => r.mode === 'text' ? r.text : (r.start + r.step * Math.floor(i / Math.max(1, r.repeat))).toString(+r.base).toUpperCase());
  const w = Math.max(...vals.map(v => v.length));
  for (let i = rs.length - 1; i >= 0; i--) {
    const x = rs[i], pad = Math.max(0, x.start.column - s.getLine(x.start.row).length);
    if (pad) s.insert({ row: x.start.row, column: s.getLine(x.start.row).length }, ' '.repeat(pad));
    s.replace(x, r.mode === 'num' && r.zero ? vals[i].padStart(w, '0') : vals[i]);
  }
  return r;
}
function columnMode() {
  alertBox('Mode colonne', el('div', {}, el('p', {}, 'Alt + glisser à la souris : sélection rectangulaire.'), el('p', {}, 'Ctrl + clic : ajouter un curseur.'), el('p', {}, 'Ctrl + Alt + Haut / Bas : ajouter un curseur au-dessus / en dessous.'), el('p', {}, 'Alt + C : ouvrir l\'éditeur de colonne.')));
}
function toggleComment(kind) {
  const ed = NPP.ed();
  if (ed.getReadOnly()) return;
  const m = ed.session.getMode();
  if (kind === 'block') { if (!m.blockComment) return toast('Ce langage n\'a pas de commentaire de flux'); return ed.toggleBlockComment(); }
  const r = ed.getSelectionRange(), a = r.start.row, b = Math.max(a, r.end.column ? r.end.row : r.end.row - 1);
  const c = Array.isArray(m.lineCommentStart) ? m.lineCommentStart[0] : m.lineCommentStart;
  if (!c) { if (m.blockComment) return ed.toggleBlockComment(); return toast('Ce langage n\'a pas de commentaire de ligne'); }
  if (kind === 'toggle') return ed.toggleCommentLines();
  mapLines(ls => ls.map(l => kind === 'add' ? l.replace(/^(\s*)/, '$1' + c + ' ') : l.replace(new RegExp('^(\\s*)' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' ?'), '$1')), { all: false });
}
function complete(kind) {
  const ed = NPP.ed(), lt = ace.require('ace/ext/language_tools');
  ed.completers = kind === 'word' ? [lt.textCompleter] : [lt.keyWordCompleter, lt.snippetCompleter];
  ed.execCommand('startAutocomplete');
}
function onSelection(kind) {
  const ed = NPP.ed(), t = ed.getSelectedText() || ed.session.getTextRange(ed.session.getWordRange(ed.getCursorPosition().row, ed.getCursorPosition().column));
  if (!t.trim()) return;
  if (kind === 'url') window.open(/^https?:\/\//i.test(t.trim()) ? t.trim() : 'https://' + t.trim(), '_blank', 'noopener');
  else window.open(NPP.cfg.searchUrl + encodeURIComponent(t), '_blank', 'noopener');
}
function selectAllOccurrences(next) {
  const ed = NPP.ed();
  if (ed.selection.isEmpty()) ed.selection.selectWord();
  const needle = ed.getSelectedText();
  if (!needle) return;
  next ? ed.selectMore(1) : ed.findAll(needle, { caseSensitive: true });
}
function beginEnd(column) {
  const ed = NPP.ed();
  if (!NPP.anchorStart) { NPP.anchorStart = { s: ed.session, p: ed.getCursorPosition() }; return toast('Début de sélection marqué. Placez le curseur puis relancez.'); }
  const { s, p } = NPP.anchorStart; NPP.anchorStart = null;
  if (s !== ed.session) return;
  const q = ed.getCursorPosition();
  if (column) {
    ed.selection.clearSelection(); ed.exitMultiSelectMode && ed.exitMultiSelectMode();
    const [a, b] = [Math.min(p.row, q.row), Math.max(p.row, q.row)];
    ed.selection.setSelectionRange(mkRange(a, p.column, a, q.column));
    for (let i = a + 1; i <= b; i++) ed.selection.addRange(mkRange(i, p.column, i, q.column), false);
  } else ed.selection.setSelectionRange(mkRange(p.row, p.column, q.row, q.column));
}

cmd('edit.undo', 'Annuler', () => NPP.ed().undo(), { key: 'Ctrl+Z', icon: 'undo', rec: true });
cmd('edit.redo', 'Rétablir', () => NPP.ed().redo(), { key: 'Ctrl+Y', icon: 'redo', rec: true });
cmd('edit.cut', 'Couper', () => cutCopy(true), { icon: 'cut', keyText: 'Ctrl+X', rec: true });
cmd('edit.copy', 'Copier', () => cutCopy(false), { icon: 'copy', keyText: 'Ctrl+C', rec: true });
cmd('edit.paste', 'Coller', paste, { icon: 'paste', keyText: 'Ctrl+V', rec: true });
cmd('edit.delete', 'Supprimer', () => NPP.ed().execCommand('del'), { keyText: 'Suppr', rec: true });
cmd('edit.selectAll', 'Tout sélectionner', () => NPP.ed().selectAll(), { keyText: 'Ctrl+A', rec: true });
cmd('edit.beginEnd', 'Début / Fin de sélection', () => beginEnd(false), { check: () => !!NPP.anchorStart });
cmd('edit.beginEndCol', 'Début / Fin de sélection en mode colonne', () => beginEnd(true), { key: 'Alt+Shift+B' });
cmd('edit.copyPath', 'Copier le chemin du fichier', () => toClipboard(NPP.doc().path || NPP.doc().name));
cmd('edit.copyName', 'Copier le nom du fichier', () => toClipboard(NPP.doc().name));
cmd('edit.copyDir', 'Copier le dossier du fichier', () => toClipboard((NPP.doc().path || '').split('/').slice(0, -1).join('/')));
cmd('edit.indent', 'Augmenter l\'indentation', () => NPP.ed().blockIndent(), { keyText: 'Tab', rec: true, icon: 'indent' });
cmd('edit.outdent', 'Diminuer l\'indentation', () => NPP.ed().blockOutdent(), { keyText: 'Maj+Tab', rec: true });
for (const [k, label, key] of [['upper', 'MAJUSCULES', 'Ctrl+Shift+U'], ['lower', 'minuscules', 'Ctrl+U'], ['proper', 'Casse De Nom Propre', 'Alt+U'], ['sentence', 'Casse de phrase', 'Ctrl+Alt+U'], ['invert', 'iNVERSER LA CASSE'], ['random', 'cAsSe AlÉaToIrE']])
  cmd('edit.case.' + k, label, () => mapSelections(caseFns[k]), { key, rec: true });
const L = (id, label, fn, o = {}) => cmd('edit.line.' + id, label, fn, { rec: true, ...o });
L('dup', 'Dupliquer la ligne courante', () => NPP.ed().duplicateSelection(), { key: 'Ctrl+D' });
L('delete', 'Supprimer la ligne courante', () => NPP.ed().removeLines(), { key: 'Ctrl+Shift+L' });
L('unique', 'Supprimer les lignes en double', () => mapLines(ls => [...new Set(ls)]));
L('uniqueC', 'Supprimer les doublons consécutifs', () => mapLines(ls => ls.filter((l, i) => !i || l !== ls[i - 1])));
L('split', 'Scinder les lignes', () => {
  const w = NPP.cfg.edgeColumn;
  mapLines(ls => ls.flatMap(l => { const o = []; while (l.length > w) { let c = l.lastIndexOf(' ', w); if (c <= 0) c = w; o.push(l.slice(0, c)); l = l.slice(c).replace(/^ /, ''); } return [...o, l]; }), { all: false });
}, { key: 'Ctrl+I' });
L('join', 'Joindre les lignes', () => mapLines(ls => [ls.map((l, i) => i ? l.replace(/^\s+/, '') : l).join(' ')], { all: false }), { key: 'Ctrl+J' });
L('up', 'Monter la ligne courante', () => NPP.ed().moveLinesUp(), { key: 'Ctrl+Shift+ArrowUp' });
L('down', 'Descendre la ligne courante', () => NPP.ed().moveLinesDown(), { key: 'Ctrl+Shift+ArrowDown' });
L('noEmpty', 'Supprimer les lignes vides', () => mapLines(ls => ls.filter(l => l !== '')));
L('noBlank', 'Supprimer les lignes vides ou blanches', () => mapLines(ls => ls.filter(l => l.trim() !== '')));
L('above', 'Insérer une ligne vide au-dessus', () => { const e = NPP.ed(), r = e.getCursorPosition().row; e.session.insert({ row: r, column: 0 }, '\n'); e.gotoLine(r + 1, 0); }, { key: 'Ctrl+Alt+Enter' });
L('below', 'Insérer une ligne vide en dessous', () => { const e = NPP.ed(), r = e.getCursorPosition().row; e.session.insert({ row: r, column: e.session.getLine(r).length }, '\n'); e.gotoLine(r + 2, 0); }, { key: 'Ctrl+Alt+Shift+Enter' });
L('reverse', 'Inverser l\'ordre des lignes', () => mapLines(ls => ls.reverse()));
L('shuffle', 'Mélanger les lignes', () => mapLines(shuffle));
for (const [k, label, cmp] of sorts) {
  L('sort.' + k + '.asc', 'Trier par ordre croissant ' + label, () => mapLines(ls => ls.sort(cmp)));
  L('sort.' + k + '.desc', 'Trier par ordre décroissant ' + label, () => mapLines(ls => ls.sort((a, b) => cmp(b, a))));
}
cmd('edit.comment.toggle', 'Activer/désactiver le commentaire de ligne', () => toggleComment('toggle'), { key: 'Ctrl+Q', rec: true });
cmd('edit.comment.add', 'Commenter la ligne', () => toggleComment('add'), { key: 'Ctrl+K', rec: true });
cmd('edit.comment.remove', 'Décommenter la ligne', () => toggleComment('remove'), { key: 'Ctrl+Shift+K', rec: true });
cmd('edit.comment.block', 'Commenter/décommenter en flux', () => toggleComment('block'), { key: 'Ctrl+Shift+Q', rec: true });
cmd('edit.complete.word', 'Compléter le mot', () => complete('word'), { key: 'Ctrl+Enter' });
cmd('edit.complete.func', 'Compléter la fonction / le mot-clé', () => complete('kw'), { key: 'Ctrl+Space' });
for (const [k, label] of [['crlf', 'Windows (CR LF)'], ['lf', 'Unix (LF)'], ['cr', 'Macintosh (CR)']])
  cmd('edit.eol.' + k, label, () => { NPP.doc().eol = k; NPP.refresh(); NPP.backupSoon(); }, { check: () => NPP.doc().eol === k });
const B = (id, label, fn) => cmd('edit.blank.' + id, label, fn, { rec: true });
B('trimEnd', 'Supprimer les espaces en fin de ligne', () => NPP.trim(NPP.doc(), 'end'));
B('trimStart', 'Supprimer les espaces en début de ligne', () => NPP.trim(NPP.doc(), 'start'));
B('trimBoth', 'Supprimer les espaces en début et fin de ligne', () => NPP.trim(NPP.doc(), 'both'));
B('eol2sp', 'Fins de ligne en espaces', () => mapLines(ls => [ls.join(' ')]));
B('all', 'Supprimer les blancs inutiles et fins de ligne', () => mapLines(ls => [ls.map(l => l.trim()).join(' ')]));
B('tab2sp', 'Tabulations en espaces', () => mapLines(ls => ls.map(l => expandTabs(l, tabW()))));
B('sp2tab', 'Espaces en tabulations (tout)', () => mapLines(ls => ls.map(l => unexpand(l, tabW()))));
B('sp2tabLead', 'Espaces en tabulations (début de ligne)', () => mapLines(ls => ls.map(l => unexpand(l, tabW(), true))));
cmd('edit.pasteHtml', 'Coller le contenu HTML', async () => {
  try {
    for (const it of await navigator.clipboard.read()) if (it.types.includes('text/html')) return NPP.ed().insert(await (await it.getType('text/html')).text());
    toast('Pas de HTML dans le presse-papiers');
  } catch { toast('Lecture du presse-papiers refusée', true); }
});
cmd('edit.pastePlain', 'Coller sans mise en forme', paste);
cmd('edit.copyHex', 'Copier en hexadécimal', () => toClipboard([...new TextEncoder().encode(NPP.ed().getSelectedText())].map(b => b.toString(16).padStart(2, '0')).join(' ').toUpperCase()));
cmd('edit.openUrl', 'Ouvrir la sélection comme lien', () => onSelection('url'));
cmd('edit.searchWeb', 'Rechercher la sélection sur Internet', () => onSelection('web'));
cmd('edit.multiAll', 'Sélectionner toutes les occurrences', () => selectAllOccurrences(false), { key: 'Alt+Enter', rec: true });
cmd('edit.multiNext', 'Ajouter l\'occurrence suivante', () => selectAllOccurrences(true), { key: 'Ctrl+Shift+D', rec: true });
cmd('edit.columnMode', 'Mode colonne…', columnMode);
cmd('edit.columnEditor', 'Éditeur de colonne…', columnEditor, { key: 'Alt+C' });
cmd('edit.readOnly', 'Lecture seule', () => { const d = NPP.doc(); d.readOnly = !d.readOnly; NPP.ed().setReadOnly(d.readOnly); NPP.refresh(); }, { check: () => NPP.doc().readOnly });
cmd('edit.readOnlyOff', 'Retirer la lecture seule de tous les documents', () => { NPP.docs.forEach(d => d.readOnly = false); NPP.views.forEach(v => v.ed.setReadOnly(false)); NPP.refresh(); });
