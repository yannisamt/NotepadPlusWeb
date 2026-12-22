/* Menu Recherche : fenêtre Rechercher/Remplacer/Dossiers/Marquer, signets, styles. */
'use strict';
const Search = { opt: { find: '', repl: '', mode: 'normal', word: false, case: false, wrap: true, back: false, dot: false, insel: false, filter: '*.*', bmLine: false, purge: true }, history: store.get('findHistory', []) };

function buildRe(o) {
  let src = o.find;
  const unx = s => s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|.)/g, (m, c) => ({ n: '\n', r: '', t: '\t', 0: '\0', '\\': '\\' })[c] ?? (c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : m));
  if (o.mode !== 'regex') src = (o.mode === 'extended' ? unx(src) : src).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  else src = src.replace(/\\r\\n/g, '\\n');
  if (o.word) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  const flags = 'gm' + (o.case ? '' : 'i') + (o.dot ? 's' : '');
  try { return new RegExp(src, flags + (o.word ? 'u' : '')); }
  catch (e) { toast('Expression invalide : ' + e.message, true); return null; }
}
function replacement(o, m) {
  if (o.mode === 'normal') return o.repl;
  let r = o.repl.replace(/\\r\\n|\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '');
  if (o.mode === 'regex') r = r.replace(/\$\{(\d+)\}|\$(\d+)|\\(\d)|\$&/g, (x, a, b, c) => x === '$&' ? m[0] : m[+(a ?? b ?? c)] ?? '');
  return r;
}
const textOf = s => s.getDocument().getAllLines().join('\n');
function matches(text, re, from = 0, to = text.length) {
  const out = []; re.lastIndex = from; let m;
  while ((m = re.exec(text)) && m.index + m[0].length <= to) {
    out.push(m);
    if (!m[0]) re.lastIndex++;
    if (out.length > 200000) break;
  }
  return out;
}
/* Conversion index -> {row,column} sur le texte joint par \n. */
function indexer(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  const pos = i => { let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; starts[m] <= i ? a = m : b = m - 1; } return { row: a, column: i - starts[a] }; };
  return { pos, idx: p => starts[p.row] + p.column, range: (i, n) => { const a = pos(i), b = pos(i + n); return mkRange(a.row, a.column, b.row, b.column); } };
}
function scope(o, ed) {
  const text = textOf(ed.session), ix = indexer(text), r = ed.getSelectionRange();
  if (o.insel && !r.isEmpty()) return { text, ix, from: ix.idx(r.start), to: ix.idx(r.end) };
  return { text, ix, from: 0, to: text.length };
}
Search.next = function (o = Search.opt, back = o.back) {
  const re = o.find && buildRe(o); if (!re) return false;
  const ed = NPP.ed(), { text, ix } = scope({}, ed), r = ed.getSelectionRange();
  const all = matches(text, re);
  const a = ix.idx(r.start), b = ix.idx(r.end);
  let m = back ? [...all].reverse().find(x => x.index < a) : all.find(x => x.index >= b && !(a === b && !x[0] && x.index === a));
  if (!m && o.wrap) m = back ? all[all.length - 1] : all[0];
  if (!m) { Search.msg(`Impossible de trouver « ${o.find} »`, true); return false; }
  ed.selection.setSelectionRange(ix.range(m.index, m[0].length));
  ed.session.unfold(ed.getCursorPosition());
  ed.renderer.scrollCursorIntoView(null, .5);
  Search.msg('');
  return true;
};
Search.msg = (t, err) => { const m = $('#findMsg'); m.textContent = t; m.classList.toggle('err', !!err); if (!$('#fdlg').hidden) return; if (t) toast(t, err); };
Search.replaceOne = function (o) {
  const ed = NPP.ed(), re = o.find && buildRe(o); if (!re || ed.getReadOnly()) return;
  const { text, ix } = scope({}, ed), r = ed.getSelectionRange();
  re.lastIndex = ix.idx(r.start);
  const m = re.exec(text);
  if (m && m.index === ix.idx(r.start) && m.index + m[0].length === ix.idx(r.end)) ed.session.replace(r, replacement(o, m));
  Search.next(o);
};
function replaceInSession(s, o, range) {
  const re = buildRe(o); if (!re) return 0;
  const text = textOf(s), ix = indexer(text);
  const ms = matches(text, re, range ? ix.idx(range.start) : 0, range ? ix.idx(range.end) : text.length);
  if (!ms.length) return 0;
  s.mergeUndoDeltas = false;
  if (ms.length <= 2000) for (let i = ms.length - 1; i >= 0; i--) s.replace(ix.range(ms[i].index, ms[i][0].length), replacement(o, ms[i]));
  else {
    let out = '', last = 0;
    for (const m of ms) { out += text.slice(last, m.index) + replacement(o, m); last = m.index + m[0].length; }
    s.replace(ix.range(0, text.length), out + text.slice(last));
  }
  return ms.length;
}
Search.replaceAll = function (o, docs) {
  if (!o.find) return;
  let n = 0;
  for (const d of docs || [NPP.doc()]) {
    if (d.readOnly) continue;
    const r = !docs && o.insel && !NPP.ed().selection.isEmpty() ? NPP.ed().getSelectionRange() : null;
    n += replaceInSession(d.session, o, r);
  }
  Search.msg(`${n} occurrence(s) remplacée(s)`);
};
Search.count = function (o) {
  const re = o.find && buildRe(o); if (!re) return;
  const s = scope(o, NPP.ed());
  Search.msg(`Compte : ${matches(s.text, re, s.from, s.to).length} occurrence(s)`);
};
/* Résultats : sources = [{name, text, open()}] */
Search.findAll = function (o, sources) {
  const re = o.find && buildRe(o); if (!re) return;
  const groups = []; let total = 0;
  for (const src of sources) {
    const text = src.text.replace(/\r\n?/g, '\n'), ix = indexer(text), lines = text.split('\n'), rows = [];
    for (const m of matches(text, re)) {
      const p = ix.pos(m.index);
      rows.push({ row: p.row, column: p.column, len: m[0].length, line: lines[p.row] });
      if (++total >= 5000) break;
    }
    if (rows.length) groups.push({ ...src, rows });
    if (total >= 5000) break;
  }
  NPP.showResults(o.find, groups, total, sources.length);
  Search.msg(`${total} résultat(s)`);
};
const docSource = d => ({ name: d.name, text: textOf(d.session), open: () => { if (NPP.docs.includes(d)) NPP.activate(d); else toast('Document fermé'); } });
Search.mark = function (o, style = 0) {
  const d = NPP.doc(), re = o.find && buildRe(o); if (!re) return;
  if (o.purge) Search.clearMarks(style);
  const s = scope(o, NPP.ed()), ms = matches(s.text, re, s.from, s.to).filter(m => m[0]).slice(0, 5000);
  for (const m of ms) {
    const r = s.ix.range(m.index, m[0].length);
    addMark(d, r, style);
    if (o.bmLine && !d.bookmarks.some(a => a.row === r.start.row)) d.bookmarks.push(NPP.anchorBm(d, r.start.row));
  }
  Search.msg(`Marquer : ${ms.length} occurrence(s)`);
};
function addMark(d, r, style) {
  const s = d.session, range = mkRange(r.start.row, r.start.column, r.end.row, r.end.column);
  range.start = s.doc.createAnchor(r.start); range.end = s.doc.createAnchor(r.end);
  const id = s.addMarker(range, 'mk mk' + style, 'text');
  d.marks.push({ id, range, style });
}
Search.clearMarks = function (style) {
  const d = NPP.doc();
  d.marks = d.marks.filter(m => { if (style != null && m.style !== style) return true; d.session.removeMarker(m.id); m.range.start.detach(); m.range.end.detach(); return false; });
  d.session._signal('changeBackMarker');
};
function currentWord() {
  const ed = NPP.ed();
  if (!ed.selection.isEmpty()) return ed.getSelectedText();
  const p = ed.getCursorPosition();
  return ed.session.getTextRange(ed.session.getWordRange(p.row, p.column)).trim();
}
function styleToken(style, all) {
  const d = NPP.doc(), w = currentWord(); if (!w) return;
  if (!all) { const ed = NPP.ed(); if (ed.selection.isEmpty()) ed.selection.selectWord(); return addMark(d, ed.getSelectionRange(), style); }
  const o = { find: w, mode: 'normal', word: false, case: false, wrap: true };
  const s = scope(o, NPP.ed());
  matches(s.text, buildRe(o)).forEach(m => addMark(d, s.ix.range(m.index, m[0].length), style));
}
function jumpMark(style, back) {
  const ed = NPP.ed(), p = ed.getCursorPosition();
  const list = NPP.doc().marks.filter(m => style == null || m.style === style).map(m => m.range).sort((a, b) => a.start.row - b.start.row || a.start.column - b.start.column);
  if (!list.length) return toast('Aucun texte stylé');
  const after = r => r.start.row > p.row || r.start.row === p.row && r.start.column >= p.column;
  const r = back ? [...list].reverse().find(x => x.end.row < p.row || x.end.row === p.row && x.end.column < p.column) || list[list.length - 1] : list.find(x => after(x) && !(x.start.row === p.row && x.start.column === p.column)) || list[0];
  ed.gotoLine(r.start.row + 1, r.start.column, false); ed.selection.selectTo(r.end.row, r.end.column);
}

/* Fenêtre flottante */
function readOpts() {
  const o = Search.opt, f = $('#fdlg');
  $$('[data-o]', f).forEach(i => o[i.dataset.o] = i.type === 'checkbox' ? i.checked : i.value);
  o.mode = $('input[name=fmode]:checked', f).value;
  if (o.find && Search.history[0] !== o.find) {
    Search.history = [o.find, ...Search.history.filter(x => x !== o.find)].slice(0, 20);
    store.set('findHistory', Search.history);
    $('#findHist').replaceChildren(...Search.history.map(h => el('option', { value: h })));
  }
  return { ...o };
}
/* Toutes les actions de la fenêtre passent ici : elles sont enregistrables en macro. */
const ops = {
  next: o => Search.next(o), prev: o => Search.next(o, true),
  count: o => Search.count(o),
  findAllCur: o => Search.findAll(o, [docSource(NPP.doc())]),
  findAllOpen: o => Search.findAll(o, NPP.docs.map(docSource)),
  replace: o => Search.replaceOne(o),
  replaceAll: o => Search.replaceAll(o),
  replaceAllOpen: o => Search.replaceAll(o, NPP.docs),
  filesFind: async o => Search.findAll(o, await NPP.folderSources(o.filter)),
  filesReplace: async o => {
    const src = await NPP.folderSources(o.filter);
    if (!src.length || !await confirmBox('Remplacer dans les fichiers', `Ouvrir et remplacer dans les fichiers correspondants (${src.length} analysés) ? Rien n'est écrit sur le disque avant « Enregistrer tout ».`)) return;
    const re = buildRe(o); if (!re) return;
    for (const s of src) { re.lastIndex = 0; if (re.test(s.text)) await s.open(); }
    Search.replaceAll(o, NPP.docs);
  },
  mark: o => Search.mark(o, 0),
  unmark: () => Search.clearMarks()
};
cmd('search.op', 'Action de recherche', a => ops[a.op](a.opts), { rec: true, hidden: true });
const doOp = op => NPP.run('search.op', { op, opts: readOpts() });

Search.show = function (tab) {
  const f = $('#fdlg'), sel = NPP.ed().getSelectedText();
  f.hidden = false;
  if (sel && !sel.includes('\n')) $('[data-o=find]', f).value = sel;
  $$('.ftabs button', f).forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $$('[data-tabs]', f).forEach(n => n.hidden = !n.dataset.tabs.split(' ').includes(tab));
  f.dataset.tab = tab;
  const i = $('[data-o=find]', f); i.focus(); i.select();
};
Search.build = function () {
  const f = $('#fdlg');
  const btn = (label, op, tabs, cls) => el('button', { type: 'button', 'data-tabs': tabs, class: cls || '', onclick: () => doOp(op) }, label);
  const chk = (k, label, tabs) => el('label', { class: 'choice', ...(tabs && { 'data-tabs': tabs }) }, el('input', { type: 'checkbox', 'data-o': k, checked: Search.opt[k] }), label);
  const radio = (v, label) => el('label', { class: 'choice' }, el('input', { type: 'radio', name: 'fmode', value: v, checked: v === 'normal' }), label);
  const head = el('div', { class: 'whead' }, el('div', { class: 'ftabs' }, [['find', 'Rechercher'], ['replace', 'Remplacer'], ['files', 'Dans les dossiers'], ['mark', 'Marquer']].map(([t, l]) => el('button', { type: 'button', 'data-tab': t, onclick: () => Search.show(t) }, l))),
    el('button', { type: 'button', title: 'Fermer (Échap)', onclick: () => { f.hidden = true; NPP.ed().focus(); } }, '×'));
  const left = el('div', { class: 'fleft' },
    el('label', {}, 'Rechercher', el('input', { 'data-o': 'find', list: 'findHist', spellcheck: 'false', autocomplete: 'off' })),
    el('datalist', { id: 'findHist' }, Search.history.map(h => el('option', { value: h }))),
    el('label', { 'data-tabs': 'replace files' }, 'Remplacer par', el('input', { 'data-o': 'repl', spellcheck: 'false' })),
    el('label', { 'data-tabs': 'files' }, 'Filtres (ex. *.js *.css)', el('input', { 'data-o': 'filter', value: '*.*' })),
    chk('back', 'Vers l\'arrière', 'find replace'), chk('word', 'Mot entier seulement'), chk('case', 'Respecter la casse'), chk('wrap', 'Boucler', 'find replace'),
    chk('insel', 'Dans la sélection', 'find replace mark'), chk('bmLine', 'Ajouter un signet à la ligne', 'mark'), chk('purge', 'Effacer les marques précédentes', 'mark'),
    el('fieldset', {}, el('legend', {}, 'Mode de recherche'), radio('normal', 'Normal'), radio('extended', 'Étendu (\\n, \\t, \\x..)'), radio('regex', 'Expression régulière'), chk('dot', '. correspond aux sauts de ligne')));
  const right = el('div', { class: 'fright' },
    btn('Suivant', 'next', 'find replace', 'primary'), btn('Précédent', 'prev', 'find replace'), btn('Compter', 'count', 'find'),
    btn('Remplacer', 'replace', 'replace'), btn('Remplacer tout', 'replaceAll', 'replace'), btn('Remplacer dans tous les documents', 'replaceAllOpen', 'replace'),
    btn('Trouver tout dans le document', 'findAllCur', 'find'), btn('Trouver tout dans les documents ouverts', 'findAllOpen', 'find'),
    btn('Rechercher dans un dossier', 'filesFind', 'files', 'primary'), btn('Remplacer dans un dossier', 'filesReplace', 'files'),
    btn('Marquer tout', 'mark', 'mark', 'primary'), btn('Effacer les marques', 'unmark', 'mark'));
  f.append(head, el('form', { onsubmit: e => { e.preventDefault(); const t = f.dataset.tab; doOp(t === 'mark' ? 'mark' : t === 'files' ? 'filesFind' : 'next'); } }, left, right, el('button', { type: 'submit', hidden: true })), el('div', { id: 'findMsg' }));
  /* Déplacement de la fenêtre */
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = f.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = ev => Object.assign(f.style, { left: Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px', top: Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px', right: 'auto' });
    addEventListener('pointermove', move); addEventListener('pointerup', () => removeEventListener('pointermove', move), { once: true });
  });
  /* Recherche incrémentale */
  const inc = $('#incbar'), ii = $('input', inc);
  const go = back => { const o = { ...Search.opt, find: ii.value, mode: 'normal', word: false, case: $('#incCase').checked, wrap: true, back: false }; const ed = NPP.ed(); if (back == null) ed.selection.moveCursorToPosition(ed.getSelectionRange().start), ed.clearSelection(); const ok = !ii.value || Search.next(o, !!back); ii.classList.toggle('bad', !ok); };
  ii.addEventListener('input', () => go(null));
  ii.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey); } });
  $('#incPrev').onclick = () => go(true); $('#incNext').onclick = () => go(false);
  $('#incClose').onclick = () => { inc.hidden = true; NPP.ed().focus(); };
};
async function gotoLine() {
  const ed = NPP.ed(), p = ed.getCursorPosition();
  const r = await ask('Aller à…', [{ k: 'mode', label: 'Type', type: 'select', value: 'line', options: [['line', 'Ligne'], ['off', 'Position (offset)']] }, { k: 'n', label: `Numéro (ligne actuelle ${p.row + 1} sur ${ed.session.getLength()})`, type: 'number', value: p.row + 1 }]);
  if (!r) return;
  if (r.mode === 'line') ed.gotoLine(Math.max(1, r.n), 0, false);
  else { const q = indexer(textOf(ed.session)).pos(Math.max(0, r.n - 1)); ed.gotoLine(q.row + 1, q.column, false); }
  ed.renderer.scrollCursorIntoView(null, .5);
}
function bookmarkToggle(row = NPP.ed().getCursorPosition().row) {
  const d = NPP.doc(), i = d.bookmarks.findIndex(a => a.row === row);
  if (i >= 0) { d.bookmarks[i].detach(); d.bookmarks.splice(i, 1); d.session.removeGutterDecoration(row, 'bm'); }
  else d.bookmarks.push(NPP.anchorBm(d, row));
  NPP.backupSoon();
}
NPP.bookmarkToggle = bookmarkToggle;
function clearBookmarks() { const d = NPP.doc(); d.bookmarks.forEach(a => { d.session.removeGutterDecoration(a.row, 'bm'); a.detach(); }); d.bookmarks = []; }
const bmRows = () => [...new Set(NPP.doc().bookmarks.map(a => a.row))].sort((a, b) => a - b);
function bmJump(back) {
  const rows = bmRows(), ed = NPP.ed(), c = ed.getCursorPosition().row;
  if (!rows.length) return toast('Aucun signet');
  const r = back ? [...rows].reverse().find(x => x < c) ?? rows[rows.length - 1] : rows.find(x => x > c) ?? rows[0];
  ed.gotoLine(r + 1, 0, false); ed.renderer.scrollCursorIntoView(null, .5);
}
/* Reconstruit le document en filtrant les lignes selon les signets. */
function filterLines(keep) {
  const s = NPP.doc().session, rows = new Set(bmRows()), lines = s.getDocument().getAllLines();
  if (!rows.size) return toast('Aucun signet');
  const out = lines.filter((l, i) => keep(rows.has(i)));
  clearBookmarks(); s.replace(mkRange(0, 0, lines.length - 1, lines[lines.length - 1].length), out.join('\n'));
}
async function copyBm(cut) {
  const rows = bmRows(); if (!rows.length) return toast('Aucun signet');
  await NPP.toClipboard(rows.map(r => NPP.doc().session.getLine(r)).join('\n') + '\n');
  if (cut) filterLines(m => !m);
}
function findInRange() {
  ask('Trouver les caractères par plage', [{ k: 'r', label: 'Plage', type: 'select', value: 'na', options: [['na', 'Non ASCII (128 et plus)'], ['ascii', 'ASCII (0-127)'], ['custom', 'Plage personnalisée']] }, { k: 'a', label: 'De (code)', type: 'number', value: 0 }, { k: 'b', label: 'À (code)', type: 'number', value: 31 }]).then(r => {
    if (!r) return;
    const h = n => '\\u' + Math.max(0, Math.min(65535, n)).toString(16).padStart(4, '0');
    const src = r.r === 'na' ? '[^\\x00-\\x7F]' : r.r === 'ascii' ? '[\\x00-\\x09\\x0B-\\x7F]' : `[${h(r.a)}-${h(r.b)}]`;
    Search.next({ find: src, mode: 'regex', case: true, wrap: true });
  });
}
function braceSelect() {
  const ed = NPP.ed(), s = ed.session, p = ed.getCursorPosition();
  const r = s.getBracketRange(p) || (() => { const o = s.$findOpeningBracket('}', p) || s.$findOpeningBracket(')', p) || s.$findOpeningBracket(']', p); if (!o) return null; const c = s.findMatchingBracket({ row: o.row, column: o.column + 1 }); return c && mkRange(o.row, o.column + 1, c.row, c.column); })();
  if (r) ed.selection.setSelectionRange(r); else toast('Aucune accolade englobante');
}
const volatileFind = back => { const w = currentWord(); if (w) Search.next({ find: w, mode: 'normal', case: false, word: false, wrap: true }, back); };
const withWord = back => { const w = currentWord(); if (w) { Search.opt.find = w; $('[data-o=find]').value = w; Search.next({ ...Search.opt, mode: 'normal' }, back); } };

cmd('search.find', 'Rechercher…', () => Search.show('find'), { key: 'Ctrl+F', icon: 'find' });
cmd('search.inFiles', 'Rechercher dans les dossiers…', () => Search.show('files'), { key: 'Ctrl+Shift+F' });
cmd('search.next', 'Occurrence suivante', () => Search.opt.find ? Search.next(Search.opt, false) : Search.show('find'), { key: 'F3', rec: true });
cmd('search.prev', 'Occurrence précédente', () => Search.opt.find ? Search.next(Search.opt, true) : Search.show('find'), { key: 'Shift+F3', rec: true });
cmd('search.selNext', 'Sélectionner et trouver le suivant', () => withWord(false), { key: 'Ctrl+F3', rec: true });
cmd('search.selPrev', 'Sélectionner et trouver le précédent', () => withWord(true), { key: 'Ctrl+Shift+F3', rec: true });
cmd('search.volNext', 'Recherche éphémère suivante', () => volatileFind(false), { key: 'Ctrl+Alt+F3', rec: true });
cmd('search.volPrev', 'Recherche éphémère précédente', () => volatileFind(true), { key: 'Ctrl+Alt+Shift+F3', rec: true });
cmd('search.replace', 'Remplacer…', () => Search.show('replace'), { key: 'Ctrl+H', icon: 'replace' });
cmd('search.incremental', 'Recherche incrémentale', () => { $('#incbar').hidden = false; $('#incbar input').focus(); $('#incbar input').select(); }, { key: 'Ctrl+Alt+I' });
cmd('search.results', 'Fenêtre des résultats', () => NPP.toggleResults(), { key: 'F7' });
cmd('search.goto', 'Aller à…', gotoLine, { key: 'Ctrl+G' });
cmd('search.brace', 'Aller à l\'accolade correspondante', () => NPP.ed().jumpToMatching(), { key: 'Ctrl+B', rec: true });
cmd('search.braceSel', 'Sélectionner entre les accolades', braceSelect, { key: 'Ctrl+Alt+B', rec: true });
cmd('search.mark', 'Marquer…', () => Search.show('mark'), { key: 'Ctrl+M' });
cmd('search.charRange', 'Trouver les caractères par plage…', findInRange);
for (let i = 1; i <= 5; i++) {
  cmd('search.styleAll.' + i, 'Utiliser le style ' + i, () => styleToken(i, true), { rec: true });
  cmd('search.styleOne.' + i, 'Utiliser le style ' + i, () => styleToken(i, false), { rec: true });
  cmd('search.unstyle.' + i, 'Effacer le style ' + i, () => Search.clearMarks(i), { rec: true });
  cmd('search.up.' + i, 'Style ' + i, () => jumpMark(i, true));
  cmd('search.down.' + i, 'Style ' + i, () => jumpMark(i, false));
}
cmd('search.unstyleAll', 'Effacer tous les styles', () => Search.clearMarks(), { rec: true });
cmd('search.upAll', 'Marque précédente (tous styles)', () => jumpMark(null, true));
cmd('search.downAll', 'Marque suivante (tous styles)', () => jumpMark(null, false));
cmd('search.copyStyled', 'Copier le texte stylé', () => NPP.toClipboard(NPP.doc().marks.map(m => NPP.doc().session.getTextRange(m.range)).join('\n')));
cmd('bm.toggle', 'Poser/retirer un signet', () => bookmarkToggle(), { key: 'Ctrl+F2', rec: true });
cmd('bm.next', 'Signet suivant', () => bmJump(false), { key: 'F2', rec: true });
cmd('bm.prev', 'Signet précédent', () => bmJump(true), { key: 'Shift+F2', rec: true });
cmd('bm.clear', 'Supprimer tous les signets', clearBookmarks, { rec: true });
cmd('bm.cut', 'Couper les lignes à signet', () => copyBm(true), { rec: true });
cmd('bm.copy', 'Copier les lignes à signet', () => copyBm(false), { rec: true });
cmd('bm.paste', 'Coller à la place des lignes à signet', async () => {
  let t; try { t = await navigator.clipboard.readText(); } catch { return toast('Lecture du presse-papiers refusée', true); }
  const s = NPP.doc().session; for (const r of bmRows().reverse()) s.replace(mkRange(r, 0, r, s.getLine(r).length), t.replace(/\r?\n$/, ''));
}, { rec: true });
cmd('bm.remove', 'Supprimer les lignes à signet', () => filterLines(m => !m), { rec: true });
cmd('bm.removeOthers', 'Supprimer les lignes sans signet', () => filterLines(m => m), { rec: true });
cmd('bm.invert', 'Inverser les signets', () => { const set = new Set(bmRows()), n = NPP.doc().session.getLength(); clearBookmarks(); const d = NPP.doc(); for (let i = 0; i < n; i++) if (!set.has(i)) d.bookmarks.push(NPP.anchorBm(d, i)); }, { rec: true });
