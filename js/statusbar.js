'use strict';
document.querySelector('#stEol').onclick = e => NPP.popup(['edit.eol.crlf', 'edit.eol.lf', 'edit.eol.cr'], e.clientX, e.clientY);
document.querySelector('#stEnc').onclick = e => NPP.popup(MENUS[4][1], e.clientX, e.clientY);
document.querySelector('#stLang').ondblclick = e => NPP.popup(MENUS[5][1], e.clientX, e.clientY);
document.querySelector('#stPos').ondblclick = () => NPP.run('search.goto');
document.querySelector('#stIns').onclick = () => { NPP.ed().execCommand('overwrite'); NPP.status(); };
