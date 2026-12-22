/* Macros : enregistrement, relecture, sauvegarde, exécution multiple. */
'use strict';
const Macro = { rec: false, steps: [], saved: [], playing: false };
/* Commandes de l'éditeur à ne pas enregistrer. */
const NOREC = /autocomplete|find|replace|goToNextError|goToPreviousError|showSettingsMenu|openCommandPallete/i;
Macro.attach = function (ed) {
  ed.commands.on('afterExec', e => {
    if (!Macro.rec || Macro.playing || NPP.running || NOREC.test(e.command.name)) return;
    if (e.command.name === 'paste') Macro.steps.push({ ace: 'paste', args: { text: typeof e.args === 'string' ? e.args : e.args.text } });
    else Macro.steps.push({ ace: e.command.name, args: e.args });
  });
};
Macro.toggle = function () {
  Macro.rec = !Macro.rec;
  if (Macro.rec) Macro.steps = [];
  document.body.classList.toggle('recording', Macro.rec);
  toast(Macro.rec ? 'Enregistrement de la macro…' : `Macro enregistrée (${Macro.steps.length} action(s))`);
  NPP.refresh();
};
Macro.play = async function (steps, times = 1) {
  if (Macro.rec) return toast('Arrêtez d\'abord l\'enregistrement', true);
  if (!steps.length) return toast('Aucune macro enregistrée');
  Macro.playing = true;
  const ed = NPP.ed(), s = ed.session;
  s.mergeUndoDeltas = false;
  const once = async () => { for (const st of steps) st.cmd ? await NPP.cmds[st.cmd]?.fn(st.args) : NPP.ed().execCommand(st.ace, st.args); };
  try {
    if (times > 0) for (let i = 0; i < times; i++) await once();
    else {
      /* Jusqu'à la fin du fichier : on s'arrête dès que le curseur ne progresse plus vers la fin. */
      let left = Infinity;
      for (let i = 0; i < 100000; i++) {
        if (ed.getCursorPosition().row >= s.getLength() - 1 && s.getLine(s.getLength() - 1) === '') break;
        await once();
        const now = s.getLength() - ed.getCursorPosition().row;
        if (now >= left) break;
        left = now;
      }
    }
  } finally { Macro.playing = false; NPP.refresh(); }
};
Macro.load = () => { Macro.saved = store.get('macros', [{ name: 'Supprimer les espaces de fin et enregistrer', steps: [{ cmd: 'edit.blank.trimEnd' }, { cmd: 'file.save' }] }]); Macro.register(); };
Macro.register = function () {
  Object.keys(NPP.cmds).filter(k => k.startsWith('macro.user.')).forEach(k => delete NPP.cmds[k]);
  Macro.saved.forEach(m => cmd('macro.user.' + m.name, m.name, () => Macro.play(m.steps), { user: true }));
};
cmd('macro.record', 'Démarrer l\'enregistrement', Macro.toggle, { key: 'Ctrl+Shift+R', icon: 'record', check: () => Macro.rec, enabled: () => !Macro.rec });
cmd('macro.stop', 'Arrêter l\'enregistrement', () => Macro.rec && Macro.toggle(), { icon: 'stop', enabled: () => Macro.rec });
cmd('macro.play', 'Rejouer la macro', () => Macro.play(Macro.steps), { key: 'Ctrl+Shift+P', icon: 'play', enabled: () => !Macro.rec && Macro.steps.length > 0 });
cmd('macro.save', 'Enregistrer la macro courante…', async () => {
  const r = await ask('Enregistrer la macro', [{ k: 'name', label: 'Nom' }]);
  if (!r || !r.name) return;
  Macro.saved = [...Macro.saved.filter(m => m.name !== r.name), { name: r.name, steps: Macro.steps }];
  store.set('macros', Macro.saved); Macro.register(); NPP.refresh();
  toast('Macro ajoutée au menu Macro (raccourci : Paramètres › Raccourcis)');
}, { icon: 'savemacro', enabled: () => !Macro.rec && Macro.steps.length > 0 });
cmd('macro.multi', 'Exécuter une macro plusieurs fois…', async () => {
  const opts = [['', 'Macro courante'], ...Macro.saved.map(m => [m.name, m.name])];
  const r = await ask('Exécuter une macro plusieurs fois', [{ k: 'name', label: 'Macro', type: 'select', value: '', options: opts }, { k: 'n', label: 'Nombre de fois', type: 'number', value: 2 }, { k: 'eof', label: 'Jusqu\'à la fin du fichier', type: 'checkbox' }]);
  if (r) Macro.play(r.name ? Macro.saved.find(m => m.name === r.name).steps : Macro.steps, r.eof ? 0 : Math.max(1, r.n));
}, { icon: 'playmulti' });
cmd('macro.delete', 'Supprimer une macro…', async () => {
  if (!Macro.saved.length) return toast('Aucune macro');
  const r = await ask('Supprimer une macro', [{ k: 'name', label: 'Macro', type: 'select', value: Macro.saved[0].name, options: Macro.saved.map(m => m.name) }]);
  if (!r) return;
  Macro.saved = Macro.saved.filter(m => m.name !== r.name); store.set('macros', Macro.saved); Macro.register(); NPP.refresh();
});
