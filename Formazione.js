'use strict';
const ROLES=[['P','Portiere'],['DC','Difensore centrale'],['TD','Terzino destro'],['TS','Terzino sinistro'],['ED','Esterno destro'],['ES','Esterno sinistro'],['MED','Mediano'],['CC','Centrocampista centrale'],['MD','Mezzala destra'],['MS','Mezzala sinistra'],['TQ','Trequartista'],['AD','Ala destra'],['AS','Ala sinistra'],['SP','Seconda punta'],['PC','Punta centrale']];
const KEY='formazioni-rosa-v1';
const $=id=>document.getElementById(id);
const currentYear=new Date().getFullYear();
let players=[];let saveTimer;let recoveryBlocked=false;let editRevision=0;let downloadedRevision=-1;
const BACKUPS=KEY+'-backups';
function meaningful(list){return list.some(p=>p.surname||p.name||p.year||Object.keys(p.roles).length);}
function archive(raw){if(!raw)return;const data=JSON.parse(raw);if(!Array.isArray(data.players)||!meaningful(data.players))return;const history=JSON.parse(localStorage.getItem(BACKUPS)||'[]');if(history[0]&&history[0].raw===raw)return;history.unshift({at:new Date().toISOString(),raw});localStorage.setItem(BACKUPS,JSON.stringify(history.slice(0,30)));}
function downloadRoster(){const data={version:1,exportedAt:new Date().toISOString(),players};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='rosa-giocatori-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);downloadedRevision=editRevision;notify('Download richiesto. Controlla che il file JSON sia presente nei download: il browser non ne conferma il completamento.');}
function blank(){return {id:crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random(),surname:'',name:'',year:'',roles:{}};}
function notify(text){$('message').textContent=text;}
function valid(p){return p.surname.trim()&&p.name.trim()&&Number.isInteger(Number(p.year))&&Number(p.year)>=1900&&Number(p.year)<=currentYear&&Object.keys(p.roles).length>0&&Object.values(p.roles).every(v=>Number.isInteger(v)&&v>=1&&v<=10);}
function stats(){ $('total').textContent=players.length;$('complete').textContent=players.filter(valid).length;$('keepers').textContent=players.filter(p=>Object.hasOwn(p.roles,'P')).length;}
function persist(manual=false){if(recoveryBlocked){notify('Dati locali non leggibili: non li sovrascrivo. Esporta la rosa attuale oppure usa Recupera copia.');return false;}try{const raw=JSON.stringify({version:1,players});const previous=localStorage.getItem(KEY);if(previous!==raw)archive(previous);localStorage.setItem(KEY,raw);if(localStorage.getItem(KEY)!==raw)throw Error('Verifica fallita');if(manual)notify('Rosa salvata in questo browser. Esporta anche una copia su file.');return true;}catch(e){notify('Salvataggio locale non riuscito. Usa Esporta rosa e conserva il file JSON.');return false;}}
function changed(){editRevision++;stats();clearTimeout(saveTimer);persist();}
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function sortPlayers(){players.sort((a,b)=>{const aEmpty=!a.surname.trim(),bEmpty=!b.surname.trim();if(aEmpty!==bEmpty)return aEmpty?1:-1;return a.surname.trim().localeCompare(b.surname.trim(),'it',{sensitivity:'base'})||a.name.trim().localeCompare(b.name.trim(),'it',{sensitivity:'base'});});}
function render(){
 sortPlayers();
 $('players').replaceChildren();$('count').value=players.length;
 players.forEach((p,index)=>{
 const card=node('section','player');card.setAttribute('aria-label','Giocatore '+(index+1));
 const head=node('div','player-head');head.append(node('span','badge',String(index+1)));
 const title=node('h2','',([p.surname,p.name].filter(Boolean).join(' ')||'Giocatore '+(index+1)));head.append(title);
 const state=node('span','status',valid(p)?'Scheda completa':'Da completare');head.append(state);card.append(head);
 const layout=node('div','layout'),identity=node('div','identity');
 [['surname','Cognome','text'],['name','Nome','text'],['year','Anno di nascita','number']].forEach(([key,label,type])=>{
 const wrap=node('label','',label),input=node('input');input.type=type;input.value=p[key];input.autocomplete='off';
 if(type==='number'){input.min='1900';input.max=String(currentYear);input.step='1';input.inputMode='numeric';input.placeholder='Es. 2014';}else{input.maxLength=80;input.placeholder=label;}
 input.addEventListener('input',()=>{p[key]=input.value;title.textContent=[p.surname,p.name].filter(Boolean).join(' ')||'Giocatore '+(index+1);state.textContent=valid(p)?'Scheda completa':'Da completare';changed();});input.addEventListener('blur',()=>{if(key==='surname'||key==='name'){setTimeout(()=>{if(!card.contains(document.activeElement)){render();persist();}},0);}});wrap.append(input);identity.append(wrap);
 });layout.append(identity);
 const area=node('details','role-panel');const roleSummary=node('summary');function updateRoleSummary(){roleSummary.textContent=Object.entries(p.roles).map(([code,vote])=>code+' '+vote+'/10').join(' · ')||'Scegli i ruoli';}updateRoleSummary();area.append(roleSummary);area.addEventListener('input',updateRoleSummary);area.addEventListener('change',updateRoleSummary);const grid=node('div','roles');
 ROLES.forEach(([code,name])=>{
 const selected=Object.hasOwn(p.roles,code),box=node('div','role'+(selected?' active':'')),label=node('label'),check=node('input');check.type='checkbox';check.checked=selected;check.setAttribute('aria-label',name+' per giocatore '+(index+1));label.append(check,node('span','',code));box.append(label,node('span','role-name',name));
 const ratingLabel=node('label','rating','Voto 1–10'),rating=node('input');rating.type='number';rating.min='1';rating.max='10';rating.step='1';rating.inputMode='numeric';rating.value=selected?p.roles[code]:'';rating.disabled=!selected;rating.setAttribute('aria-label','Valutazione '+name+' per giocatore '+(index+1));ratingLabel.append(rating);box.append(ratingLabel);
 check.addEventListener('change',()=>{if(check.checked){p.roles[code]=5;rating.value='5';}else{delete p.roles[code];rating.value='';}rating.disabled=!check.checked;box.classList.toggle('active',check.checked);state.textContent=valid(p)?'Scheda completa':'Da completare';changed();});
 rating.addEventListener('input',()=>{p.roles[code]=rating.value===''?0:Number(rating.value);rating.setCustomValidity(Number.isInteger(p.roles[code])&&p.roles[code]>=1&&p.roles[code]<=10?'':'Inserisci un numero intero da 1 a 10.');state.textContent=valid(p)?'Scheda completa':'Da completare';changed();});grid.append(box);
 });area.append(grid);layout.append(area);card.append(layout);$('players').append(card);
 card.addEventListener('focusout',()=>{setTimeout(()=>{if(!card.contains(document.activeElement)){const before=players.map(x=>x.id).join('|');sortPlayers();if(before!==players.map(x=>x.id).join('|')){render();persist();}}},0);});
 });stats();
}
$('apply').addEventListener('click',()=>{
 const n=Number($('count').value);if(!Number.isInteger(n)||n<1||n>100){notify('Inserisci un numero intero da 1 a 100.');return;}
 if(n<players.length){const removed=players.slice(n);const filled=removed.some(p=>p.surname||p.name||p.year||Object.keys(p.roles).length);if(filled&&!confirm('Riducendo la rosa eliminerai le ultime '+removed.length+' schede, comprese quelle compilate. Continuare?')){$('count').value=players.length;return;}players=players.slice(0,n);}
 while(players.length<n)players.push(blank());editRevision++;render();persist();notify('Rosa aggiornata: '+n+' giocatori.');
});
$('save').textContent='Salva e continua';
$('save').addEventListener('click',()=>{clearTimeout(saveTimer);persist(true);openSetup();});
$('export').addEventListener('click',downloadRoster);
function validateImport(data){if(data.version!==1||!Array.isArray(data.players)||data.players.length<1||data.players.length>100)throw Error('Formato non valido');return data.players.map(raw=>{if(!raw||typeof raw!=='object'||typeof raw.surname!=='string'||typeof raw.name!=='string'||!raw.roles||typeof raw.roles!=='object'||Array.isArray(raw.roles))throw Error('Scheda non valida');const p=blank();p.surname=raw.surname.slice(0,80);p.name=raw.name.slice(0,80);p.year=String(raw.year??'');if(p.year!==''&&(!Number.isInteger(Number(p.year))||Number(p.year)<1900||Number(p.year)>currentYear))throw Error('Anno non valido');for(const [code,value]of Object.entries(raw.roles)){if(!ROLES.some(r=>r[0]===code)||!Number.isInteger(value)||value<0||value>10)throw Error('Ruolo non valido');p.roles[code]=value;}return p;});}
$('import').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>1000000)throw Error('File troppo grande');const imported=validateImport(JSON.parse(await file.text()));if(players.some(p=>p.surname||p.name||p.year||Object.keys(p.roles).length)&&!confirm('Importare questa rosa sostituirà quella attuale. Continuare?'))return;clearTimeout(saveTimer);if(recoveryBlocked){notify('Prima di importare, usa Recupera copia per controllare i dati locali non leggibili.');return;}players=imported;editRevision++;render();persist();notify('Rosa importata: '+players.length+' giocatori.');}catch(e){notify('Importazione non riuscita. Seleziona un file JSON esportato da questa pagina e con dati validi.');}finally{event.target.value='';}});
try{const saved=localStorage.getItem(KEY);if(saved)players=validateImport(JSON.parse(saved));}catch(e){recoveryBlocked=true;notify('Dati locali non leggibili: salvataggio automatico sospeso per non sovrascriverli. Usa Recupera copia o importa un JSON.');}
if(!players.length)players=Array.from({length:16},blank);render();
const recoverButton=node('button','','Recupera copia');recoverButton.type='button';$('export').parentElement.prepend(recoverButton);
recoverButton.addEventListener('click',()=>{
 let history;try{history=JSON.parse(localStorage.getItem(BACKUPS)||'[]');if(!Array.isArray(history))throw Error();}catch(error){notify('Archivio di recupero non leggibile. Importa un file JSON esportato.');return;}
 if(!history.length){notify('Non ci sono copie locali di recupero in questo percorso del browser. Puoi importare un file JSON esportato.');return;}
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-label','Copie di recupero');dialog.append(node('h2','','Copie locali della rosa'),node('p','','Scegli una copia. Le copie locali dipendono da questo browser e percorso; non sostituiscono il file JSON.'));
 history.forEach(entry=>{try{const restored=validateImport(JSON.parse(entry.raw));const b=node('button','',new Date(entry.at).toLocaleString('it-IT')+' · '+restored.filter(p=>p.surname||p.name).length+' giocatori con nome');b.style.cssText='display:block;width:100%;margin:8px 0;text-align:left';b.addEventListener('click',()=>{if(!confirm('Ripristinare questa copia al posto della rosa visualizzata?'))return;try{const previous=localStorage.getItem(KEY);if(recoveryBlocked&&previous){const url=URL.createObjectURL(new Blob([previous],{type:'application/json'}));const a=node('a');a.href=url;a.download='rosa-dati-originali-da-controllare-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}else{archive(previous);}recoveryBlocked=false;players=restored;editRevision++;render();if(persist())notify('Copia ripristinata. Esporta subito un file JSON per conservarla.');dialog.close();}catch(error){notify('Ripristino non riuscito. Conserva il file JSON esportato.');}});dialog.append(b);}catch(error){/* Copia non valida: non proporla. */}});
 const close=node('button','','Chiudi');close.addEventListener('click',()=>dialog.close());dialog.append(close);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
});
window.addEventListener('pagehide',()=>{if(meaningful(players))persist();});
function openSetup(){
 let dialog=document.getElementById('setup-dialog');
 if(!dialog){
 dialog=document.createElement('dialog');dialog.id='setup-dialog';dialog.setAttribute('aria-labelledby','setup-title');
 dialog.innerHTML='<form id="setup-form"><h2 id="setup-title">Organizza tempi o partite</h2><p>Ogni tempo o partita avrà un quadrato verde nella prossima pagina.</p><label>Organizza per<select id="session-type"><option value="tempi">Tempi</option><option value="partite">Partite</option></select></label><div id="setup-teams" class="setup-names"><label>Squadra di casa<input id="setup-home" type="text" maxlength="100" autocomplete="off" required></label><label>Squadra ospite<input id="setup-away" type="text" maxlength="100" autocomplete="off" required></label></div><div id="setup-tournament" class="setup-names" hidden><label>Nome del torneo<input id="setup-tournament-name" type="text" maxlength="100" autocomplete="off" disabled></label><label>Luogo<input id="setup-place" type="text" maxlength="100" autocomplete="off" disabled></label></div><label>Numero di tempi / partite<input id="session-count" type="number" min="1" max="100" step="1" value="3" required></label><label>Durata di ogni tempo / partita (minuti)<input id="session-duration" type="number" min="1" max="999" step="1" value="20" required></label><p>La copia su file è facoltativa. Puoi aprire direttamente i quadranti.</p><button type="button" id="setup-download">Scarica copia della rosa (facoltativo)</button><p id="setup-error" role="alert"></p><div class="actions"><button type="button" id="setup-cancel">Annulla</button><button type="submit" class="primary">Apri quadranti</button></div></form>';
 document.body.append(dialog);
 const updateType=()=>{const match=document.getElementById('session-type').value==='tempi';document.getElementById('setup-teams').hidden=!match;document.getElementById('setup-tournament').hidden=match;['setup-home','setup-away'].forEach(id=>{document.getElementById(id).disabled=!match;document.getElementById(id).required=match;});['setup-tournament-name','setup-place'].forEach(id=>{document.getElementById(id).disabled=match;document.getElementById(id).required=!match;});};
 document.getElementById('session-type').addEventListener('change',updateType);
 try{const settings=JSON.parse(localStorage.getItem(KEY+'-setup')||'null');if(settings){['session-type','session-count','session-duration','setup-home','setup-away','setup-tournament-name','setup-place'].forEach(id=>{if(typeof settings[id]==='string')document.getElementById(id).value=settings[id];});}}catch(error){}updateType();
 document.getElementById('setup-cancel').addEventListener('click',()=>dialog.close());
 document.getElementById('setup-download').addEventListener('click',downloadRoster);
 document.getElementById('setup-form').addEventListener('submit',event=>{
 event.preventDefault();const count=Number(document.getElementById('session-count').value),duration=Number(document.getElementById('session-duration').value),type=document.getElementById('session-type').value;
 if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(duration)||duration<1||duration>999)return;
 const first=document.getElementById(type==='tempi'?'setup-home':'setup-tournament-name').value.trim();const second=document.getElementById(type==='tempi'?'setup-away':'setup-place').value.trim();if(!first||!second){document.getElementById('setup-error').textContent='Inserisci entrambi i nomi richiesti.';return;}
 const matchDetails={first,second,type};
 try{const settings={};['session-type','session-count','session-duration','setup-home','setup-away','setup-tournament-name','setup-place'].forEach(id=>settings[id]=document.getElementById(id).value);localStorage.setItem(KEY+'-setup',JSON.stringify(settings));}catch(error){}
 sortPlayers();
 persist();
 window.name='FORMAZIONI_ROSA_V1:'+JSON.stringify({version:1,players,matchDetails});
 window.location.href='Quadranti/Quadranti.html?'+new URLSearchParams({numero:String(count),durata:String(duration),tipo:type}).toString();
 });
 }
 document.getElementById('setup-error').textContent='';
 dialog.showModal();
}
