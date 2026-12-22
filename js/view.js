/* Menu Affichage : symboles, zoom, vues, pliage, panneaux latéraux et résultats. */
'use strict';
const P = { side: null, map: false, syncV: false, syncH: false, monitor: new Map(), folder: null };

function toggleCfg(k) { NPP.cfg[k] = !NPP.cfg[k]; NPP.applySettings(); }
const tg = (id, label, k, o = {}) => cmd(id, label, () => toggleCfg(k), { check: () => NPP.cfg[k], ...o });
tg('view.spaces', 'Afficher les espaces et tabulations', 'showSpaces');
tg('view.eol', 'Afficher les fins de ligne', 'showEol');
cmd('view.allChars', 'Afficher tous les caractères', () => { const v = !(NPP.cfg.showSpaces && NPP.cfg.showEol); NPP.cfg.showSpaces = NPP.cfg.showEol = v; NPP.applySettings(); }, { check: () => NPP.cfg.showSpaces && NPP.cfg.showEol, icon: 'symbols' });
tg('view.guides', 'Afficher les guides d\'indentation', 'guides', { icon: 'indent' });
tg('view.edge', 'Afficher la marge verticale', 'showEdge');
tg('view.wrap', 'Retour à la ligne automatique', 'wrap', { icon: 'wrap' });
const zoom = d => { NPP.cfg.zoom = d == null ? 0 : Math.max(-8, Math.min(30, NPP.cfg.zoom + d)); NPP.applySettings(); };
cmd('view.zoomIn', 'Zoom avant', () => zoom(1), { key: 'Ctrl+=', icon: 'zoomin' });
cmd('view.zoomOut', 'Zoom arrière', () => zoom(-1), { key: 'Ctrl+-', icon: 'zoomout' });
cmd('view.zoomReset', 'Rétablir le zoom par défaut', () => zoom(null), { key: 'Ctrl+0' });

cmd('view.fullscreen', 'Basculer en plein écran', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(), { key: 'F11' });
const mode = c => { document.body.classList.toggle(c); NPP.views.forEach(v => v.ed.resize()); NPP.ed().focus(); };
cmd('view.postit', 'Mode Post-It', () => mode('postit'), { key: 'F12', check: () => document.body.classList.contains('postit') });
cmd('view.distraction', 'Mode sans distraction', () => mode('zen'), { check: () => document.body.classList.contains('zen') });
cmd('view.browser', 'Afficher le document dans un onglet du navigateur', () => {
  const d = NPP.doc(), html = ['html', 'xml'].includes(d.lang) || /\.svg$/i.test(d.name);
  /* bac à sable : le contenu ne peut pas accéder à l'application */
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const body = html ? NPP.text(d) : d.lang === 'markdown' ? Tools.markdown(NPP.text(d)) : '<pre>' + esc(NPP.text(d)) + '</pre>';
  const page = `<!doctype html><meta charset="utf-8"><title>${esc(d.name)}</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts allow-forms allow-popups" srcdoc="${esc('<meta charset="utf-8">' + body)}"></iframe>`;
  window.open(URL.createObjectURL(new Blob([page], { type: 'text/html' })), '_blank', 'noopener');
});

function moveToOther(clone) {
  const i = NPP.av, j = 1 - i, d = NPP.doc(), from = NPP.views[i], to = NPP.views[j];
  if (i === 0 && from.docs.length === 1 && !clone && !to.docs.length) return toast('La vue principale doit garder au moins un document');
  $('#view1').hidden = false;
  if (clone) {
    /* La copie partage le même contenu (et l'historique) que l'original. */
    const c = { ...d, id: uid++, marks: [], bookmarks: [], isClone: true };
    c.session = ace.createEditSession(d.session.getDocument(), LANG.mode(d.lang));
    c.session.setUndoManager(d.session.getUndoManager()); c.session.setUseWorker(false);
    NPP.applySession(c.session); c.session.on('change', () => NPP.changed(c));
    NPP.docs.push(c); to.docs.push(c); NPP.activate(c, j);
  } else {
    from.docs.splice(from.docs.indexOf(d), 1); to.docs.push(d);
    from.doc = null; if (from.docs.length) NPP.activate(from.docs[0], i);
    NPP.activate(d, j);
  }
  NPP.ensureDocs(); NPP.backupSoon();
}
cmd('view.move', 'Déplacer vers l\'autre vue', () => moveToOther(false));
cmd('view.clone', 'Cloner vers l\'autre vue', () => moveToOther(true));
cmd('view.focusOther', 'Activer l\'autre vue', () => { const j = 1 - NPP.av; if (NPP.views[j].docs.length) NPP.activate(NPP.views[j].doc, j); }, { key: 'F8' });
cmd('view.rotate', 'Pivoter la séparation des vues', () => { $('#views').classList.toggle('vertical'); NPP.views.forEach(v => v.ed.resize()); });
cmd('view.syncV', 'Synchroniser le défilement vertical', () => P.syncV = !P.syncV, { check: () => P.syncV, icon: 'sync' });
cmd('view.syncH', 'Synchroniser le défilement horizontal', () => P.syncH = !P.syncH, { check: () => P.syncH });
NPP.syncScroll = function (ed, horizontal) {
  if (!(horizontal ? P.syncH : P.syncV) || ed !== NPP.ed() || $('#view1').hidden) return;
  const o = NPP.views[1 - NPP.av].ed.session;
  horizontal ? o.setScrollLeft(ed.session.getScrollLeft()) : o.setScrollTop(ed.session.getScrollTop());
};
const step = k => { const v = NPP.view(), n = v.docs.length; NPP.activate(v.docs[(v.docs.indexOf(v.doc) + k + n) % n], NPP.av); };
cmd('view.tabNext', 'Onglet suivant', () => step(1), { key: 'Ctrl+PageDown' });
cmd('view.tabPrev', 'Onglet précédent', () => step(-1), { key: 'Ctrl+PageUp' });
cmd('view.tabFirst', 'Premier onglet', () => NPP.activate(NPP.view().docs[0]));
cmd('view.tabLast', 'Dernier onglet', () => NPP.activate(NPP.view().docs.at(-1)));
for (let i = 1; i <= 8; i++) cmd('view.tab.' + i, 'Onglet ' + i, () => { const d = NPP.view().docs[i - 1]; if (d) NPP.activate(d); }, { key: 'Alt+' + i });
const shiftTab = k => { const v = NPP.view(), i = v.docs.indexOf(v.doc), j = i + k; if (j < 0 || j >= v.docs.length) return; [v.docs[i], v.docs[j]] = [v.docs[j], v.docs[i]]; NPP.refresh(); };
cmd('view.tabMoveR', 'Déplacer l\'onglet vers la droite', () => shiftTab(1), { key: 'Ctrl+Shift+PageDown' });
cmd('view.tabMoveL', 'Déplacer l\'onglet vers la gauche', () => shiftTab(-1), { key: 'Ctrl+Shift+PageUp' });
['Aucune', 'Jaune', 'Vert', 'Bleu', 'Rose', 'Violet'].forEach((n, i) => cmd('view.color.' + i, n, () => { NPP.doc().color = i; NPP.refresh(); NPP.backupSoon(); }, { check: () => NPP.doc().color === i }));

cmd('view.hideLines', 'Masquer les lignes sélectionnées', () => {
  const ed = NPP.ed(), r = ed.getSelectionRange(), a = r.start.row, b = Math.max(a, r.end.column ? r.end.row : r.end.row - 1);
  if (a === 0) return toast('La première ligne ne peut pas être masquée');
  try { ed.session.addFold('⋯', mkRange(a - 1, ed.session.getLine(a - 1).length, b, ed.session.getLine(b).length)); ed.clearSelection(); } catch { toast('Ces lignes chevauchent un pli existant'); }
}, { key: 'Alt+H' });
cmd('view.foldAll', 'Tout replier', () => NPP.ed().session.foldAll(), { key: 'Alt+0' });
cmd('view.unfoldAll', 'Tout déplier', () => NPP.ed().session.unfold(), { key: 'Alt+Shift+0' });
cmd('view.fold', 'Replier le bloc courant', () => NPP.ed().session.toggleFold(false), { key: 'Ctrl+Alt+F' });
cmd('view.unfold', 'Déplier le bloc courant', () => NPP.ed().session.toggleFold(true), { key: 'Ctrl+Alt+Shift+F' });
function foldLevel(level) {
  const s = NPP.ed().session; s.unfold();
  if (!s.foldWidgets) return;
  const stack = [], todo = [];
  for (let row = 0; row < s.getLength(); row++) {
    if (s.getFoldWidget(row) !== 'start') continue;
    const r = s.getFoldWidgetRange(row); if (!r) continue;
    while (stack.length && stack.at(-1) < row) stack.pop();
    stack.push(r.end.row);
    if (stack.length === level) todo.push(r);
  }
  todo.reverse().forEach(r => { try { s.addFold('...', r); } catch { /* chevauchement */ } });
}
for (let i = 1; i <= 8; i++) { cmd('view.level.' + i, 'Niveau ' + i, () => foldLevel(i)); }

cmd('view.summary', 'Résumé…', () => {
  const d = NPP.doc(), t = NPP.text(d), sel = NPP.ed().getSelectedText();
  const rows = [['Nom', d.name], ['Chemin', d.path || '—'], ['Modifié le', d.mtime ? new Date(d.mtime).toLocaleString('fr') : '—'], ['Caractères (hors fins de ligne)', t.replace(/[\r\n]/g, '').length], ['Mots', (t.match(/[\p{L}\p{N}_'’-]+/gu) || []).length], ['Lignes', d.session.getLength()], ['Taille', ENC.encode(t, d.enc).bytes.length + ' octets'], ['Sélection', sel.length + ' caractères']];
  alertBox('Résumé', el('table', {}, rows.map(([a, b]) => el('tr', {}, el('th', {}, a), el('td', {}, String(b))))));
});
const dir = v => { NPP.doc().rtl = v; NPP.ed().setOption('rtlText', false); NPP.ed().setOption('rtl', v); NPP.ed().renderer.updateFull(); NPP.ed().container.style.direction = v ? 'rtl' : ''; };
cmd('view.rtl', 'Sens de lecture de droite à gauche', () => dir(true));
cmd('view.ltr', 'Sens de lecture de gauche à droite', () => dir(false));

/* Surveillance (tail -f) */
cmd('view.monitor', 'Surveillance du fichier (tail -f)', () => {
  const d = NPP.doc();
  if (P.monitor.has(d.id)) { clearInterval(P.monitor.get(d.id)); P.monitor.delete(d.id); d.readOnly = false; }
  else {
    if (!d.handle) return toast('La surveillance nécessite un fichier ouvert depuis le disque (Chrome ou Edge).', true);
    if (NPP.isDirty(d)) return toast('Enregistrez d\'abord le document', true);
    d.readOnly = true;
    P.monitor.set(d.id, setInterval(async () => {
      if (!NPP.docs.includes(d)) { clearInterval(P.monitor.get(d.id)); return P.monitor.delete(d.id); }
      try {
        const f = await d.handle.getFile();
        if (f.lastModified === d.mtime) return;
        await NPP.reload(d);
        const i = NPP.viewOf(d); if (NPP.views[i].doc === d) NPP.views[i].ed.gotoLine(d.session.getLength(), 0, false);
      } catch { /* fichier momentanément indisponible */ }
    }, 1000));
  }
  NPP.views.forEach(v => v.ed.setReadOnly(v.doc.readOnly)); NPP.refresh();
}, { check: () => P.monitor.has(NPP.doc().id), icon: 'monitor' });

/* ---------- Panneaux latéraux ---------- */
const TITLES = { docs: 'Documents', func: 'Liste des fonctions', folder: 'Espace de travail', clips: 'Historique presse-papiers', chars: 'Panneau ASCII', project: 'Projet' };
NPP.panel = function (name, force) {
  P.side = !force && P.side === name ? null : name;
  $('#side').hidden = !P.side;
  if (P.side) { $('#side .side-head b').textContent = TITLES[P.side]; renderPanel(); }
  NPP.views.forEach(v => v.ed.resize()); NPP.refresh();
};
const FUNC_RE = {
  javascript: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?\s+([\w$]+)|class\s+([\w$]+)|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[\w$]+\s*=>)|(?:static\s+)?(?!if\b|for\b|while\b|switch\b|catch\b)([\w$]+)\s*\([^)]*\)\s*\{)/,
  python: /^\s*(?:async\s+)?(?:def|class)\s+(\w+)/,
  c_cpp: /^(?:[\w:*&<>,~]+\s+)+\**([\w:~]+)\s*\([^;]*$|^\s*(?:class|struct|namespace)\s+(\w+)/,
  java: /^\s*(?:(?:public|private|protected|static|final|abstract|async|override|virtual)\s+)*(?:class|interface|enum|record)\s+(\w+)|^\s*(?:(?:public|private|protected|static|final|async|override|virtual)\s+)+[\w<>[\],\s]+\s(\w+)\s*\(/,
  php: /^\s*(?:(?:public|private|protected|static|abstract|final)\s+)*(?:function\s+&?(\w+)|class\s+(\w+))/,
  golang: /^func\s+(?:\([^)]*\)\s*)?(\w+)|^type\s+(\w+)/,
  rust: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait|impl)\s+(\w+)/,
  ruby: /^\s*(?:def|class|module)\s+([\w.?!]+)/,
  sh: /^\s*(?:function\s+([\w-]+)|([\w-]+)\s*\(\))/,
  sql: /^\s*create\s+(?:or\s+replace\s+)?(?:table|view|function|procedure|trigger)\s+([\w."]+)/i,
  lua: /^\s*(?:local\s+)?function\s+([\w.:]+)/,
  markdown: /^(#{1,6}\s+.*)/,
  ini: /^\s*(\[[^\]]+\])/,
  css: /^([^\s@{}/][^{}]*)\{/
};
Object.assign(FUNC_RE, { typescript: FUNC_RE.javascript, jsx: FUNC_RE.javascript, tsx: FUNC_RE.javascript, csharp: FUNC_RE.java, kotlin: /^\s*(?:[\w]+\s+)*(?:fun|class|object|interface)\s+(\w+)/, scss: FUNC_RE.css, less: FUNC_RE.css });
function functions(d) {
  const re = FUNC_RE[d.lang], out = [];
  if (d.lang === 'html' || d.lang === 'xml') d.session.getDocument().getAllLines().forEach((l, row) => { const m = l.match(/<h[1-6][^>]*>([^<]*)|\bid="([^"]+)"/); if (m) out.push({ row, name: m[1] || '#' + m[2] }); });
  else if (re) d.session.getDocument().getAllLines().forEach((l, row) => { const m = l.match(re); if (m) out.push({ row, name: (m.slice(1).find(Boolean) || l).trim() }); });
  return out;
}
const item = (label, sub, onclick, on) => el('button', { class: 'item' + (on ? ' on' : ''), onclick, title: label }, el('span', {}, label, sub && el('small', {}, sub)));
function renderPanel() {
  const body = $('#side .side-body'); body.replaceChildren();
  const d = NPP.doc();
  if (P.side === 'docs') body.append(...NPP.docs.map(x => item((NPP.isDirty(x) ? '* ' : '') + x.name, x.path !== x.name ? x.path : '', () => NPP.activate(x), x === d)));
  else if (P.side === 'func') {
    const list = functions(d);
    const filter = el('input', { placeholder: 'Filtrer…', class: 'wide', oninput: () => $$('.item', body).forEach(b => b.hidden = !b.title.toLowerCase().includes(filter.value.toLowerCase())) });
    body.append(filter, ...list.map(f => item(f.name, 'ligne ' + (f.row + 1), () => { NPP.ed().gotoLine(f.row + 1, 0, false); NPP.ed().renderer.scrollCursorIntoView(null, .3); NPP.ed().focus(); })));
    if (!list.length) body.append(el('p', { class: 'pad mut' }, 'Aucune fonction détectée pour ce langage.'));
  } else if (P.side === 'clips') {
    body.append(...NPP.clips.map(c => item(c.slice(0, 80), c.length + ' car.', () => { NPP.ed().insert(c); NPP.ed().focus(); })));
    if (!NPP.clips.length) body.append(el('p', { class: 'pad mut' }, 'Les textes copiés dans l\'application apparaîtront ici.'));
  } else if (P.side === 'chars') {
    const ctrl = 'NUL SOH STX ETX EOT ENQ ACK BEL BS TAB LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US'.split(' ');
    body.append(el('table', {}, el('tr', {}, ['Déc', 'Hex', 'Car.'].map(h => el('th', {}, h))), [...Array(256).keys()].map(i => {
      const c = i < 32 ? ctrl[i] : i === 127 ? 'DEL' : new TextDecoder('windows-1252').decode(new Uint8Array([i]));
      return el('tr', { class: 'click', ondblclick: () => { NPP.ed().insert(i < 32 || i === 127 ? String.fromCharCode(i) : c); NPP.ed().focus(); } }, el('td', {}, String(i)), el('td', {}, i.toString(16).toUpperCase().padStart(2, '0')), el('td', {}, c));
    })));
  } else if (P.side === 'folder') {
    body.append(el('div', { class: 'row pad-s' }, el('button', { class: 'primary', onclick: () => NPP.openFolder() }, 'Choisir un dossier')));
    if (P.folder) body.append(el('h3', {}, P.folder.name), tree(P.folder));
  } else if (P.side === 'project') {
    const list = store.get('project', []);
    const save = () => { store.set('project', list); renderPanel(); };
    body.append(el('div', { class: 'row pad-s' },
      el('button', { onclick: () => { const n = d.name; if (!list.some(p => p.name === n)) list.push({ name: n }); save(); } }, 'Ajouter le document'),
      el('button', { onclick: () => { list.length = 0; save(); } }, 'Vider')),
      ...list.map(p => el('div', { class: 'trip' }, el('span', { class: 'link', onclick: async () => { const open = NPP.docs.find(x => x.name === p.name); if (open) return NPP.activate(open); const r = (NPP.recent || []).find(x => x.name === p.name); r ? NPP.openRecent(r) : toast('Fichier introuvable dans les récents', true); } }, p.name), el('button', { onclick: () => { list.splice(list.indexOf(p), 1); save(); } }, '×'))));
  }
}
NPP.renderPanel = () => P.side && renderPanel();

/* Dossier comme espace de travail */
const SKIP = /^(\.git|node_modules|\.svn|\.hg)$/;
async function readDir(handle, path, count = { n: 0 }) {
  const node = { name: handle.name, dirs: [], files: [] };
  for await (const h of handle.values()) {
    if (count.n++ > 5000) break;
    if (h.kind === 'directory') { if (!SKIP.test(h.name)) node.dirs.push(await readDir(h, path + h.name + '/', count)); }
    else node.files.push({ name: h.name, path: path + h.name, handle: h, get: () => h.getFile() });
  }
  return node;
}
async function chooseFolder() {
  if (window.showDirectoryPicker) {
    let h; try { h = await showDirectoryPicker(); } catch { return null; }
    return readDir(h, h.name + '/');
  }
  const files = await pickFiles({ webkitdirectory: true });
  if (!files.length) return null;
  const root = { name: files[0].webkitRelativePath.split('/')[0], dirs: [], files: [] };
  for (const f of files) {
    const parts = f.webkitRelativePath.split('/').slice(1);
    if (parts.some(p => SKIP.test(p))) continue;
    let n = root;
    for (const p of parts.slice(0, -1)) n = n.dirs.find(x => x.name === p) || n.dirs[n.dirs.push({ name: p, dirs: [], files: [] }) - 1];
    n.files.push({ name: f.name, path: f.webkitRelativePath, get: async () => f });
  }
  return root;
}
const byName = (a, b) => a.name.localeCompare(b.name);
function tree(node) {
  return el('div', { class: 'tree' },
    node.dirs.sort(byName).map(d => { const det = el('details', {}, el('summary', {}, d.name)); det.addEventListener('toggle', () => { if (det.open && det.children.length === 1) det.append(tree(d)); }); return det; }),
    node.files.sort(byName).map(f => el('button', { class: 'leaf', onclick: async () => NPP.openFile(await f.get(), f.handle, f.path) }, f.name)));
}
NPP.openFolder = async function () {
  const f = await chooseFolder(); if (!f) return;
  P.folder = f; NPP.panel('folder', true);
};
NPP.folderSources = async function (filter) {
  if (!P.folder) { await NPP.openFolder(); if (!P.folder) return []; }
  const res = filter.split(/[\s;]+/).filter(Boolean).map(g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'));
  const all = [], walk = n => { all.push(...n.files); n.dirs.forEach(walk); }; walk(P.folder);
  const out = [];
  for (const f of all) {
    if (res.length && !filter.includes('*.*') && !res.some(r => r.test(f.name))) continue;
    const file = await f.get(); if (file.size > 5e6) continue;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.subarray(0, 2000).includes(0) && !['utf16le', 'utf16be'].includes(ENC.detect(bytes))) continue;
    out.push({ name: f.path, text: ENC.decode(bytes, ENC.detect(bytes)).replace(/\r\n?/g, '\n'), open: () => NPP.openFile(file, f.handle, f.path) });
  }
  return out;
};
for (const [k, label, icn] of [['docs', 'Liste des documents', 'docs'], ['func', 'Liste des fonctions', 'funclist'], ['folder', 'Dossier comme espace de travail', 'folder'], ['project', 'Panneau projet'], ['clips', 'Historique du presse-papiers'], ['chars', 'Panneau des caractères ASCII']])
  cmd('panel.' + k, label, () => NPP.panel(k), { check: () => P.side === k, icon: icn });

/* Document Map */
cmd('panel.map', 'Cartographie du document', () => { P.map = !P.map; $('#docmap').hidden = !P.map; NPP.views.forEach(v => v.ed.resize()); drawMap(); }, { check: () => P.map, icon: 'map' });
function drawMap() {
  if (!P.map) return;
  const c = $('#docmap'), ed = NPP.ed(), lines = ed.session.getDocument().getAllLines();
  const w = c.clientWidth, h = c.clientHeight, lh = Math.min(3, h / Math.max(1, lines.length));
  c.width = w; c.height = h;
  const g = c.getContext('2d'), style = getComputedStyle(c);
  g.fillStyle = style.color;
  for (let i = 0; i < lines.length; i += Math.max(1, Math.floor(1 / lh))) {
    const l = lines[i].slice(0, 200).replace(/\t/g, '    ');
    for (const m of l.matchAll(/\S+/g)) g.fillRect(4 + m.index * .9, i * lh, m[0].length * .9, Math.max(1, lh * .7));
  }
  g.fillStyle = style.getPropertyValue('--acc'); g.globalAlpha = .2;
  const a = ed.renderer.getFirstVisibleRow(), b = ed.renderer.getLastVisibleRow();
  g.fillRect(0, a * lh, w, Math.max(8, (b - a + 1) * lh));
}
NPP.drawMap = () => requestAnimationFrame(drawMap);
NPP.initMap = function () {
  const c = $('#docmap');
  const jump = e => { const ed = NPP.ed(), n = ed.session.getLength(), lh = Math.min(3, c.clientHeight / n); ed.scrollToLine(Math.max(0, Math.floor(e.offsetY / lh)), true, false); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); jump(e); });
  c.addEventListener('pointermove', e => { if (e.buttons) jump(e); });
};

/* Fenêtre des résultats de recherche */
NPP.toggleResults = force => { const r = $('#resultsPane'); r.hidden = force === undefined ? !r.hidden : !force; NPP.views.forEach(v => v.ed.resize()); };
NPP.showResults = function (needle, groups, total, scanned) {
  const body = $('#resultsBody');
  const det = el('details', { open: true }, el('summary', {}, `Recherche « ${needle} » : ${total} résultat(s) dans ${groups.length} fichier(s) sur ${scanned}`),
    groups.map(g => el('details', { open: true }, el('summary', {}, `${g.name} (${g.rows.length})`), g.rows.map(r => el('button', {
      class: 'hit', onclick: async () => {
        await g.open();
        const ed = NPP.ed(); ed.gotoLine(r.row + 1, r.column, false);
        ed.selection.setSelectionRange(indexer(textOf(ed.session)).range(indexer(textOf(ed.session)).idx({ row: r.row, column: r.column }), r.len));
        ed.renderer.scrollCursorIntoView(null, .5); ed.focus();
      }
    }, el('b', {}, `Ligne ${r.row + 1} : `), r.line.slice(Math.max(0, r.column - 80), r.column), el('mark', {}, r.line.slice(r.column, r.column + r.len)), r.line.slice(r.column + r.len, r.column + 160))))));
  body.prepend(det);
  NPP.toggleResults(true);
};
