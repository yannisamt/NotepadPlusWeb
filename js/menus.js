/* Barre de menus, barre d'outils, menus contextuels, raccourcis et démarrage. */
'use strict';
const sub = (label, items) => ({ label, items });
const ids = (prefix, list) => list.split(' ').map(x => prefix + x);
const five = p => [1, 2, 3, 4, 5].map(i => p + i);
const act = (label, fn, o = {}) => ({ label, fn, ...o });

const MENUS = [
  ['Fichier', ['file.new', 'file.open', 'file.openFolder', 'file.reload', 'file.save', 'file.saveAs', 'file.saveCopy', 'file.saveAll', 'file.rename', '-', 'file.close', 'file.closeAll', sub('Fermer plusieurs documents', ['file.closeOthers', 'file.closeLeft', 'file.closeRight', 'file.closeUnchanged']), 'file.delete', '-', 'file.loadSession', 'file.saveSession', '-', 'file.print', 'file.printSel', '-',
    sub('Fichiers récents', () => (NPP.recent || []).length ? [...NPP.recent.map(r => act(r.name, () => NPP.openRecent(r))), '-', act('Vider la liste', () => { NPP.recent = []; idb.set('recent', []); })] : [act('(vide)', null)]), '-', 'file.quit']],
  ['Édition', ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.delete', 'edit.selectAll', 'edit.beginEnd', 'edit.beginEndCol', '-',
    sub('Copier dans le presse-papiers', ['edit.copyPath', 'edit.copyName', 'edit.copyDir']),
    sub('Indentation', ['edit.indent', 'edit.outdent']),
    sub('Convertir la casse', ids('edit.case.', 'upper lower proper sentence invert random')),
    sub('Opérations sur les lignes', [...ids('edit.line.', 'dup delete unique uniqueC split join up down noEmpty noBlank above below'), '-', 'edit.line.reverse', 'edit.line.shuffle', '-', ...['lex', 'ci', 'len', 'int', 'comma', 'dot'].map(k => `edit.line.sort.${k}.asc`), '-', ...['lex', 'ci', 'len', 'int', 'comma', 'dot'].map(k => `edit.line.sort.${k}.desc`)]),
    sub('Commentaires', ids('edit.comment.', 'toggle add remove block')),
    sub('Auto-complétion', ids('edit.complete.', 'func word')),
    sub('Conversion des fins de ligne', ids('edit.eol.', 'crlf lf cr')),
    sub('Opérations sur les blancs', ids('edit.blank.', 'trimEnd trimStart trimBoth eol2sp all tab2sp sp2tab sp2tabLead')),
    sub('Collage spécial', ['edit.pasteHtml', 'edit.pastePlain', 'edit.copyHex']),
    sub('Sur la sélection', ['edit.openUrl', 'edit.searchWeb']),
    sub('Sélection multiple', ['edit.multiAll', 'edit.multiNext']), '-',
    'edit.columnMode', 'edit.columnEditor', 'panel.chars', 'panel.clips', '-', 'edit.readOnly', 'edit.readOnlyOff']],
  ['Recherche', ['search.find', 'search.inFiles', 'search.next', 'search.prev', 'search.selNext', 'search.selPrev', 'search.volNext', 'search.volPrev', 'search.replace', 'search.incremental', 'search.results', 'search.goto', 'search.brace', 'search.braceSel', 'search.mark', '-',
    sub('Styler toutes les occurrences', five('search.styleAll.')), sub('Styler une occurrence', five('search.styleOne.')), sub('Effacer un style', [...five('search.unstyle.'), '-', 'search.unstyleAll']),
    sub('Aller à la marque précédente', [...five('search.up.'), 'search.upAll']), sub('Aller à la marque suivante', [...five('search.down.'), 'search.downAll']), 'search.copyStyled', '-',
    sub('Signets', ['bm.toggle', 'bm.next', 'bm.prev', 'bm.clear', 'bm.cut', 'bm.copy', 'bm.paste', 'bm.remove', 'bm.removeOthers', 'bm.invert']), '-', 'search.charRange']],
  ['Affichage', ['view.fullscreen', 'view.postit', 'view.distraction', '-', 'view.browser', '-',
    sub('Afficher les symboles', ['view.spaces', 'view.eol', 'view.allChars', '-', 'view.guides', 'view.edge']),
    sub('Zoom', ['view.zoomIn', 'view.zoomOut', 'view.zoomReset']),
    sub('Déplacer / cloner le document', ['view.move', 'view.clone', 'view.rotate']),
    sub('Onglet', [...ids('view.', 'tabFirst tabPrev tabNext tabLast tabMoveL tabMoveR'), '-', ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => 'view.tab.' + i), '-', sub('Couleur de l\'onglet', [0, 1, 2, 3, 4, 5].map(i => 'view.color.' + i))]),
    'view.wrap', 'view.focusOther', 'view.hideLines', '-', 'view.foldAll', 'view.unfoldAll', 'view.fold', 'view.unfold', sub('Replier au niveau', [1, 2, 3, 4, 5, 6, 7, 8].map(i => 'view.level.' + i)), '-',
    'view.summary', '-', 'panel.project', 'panel.folder', 'panel.map', 'panel.docs', 'panel.func', '-', 'view.syncV', 'view.syncH', '-', 'view.rtl', 'view.ltr', 'view.monitor']],
  ['Encodage', [...['ansi', 'utf8', 'utf8bom', 'utf16be', 'utf16le'].map(e => act('Encoder en ' + ENC.label(e), () => encodeAs(e), { check: () => NPP.doc().enc === e })),
    sub('Jeux de caractères', Object.entries(ENC.sets).map(([g, l]) => sub(g, l.map(([e, n]) => act(n, () => encodeAs(e), { check: () => NPP.doc().enc === e }))))), '-',
    ...['ansi', 'utf8', 'utf8bom', 'utf16be', 'utf16le'].map(e => act('Convertir en ' + ENC.label(e), () => { NPP.doc().enc = e; NPP.refresh(); NPP.backupSoon(); }))]],
  ['Langage', () => {
    const lang = ([id, name]) => act(name, () => NPP.setLang(NPP.doc(), id), { check: () => NPP.doc().lang === id });
    const groups = {};
    LANG.list.slice(1).forEach(l => (groups[l[1][0].toUpperCase()] ||= []).push(l));
    return [lang(LANG.list[0]), '-', ...Object.keys(groups).sort().map(k => groups[k].length > 1 ? sub(k, groups[k].map(lang)) : lang(groups[k][0])), '-', 'settings.udl', ...LANG.udl.map(u => lang(['udl:' + u.name, u.name]))];
  }],
  ['Paramètres', ['settings.prefs', 'settings.style', 'settings.keys', 'settings.theme', '-', 'settings.import', 'settings.export', 'settings.reset', '-', 'settings.context']],
  ['Outils', ['md5', 'sha1', 'sha256', 'sha512'].map(a => sub(a.toUpperCase().replace('SHA', 'SHA-'), ids(`tools.${a}.`, 'text files sel')))],
  ['Macro', () => ['macro.record', 'macro.stop', 'macro.play', 'macro.save', 'macro.multi', '-', ...Macro.saved.map(m => 'macro.user.' + m.name), '-', 'macro.delete']],
  ['Exécution', () => ['run.run', 'run.js', '-', 'run.google', 'run.wiki', 'run.mdn', 'run.mail', ...(store.get('runs', []).length ? ['-', ...store.get('runs', []).map(r => act(r.name, () => NPP.runUrl(r.url))), 'run.manage'] : [])]],
  ['Modules', [sub('MIME Tools', ids('plug.', 'b64e b64d b64ue b64ud urle urld qpe qpd')), sub('Converter', ids('plug.', 'a2h h2a rot13')), sub('JSON / XML', ids('plug.', 'jsonFmt jsonMin jsonCheck xmlFmt xmlMin xmlCheck')), sub('Compare', ['plug.compare', 'plug.compareClear']), sub('Insertion', ids('plug.', 'date dateLong uuid'))]],
  ['Fenêtre', () => [act('Trier par nom (A → Z)', () => sortDocs((a, b) => a.name.localeCompare(b.name))), act('Trier par nom (Z → A)', () => sortDocs((a, b) => b.name.localeCompare(a.name))), act('Trier par type', () => sortDocs((a, b) => a.lang.localeCompare(b.lang))), act('Trier par taille', () => sortDocs((a, b) => a.session.getValue().length - b.session.getValue().length)), 'panel.docs', '-', ...NPP.docs.map((d, i) => act(`${i + 1} : ${d.name}`, () => NPP.activate(d), { check: () => d === NPP.doc() }))]],
  ['?', ['help.keys', 'help.cli', 'help.install', '-', 'help.about']]
];
function sortDocs(f) { NPP.views.forEach(v => v.docs.sort(f)); NPP.docs.sort(f); NPP.refresh(); }
function encodeAs(e) {
  const d = NPP.doc();
  if (d.bytes) NPP.reload(d, e); /* réinterprète les octets du fichier */
  else { d.enc = e; NPP.refresh(); }
}

/* ---------- Exécution d'une commande ---------- */
NPP.run = async function (id, args) {
  const c = NPP.cmds[id]; if (!c) return;
  if (c.enabled && !c.enabled()) return;
  const step = Macro.rec && c.rec ? { cmd: id, args } : null;
  if (step) Macro.steps.push(step);
  NPP.running = true;
  try {
    NPP.doc().session.mergeUndoDeltas = false;
    const p = c.fn(args);
    NPP.running = false;
    await p;
  } catch (e) { console.error(e); toast(e.message || String(e), true); }
  finally { NPP.running = false; NPP.refresh(); }
};

/* ---------- Menus ---------- */
let openMenus = [], activeTop = -1;
function closeMenus(from = 0) {
  openMenus.splice(from).forEach(m => m.remove());
  if (!from) { activeTop = -1; $$('#tabs button').forEach(b => b.classList.remove('on')); }
}
function place(menu, x, y, alt) {
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  if (x + r.width > innerWidth) x = Math.max(0, (alt ?? innerWidth) - r.width);
  if (y + r.height > innerHeight) y = Math.max(0, innerHeight - r.height);
  menu.style.left = x + 'px'; menu.style.top = y + 'px';
}
function buildMenu(items, level) {
  if (typeof items === 'function') items = items();
  const menu = el('div', { class: 'menu', role: 'menu' });
  for (let it of items) {
    if (it === '-') { menu.append(el('hr')); continue; }
    if (typeof it === 'string') { const c = NPP.cmds[it]; if (!c) continue; it = { label: c.label, id: it, check: c.check, enabled: c.enabled, key: NPP.keyOf(it) || c.keyText }; }
    const isSub = !!it.items;
    const checked = it.check && it.check();
    const b = el('button', { role: 'menuitem', disabled: it.enabled ? !it.enabled() : it.fn === null },
      el('span', { class: 'mk-check' }, checked ? '✓' : ''), el('span', { class: 'grow' }, it.label), el('kbd', {}, isSub ? '▸' : prettyKey(it.key)));
    const openSub = () => {
      closeMenus(level + 1);
      $$('.open', menu).forEach(x => x.classList.remove('open'));
      if (!isSub) return;
      b.classList.add('open');
      const m = buildMenu(it.items, level + 1), r = b.getBoundingClientRect();
      openMenus.push(m); place(m, r.right - 2, r.top - 3, r.left);
    };
    b.addEventListener('pointerenter', openSub);
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => {
      if (isSub) return openSub();
      closeMenus(); NPP.ed().focus();
      if (it.id) NPP.run(it.id); else Promise.resolve(it.fn && it.fn()).then(NPP.refresh);
    });
    menu.append(b);
  }
  return menu;
}
NPP.popup = function (items, x, y) { closeMenus(); const m = buildMenu(items, 0); openMenus.push(m); place(m, x, y); };
function openTop(i) {
  closeMenus();
  const b = $$('#tabs button')[i], r = b.getBoundingClientRect();
  activeTop = i; b.classList.add('on');
  const m = buildMenu(MENUS[i][1], 0); openMenus.push(m); place(m, r.left, r.bottom);
}
function buildMenubar() {
  $('#tabs').replaceChildren(...MENUS.map(([label], i) => el('button', {
    class: i ? '' : 'file',
    onmousedown: e => { e.preventDefault(); activeTop === i ? closeMenus() : openTop(i); },
    onpointerenter: e => { if (e.pointerType === 'mouse' && activeTop >= 0 && activeTop !== i) openTop(i); },
    onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTop(i); $('button', openMenus[0]).focus(); } }
  }, label)));
}
NPP.tabMenu = ['file.close', 'file.closeOthers', 'file.closeLeft', 'file.closeRight', '-', 'file.save', 'file.saveAs', 'file.rename', 'file.reload', 'file.delete', 'file.print', '-', 'edit.readOnly', 'edit.copyPath', 'edit.copyName', '-', 'view.move', 'view.clone', sub('Couleur de l\'onglet', [0, 1, 2, 3, 4, 5].map(i => 'view.color.' + i))];

/* ---------- Barre d'outils ---------- */
const TOOLBAR = 'file.new file.open file.save file.saveAll file.close file.closeAll file.print | edit.cut edit.copy edit.paste | edit.undo edit.redo | search.find search.replace | view.zoomIn view.zoomOut | view.syncV view.wrap view.allChars view.guides | panel.map panel.docs panel.func panel.folder view.monitor | macro.record macro.stop macro.play macro.multi macro.save | settings.prefs';
function buildToolbar() {
  $('#toolbar').replaceChildren(...TOOLBAR.split(' ').map(id => id === '|' ? el('i', { class: 'vr' }) : el('button', { 'data-cmd': id, 'aria-label': NPP.cmds[id].label, onmousedown: e => e.preventDefault(), onclick: () => NPP.run(id) }, icon(NPP.cmds[id].icon))));
}
NPP.hooks.ui = function () {
  $$('#toolbar button').forEach(b => {
    const c = NPP.cmds[b.dataset.cmd], k = NPP.keyOf(c.id);
    b.title = c.label + (k ? ` (${prettyKey(k)})` : '');
    b.disabled = c.enabled ? !c.enabled() : false;
    b.classList.toggle('on', !!(c.check && c.check()));
  });
  NPP.drawMap(); NPP.renderPanel();
};

/* ---------- Raccourcis ---------- */
let keyMap = {}, userKeys = {};
const prettyKey = k => (k || '').replace('Shift', 'Maj').replace('Arrow', '').replace('PageDown', 'PgSuiv').replace('PageUp', 'PgPréc').replace('Space', 'Espace').replace('Enter', 'Entrée');
NPP.keyOf = id => id in userKeys ? userKeys[id] : NPP.cmds[id]?.key;
NPP.buildKeys = function () {
  userKeys = store.get('keys', {}); keyMap = {};
  Object.keys(NPP.cmds).forEach(id => { const k = NPP.keyOf(id); if (k && !(id in userKeys)) keyMap[k] = id; });
  Object.entries(userKeys).forEach(([id, k]) => { if (k) keyMap[k] = id; });
};
NPP.keyName = function (e) {
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'Dead'].includes(e.key)) return '';
  let k = e.key;
  if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
  else if (/^Numpad\d$/.test(e.code) && (e.ctrlKey || e.altKey)) k = e.code.slice(6);
  else if (e.altKey && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
  else if (k === ' ') k = 'Space';
  else if (k === '+') k = '=';
  else if (k.length === 1) k = k.toUpperCase();
  return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
};
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (openMenus.length) { closeMenus(); NPP.ed().focus(); return e.preventDefault(); }
    for (const s of ['#fdlg', '#incbar']) if (!$(s).hidden && $(s).contains(e.target)) { $(s).hidden = true; NPP.ed().focus(); return e.preventDefault(); }
    for (const c of ['zen', 'postit']) if (document.body.classList.contains(c)) { document.body.classList.remove(c); NPP.views.forEach(v => v.ed.resize()); }
    return;
  }
  if (openMenus.length && /^Arrow/.test(e.key)) {
    e.preventDefault(); e.stopPropagation();
    const m = openMenus.at(-1), btns = $$('button:not(:disabled)', m), i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') btns[(i + 1) % btns.length].focus();
    else if (e.key === 'ArrowUp') btns[(i - 1 + btns.length) % btns.length].focus();
    else if (e.key === 'ArrowRight' && document.activeElement.lastChild?.textContent === '▸') { document.activeElement.click(); $('button', openMenus.at(-1)).focus(); }
    else if (e.key === 'ArrowLeft' && openMenus.length > 1) { closeMenus(openMenus.length - 1); $('.open', openMenus.at(-1)).focus(); }
    else if (activeTop >= 0) { openTop((activeTop + (e.key === 'ArrowRight' ? 1 : -1) + MENUS.length) % MENUS.length); $('button', openMenus[0]).focus(); }
    return;
  }
  if ($('dialog[open]') || e.getModifierState('AltGraph')) return;
  if (e.altKey && e.code === 'KeyM') { e.preventDefault(); NPP.cfg.menubar = !NPP.cfg.menubar; return NPP.applySettings(); }
  const id = keyMap[NPP.keyName(e)];
  if (!id) return;
  /* Dans les champs de saisie, seules les touches de fonction et de fichier restent actives. */
  const inField = e.target.closest('input,textarea,select') && !e.target.closest('.ace_editor');
  if (inField && !/^(file\.|search\.|view\.zoom)/.test(id)) return;
  e.preventDefault(); e.stopPropagation();
  NPP.run(id);
}, true);

/* ---------- Aide ---------- */
cmd('help.keys', 'Liste des raccourcis…', () => NPP.run('settings.keys'), { key: 'F1' });
cmd('help.cli', 'Paramètres d\'adresse…', () => alertBox('Paramètres d\'adresse', el('table', {}, [['?new=1', 'Ouvre un nouveau document'], ['?lang=python', 'Langage du nouveau document'], ['?text=Bonjour', 'Texte initial'], ['?nosession=1', 'Ne restaure ni n\'écrase la session']].map(([a, b]) => el('tr', {}, el('th', {}, a), el('td', {}, b))))));
cmd('help.install', 'Installer l\'application…', async () => {
  if (NPP.installPrompt) { NPP.installPrompt.prompt(); NPP.installPrompt = null; }
  else alertBox('Installation', 'Servez le dossier en http://localhost ou en https, puis utilisez « Installer l\'application » dans le menu de Chrome ou Edge. Une fois installée, elle fonctionne hors ligne.');
});
cmd('help.about', 'À propos de NotepadPlusWeb', () => alertBox('À propos', el('div', { class: 'about' }, el('img', { src: 'img/app.svg', alt: '' }), el('div', {}, el('h2', {}, 'NotepadPlusWeb 1.0'), el('p', {}, 'Éditeur de texte et de code 100 % dans le navigateur. Aucun fichier n\'est envoyé sur un serveur.'), el('p', { class: 'mut' }, 'Moteur d\'édition : Ace (licence BSD).')))));

/* ---------- Démarrage ---------- */
function makeView(i) {
  const node = $('#view' + i), ed = ace.edit($('.editor', node));
  ed.setOptions({ enableMultiselect: true, dragEnabled: true });
  const v = { node, ed, docs: [], doc: null };
  ed.on('focus', () => { if (NPP.av !== i && v.doc) { NPP.av = i; NPP.refresh(); } });
  const status = () => { if (NPP.av === i) { cancelAnimationFrame(v.raf); v.raf = requestAnimationFrame(NPP.status); } };
  ed.on('changeSelection', status); ed.on('changeStatus', status);
  ed.renderer.on('afterRender', () => { if (NPP.av === i) NPP.drawMap(); });
  ed.on('changeSession', ({ session }) => {
    if (session.npwScroll) return; session.npwScroll = true;
    session.on('changeScrollTop', () => NPP.syncScroll(ed, false));
    session.on('changeScrollLeft', () => NPP.syncScroll(ed, true));
  });
  ed.on('guttermousedown', e => {
    if (e.domEvent.target.classList.contains('ace_fold-widget')) return;
    NPP.activate(v.doc, i); NPP.bookmarkToggle(e.getDocumentPosition().row); e.stop();
  });
  ed.on('mousewheel', e => { if (e.domEvent.ctrlKey) { NPP.run(e.wheelY < 0 ? 'view.zoomIn' : 'view.zoomOut'); e.stop(); } });
  ed.container.addEventListener('contextmenu', e => {
    e.preventDefault(); NPP.activate(v.doc, i);
    NPP.popup(NPP.cfg.context, e.clientX, e.clientY);
  });
  ed.container.addEventListener('copy', () => remember(ed.getCopyText()));
  ed.container.addEventListener('cut', () => remember(ed.getCopyText()));
  Macro.attach(ed);
  NPP.views.push(v);
}
async function checkDisk() {
  if (!NPP.cfg.checkDisk || NPP.checking) return;
  NPP.checking = true;
  try {
    for (const d of [...NPP.docs]) {
      if (!d.handle || P.monitor.has(d.id) || !NPP.docs.includes(d)) continue;
      if (await d.handle.queryPermission?.({ mode: 'read' }) !== 'granted') continue;
      let f; try { f = await d.handle.getFile(); } catch { continue; }
      if (!d.mtime || f.lastModified === d.mtime) continue;
      d.mtime = f.lastModified;
      NPP.activate(d);
      if (await confirmBox('Fichier modifié', `« ${d.name} » a été modifié par un autre programme. Le recharger ?`)) await NPP.reload(d);
      else { d.forced = true; NPP.refresh(); }
    }
  } finally { NPP.checking = false; }
}
async function main() {
  ace.config.set('basePath', 'vendor/ace');
  ace.config.set('useWorker', false);
  ace.require('ace/ext/language_tools');
  LANG.init();
  makeView(0); makeView(1);
  Macro.load();
  NPP.buildKeys();
  buildMenubar(); buildToolbar(); Search.build(); NPP.initMap();
  $('#side .side-head button').onclick = () => NPP.panel(null, true);
  $('#resClear').onclick = () => $('#resultsBody').replaceChildren();
  $('#resClose').onclick = () => NPP.toggleResults(false);

  const q = new URLSearchParams(location.search);
  try { NPP.recent = await idb.get('recent'); } catch { /* IndexedDB indisponible */ }
  if (NPP.cfg.restore && !q.has('nosession')) {
    try { NPP.restoreSession(await idb.get('session')); } catch (e) { console.warn(e); }
  }
  if (!NPP.docs.length) NPP.open({}, 0);
  if (q.has('new') || q.has('text') || q.has('lang')) NPP.open({ text: q.get('text') || '', lang: q.get('lang') && LANG.list.some(l => l[0] === q.get('lang')) ? q.get('lang') : undefined }, 0);
  NPP.ready = !q.has('nosession');
  NPP.applySettings();
  NPP.ensureDocs();
  document.body.classList.remove('loading');

  addEventListener('mousedown', e => { if (!e.target.closest('.menu,#tabs')) closeMenus(); });
  addEventListener('blur', () => { closeMenus(); NPP.backup(); });
  addEventListener('focus', checkDisk);
  addEventListener('resize', () => closeMenus());
  addEventListener('beforeunload', e => {
    if (NPP.leaving) return;
    NPP.backup();
    if (NPP.cfg.confirmExit || (!NPP.cfg.restore && NPP.docs.some(NPP.isDirty))) e.preventDefault();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => NPP.applySettings());

  /* Glisser-déposer de fichiers */
  const isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragover', e => { if (isFiles(e)) { e.preventDefault(); e.stopPropagation(); document.body.classList.add('dragging'); } }, true);
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); }, true);
  addEventListener('drop', async e => {
    document.body.classList.remove('dragging');
    if (!isFiles(e)) return;
    e.preventDefault(); e.stopPropagation();
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file').map(i => ({ file: i.getAsFile(), h: i.getAsFileSystemHandle?.() }));
    for (const it of items) {
      const h = await it.h?.catch(() => null);
      if (h && h.kind === 'directory') continue;
      if (it.file) await NPP.openFile(it.file, h || undefined);
    }
  }, true);
  /* Application installée : ouverture de fichiers associés et mode hors ligne. */
  window.launchQueue?.setConsumer(async p => { for (const h of p.files || []) await NPP.openFile(await h.getFile(), h); });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); NPP.installPrompt = e; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
main();
