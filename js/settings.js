/* Préférences, apparence, raccourcis, langage utilisateur, import/export. */
'use strict';
const THEMES = ['textmate', 'chrome', 'github', 'xcode', 'eclipse', 'dawn', 'crimson_editor', 'solarized_light', 'tomorrow', 'kuroir', 'monokai', 'dracula', 'one_dark', 'solarized_dark', 'tomorrow_night', 'twilight', 'cobalt', 'vibrant_ink', 'nord_dark', 'gruvbox'];
const DEFAULTS = {
  theme: 'light', editorTheme: 'textmate', accent: '#4f4d54', font: 'Consolas, "Cascadia Mono", "DejaVu Sans Mono", monospace', fontSize: 14, zoom: 0, editorBg: '',
  tabSize: 4, softTabs: false, autoIndent: true, wrap: false, showSpaces: false, showEol: false, guides: true, showEdge: false, edgeColumn: 80,
  lineNumbers: true, bookmarkMargin: true, folding: true, activeLine: true, smartHighlight: true, pairs: true, autocomplete: true, scrollPastEnd: true, caret: 'ace', blink: true,
  toolbar: true, menubar: true, statusbar: true, tabbar: true, tabsWrap: false,
  defaultEol: 'crlf', defaultEnc: 'utf8', defaultLang: 'text', restore: true, trimOnSave: false, confirmExit: false, checkDisk: true, recentMax: 10,
  searchUrl: 'https://www.google.com/search?q=',
  context: ['edit.cut', 'edit.copy', 'edit.paste', 'edit.delete', 'edit.selectAll', '-', 'edit.case.upper', 'edit.case.lower', '-', 'edit.comment.toggle', 'bm.toggle', 'search.styleAll.1', 'search.unstyleAll', '-', 'edit.openUrl', 'edit.searchWeb']
};
NPP.cfg = { ...DEFAULTS, ...store.get('cfg', {}) };
/* L'ancien accent par défaut, déjà mémorisé, passe au nouveau. */
if (!NPP.cfg.accentV2) { if (NPP.cfg.accent === '#0078d7') NPP.cfg.accent = DEFAULTS.accent; NPP.cfg.accentV2 = true; }
NPP.saveCfg = () => store.set('cfg', NPP.cfg);

NPP.applySession = function (s) {
  const c = NPP.cfg;
  s.setTabSize(c.tabSize); s.setUseSoftTabs(c.softTabs); s.setUseWrapMode(c.wrap);
  s.setFoldStyle(c.folding ? 'markbegin' : 'manual');
};
NPP.applySettings = function () {
  const c = NPP.cfg, root = document.documentElement;
  const dark = c.theme === 'dark' || c.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches;
  dark ? root.dataset.theme = 'dark' : delete root.dataset.theme;
  root.style.setProperty('--acc', c.accent);
  root.style.setProperty('--editor-bg', c.editorBg || '');
  root.classList.toggle('custom-bg', !!c.editorBg);
  for (const [k, sel] of [['toolbar', '#toolbar'], ['menubar', '#titlebar'], ['statusbar', 'footer']]) $(sel).hidden = !c[k];
  document.body.classList.toggle('notabs', !c.tabbar);
  document.body.classList.toggle('tabwrap', c.tabsWrap);
  document.body.classList.toggle('nobm', !c.bookmarkMargin);
  for (const v of NPP.views) {
    v.ed.setTheme('ace/theme/' + c.editorTheme);
    v.ed.setOptions({
      fontFamily: c.font, fontSize: Math.max(6, c.fontSize + c.zoom) + 'px',
      showInvisibles: false, displayIndentGuides: c.guides, highlightIndentGuides: c.guides,
      showPrintMargin: c.showEdge, printMarginColumn: c.edgeColumn,
      showGutter: c.lineNumbers || c.bookmarkMargin || c.folding, showLineNumbers: c.lineNumbers, showFoldWidgets: c.folding,
      highlightActiveLine: c.activeLine, highlightGutterLine: c.activeLine, highlightSelectedWord: c.smartHighlight,
      behavioursEnabled: c.pairs, enableAutoIndent: c.autoIndent,
      enableBasicAutocompletion: true, enableLiveAutocompletion: c.autocomplete, enableSnippets: true,
      scrollPastEnd: c.scrollPastEnd ? .9 : 0, cursorStyle: c.caret
    });
    v.ed.setOption('showInvisibles', c.showSpaces || c.showEol);
    v.ed.container.classList.toggle('no-ws', !c.showSpaces);
    v.ed.container.classList.toggle('no-eol', !c.showEol);
    v.ed.renderer.$cursorLayer.setBlinking(c.blink);
    v.ed.renderer.updateFull();
  }
  NPP.docs.forEach(d => NPP.applySession(d.session));
  NPP.saveCfg(); NPP.refresh();
};
NPP.setLang = function (d, lang) {
  d.lang = lang; d.session.setMode(LANG.mode(lang)); d.session.setUseWorker(false);
  NPP.refresh(); NPP.renderPanel();
};

const chk = (k, label) => ({ k, label, type: 'checkbox' });
const PREFS = [
  ['Général', [chk('menubar', 'Afficher la barre de menus (Alt+M pour la rétablir)'), chk('toolbar', 'Afficher la barre d\'outils'), chk('tabbar', 'Afficher la barre d\'onglets'), chk('tabsWrap', 'Onglets sur plusieurs lignes'), chk('statusbar', 'Afficher la barre d\'état'), chk('confirmExit', 'Confirmer avant de quitter la page')]],
  ['Édition', [{ k: 'tabSize', label: 'Largeur de tabulation', type: 'number' }, chk('softTabs', 'Remplacer les tabulations par des espaces'), chk('autoIndent', 'Indentation automatique'), chk('wrap', 'Retour à la ligne automatique'), chk('scrollPastEnd', 'Défiler au-delà de la dernière ligne'), { k: 'caret', label: 'Forme du curseur', type: 'select', options: [['ace', 'Trait'], ['slim', 'Trait fin'], ['wide', 'Bloc']] }, chk('blink', 'Curseur clignotant'), chk('activeLine', 'Surligner la ligne courante'), { k: 'edgeColumn', label: 'Colonne de la marge verticale', type: 'number' }, chk('showEdge', 'Afficher la marge verticale')]],
  ['Marges', [chk('lineNumbers', 'Numéros de ligne'), chk('bookmarkMargin', 'Marge des signets'), chk('folding', 'Marge de pliage'), chk('guides', 'Guides d\'indentation')]],
  ['Nouveau document', [{ k: 'defaultEol', label: 'Format (fin de ligne)', type: 'select', options: Object.entries({ crlf: 'Windows (CR LF)', lf: 'Unix (LF)', cr: 'Macintosh (CR)' }) }, { k: 'defaultEnc', label: 'Encodage', type: 'select', options: ENC.main }, { k: 'defaultLang', label: 'Langage par défaut', type: 'select', options: () => LANG.list }]],
  ['Assistance', [chk('autocomplete', 'Auto-complétion pendant la frappe'), chk('pairs', 'Insérer automatiquement les paires ( ) [ ] { } " "'), chk('smartHighlight', 'Surlignage intelligent du mot sélectionné')]],
  ['Fichiers & sauvegarde', [chk('restore', 'Restaurer la session (y compris les documents non enregistrés)'), chk('checkDisk', 'Détecter les modifications externes'), chk('trimOnSave', 'Supprimer les espaces de fin à l\'enregistrement'), { k: 'recentMax', label: 'Nombre de fichiers récents', type: 'number' }]],
  ['Recherche web', [{ k: 'searchUrl', label: 'Adresse du moteur de recherche' }]]
];
async function preferences() {
  const nav = el('div', { class: 'pnav' }), panes = el('div', { class: 'panes' });
  PREFS.forEach(([title, fields], i) => {
    const pane = el('div', { hidden: i > 0 }, fields.map(f => field({ ...f, options: typeof f.options === 'function' ? f.options() : f.options, value: NPP.cfg[f.k] })));
    nav.append(el('button', { type: 'button', class: i ? '' : 'on', onclick: e => { [...panes.children].forEach(p => p.hidden = p !== pane); $$('button', nav).forEach(b => b.classList.toggle('on', b === e.target)); } }, title));
    panes.append(pane);
  });
  if (!await dialog('Préférences', el('div', { class: 'prefs' }, nav, panes))) return;
  const v = readFields(panes);
  v.tabSize = Math.min(16, Math.max(1, v.tabSize || 4)); v.edgeColumn = Math.max(10, v.edgeColumn || 80); v.recentMax = Math.max(0, v.recentMax);
  Object.assign(NPP.cfg, v);
  NPP.applySettings();
}
async function styles() {
  const before = { ...NPP.cfg };
  const body = el('div', {},
    field({ k: 'theme', label: 'Thème de l\'interface', type: 'select', value: NPP.cfg.theme, options: [['light', 'Clair'], ['dark', 'Sombre'], ['auto', 'Selon le système']] }),
    field({ k: 'editorTheme', label: 'Thème de coloration', type: 'select', value: NPP.cfg.editorTheme, options: THEMES.map(t => [t, t.replace(/_/g, ' ')]) }),
    field({ k: 'accent', label: 'Couleur d\'accent', type: 'color', value: NPP.cfg.accent }),
    field({ k: 'customBg', label: 'Personnaliser le fond de l\'éditeur', type: 'checkbox', value: !!NPP.cfg.editorBg }),
    field({ k: 'bg', label: 'Couleur de fond de l\'éditeur', type: 'color', value: NPP.cfg.editorBg || '#ffffff' }),
    field({ k: 'font', label: 'Police', value: NPP.cfg.font }),
    field({ k: 'fontSize', label: 'Taille', type: 'number', value: NPP.cfg.fontSize }));
  const apply = () => { const { customBg, bg, ...v } = readFields(body); v.fontSize = Math.min(48, Math.max(8, v.fontSize || 14)); Object.assign(NPP.cfg, v, { editorBg: customBg ? bg : '' }); NPP.applySettings(); };
  body.addEventListener('change', e => {
    if (e.target.dataset.k === 'theme') { const dark = e.target.value === 'dark'; $('[data-k=editorTheme]', body).value = dark ? 'tomorrow_night' : 'textmate'; }
    apply();
  });
  if (!await dialog('Configurateur de style', body)) { NPP.cfg = before; NPP.applySettings(); }
}
async function shortcuts() {
  const list = Object.values(NPP.cmds).filter(c => !c.hidden);
  const rows = list.map(c => {
    const i = el('input', { value: NPP.keyOf(c.id) || '', placeholder: '—', 'data-id': c.id });
    i.addEventListener('keydown', e => {
      if (e.key === 'Tab' || e.key === 'Escape') return;
      e.preventDefault();
      if (e.key === 'Backspace' || e.key === 'Delete') return i.value = '';
      const k = NPP.keyName(e); if (k) i.value = k;
    });
    const group = c.id.split('.')[0];
    return el('tr', { 'data-s': (group + ' ' + c.label).toLowerCase() }, el('td', {}, c.label, el('div', { class: 'mut' }, c.id)), el('td', {}, i));
  });
  const q = el('input', { placeholder: 'Filtrer…', class: 'wide', oninput: () => rows.forEach(r => r.hidden = !(r.dataset.s + r.textContent + $('input', r).value).toLowerCase().includes(q.value.toLowerCase())) });
  const body = el('div', {}, q, el('p', { class: 'mut' }, 'Cliquez dans une case puis tapez la combinaison. Retour arrière efface. Certaines combinaisons (Ctrl+N, Ctrl+T, Ctrl+W) sont réservées par le navigateur.'), el('div', { class: 'pick' }, el('table', {}, rows)));
  const r = await dialog('Raccourcis clavier', body, [['OK', 'ok'], ['Annuler', null], ['Tout réinitialiser', 'reset']]);
  if (!r) return;
  const keys = {};
  if (r === 'ok') $$('input[data-id]', body).forEach(i => { if (i.value !== (NPP.cmds[i.dataset.id].key || '')) keys[i.dataset.id] = i.value; });
  store.set('keys', keys); NPP.buildKeys(); NPP.refresh();
}
async function udl(args) {
  const pick = await ask('Langage utilisateur', [{ k: 'n', label: 'Modifier', type: 'select', value: '', options: [['', '(nouveau langage)'], ...LANG.udl.map(u => [u.name, u.name])] }]);
  if (!pick) return;
  const u = LANG.udl.find(x => x.name === pick.n) || { name: '', ext: '', kw1: '', kw2: '', line: '//', open: '/*', close: '*/', nocase: false };
  const body = el('div', {}, [{ k: 'name', label: 'Nom' }, { k: 'ext', label: 'Extensions (ex. abc xyz)' }, { k: 'kw1', label: 'Mots-clés 1', type: 'textarea', rows: 3 }, { k: 'kw2', label: 'Mots-clés 2', type: 'textarea', rows: 3 }, { k: 'line', label: 'Commentaire de ligne' }, { k: 'open', label: 'Début de commentaire bloc' }, { k: 'close', label: 'Fin de commentaire bloc' }, { k: 'nocase', label: 'Ignorer la casse', type: 'checkbox' }].map(f => field({ ...f, value: u[f.k] })));
  const r = await dialog('Définir votre langage', body, [['Enregistrer', 'ok'], ['Annuler', null], ['Supprimer', 'del']]);
  if (!r) return;
  const v = readFields(body);
  if (r === 'del') { LANG.udl = LANG.udl.filter(x => x.name !== u.name); NPP.docs.filter(d => d.lang === 'udl:' + u.name).forEach(d => NPP.setLang(d, 'text')); }
  else {
    if (!v.name.trim()) return toast('Le nom est obligatoire', true);
    v.ext = v.ext.toLowerCase().replace(/\./g, '');
    LANG.udl = [...LANG.udl.filter(x => x.name !== u.name && x.name !== v.name), v];
  }
  store.set('udl', LANG.udl);
  if (r === 'ok') {
    /* Les modes Ace sont mis en cache : rechargement nécessaire pour une redéfinition. */
    if (ace.require(LANG.mode('udl:' + v.name))) { await NPP.backup(); toast('Rechargez la page pour appliquer la nouvelle définition'); }
    else LANG.define(v);
    NPP.setLang(NPP.doc(), 'udl:' + v.name);
  }
}
async function contextMenu() {
  const ta = el('textarea', { rows: 14 }, NPP.cfg.context.join('\n'));
  const r = await dialog('Menu contextuel de l\'éditeur', el('div', {}, el('p', { class: 'mut' }, 'Un identifiant de commande par ligne (voir la liste des raccourcis). « - » insère un séparateur.'), ta), [['OK', 'ok'], ['Annuler', null], ['Réinitialiser', 'reset']]);
  if (!r) return;
  NPP.cfg.context = r === 'reset' ? DEFAULTS.context : ta.value.split('\n').map(s => s.trim()).filter(s => s === '-' || NPP.cmds[s]);
  NPP.saveCfg();
}
const CONFIG_KEYS = ['cfg', 'keys', 'macros', 'udl', 'runs'];
async function importCfg() {
  const [f] = await pickFiles({ accept: '.json', multiple: false }); if (!f) return;
  try {
    const o = JSON.parse(await f.text());
    if (!o.cfg) throw 0;
    CONFIG_KEYS.forEach(k => { if (o[k]) store.set(k, o[k]); });
    await NPP.backup(); NPP.leaving = true; location.reload();
  } catch { toast('Fichier de configuration invalide', true); }
}

cmd('settings.prefs', 'Préférences…', preferences, { icon: 'settings' });
cmd('settings.style', 'Configurateur de style…', styles);
cmd('settings.keys', 'Raccourcis clavier…', shortcuts);
cmd('settings.context', 'Menu contextuel…', contextMenu);
cmd('settings.udl', 'Définir votre langage…', udl);
cmd('settings.import', 'Importer une configuration…', importCfg);
cmd('settings.export', 'Exporter la configuration…', () => download('NotepadPlusWeb-config.json', JSON.stringify(Object.fromEntries(CONFIG_KEYS.map(k => [k, store.get(k)])), null, 2), 'application/json'));
cmd('settings.theme', 'Basculer clair / sombre', () => { const dark = !document.documentElement.dataset.theme; NPP.cfg.theme = dark ? 'dark' : 'light'; NPP.cfg.editorTheme = dark ? 'tomorrow_night' : 'textmate'; NPP.applySettings(); });
cmd('settings.reset', 'Réinitialiser les paramètres…', async () => { if (await confirmBox('Réinitialiser', 'Revenir aux paramètres et raccourcis par défaut ?')) { NPP.cfg = { ...DEFAULTS }; store.set('keys', {}); NPP.buildKeys(); NPP.applySettings(); } });
