/* Documents, vues, onglets et barre d'état. */
'use strict';
let uid = 1;
NPP.view = () => NPP.views[NPP.av];
NPP.ed = () => NPP.view().ed;
NPP.doc = () => NPP.view().doc;
NPP.text = (d = NPP.doc()) => d.session.getDocument().getAllLines().join(EOLS[d.eol]);
const EOLS = { crlf: '\r\n', lf: '\n', cr: '\r' };
const EOL_NAMES = { crlf: 'Windows (CR LF)', lf: 'Unix (LF)', cr: 'Macintosh (CR)' };
NPP.isDirty = d => d.forced || !d.session.getUndoManager().isClean() || d.eol !== d.saved.eol || d.enc !== d.saved.enc;
NPP.markSaved = d => { d.forced = false; d.saved = { eol: d.eol, enc: d.enc }; d.session.getUndoManager().markClean(); NPP.refresh(); };

function makeSession(text, lang) {
  const s = ace.createEditSession(text);
  s.setUndoManager(new ace.UndoManager());
  s.setMode(LANG.mode(lang));
  s.setUseWorker(false);
  return s;
}
NPP.createDoc = function (o = {}) {
  const cfg = NPP.cfg, text = o.text ?? '';
  let name = o.name;
  if (!name) { let n = 1; while (NPP.docs.some(d => d.name === 'nouveau ' + n)) n++; name = 'nouveau ' + n; }
  const lang = o.lang || (o.name ? LANG.detect(o.name, text.slice(0, 200)) : cfg.defaultLang);
  const eol = o.eol || (/\r\n/.test(text) ? 'crlf' : /\n/.test(text) ? 'lf' : /\r/.test(text) ? 'cr' : cfg.defaultEol);
  const d = { id: uid++, name, lang, eol, enc: o.enc || cfg.defaultEnc, handle: o.handle || null, path: o.path || '', readOnly: !!o.readOnly, bytes: o.bytes || null, mtime: o.mtime || 0, marks: [], bookmarks: [], color: o.color || 0, forced: !!o.dirty };
  d.session = makeSession(text.replace(/\r\n?/g, '\n'), lang);
  d.saved = { eol, enc: d.enc };
  NPP.applySession(d.session);
  d.session.on('change', () => NPP.changed(d));
  (o.bm || []).forEach(r => d.bookmarks.push(NPP.anchorBm(d, r)));
  NPP.docs.push(d);
  return d;
};
NPP.open = function (o, view = NPP.av) {
  const v = NPP.views[view], only = v.docs[0];
  /* Comme sur le bureau : un « nouveau 1 » vide est remplacé par le fichier ouvert. */
  const blank = o.name && v.docs.length === 1 && !only.handle && /^nouveau \d+$/.test(only.name) && !NPP.isDirty(only) && !only.session.getValue();
  const d = NPP.createDoc(o);
  v.docs.push(d);
  if (blank) NPP.drop(only);
  NPP.activate(d, view);
  return d;
};
NPP.viewOf = d => NPP.views.findIndex(v => v.docs.includes(d));
NPP.activate = function (d, view = NPP.viewOf(d)) {
  const v = NPP.views[view];
  if (!v.docs.includes(d)) return;
  if (v.doc && v.doc !== d) v.prev = v.doc;
  v.doc = d; NPP.av = view;
  v.ed.setSession(d.session);
  v.ed.setReadOnly(d.readOnly);
  v.ed.focus();
  NPP.refresh();
  NPP.hooks.switched && NPP.hooks.switched();
};
NPP.drop = function (d) {
  const i = NPP.viewOf(d), v = NPP.views[i], k = v.docs.indexOf(d);
  v.docs.splice(k, 1);
  NPP.docs.splice(NPP.docs.indexOf(d), 1);
  if (v.doc === d) { v.doc = null; if (v.docs.length) NPP.activate(v.docs[Math.min(k, v.docs.length - 1)], i); }
};
NPP.ensureDocs = function () {
  const [a, b] = NPP.views;
  if (!b.docs.length) { $('#view1').hidden = true; if (NPP.av === 1) NPP.av = 0; }
  if (!a.docs.length) {
    if (b.docs.length) { a.docs = b.docs; b.docs = []; const d = b.doc; b.doc = null; b.ed.setSession(ace.createEditSession('')); $('#view1').hidden = true; NPP.activate(d, 0); }
    else { a.doc = null; NPP.open({}, 0); }
  } else NPP.activate(NPP.view().doc || a.doc, NPP.av);
  NPP.views.forEach(v => v.ed.resize());
};
NPP.changed = function (d) {
  clearTimeout(NPP.tChange);
  NPP.tChange = setTimeout(() => { NPP.refresh(); NPP.hooks.changed && NPP.hooks.changed(d); }, 200);
  NPP.backupSoon();
};
NPP.backupSoon = function () {
  clearTimeout(NPP.tBackup);
  NPP.tBackup = setTimeout(NPP.backup, 700);
};
/* Autre onglet partageant le même contenu (clone). */
NPP.hasTwin = d => NPP.docs.some(o => o !== d && o.session.getDocument() === d.session.getDocument());
NPP.snapshot = () => ({
  av: NPP.av,
  views: NPP.views.map(v => ({
    cur: v.docs.indexOf(v.doc),
    docs: v.docs.filter(d => !(d.isClone && NPP.docs.some(o => !o.isClone && o.session.getDocument() === d.session.getDocument()))).map(d => ({ name: d.name, path: d.path, lang: d.lang, eol: d.eol, enc: d.enc, readOnly: d.readOnly, color: d.color, mtime: d.mtime, text: NPP.text(d), dirty: NPP.isDirty(d), bm: d.bookmarks.map(a => a.row), handle: d.handle }))
  }))
});
NPP.backup = async function () {
  if (!NPP.ready || !NPP.cfg.restore) return;
  const s = NPP.snapshot();
  try { await idb.set('session', s); }
  catch { s.views.forEach(v => v.docs.forEach(d => delete d.handle)); idb.set('session', s).catch(() => {}); }
};

const COLORS = ['', '#ffb900', '#107c10', '#0099bc', '#e3008c', '#8764b8'];
NPP.renderTabs = function () {
  NPP.views.forEach((v, i) => {
    const bar = $('.tabbar', v.node);
    bar.replaceChildren(...v.docs.map(d => {
      const t = el('div', {
        class: 'tab' + (v.doc === d ? ' on' : '') + (NPP.isDirty(d) ? ' dirty' : '') + (d.readOnly ? ' ro' : ''),
        draggable: 'true', title: d.path || d.name, role: 'tab',
        onmousedown: e => { if (e.button === 0 && !e.target.closest('button')) NPP.activate(d, i); },
        onauxclick: e => { if (e.button === 1) { e.preventDefault(); NPP.closeDoc(d); } },
        ondblclick: () => NPP.closeDoc(d),
        oncontextmenu: e => { e.preventDefault(); NPP.activate(d, i); NPP.popup(NPP.tabMenu, e.clientX, e.clientY); },
        ondragstart: e => { NPP.dragDoc = d; e.dataTransfer.setData('text/x-npw', '1'); },
        ondragover: e => { if (NPP.dragDoc) e.preventDefault(); },
        ondrop: e => {
          const s = NPP.dragDoc; if (!s || s === d) return;
          e.preventDefault(); e.stopPropagation();
          const from = NPP.views[NPP.viewOf(s)];
          from.docs.splice(from.docs.indexOf(s), 1);
          v.docs.splice(v.docs.indexOf(d), 0, s);
          if (from !== v && from.doc === s) { from.doc = null; if (from.docs.length) NPP.activate(from.docs[0], NPP.views.indexOf(from)); }
          NPP.activate(s, i); NPP.ensureDocs();
        },
        ondragend: () => NPP.dragDoc = null
      }, el('i', { class: 'state' }), el('span', {}, d.name),
        el('button', { title: 'Fermer', onclick: () => NPP.closeDoc(d) }, '×'));
      if (d.color) t.style.setProperty('--tab', COLORS[d.color]);
      return t;
    }));
    const on = $('.tab.on', bar);
    if (on && !NPP.cfg.tabsWrap) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    v.node.classList.toggle('focused', NPP.av === i && !$('#view1').hidden);
  });
};
NPP.status = function () {
  const ed = NPP.ed(), d = NPP.doc(); if (!d) return;
  const s = d.session, lines = s.getDocument().getAllLines(), p = ed.getCursorPosition();
  let chars = lines.length - 1, pos = p.column + 1;
  lines.forEach((l, i) => { chars += l.length; if (i < p.row) pos += l.length + EOLS[d.eol].length; });
  const sel = s.selection.getAllRanges().reduce((a, r) => a + s.getTextRange(r).length, 0);
  const r = ed.getSelectionRange();
  $('#stLang').textContent = LANG.name(d.lang);
  $('#stLen').textContent = `longueur : ${chars}   lignes : ${lines.length}`;
  $('#stPos').textContent = `Ln : ${p.row + 1}   Col : ${p.column + 1}   Pos : ${pos}   Sél : ${sel} | ${sel ? r.end.row - r.start.row + 1 : 0}`;
  $('#stEol').textContent = EOL_NAMES[d.eol];
  $('#stEnc').textContent = ENC.label(d.enc);
  $('#stIns').textContent = ed.getOverwrite() ? 'REM' : 'INS';
};
NPP.refresh = function () {
  if (!NPP.doc()) return;
  NPP.renderTabs(); NPP.status();
  const d = NPP.doc();
  document.title = `${NPP.isDirty(d) ? '*' : ''}${d.name} - NotepadPlusWeb`;
  NPP.hooks.ui && NPP.hooks.ui();
};
NPP.anchorBm = function (d, row) {
  const a = d.session.getDocument().createAnchor(row, 0);
  a.$insertRight = true;
  d.session.addGutterDecoration(row, 'bm');
  a.on('change', e => { d.session.removeGutterDecoration(e.old.row, 'bm'); d.session.addGutterDecoration(e.value.row, 'bm'); });
  return a;
};
