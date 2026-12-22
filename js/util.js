/* Utilitaires : DOM, dialogues, notifications, stockage. */
'use strict';
const NPP = window.NPP = { docs: [], views: [], av: 0, cmds: {}, hooks: {} };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const icon = n => el('span', { class: 'ni ni-' + n, 'aria-hidden': 'true' });
function toast(msg, err) {
  const t = el('div', { class: 'toast' + (err ? ' err' : '') }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), err ? 6000 : 3000);
}
/* Dialogue modal. fields: {k,label,type,value,options} ; résout avec les valeurs ou null. */
function dialog(title, body, buttons = [['OK', true], ['Annuler', false]]) {
  return new Promise(resolve => {
    const d = el('dialog', { class: 'npp' });
    let result = null;
    const form = el('form', { method: 'dialog' }, el('h3', {}, title), body,
      el('div', { class: 'row end' }, buttons.map(([label, val], i) =>
        el('button', { type: i ? 'button' : 'submit', class: i ? '' : 'primary', onclick: e => { e.preventDefault(); result = val; d.close(); } }, label))));
    d.append(form);
    d.addEventListener('close', () => { d.remove(); resolve(result); NPP.ed && NPP.ed().focus(); });
    document.body.append(d);
    d.showModal();
    const f = $('input,textarea,select', d);
    if (f) { f.focus(); f.select && f.select(); }
  });
}
function field(f) {
  let input;
  if (f.type === 'select') {
    input = el('select', {}, f.options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return el('option', { value: v }, l); }));
    input.value = f.value;
  } else if (f.type === 'textarea') input = el('textarea', { rows: f.rows || 8, spellcheck: false }, f.value || '');
  else if (f.type === 'checkbox') input = el('input', { type: 'checkbox', checked: !!f.value });
  else input = el('input', { type: f.type || 'text', value: f.value ?? '' });
  input.dataset.k = f.k;
  return f.type === 'checkbox' ? el('label', { class: 'choice' }, input, f.label) : el('label', {}, f.label, input);
}
function readFields(root) {
  const o = {};
  $$('[data-k]', root).forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Number(i.value) : i.value);
  return o;
}
async function ask(title, fields) {
  const body = el('div', {}, fields.map(field));
  return (await dialog(title, body)) ? readFields(body) : null;
}
const confirmBox = async (title, msg) => !!(await dialog(title, el('p', {}, msg), [['Oui', true], ['Non', false]]));
const alertBox = (title, msg) => dialog(title, typeof msg === 'string' ? el('p', {}, msg) : msg, [['Fermer', true]]);

const store = {
  get(k, d) { try { const v = localStorage.getItem('npw.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('npw.' + k, JSON.stringify(v)); } catch { toast('Stockage local saturé', true); } }
};
/* IndexedDB : sauvegarde de session (texte + descripteurs de fichiers). */
const idb = {
  db: null,
  open() {
    return this.db || (this.db = new Promise((ok, ko) => {
      const r = indexedDB.open('NotepadPlusWeb', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    }));
  },
  async req(mode, fn) {
    const db = await this.open();
    return new Promise((ok, ko) => {
      const t = db.transaction('kv', mode), r = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result); t.onerror = () => ko(t.error);
    });
  },
  get(k) { return this.req('readonly', s => s.get(k)); },
  set(k, v) { return this.req('readwrite', s => s.put(v, k)); }
};
function download(name, data, type = 'application/octet-stream') {
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function pickFiles(opts = {}) {
  return new Promise(ok => {
    const i = el('input', { type: 'file', multiple: true, ...opts });
    i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click();
  });
}
/* Enregistre une commande (menus, raccourcis, macros). */
function cmd(id, label, fn, o = {}) { NPP.cmds[id] = { id, label, fn, ...o }; }
