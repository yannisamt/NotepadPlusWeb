/* Menu Fichier : ouverture, enregistrement, fermeture, session, impression. */
'use strict';
const FS = !!window.showOpenFilePicker;

async function readFile(file, handle, path, enc) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const e = enc || ENC.detect(bytes);
  return { name: file.name, text: ENC.decode(bytes, e), enc: e, bytes, handle, path: path || file.name, mtime: file.lastModified };
}
NPP.openFile = async function (file, handle, path) {
  if (handle) for (const d of NPP.docs) if (d.handle && await d.handle.isSameEntry(handle)) return NPP.activate(d);
  if (file.size > 30e6 && !await confirmBox('Fichier volumineux', `${file.name} fait ${(file.size / 1e6).toFixed(0)} Mo. L'ouvrir quand même ?`)) return;
  NPP.open(await readFile(file, handle, path));
  if (handle) addRecent(file.name, handle);
  NPP.backupSoon();
};
async function addRecent(name, handle) {
  try {
    let list = (await idb.get('recent')) || [];
    const same = await Promise.all(list.map(r => r.handle.isSameEntry(handle)));
    list = [{ name, handle }, ...list.filter((r, i) => !same[i])].slice(0, NPP.cfg.recentMax);
    NPP.recent = list; await idb.set('recent', list);
  } catch { /* descripteur non stockable */ }
}
async function allow(handle, mode = 'read') {
  if (!handle.queryPermission) return true;
  return await handle.queryPermission({ mode }) === 'granted' || await handle.requestPermission({ mode }) === 'granted';
}
NPP.openRecent = async function (r) {
  try { if (await allow(r.handle)) await NPP.openFile(await r.handle.getFile(), r.handle); }
  catch { toast('Impossible de rouvrir ' + r.name, true); }
};
async function openDialog() {
  if (FS) {
    let hs; try { hs = await showOpenFilePicker({ multiple: true }); } catch { return; }
    for (const h of hs) await NPP.openFile(await h.getFile(), h);
  } else for (const f of await pickFiles()) await NPP.openFile(f);
}
/* Enregistre un document. asName force le choix d'un emplacement ; copy n'altère pas le document. */
NPP.save = async function (d = NPP.doc(), { as = false, copy = false } = {}) {
  if (NPP.cfg.trimOnSave) NPP.trim(d, 'end');
  const { bytes, lost } = ENC.encode(NPP.text(d), d.enc);
  if (lost && !await confirmBox('Encodage', `${lost} caractère(s) absents de ${ENC.label(d.enc)} seront remplacés par « ? ». Continuer ?`)) return false;
  let handle = as || copy ? null : d.handle, name = d.name;
  try {
    if (FS) {
      if (!handle) handle = await showSaveFilePicker({ suggestedName: /\.\w+$/.test(name) ? name : name + '.txt' });
      if (!await allow(handle, 'readwrite')) return false;
      const w = await handle.createWritable(); await w.write(bytes); await w.close();
      name = handle.name;
    } else {
      /* Navigateur sans accès aux fichiers : téléchargement. */
      if (as || copy || !/\.\w+$/.test(name)) {
        const r = await ask(copy ? 'Enregistrer une copie' : 'Enregistrer sous', [{ k: 'name', label: 'Nom du fichier', value: /\.\w+$/.test(name) ? name : name + '.txt' }]);
        if (!r || !r.name) return false; name = r.name;
      }
      download(name, bytes);
    }
  } catch (e) { if (e.name !== 'AbortError') toast('Échec de l\'enregistrement : ' + e.message, true); return false; }
  if (copy) { toast('Copie enregistrée'); return true; }
  const renamed = name !== d.name;
  d.name = d.path = name; d.handle = handle; d.bytes = bytes;
  if (handle) { d.mtime = (await handle.getFile()).lastModified; addRecent(name, handle); }
  if (renamed) NPP.setLang(d, LANG.detect(name, d.session.getLine(0)));
  NPP.markSaved(d); NPP.backupSoon();
  return true;
};
NPP.closeDoc = async function (d = NPP.doc()) {
  if (!NPP.hasTwin(d) && NPP.isDirty(d) && (d.handle || d.session.getValue())) {
    NPP.activate(d);
    const r = await dialog('Enregistrer', el('p', {}, `Enregistrer le fichier « ${d.name} » ?`), [['Oui', 'y'], ['Non', 'n'], ['Annuler', null]]);
    if (!r || (r === 'y' && !await NPP.save(d))) return false;
  }
  if (d.handle) addRecent(d.name, d.handle);
  NPP.drop(d); NPP.ensureDocs(); NPP.backupSoon();
  return true;
};
async function closeMany(list) { for (const d of list) if (!await NPP.closeDoc(d)) break; }
async function reload(d = NPP.doc(), enc) {
  let bytes = d.bytes, mtime = d.mtime;
  if (d.handle && await allow(d.handle)) { const f = await d.handle.getFile(); bytes = new Uint8Array(await f.arrayBuffer()); mtime = f.lastModified; }
  if (!bytes) return toast('Aucun fichier source à relire', true);
  if (NPP.isDirty(d) && !await confirmBox('Recharger', 'Les modifications non enregistrées seront perdues. Continuer ?')) return;
  d.enc = enc || d.enc; d.bytes = bytes; d.mtime = mtime;
  const t = ENC.decode(bytes, d.enc);
  d.eol = /\r\n/.test(t) ? 'crlf' : /\n/.test(t) ? 'lf' : d.eol;
  d.session.setValue(t.replace(/\r\n?/g, '\n'));
  d.session.getUndoManager().reset();
  NPP.markSaved(d);
}
NPP.reload = reload;
async function rename() {
  const d = NPP.doc();
  const r = await ask('Renommer', [{ k: 'name', label: 'Nouveau nom', value: d.name }]);
  if (!r || !r.name || r.name === d.name) return;
  if (d.handle) {
    if (!d.handle.move) return toast('Ce navigateur ne permet pas de renommer : utilisez « Enregistrer sous ».', true);
    try { if (!await allow(d.handle, 'readwrite')) return; await d.handle.move(r.name); } catch (e) { return toast(e.message, true); }
  }
  d.name = d.path = r.name;
  NPP.setLang(d, LANG.detect(r.name, d.session.getLine(0)));
  NPP.refresh(); NPP.backupSoon();
}
async function removeFile() {
  const d = NPP.doc();
  if (!d.handle || !d.handle.remove) return toast('Suppression disque impossible pour ce fichier ou ce navigateur.', true);
  if (!await confirmBox('Supprimer du disque', `Supprimer définitivement « ${d.name} » du disque ?`)) return;
  try { if (await allow(d.handle, 'readwrite')) { await d.handle.remove(); NPP.drop(d); NPP.ensureDocs(); NPP.backupSoon(); } } catch (e) { toast(e.message, true); }
}
NPP.restoreSession = function (s) {
  if (!s || !s.views) return false;
  s.views.forEach((v, i) => {
    v.docs.forEach(o => { const d = NPP.createDoc({ ...o, dirty: o.dirty }); NPP.views[i].docs.push(d); });
    if (v.docs.length) { if (i) $('#view1').hidden = false; NPP.activate(NPP.views[i].docs[Math.max(0, v.cur)], i); }
  });
  return NPP.docs.length > 0;
};
async function saveSession() {
  const s = NPP.snapshot(); s.views.forEach(v => v.docs.forEach(d => delete d.handle));
  download('session.npwsession.json', JSON.stringify(s), 'application/json');
}
async function loadSession() {
  const [f] = await pickFiles({ accept: '.json', multiple: false });
  if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    for (const v of s.views) for (const o of v.docs) NPP.open({ ...o, handle: null }, 0);
  } catch { toast('Fichier de session invalide', true); }
}
NPP.print = function (selOnly) {
  const d = NPP.doc(), text = selOnly ? NPP.ed().getSelectedText() || NPP.text(d) : NPP.text(d);
  const host = $('#printArea');
  const r = ace.require('ace/ext/static_highlight').renderSync(text.replace(/\r\n?/g, '\n'), new (ace.require(LANG.mode(d.lang)) || ace.require('ace/mode/text')).Mode(), ace.require('ace/theme/textmate'), 1, !NPP.cfg.lineNumbers);
  host.innerHTML = `<style>${r.css}</style><h4></h4>${r.html}`;
  $('h4', host).textContent = d.name;
  window.print();
};
function quit() {
  closeMany([...NPP.docs]).then(() => window.close());
}

cmd('file.new', 'Nouveau', () => { NPP.open({}); NPP.backupSoon(); }, { key: 'Alt+N', icon: 'new' });
cmd('file.open', 'Ouvrir…', openDialog, { key: 'Ctrl+O', icon: 'open' });
cmd('file.openFolder', 'Ouvrir un dossier comme espace de travail…', () => NPP.openFolder());
cmd('file.reload', 'Recharger depuis le disque', () => reload(), { key: 'Ctrl+R' });
cmd('file.save', 'Enregistrer', () => NPP.save(), { key: 'Ctrl+S', icon: 'save', rec: true });
cmd('file.saveAs', 'Enregistrer sous…', () => NPP.save(NPP.doc(), { as: true }), { key: 'Ctrl+Alt+S' });
cmd('file.saveCopy', 'Enregistrer une copie sous…', () => NPP.save(NPP.doc(), { copy: true }));
cmd('file.saveAll', 'Enregistrer tout', async () => { for (const d of [...NPP.docs]) if (NPP.isDirty(d) && !await NPP.save(d)) break; }, { key: 'Ctrl+Shift+S', icon: 'saveall' });
cmd('file.rename', 'Renommer…', rename);
cmd('file.close', 'Fermer', () => NPP.closeDoc(), { key: 'Alt+W', icon: 'close' });
cmd('file.closeAll', 'Tout fermer', () => closeMany([...NPP.docs]), { key: 'Alt+Shift+W', icon: 'closeall' });
cmd('file.closeOthers', 'Fermer tout sauf le document actif', () => closeMany(NPP.docs.filter(d => d !== NPP.doc())));
cmd('file.closeLeft', 'Fermer les documents à gauche', () => closeMany(NPP.view().docs.slice(0, NPP.view().docs.indexOf(NPP.doc()))));
cmd('file.closeRight', 'Fermer les documents à droite', () => closeMany(NPP.view().docs.slice(NPP.view().docs.indexOf(NPP.doc()) + 1)));
cmd('file.closeUnchanged', 'Fermer les documents non modifiés', () => closeMany(NPP.docs.filter(d => !NPP.isDirty(d))));
cmd('file.delete', 'Supprimer du disque', removeFile);
cmd('file.loadSession', 'Charger une session…', loadSession);
cmd('file.saveSession', 'Enregistrer la session…', saveSession);
cmd('file.print', 'Imprimer…', () => NPP.print(), { key: 'Ctrl+P', icon: 'print' });
cmd('file.printSel', 'Imprimer la sélection', () => NPP.print(true));
cmd('file.quit', 'Quitter', quit, { key: 'Alt+F4' });
