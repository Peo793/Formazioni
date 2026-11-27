'use strict';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const initialCount=Number(params.get('numero'));
const duration=Number(params.get('durata'));
const type=params.get('tipo')==='partite'?'partite':'tempi';
const valid=Number.isInteger(initialCount)&&initialCount>=1&&initialCount<=100&&Number.isInteger(duration)&&duration>=1&&duration<=999;
const STATE_KEY='formazioni-quadranti-v2-'+params.toString();
let incomingMatchDetails=null;let matchDetails={first:'',second:''};let availabilityStatus={};let fields=[],roster=[],onSubmit=null;let athleteTableRows=[];let lastTableTick=0;
const label=i=>(type==='partite'?'Partita ':'Tempo ')+(i+1);
function message(text){$('message').textContent=text;}
function element(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function parseRoster(data){if(data.version!==1||!Array.isArray(data.players)||data.players.length>100)throw Error('Rosa non valida');return data.players.filter(p=>p&&typeof p.name==='string'&&typeof p.surname==='string'&&p.roles&&typeof p.roles==='object').map((p,i)=>({id:String(p.id||('legacy:'+p.surname.trim().toLocaleLowerCase('it')+'|'+p.name.trim().toLocaleLowerCase('it')+'|'+i)),name:p.name,surname:p.surname,roles:Object.fromEntries(Object.entries(p.roles).filter(([k,v])=>Number.isInteger(v)&&v>=1&&v<=10))}));}
try{if(window.name.startsWith('FORMAZIONI_ROSA_V1:')){const transfer=JSON.parse(window.name.slice('FORMAZIONI_ROSA_V1:'.length));roster=parseRoster(transfer);if(transfer.matchDetails&&transfer.matchDetails.type===type&&typeof transfer.matchDetails.first==='string'&&typeof transfer.matchDetails.second==='string'&&transfer.matchDetails.first.trim()&&transfer.matchDetails.second.trim())incomingMatchDetails={first:transfer.matchDetails.first.trim().slice(0,100),second:transfer.matchDetails.second.trim().slice(0,100)};window.name='';}else{const raw=localStorage.getItem('formazioni-quadranti-roster-v1')||localStorage.getItem('formazioni-rosa-v1');if(raw)roster=parseRoster(JSON.parse(raw));}}catch(error){message('Rosa non disponibile qui. Auto permette di importare il file JSON esportato.');}
try{if(roster.length)localStorage.setItem('formazioni-quadranti-roster-v1',JSON.stringify({version:1,players:roster}));}catch(error){/* La rosa ricevuta rimane disponibile in memoria. */}
function save(){try{if(roster.length)localStorage.setItem('formazioni-quadranti-roster-v1',JSON.stringify({version:1,players:roster}));localStorage.setItem(STATE_KEY,JSON.stringify({fields,availabilityStatus,matchDetails}));}catch(error){message('Modifiche visibili ma non salvate: memoria del browser non disponibile.');}}
function render(){
 updatePageTitle();
 const container=$('quadrants');container.replaceChildren();
 fields.forEach((field,i)=>{
 const card=element('article',undefined,'quadrant'),heading=element('h2',field.title);heading.append(element('span',field.duration+' min'));
 const square=element('div',undefined,'green-square');square.setAttribute('aria-label',field.title);
 const moduleButton=element('button',field.module?'Modulo '+field.module:'Modulo','module-button');moduleButton.type='button';moduleButton.setAttribute('aria-label','Modulo per '+field.title);moduleButton.addEventListener('click',()=>editModule(i));square.append(moduleButton);const removeField=element('button','×','delete-quadrant');removeField.type='button';removeField.title='Elimina '+field.title;removeField.setAttribute('aria-label','Elimina quadrante '+field.title);removeField.addEventListener('click',()=>deleteQuadrant(i));square.append(removeField);const resetButton=element('button','R','reset-quadrant');resetButton.type='button';resetButton.title='Svuota giocatori di '+field.title+' (mantieni modulo)';resetButton.setAttribute('aria-label','Reset nomi e sostituti di '+field.title+', mantieni modulo');resetButton.addEventListener('click',()=>resetSelectedFields([field],false));square.append(resetButton);
 const rows=field.module?moduleRows(field.module):field.players.length?[field.players.map(p=>p.role)]:[];
 if(rows.length){square.classList.add('has-positions');const pitch=element('div',undefined,'pitch-rows');pitch.style.setProperty('--lines',rows.length);let slot=0;
 rows.forEach(roles=>{const row=element('div',undefined,'pitch-row');row.style.setProperty('--columns',roles.length);roles.forEach(role=>{const index=slot++;const player=field.players[index];const token=element('button',undefined,'position-slot'+(player&&player.name?' occupied':''));token.type='button';if(player&&player.name){token.append(element('span',slotLabel(player)));}else{token.append(element('strong',role));}if(player&&player.name){token.dataset.balanceAthlete=athleteKey(player);token.dataset.balanceRole=role;}token.title=role+': '+(player&&player.name?player.name:'Scegli giocatore');token.dataset.slotIndex=String(index);token.dataset.fieldIndex=String(i);token.setAttribute('aria-label',role+': '+(player&&player.name?slotLabel(player):'scegli giocatore'));token.addEventListener('click',()=>choosePlayer(i,index,role));
 const stack=element('div',undefined,'position-stack');if(player&&player.name&&isUnavailable(field,athleteKey(player)))token.classList.add('unavailable-player');stack.append(token);
 const queue=slotSubstitutes(field,index);
 function plus(afterIndex){const add=element('button','+','sub-add');add.type='button';add.setAttribute('aria-label','Aggiungi sostituto dopo '+(afterIndex<0?(player&&player.name?slotLabel(player):role):slotLabel(queue[afterIndex])));add.disabled=!(player&&player.name);add.addEventListener('click',()=>chooseSubstitute(i,index,role,afterIndex));return add;}
 stack.append(plus(-1));
 queue.forEach((substitute,subIndex)=>{
 if(substitute.entered===true&&!Number.isFinite(substitute.enteredAtMs))substitute.entered=false;
 const entered=substitute.entered===true;const sub=element('button',slotLabel(substitute),'substitute-slot '+(entered?'entered':'pending'));sub.type='button';sub.dataset.balanceAthlete=athleteKey(substitute);sub.dataset.balanceRole=role;
 if(isUnavailable(field,athleteKey(substitute)))sub.classList.add('unavailable-player');
 sub.title=(entered?'Clicca per eliminare l’ingresso confermato al '+formatTime(substitute.enteredAtMs)+': ':'Clicca quando entra: ')+substitute.name;
 if(entered)sub.append(element('small',formatTime(substitute.enteredAtMs),'entry-stamp'));
 sub.setAttribute('aria-pressed',String(entered));sub.setAttribute('aria-label',(entered?'Gestisci eliminazione di ':'Conferma ingresso di ')+substitute.name);
 sub.addEventListener('click',()=>{
 if(substitute.entered){removeConfirmedSubstitute(i,index,subIndex);return;}if(queue.slice(0,subIndex).some(p=>!p.entered)){message('Conferma prima i sostituti precedenti di questa posizione.');return;}
 if(isUnavailable(field,athleteKey(substitute))){message('Giocatore assente o infortunato: prima segna Rientrato.');return;}
 const at=elapsedTime(field);if(field.playerStops)delete field.playerStops[athleteKey(substitute)];substitute.entered=true;substitute.enteredAtMs=at;save();render();message('Ingresso confermato: '+slotLabel(substitute)+' al '+formatTime(at)+'.');
 });stack.append(sub,plus(subIndex));
 });
 row.append(stack);});pitch.append(row);});square.append(pitch);}
 const clockBar=element('div',undefined,'clock-bar');const clock=element('button',clockText(field),'field-clock');clock.type='button';clock.dataset.clock=String(i);clock.title='Clic: avvio/pausa. Doppio clic: azzera.';clock.setAttribute('aria-label','Timer '+field.title+'. Clic per avvio o pausa; doppio clic per azzerare.');let clickDelay;clock.addEventListener('click',()=>{clearTimeout(clickDelay);clickDelay=setTimeout(()=>toggleClock(i),280);});clock.addEventListener('dblclick',event=>{event.preventDefault();clearTimeout(clickDelay);resetClock(i);});const report=element('button','Minuti giocati','minutes-report');report.type='button';report.addEventListener('click',()=>showMinutes(i));clockBar.append(clock,report);card.append(heading,clockBar,square);container.append(card);
 });$('description').textContent=fields.length+' '+type;const total=fields.reduce((sum,f)=>sum+f.duration,0);$('recap').textContent='Durata totale: '+total+' minuti';
 buildAthleteTable();updateAthleteTable();
}
function openDialog(title,build,submit){const isSubstitution=title.startsWith('Sostituzione ·');$('dialog-form').querySelector('button[type=submit]').hidden=isSubstitution;$('cancel').textContent=isSubstitution?'Chiudi':'Annulla';$('dialog-title').textContent=title;$('dialog-body').replaceChildren();$('dialog-error').textContent='';build($('dialog-body'));onSubmit=submit;$('dialog').showModal();}
function input(parent,text,value,options={}){const wrap=element('label',text,'dialog-field'),e=document.createElement('input');e.type=options.type||'text';e.value=value;e.required=true;if(e.type==='number'){e.min=options.min||1;e.max=options.max||999;e.step=1;}else e.maxLength=100;wrap.append(e);parent.append(wrap);return e;}
function select(parent,text,choices){const wrap=element('label',text,'dialog-field'),e=document.createElement('select');choices.forEach(([value,title])=>{const option=element('option',title);option.value=value;e.append(option);});wrap.append(e);parent.append(wrap);return e;}
$('cancel').addEventListener('click',()=>$('dialog').close());
$('dialog-form').addEventListener('submit',event=>{event.preventDefault();if(onSubmit&&onSubmit()!==false)$('dialog').close();});
$('add').addEventListener('click',()=>{let title,minutes;openDialog('Aggiungi '+(type==='partite'?'partita':'tempo'),body=>{title=input(body,'Intestazione',label(fields.length));minutes=input(body,'Durata in minuti',valid?duration:20,{type:'number'});},()=>{if(fields.length>=100){$('dialog-error').textContent='Puoi gestire al massimo 100 quadranti.';return false;}fields.push({title:title.value.trim()||label(fields.length),customTitle:!!title.value.trim()&&title.value.trim()!==label(fields.length),duration:Number(minutes.value),players:[]});save();render();});});
$('headings').addEventListener('click',()=>{const inputs=[];let titleFields;openDialog('Modifica intestazioni',body=>{titleFields=buildMatchInputs(body);fields.forEach((field,i)=>inputs.push(input(body,label(i),field.title)));},()=>{if(!applyMatchInputs(titleFields))return false;fields.forEach((field,i)=>{const next=inputs[i].value.trim()||label(i);if(next!==field.title)field.customTitle=next!==label(i);field.title=next;});save();render();});});
$('reset').addEventListener('click',()=>{let target;openDialog('Reset campo',body=>{body.append(element('p','Svuota nomi dei titolari, sostituti, modulo e posizioni. Il timer rimane invariato. Il quadrante rimane. Per togliere soltanto i nomi usa la R blu nel campo.'));target=select(body,'Quadrante',[['all','Tutti i quadranti'],...fields.map((f,i)=>[String(i),f.title])]);},()=>resetSelectedFields(fields.filter((f,i)=>target.value==='all'||Number(target.value)===i),true));});
const formations={5:['P','DC','CC','AD','AS'],7:['P','TD','DC','TS','CC','SP','PC'],9:['P','TD','DC','TS','MED','MD','MS','SP','PC'],11:['P','TD','DC','DC','TS','MED','CC','TQ','AD','AS','PC']};
// Massimizza la somma dei voti; ogni giocatore viene usato una volta per quadrante.
// Gli slot non coperti restano esplicitamente non assegnati.
function assign(roles,field){const size=1<<roles.length;let dp=Array(size).fill(null);dp[0]={score:0,picks:[]};roster.forEach((p,index)=>{if((!p.surname.trim()&&!p.name.trim())||isUnavailable(field,'id:'+p.id))return;const next=dp.slice();for(let mask=0;mask<size;mask++){if(!dp[mask])continue;roles.forEach((role,r)=>{const vote=p.roles[role];if((mask&(1<<r))||!vote)return;const newMask=mask|(1<<r),score=dp[mask].score+vote;const picks=dp[mask].picks.concat([[r,index]]);if(!next[newMask]||score>next[newMask].score)next[newMask]={score,picks};});}dp=next;});let best=dp[0];for(const candidate of dp){if(candidate&&(candidate.picks.length>best.picks.length||(candidate.picks.length===best.picks.length&&candidate.score>best.score)))best=candidate;}return roles.map((role,r)=>{const pick=best.picks.find(p=>p[0]===r);const p=pick?roster[pick[1]]:null;return {role,name:p?[p.surname,p.name].filter(Boolean).join(' '):'',...(p?{playerId:p.id,surname:p.surname,givenName:p.name}:{})};});}
$('auto').addEventListener('click',()=>{if(fields.some(f=>elapsedTime(f)>0)){message('Auto non modifica formazioni con minuti già registrati. Azzera prima i timer interessati per archiviare i minuti.');return;}let format;openDialog('Compilazione automatica',body=>{body.append(element('p','Giocatori disponibili: '+roster.filter(p=>p.name.trim()||p.surname.trim()).length+'. Auto usa soltanto i ruoli selezionati nella rosa, privilegiando i voti più alti. Le posizioni non coperte restano vuote.'));format=select(body,'Formato e ruoli',[[9,'9 giocatori · P, TD, DC, TS, MED, MD, MS, SP, PC'],[5,'5 giocatori · P, DC, CC, AD, AS'],[7,'7 giocatori · P, TD, DC, TS, CC, SP, PC'],[11,'11 giocatori · P, TD, DC, DC, TS, MED, CC, TQ, AD, AS, PC']]);body.append(element('p','Ogni quadrante con un modulo impostato usa il proprio modulo e numero di giocatori. Il formato scelto qui vale solo per quelli senza modulo. La compilazione sostituisce i nomi di tutti i quadranti, senza rotazioni o bilanciamento dei minuti.'));const importButton=element('button','Importa rosa JSON');importButton.type='button';importButton.addEventListener('click',()=>$('import-roster').click());body.append(importButton);},()=>{if(!roster.some(p=>(p.name.trim()||p.surname.trim())&&Object.keys(p.roles).length)){$('dialog-error').textContent='Nessuna rosa con ruoli disponibile: importa il JSON oppure torna alla rosa e premi Salva e continua con il collegamento aggiornato.';return false;}if(fields.some(f=>f.players.some(p=>p.name))&&!confirm('Sostituire le assegnazioni attuali in tutti i quadranti?'))return false;fields.forEach(f=>{const roles=f.module?rolesForModule(f.module):formations[format.value];f.players=assign(roles,f);f.substitutions=[];f.playerStops={};});save();render();message('Compilazione completata usando i moduli dei singoli quadranti, quando impostati. I posti senza un ruolo compatibile restano non assegnati.');});});
$('import-roster').addEventListener('change',async event=>{const f=event.target.files[0];if(!f)return;try{if(f.size>1000000)throw Error();const next=parseRoster(JSON.parse(await f.text()));if(!next.length)throw Error();roster=next;save();render();$('dialog-body').dispatchEvent(new Event('roster-updated'));$('dialog-error').textContent='Rosa importata: '+roster.length+' giocatori.';}catch(error){$('dialog-error').textContent='File non valido. Scegli il JSON esportato dalla pagina della rosa.';}finally{event.target.value='';}});
$('pdf').addEventListener('click',()=>window.print());
// Vista dall'alto: portiere in alto, lato sinistro a sinistra dello schermo.
function moduleRows(module){
 const standard={
 '3-4-3':[['P'],['TS','DC','TD'],['ES','CC','CC','ED'],['AS','PC','AD']],
 '4-3-3':[['P'],['TS','DC','DC','TD'],['MS','MED','MD'],['AS','PC','AD']],
 '4-4-2':[['P'],['TS','DC','DC','TD'],['ES','CC','CC','ED'],['SP','PC']],
 '4-2-3-1':[['P'],['TS','DC','DC','TD'],['MED','MED'],['AS','TQ','AD'],['PC']],
 '4-3-1-2':[['P'],['TS','DC','DC','TD'],['MS','MED','MD'],['TQ'],['SP','PC']],
 '4-1-2-1-2':[['P'],['TS','DC','DC','TD'],['MED'],['MS','MD'],['TQ'],['SP','PC']],
 '3-5-2':[['P'],['TS','DC','TD'],['ES','MS','MED','MD','ED'],['SP','PC']],
 '3-4-1-2':[['P'],['TS','DC','TD'],['ES','CC','CC','ED'],['TQ'],['SP','PC']],
 '3-3-2':[['P'],['TS','DC','TD'],['MS','CC','MD'],['SP','PC']],
 '3-2-3':[['P'],['TS','DC','TD'],['CC','CC'],['AS','PC','AD']],
 '2-3-3':[['P'],['DC','DC'],['MS','CC','MD'],['AS','PC','AD']],
 '2-3-1':[['P'],['DC','DC'],['MS','CC','MD'],['PC']],
 '3-2-1':[['P'],['TS','DC','TD'],['CC','CC'],['PC']],
 '2-2-2':[['P'],['DC','DC'],['CC','CC'],['SP','PC']],
 '1-2-1':[['P'],['DC'],['ES','ED'],['PC']],
 '2-2':[['P'],['DC','DC'],['SP','PC']]
 };
 if(standard[module])return standard[module].map(row=>row.slice());
 const counts=module.split('-').map(Number);return [['P'],...counts.map((count,index)=>{
 if(index===0)return count===1?['DC']:count===2?['DC','DC']:['TS',...Array(count-2).fill('DC'),'TD'];
 if(index===counts.length-1)return count===1?['PC']:count===2?['SP','PC']:['AS',...Array(count-2).fill('PC'),'AD'];
 if(index===counts.length-2&&counts.length>=4)return count===1?['TQ']:['AS',...Array(Math.max(0,count-2)).fill('TQ'),...(count>=2?['AD']:[])];
 return count===1?['CC']:count===2?['CC','CC']:count===3?['MS','CC','MD']:['ES',...Array(count-2).fill('CC'),'ED'];
 })];
}
function rolesForModule(module){return moduleRows(module).flat();}
function norm(text){return text.trim().normalize('NFC').toLocaleLowerCase('it');}
function shortName(person){
 const surname=person.surname.trim(),name=person.name.trim();
 const siblings=roster.filter(p=>norm(p.surname)===norm(surname));
 if(siblings.length<2)return surname||name;
 let length=1;const letters=Array.from(name);
 while(length<letters.length&&siblings.some(p=>p.id!==person.id&&norm(Array.from(p.name.trim()).slice(0,length).join(''))===norm(letters.slice(0,length).join(''))))length++;
 let result=(surname+' '+letters.slice(0,length).join('')+'.').trim();
 const identical=siblings.filter(p=>norm(p.name)===norm(name));
 if(identical.length>1)result+=' ('+(identical.findIndex(p=>p.id===person.id)+1)+')';
 return result;
}
function rosterPerson(slot){return roster.find(p=>slot.playerId&&p.id===slot.playerId)||roster.find(p=>[p.surname,p.name].filter(Boolean).join(' ')===slot.name);}
function slotLabel(slot){const person=rosterPerson(slot);if(person)return shortName(person);if(slot.surname)return slot.surname;return slot.name;}
function choosePlayer(fieldIndex,slotIndex,role){
 const field=fields[fieldIndex];if(elapsedTime(field)>0&&!(field.repopulate&&!field.players[slotIndex]?.name)){message('Per proteggere i minuti registrati, usa il + per le sostituzioni. Per cambiare la formazione iniziale, azzera prima il timer: i minuti attuali saranno archiviati.');return;}let list,search;
 openDialog('Scegli giocatore · '+role,body=>{
 search=input(body,'Cerca cognome o nome','');search.required=false;search.placeholder='Cerca nella rosa…';
 body.append(element('p','Sono disponibili tutti i giocatori. Il voto mostra la preparazione per '+role+'. Un giocatore può occupare una sola posizione nello stesso quadrante.'));
 list=element('div',undefined,'roster-list');body.append(list);
 const remove=element('button','Svuota questa posizione');remove.type='button';remove.addEventListener('click',()=>{prepareSlots(field);field.players[slotIndex]={role,name:''};if(field.substitutions)field.substitutions[slotIndex]=null;save();render();$('dialog').close();});body.append(remove);
 const importButton=element('button','Importa rosa JSON');importButton.type='button';importButton.addEventListener('click',()=>$('import-roster').click());body.append(importButton);
 function draw(){list.replaceChildren();const filtered=roster.filter(p=>(p.surname.trim()||p.name.trim())&&norm(p.surname+' '+p.name).includes(norm(search.value))).sort((a,b)=>a.surname.localeCompare(b.surname,'it')||a.name.localeCompare(b.name,'it'));
 if(!filtered.length)list.append(element('p',roster.length?'Nessun giocatore trovato.':'Rosa non disponibile: torna alla prima pagina e apri di nuovo i quadranti oppure importa il JSON.'));
 filtered.forEach(p=>{const used=field.players.findIndex((s,j)=>j!==slotIndex&&rosterPerson(s)?.id===p.id);const button=element('button',undefined,'roster-choice');button.type='button';button.disabled=isUnavailable(field,'id:'+p.id);button.append(element('strong',p.surname+' '+p.name),element('span',(button.disabled?'Non disponibile · ':'')+(p.roles[role]?'Voto '+p.roles[role]+'/10':'Ruolo non indicato')+(used>=0?' · già in campo':'')));button.addEventListener('click',()=>{if(used>=0&&elapsedTime(field)>0){message('Giocatore già in campo: non lo sposto durante un tempo avviato.');return;}if(used>=0&&!confirm(shortName(p)+' è già in campo. Spostarlo in questa posizione?'))return;prepareSlots(field);if(field.playerStops)delete field.playerStops['id:'+p.id];field.players.forEach((_,idx)=>setSlotSubstitutes(field,idx,slotSubstitutes(field,idx).filter(s=>rosterPerson(s)?.id!==p.id)));if(used>=0)field.players[used]={role:field.players[used].role,name:''};field.players[slotIndex]={role,name:[p.surname,p.name].filter(Boolean).join(' '),playerId:p.id,surname:p.surname,givenName:p.name,assignedAtMs:field.repopulate?elapsedTime(field):0};save();render();$('dialog').close();});list.append(button);});}
 search.addEventListener('input',draw);body.addEventListener('roster-updated',draw);draw();
 },()=>true);
}
function removeConfirmedSubstitute(fieldIndex,slotIndex,subIndex){
 const field=fields[fieldIndex],queue=slotSubstitutes(field,slotIndex),selected=queue[subIndex];if(!selected)return;
 openDialog('Elimina sostituzione',body=>{
 body.append(element('p','Eliminare '+slotLabel(selected)+' da questa posizione?'));
 body.append(element('p','Verrà annullato il suo ingresso al '+formatTime(selected.enteredAtMs)+'. I minuti saranno ricalcolati come se questo cambio non fosse avvenuto: il giocatore precedente risulterà in campo fino al cambio successivo, se presente.'));
 body.append(element('p','Gli altri sostituti e i loro minuti di ingresso restano invariati. Il timer non viene modificato.'));
 },()=>{
 const current=slotSubstitutes(field,slotIndex);const position=current.indexOf(selected);if(position<0){$('dialog-error').textContent='La sostituzione è cambiata: chiudi e riapri la casella.';return false;}
 if(!Array.isArray(field.substitutionCorrections))field.substitutionCorrections=[];
 const {following,...removed}=selected;field.substitutionCorrections.push({at:new Date().toISOString(),slot:slotIndex,removed:{...removed}});
 current.splice(position,1);setSlotSubstitutes(field,slotIndex,current);save();render();message('Sostituzione eliminata. Minuti reali, minuti previsti e colori ricalcolati. Timer invariato.');
 });
}
function buildMatchInputs(body){
 return [input(body,type==='tempi'?'Squadra di casa':'Nome torneo',matchDetails.first),input(body,type==='tempi'?'Squadra ospite':'Luogo',matchDetails.second)];
}
function applyMatchInputs(inputs){const first=inputs[0].value.trim(),second=inputs[1].value.trim();if(!first||!second){$('dialog-error').textContent='Compila entrambi i campi per impostare il titolo.';return false;}matchDetails={first,second};return true;}
function updatePageTitle(){
 const title=matchDetails.first&&matchDetails.second?matchDetails.first+(type==='tempi'?' vs ':' a ')+matchDetails.second:(type==='tempi'?'Incontro':'Torneo');
 const heading=document.querySelector('header h1');if(heading){heading.textContent=title;heading.style.overflowWrap='anywhere';}
 document.title=title+' · Formazioni';
 if(heading&&!$('edit-match-title')){const button=element('button','Modifica titolo');button.id='edit-match-title';button.type='button';button.addEventListener('click',editPageTitle);heading.after(button);button.className='edit-match-title minutes-report';}
}
function editPageTitle(){let inputs;openDialog(type==='tempi'?'Squadre dell’incontro':'Torneo e luogo',body=>{inputs=buildMatchInputs(body);},()=>{if(!applyMatchInputs(inputs))return false;save();updatePageTitle();});}
function slotSubstitutes(field,index){const first=field.substitutions?.[index];if(!first||!first.name)return [];return [first,...(Array.isArray(first.following)?first.following.filter(p=>p&&p.name):[])];}
function allSubstitutes(field){return field.players.flatMap((p,index)=>slotSubstitutes(field,index));}
function setSlotSubstitutes(field,index,queue){if(!Array.isArray(field.substitutions))field.substitutions=[];if(!queue.length){field.substitutions[index]=null;return;}const clean=queue.map(p=>{const {following,...rest}=p;return rest;});const first=clean[0];first.following=clean.slice(1);field.substitutions[index]=first;}
function activePlayer(field,index){let player=field.players[index];for(const sub of slotSubstitutes(field,index)){if(!sub.entered)break;player=sub;}return player;}
function chooseSubstitute(fieldIndex,slotIndex,role,afterIndex=-1){
 const field=fields[fieldIndex],starter=field.players[slotIndex];if(!starter||!starter.name)return;
 const insertAt=afterIndex+1;const queue=slotSubstitutes(field,slotIndex);
 if(queue.slice(insertAt).some(p=>p.entered)){message('Non inserisco cambi prima di ingressi già registrati. Usa il + sotto l’ultimo giocatore.');return;}
 openDialog('Sostituzione · '+slotLabel(afterIndex<0?starter:queue[afterIndex]),body=>{
 body.append(element('p','Scegli un nome: verrà aggiunto in attesa sotto questo giocatore. Confermerai l’ingresso cliccando la sua casellina nel campo.'));
 const search=input(body,'Cerca nella rosa','');search.required=false;
 const list=element('div',undefined,'roster-list');body.append(list);if(queue[insertAt]){const remove=element('button','Rimuovi il sostituto successivo');remove.type='button';remove.addEventListener('click',()=>{const next=slotSubstitutes(field,slotIndex);next.splice(insertAt,1);setSlotSubstitutes(field,slotIndex,next);save();render();$('dialog').close();});body.append(remove);}
 function draw(){list.replaceChildren();roster.filter(p=>(p.name.trim()||p.surname.trim())&&norm(p.surname+' '+p.name).includes(norm(search.value))).sort((a,b)=>a.surname.localeCompare(b.surname,'it')||a.name.localeCompare(b.name,'it')).forEach(p=>{
 const used=field.players.some(s=>s.name&&rosterPerson(s)?.id===p.id)||allSubstitutes(field).some(s=>rosterPerson(s)?.id===p.id);
 const button=element('button',undefined,'roster-choice');button.type='button';button.disabled=used||isUnavailable(field,'id:'+p.id);
 button.append(element('strong',p.surname+' '+p.name),element('span',isUnavailable(field,'id:'+p.id)?'Non disponibile':used?'Già presente in questo quadrante':p.roles[role]?'Voto '+p.roles[role]+'/10':'Ruolo non indicato'));
 button.addEventListener('click',()=>{const next=slotSubstitutes(field,slotIndex);next.splice(insertAt,0,{role,name:[p.surname,p.name].filter(Boolean).join(' '),playerId:p.id,surname:p.surname,givenName:p.name,entered:false});setSlotSubstitutes(field,slotIndex,next);save();render();$('dialog').close();message('Sostituto aggiunto. Minuti previsti ripartiti tra tutti i giocatori di questa posizione.');});list.append(button);
 });}
 search.addEventListener('input',draw);draw();
 },()=>false);
}
function prepareSlots(field){const roles=field.module?rolesForModule(field.module):field.players.map(p=>p.role);field.players=roles.map((role,i)=>field.players[i]&&field.players[i].role===role?field.players[i]:{role,name:''});}

function athleteKey(slot){
 const person=rosterPerson(slot);if(person)return 'id:'+person.id;
 return slot.playerId?'id:'+slot.playerId:'legacy:'+norm(slot.name||'');
}
function availabilityLogs(field,key){
 if(!field.availability||typeof field.availability!=='object')field.availability={};
 if(!Object.hasOwn(field.availability,key))field.availability[key]=availabilityStatus[key]?[{status:availabilityStatus[key],from:0,to:null}]:[];
 return field.availability[key];
}
function isUnavailable(field,key){return availabilityLogs(field,key).some(event=>event.to===null);}
function editAvailability(key,name){
 openDialog('Disponibilità · '+name,body=>{
 body.append(element('p','Assente e Infortunato escludono il ragazzo dalle scelte manuali e da Auto nei tempi non conclusi. Se sta giocando, i minuti si fermano al tempo corrente. Rientrato lo rende di nuovo selezionabile, senza registrare automaticamente un ingresso. I tempi già conclusi restano invariati.'));
 [['absent','Assente'],['injured','Infortunato'],['returned','Rientrato']].forEach(([status,text])=>{const button=element('button',text,'availability-option');button.type='button';button.addEventListener('click',()=>{setAvailability(key,status);$('dialog').close();});body.append(button);});
 },()=>true);
 $('dialog-form').querySelector('button[type=submit]').hidden=true;$('cancel').textContent='Chiudi';
}
function setAvailability(key,status){
 const now=Date.now();
 // Materializza lo stato precedente prima di cambiare la disponibilità globale.
 fields.forEach(field=>availabilityLogs(field,key));
 fields.forEach(field=>{
 const at=elapsedTime(field,now);if(at>=field.duration*60000)return;
 const logs=availabilityLogs(field,key);const active=logs.find(event=>event.to===null);
 if(active){active.to=at;}
 if(status!=='returned')logs.push({status,from:at,to:null});
 field.availability[key]=logs.filter(event=>event.to===null||event.to>event.from);
 if(status==='returned'&&at===0&&timerState(field).startedAt===null&&field.playerStops)delete field.playerStops[key];
 if(status!=='returned'){
 if(!field.playerStops)field.playerStops={};
 const playing=field.players.some((_,i)=>{const p=activePlayer(field,i);return p&&p.name&&athleteKey(p)===key;});
 if(playing&&!Number.isFinite(field.playerStops[key]))field.playerStops[key]=at;
 // Mantieni le assegnazioni visibili: non cancellare i nomi già predisposti.

 }
 });
 if(status==='returned')delete availabilityStatus[key];else availabilityStatus[key]=status;
 save();render();message(status==='returned'?'Giocatore di nuovo disponibile. Lo storico delle assenze resta nei tempi interessati; il rientro non è un ingresso automatico in campo.':'Disponibilità aggiornata. Il ragazzo non è selezionabile nei tempi non conclusi.');
}
function participation(field,now=Date.now()){
 const elapsed=elapsedTime(field,now),cap=field.duration*60000,finished=elapsed>=cap;const started=elapsed>0||timerState(field).startedAt!==null;const rows=Array.isArray(field.participationLedger)?field.participationLedger.map(row=>({...row,events:row.events.map(e=>({...e}))})):[];
 function add(slot,start,end,endEvent){if(!slot||!slot.name)return;const key=athleteKey(slot);const stop=field.playerStops?.[key];const stopAt=Number.isFinite(stop)?Math.max(start,stop):Infinity;let to=Math.min(end,stopAt);const unavailable=availabilityLogs(field,key).find(event=>event.from<=start&&(event.to===null||event.to>start));if(unavailable)to=start;
 const out=stopAt<=end||endEvent||unavailable;
 rows.push({slot,key,ms:Math.max(0,to-start),events:[...(started&&!unavailable?[{kind:'in',at:start}]:[]),...(out&&started&&!unavailable?[{kind:'out',at:to}]:[])]});
 }
 field.players.forEach((starter,index)=>{let current=starter;let start=Number.isFinite(starter.assignedAtMs)?Math.min(elapsed,Math.max(0,starter.assignedAtMs)):0;for(const sub of slotSubstitutes(field,index)){if(!sub.entered||!Number.isFinite(sub.enteredAtMs))break;const at=Math.min(elapsed,Math.max(start,sub.enteredAtMs));add(current,start,at,true);current=sub;start=at;}add(current,start,elapsed,finished);});return rows;
}
function buildAthleteTable(){
 let section=$('athlete-summary');if(!section){section=element('section',undefined,'athlete-summary');section.id='athlete-summary';$('quadrants').after(section);}
 section.replaceChildren();section.append(element('h2','Minuti e partecipazione della rosa'));
 const scheduled=fields.reduce((sum,f)=>sum+f.duration,0);
 section.append(element('p','Percentuale = minuti giocati / '+scheduled+' minuti previsti complessivi × 100. I conteggi riguardano le sessioni attuali dei quadranti; quelle archiviate dopo un azzeramento restano nei rispettivi riepiloghi. Le sostituzioni predisposte ma non confermate non contano.','table-explanation'));
 section.append(element('p','Il colore dipende dal totale di ciascun nome: massimo verde, minimo rosso, valori intermedi normali. Se tutti hanno lo stesso totale, restano normali. Portieri, assenti e infortunati sono esclusi.','balance-legend'));const average=element('p',undefined,'balance-average');average.id='balance-average';section.append(average);
 const hint=element('p',undefined,'table-live-info');hint.id='athlete-live-info';hint.setAttribute('aria-live','off');section.append(hint);
 const scroll=element('div',undefined,'athlete-table-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Tabella minuti della rosa, scorribile orizzontalmente');
 const table=element('table',undefined,'athlete-table');table.append(element('caption','Minuti effettivamente conteggiati dai timer e ingressi/uscite per ciascun tempo o partita'));
 const head=element('thead'),first=element('tr'),second=element('tr');
 ['Nome atleta','Minuti giocati (totale)','Percentuale di gioco'].forEach(text=>{const th=element('th',text);th.rowSpan=2;th.scope='col';first.append(th);});
 const group=element('th','Minuto sostituzione / ingresso');group.colSpan=Math.max(1,fields.length);group.scope='colgroup';first.append(group);
 fields.forEach(field=>{const th=element('th',field.title+' · '+field.duration+' min');th.scope='col';second.append(th);});if(!fields.length)second.append(element('th','Nessun quadrante'));const plannedHeader=element('th','Minuti previsti');plannedHeader.rowSpan=2;plannedHeader.scope='col';plannedHeader.title='Durata ripartita in parti uguali tra titolare e tutti i sostituti. Separato dai minuti realmente giocati.';first.append(plannedHeader);head.append(first,second);table.append(head);
 const people=new Map();roster.forEach(person=>{if(person.surname.trim()||person.name.trim())people.set('id:'+person.id,{name:[person.surname,person.name].filter(Boolean).join(' '),inRoster:true});});
 fields.forEach(field=>{[...field.players,...allSubstitutes(field),...(Array.isArray(field.participationLedger)?field.participationLedger.map(row=>row.slot):[])].forEach(slot=>{if(!slot||!slot.name)return;const key=athleteKey(slot);if(!people.has(key))people.set(key,{name:slot.name,inRoster:false});});});
 athleteTableRows=[];const body=element('tbody');
 [...people.entries()].sort((a,b)=>a[1].name.localeCompare(b[1].name,'it',{sensitivity:'base'})).forEach(([key,person])=>{const row=element('tr'),name=element('th');name.scope='row';const nameButton=element('button',person.name,'athlete-name-button');nameButton.type='button';nameButton.addEventListener('click',()=>editAvailability(key,person.name));name.append(nameButton);row.classList.toggle('athlete-absent',availabilityStatus[key]==='absent');row.classList.toggle('athlete-injured',availabilityStatus[key]==='injured');if(availabilityStatus[key])name.append(element('small',availabilityStatus[key]==='injured'?'Infortunato':'Assente','availability-badge'));if(!person.inRoster)name.append(element('small','Non presente nella rosa attuale','athlete-unmatched'));const minutes=element('td','00:00'),percentage=element('td','0,0%');row.append(name,minutes,percentage);const events=fields.map(()=>{const cell=element('td',undefined,'athlete-events');row.append(cell);return cell;});if(!fields.length)row.append(element('td','—'));const planned=element('td','00:00','planned-minutes');planned.title='Totale previsto dalle formazioni impostate';row.append(planned);body.append(row);athleteTableRows.push({key,element:row,nameButton,minutes,percentage,events,planned});});
 if(!people.size){const row=element('tr'),cell=element('td','Rosa non disponibile: apri i quadranti dalla prima pagina oppure importa la rosa tramite Auto.');cell.colSpan=4+Math.max(1,fields.length);row.append(cell);body.append(row);}
 table.append(body);scroll.append(table);section.append(scroll);
}
function updateAthleteTable(){
 if(!$('athlete-summary'))return;
 const scheduled=fields.reduce((sum,f)=>sum+f.duration*60000,0);
 const now=Date.now();const totals=new Map();const eventMaps=fields.map(()=>new Map());
 function add(slot,ms,fieldIndex,kind,at){if(!slot||!slot.name)return;const key=athleteKey(slot);totals.set(key,(totals.get(key)||0)+Math.max(0,ms));if(kind){const map=eventMaps[fieldIndex];if(!map.has(key))map.set(key,[]);map.get(key).push({kind,at});}}
 fields.forEach((field,index)=>{participation(field,now).forEach(row=>{add(row.slot,row.ms,index,null,0);row.events.forEach(event=>add(row.slot,0,index,event.kind,event.at));});});
 const planning=fields.length>0&&fields.every(field=>timerState(field).startedAt===null&&elapsedTime(field,now)===0);
 const projected=new Map();
 { // Calcola sempre la previsione, anche mentre i timer sono avviati.
 const credit=(slot,ms,field)=>{if(!slot||!slot.name||isUnavailable(field,athleteKey(slot)))return;const key=athleteKey(slot);projected.set(key,(projected.get(key)||0)+ms);};
 fields.forEach(field=>{field.players.forEach((starter,index)=>{if(!starter.name||isUnavailable(field,athleteKey(starter)))return;const participants=[starter,...slotSubstitutes(field,index)].filter(p=>p.name&&!isUnavailable(field,athleteKey(p)));const share=participants.length?field.duration*60000/participants.length:0;participants.forEach(p=>credit(p,share,field));});});
 }
 const colorTotals=planning?projected:totals;
 const goalkeepers=new Set(),currentRoles=new Map();
 function noteRole(slot,priority){if(!slot||!slot.name)return;const key=athleteKey(slot),old=currentRoles.get(key);if(!old||priority>old.priority)currentRoles.set(key,{priority,roles:new Set([slot.role])});else if(priority===old.priority)old.roles.add(slot.role);}
 fields.forEach(field=>{const elapsed=elapsedTime(field,now);const priority=elapsed>=field.duration*60000?0:timerState(field).startedAt!==null?3:elapsed>0?2:1;field.players.forEach((starter,index)=>{noteRole(activePlayer(field,index),priority);if(planning)slotSubstitutes(field,index).forEach(sub=>noteRole(sub,priority));});});
 currentRoles.forEach((entry,key)=>{if(entry.roles.has('P')&&![...entry.roles].some(role=>role!=='P'))goalkeepers.add(key);});
 // Il ruolo dichiarato nella rosa è solo un fallback, mai prevalente sul campo.
 roster.forEach(p=>{const key='id:'+p.id;const roles=Object.keys(p.roles);if(!currentRoles.has(key)&&roles.length===1&&roles[0]==='P')goalkeepers.add(key);});
 const eligible=athleteTableRows.filter(row=>!goalkeepers.has(row.key)&&!availabilityStatus[row.key]&&roster.some(p=>'id:'+p.id===row.key)&&(!planning||(projected.get(row.key)||0)>0));
 // In progettazione confronta soltanto gli atleti effettivamente inseriti, mai i posti vuoti.
 const values=eligible.map(row=>Math.floor((colorTotals.get(row.key)||0)/1000));
 const minimum=values.length?Math.min(...values):0,maximum=values.length?Math.max(...values):0;
 function compareTotal(ms){const seconds=Math.floor(ms/1000);if(maximum===minimum)return 0;if(seconds===maximum)return 1;if(seconds===minimum)return -1;return 0;}
 const eligibleKeys=new Set(eligible.map(row=>row.key));
 athleteTableRows.forEach(row=>{const ms=totals.get(row.key)||0;
 const difference=compareTotal(colorTotals.get(row.key)||0);const compare=eligibleKeys.has(row.key)&&eligible.length>1;
 row.element.classList.toggle('balance-more',compare&&difference>0);
 row.element.classList.toggle('balance-less',compare&&difference<0);
 row.minutes.title=goalkeepers.has(row.key)?'Portiere: escluso dal confronto':!compare?'Non confrontato':difference>0?'Totale più alto':difference<0?'Totale più basso':'Stesso totale degli altri o valore intermedio';
 row.nameButton.title=row.minutes.title+' · Clicca per gestire la disponibilità';row.minutes.textContent=formatTime(ms);row.planned.textContent=formatTime(projected.get(row.key)||0);row.percentage.textContent=(scheduled?ms/scheduled*100:0).toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';row.events.forEach((cell,index)=>{const events=eventMaps[index].get(row.key)||[];const logs=availabilityLogs(fields[index],row.key);const notes=logs.map(log=>(log.status==='injured'?'Infortunato':'Assente')+' '+formatTime(log.from)+(log.to===null?' → …':' → '+formatTime(log.to)));cell.classList.toggle('absence-history',logs.some(log=>log.from===0&&(log.to===null||log.to>=fields[index].duration*60000)));const signature=events.map(event=>event.kind+':'+formatTime(event.at)).join('|')+notes.join('|');if(cell.dataset.events===signature)return;cell.dataset.events=signature;cell.replaceChildren();if(!events.length&&!notes.length)cell.textContent='—';events.forEach(event=>cell.append(element('span',(event.kind==='in'?'Ingresso ':'Uscita ')+formatTime(event.at),'athlete-event '+event.kind)));notes.forEach(note=>cell.append(element('span',note,'absence-note')));});});
 document.querySelectorAll('[data-balance-athlete]').forEach(box=>{const key=box.dataset.balanceAthlete;const compare=box.dataset.balanceRole!=='P'&&eligibleKeys.has(key)&&eligible.length>1;const difference=compareTotal(colorTotals.get(key)||0);box.classList.toggle('balance-more',compare&&difference>0);box.classList.toggle('balance-less',compare&&difference<0);});
 const averageLabel=$('balance-average');if(averageLabel)averageLabel.textContent=planning?'Colori sul totale ipotetico di ogni atleta inserito: più alto verde, più basso rosso, totali uguali o intermedi normali. I numeri della tabella restano reali.':'Colori sul totale realmente giocato di ogni atleta: più alto verde, più basso rosso, totali uguali o intermedi normali.';
 const live=$('athlete-live-info');if(live)live.textContent='Tempo trascorso complessivo nei quadranti: '+formatTime(fields.reduce((sum,f)=>sum+elapsedTime(f),0))+'. Valori in minuti:secondi. Verde = ingresso; rosso = uscita. Un timer in pausa non è un’uscita dal campo.';
}
function timerState(field){
 const cap=field.duration*60000;
 if(!field.timer||typeof field.timer!=='object')field.timer={elapsedMs:0,startedAt:null};
 if(!Number.isFinite(field.timer.elapsedMs))field.timer.elapsedMs=0;
 field.timer.elapsedMs=Math.min(cap,Math.max(0,field.timer.elapsedMs));
 if(!Number.isFinite(field.timer.startedAt))field.timer.startedAt=null;
 return field.timer;
}
function elapsedTime(field,now=Date.now()){const timer=timerState(field);return Math.min(field.duration*60000,timer.elapsedMs+(timer.startedAt===null?0:Math.max(0,now-timer.startedAt)));}
function formatTime(ms){const seconds=Math.floor(Math.max(0,ms)/1000);return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
function clockText(field){const running=timerState(field).startedAt!==null;return (running?'Ⅱ ':'▶ ')+formatTime(elapsedTime(field))+' / '+formatTime(field.duration*60000);}
function updateClocks(){let finished=false;fields.forEach((field,i)=>{const timer=timerState(field),elapsed=elapsedTime(field);if(timer.startedAt!==null&&elapsed>=field.duration*60000){timer.elapsedMs=field.duration*60000;timer.startedAt=null;finished=true;}const button=document.querySelector('[data-clock="'+i+'"]');if(button){button.textContent=clockText(field);button.classList.toggle('running',timer.startedAt!==null);}});if(finished)save();if(typeof lastTableTick!=='undefined'&&Date.now()-lastTableTick>=500){lastTableTick=Date.now();updateAthleteTable();}}
function toggleClock(index){const field=fields[index],timer=timerState(field);if(timer.startedAt!==null){timer.elapsedMs=elapsedTime(field);timer.startedAt=null;}else if(timer.elapsedMs<field.duration*60000){timer.startedAt=Date.now();}else{message('Tempo terminato. Doppio clic sul timer per azzerare.');return;}save();updateClocks();}
function currentMinutes(field){return participation(field).map(row=>({name:slotLabel(row.slot),fullName:row.slot.name,ms:row.ms}));}

function resetClock(index){const field=fields[index],elapsed=elapsedTime(field);if(elapsed>0){if(!confirm('Azzerare il timer? I minuti attuali saranno conservati nel riepilogo come sessione precedente. Gli ingressi dei sostituti torneranno in attesa.'))return;if(!Array.isArray(field.minuteHistory))field.minuteHistory=[];field.minuteHistory.push({at:new Date().toISOString(),durationMs:elapsed,rows:currentMinutes(field)});}
 field.timer={elapsedMs:0,startedAt:null};field.participationLedger=[];field.repopulate=false;field.playerStops={};field.availability={};allSubstitutes(field).forEach(sub=>{sub.entered=false;delete sub.enteredAtMs;});save();render();message('Timer azzerato. I sostituti predisposti sono in attesa di conferma.');}
function showMinutes(index){const field=fields[index];openDialog('Minuti giocati · '+field.title,body=>{body.append(element('p','Situazione al '+formatTime(elapsedTime(field))+'. I titolari partono da 00:00; il loro tempo si ferma al momento dell’ingresso del sostituto. Riapri il riepilogo per aggiornarlo.'));
 const list=element('div',undefined,'minutes-list');const rows=currentMinutes(field);if(!rows.length)list.append(element('p','Nessun giocatore assegnato.'));rows.forEach(row=>{const line=element('p',undefined,'minute-line');line.append(element('strong',row.name),element('span',formatTime(row.ms)));list.append(line);});body.append(list);
 if(Array.isArray(field.minuteHistory)&&field.minuteHistory.length){body.append(element('h3','Sessioni precedenti, conservate dopo gli azzeramenti'));field.minuteHistory.forEach((session,i)=>{const details=element('details');details.append(element('summary','Sessione '+(i+1)+' · '+formatTime(session.durationMs)));if(Array.isArray(session.rows))session.rows.forEach(row=>{const line=element('p',undefined,'minute-line');line.append(element('strong',row.name),element('span',formatTime(row.ms)));details.append(line);});body.append(details);});}
 },()=>true);}
setInterval(updateClocks,250);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClocks();});
function freezeSlots(field,indices){
 const at=elapsedTime(field);const oldCount=Array.isArray(field.participationLedger)?field.participationLedger.length:0;
 const slots=new Set();indices.forEach(i=>{if(field.players[i])slots.add(field.players[i]);slotSubstitutes(field,i).forEach(sub=>slots.add(sub));});
 const snapshots=participation(field).slice(oldCount).filter(row=>slots.has(row.slot)).map(row=>({slot:{...row.slot},key:row.key,ms:row.ms,events:row.events.map(event=>({...event}))}));
 snapshots.forEach(row=>{if(row.events.length&&row.events[row.events.length-1].kind==='in')row.events.push({kind:'out',at});});
 if(!Array.isArray(field.participationLedger))field.participationLedger=[];field.participationLedger.push(...snapshots);
 indices.forEach(i=>{if(field.players[i])field.players[i].assignedAtMs=at;slotSubstitutes(field,i).forEach(sub=>{if(sub.entered)sub.enteredAtMs=at;});});
}
function resetSelectedFields(targets,removeModule){
 if(!targets.length){message('Nessun quadrante da resettare.');return false;}
 if(!confirm(removeModule?'Svuotare nomi, sostituti, modulo e posizioni? Il timer resta invariato.':'Togliere solo nomi dei titolari e caselle dei sostituti? Modulo, posizioni e timer restano invariati.'))return false;
 targets.forEach(field=>{freezeSlots(field,field.players.map((_,i)=>i));field.players=[];field.substitutions=[];field.repopulate=true;if(removeModule){delete field.module;delete field.playerCount;}});
 save();render();message(removeModule?'Campo e modulo svuotati. Timer invariato e minuti precedenti conservati.':'Nomi e sostituti rimossi. Modulo, posizioni e timer invariati; minuti precedenti conservati.');return true;
}
function deleteQuadrant(index){
 const field=fields[index];if(!field)return;
 if(!confirm('Eliminare definitivamente il quadrante “'+field.title+'”? Saranno rimossi anche il suo timer, le assegnazioni, gli ingressi e i suoi minuti dai totali. La rosa non viene cancellata.'))return;
 // Riconosci i vecchi titoli automatici prima che cambino gli indici.
 fields.forEach((item,i)=>{if(typeof item.customTitle!=='boolean')item.customTitle=item.title!==label(i);});
 fields.splice(index,1);
 fields.forEach((item,i)=>{if(!item.customTitle)item.title=label(i);});
 save();render();message('Quadrante eliminato. Tempi rinumerati e tabella aggiornata; intestazioni personalizzate conservate.');
}
function editModule(index){
 const field=fields[index];if(elapsedTime(field)>0){message('Prima di cambiare modulo, azzera il timer per archiviare i minuti della sessione attuale.');return;}let size,formation,hint;
 openDialog('Modulo · '+field.title,body=>{
 size=select(body,'Giocatori in campo, portiere compreso',[[5,'5 giocatori'],[7,'7 giocatori'],[9,'9 giocatori'],[11,'11 giocatori']]);size.value=String(field.playerCount||9);
 formation=input(body,'Modulo (portiere escluso)',field.module||'');formation.required=false;formation.inputMode='numeric';formation.autocomplete='off';formation.placeholder='Es. 332 → 3-3-2';formation.maxLength=19;
 body.append(element('p','Scrivi soltanto le cifre: ogni cifra rappresenta una linea. I trattini vengono aggiunti automaticamente. Il portiere è già incluso nel numero dei giocatori, non nel modulo.'));
 hint=element('p');hint.setAttribute('aria-live','polite');body.append(hint);
 function digits(){return formation.value.replace(/[^0-9]/g,'');}
 function check(){const raw=digits();const target=Number(size.value)-1;const sum=[...raw].reduce((n,x)=>n+Number(x),0);const correct=raw.length>=2&&!raw.includes('0')&&sum===target;hint.textContent='Somma delle linee: '+sum+' + 1 portiere = '+(sum+1)+' / '+size.value+' giocatori.';formation.setAttribute('aria-invalid',raw&&!correct?'true':'false');return {correct,sum,target,raw};}
 formation.addEventListener('input',()=>{const cursor=formation.selectionStart??formation.value.length;const before=formation.value.slice(0,cursor).replace(/[^0-9]/g,'').length;const raw=digits().slice(0,10);formation.value=[...raw].join('-');const pos=Math.max(0,Math.min(formation.value.length,before*2-1));formation.setSelectionRange(pos,pos);check();$('dialog-error').textContent='';});
 size.addEventListener('change',()=>{check();$('dialog-error').textContent='';});check();
 },()=>{
 const raw=formation.value.replace(/[^0-9]/g,'');const count=Number(size.value);const sum=[...raw].reduce((n,x)=>n+Number(x),0);
 if(raw.length<2||raw.includes('0')||sum!==count-1){$('dialog-error').textContent='Modulo non valido: inserisci almeno due linee con cifre da 1 a 9. La somma deve essere '+(count-1)+' + 1 portiere = '+count+'. Aggiorna il modulo per continuare.';formation.focus();return false;}
 const next=[...raw].join('-');const different=field.module!==next||field.playerCount!==count;
 if(different&&field.players.some(p=>p.name)&&!confirm('Il nuovo modulo svuoterà i nomi di questo quadrante. La rosa rimane invariata. Continuare?'))return false;
 field.module=next;field.playerCount=count;if(different){field.players=[];field.substitutions=[];}save();render();message('Modulo '+next+' salvato per '+field.title+': '+count+' giocatori, portiere compreso.');
 });
}
if(valid){fields=Array.from({length:initialCount},(_,i)=>({title:label(i),duration,players:[]}));try{const saved=JSON.parse(localStorage.getItem(STATE_KEY)||'null');if(saved&&saved.matchDetails&&typeof saved.matchDetails.first==='string'&&typeof saved.matchDetails.second==='string')matchDetails={first:saved.matchDetails.first.slice(0,100),second:saved.matchDetails.second.slice(0,100)};if(saved&&saved.availabilityStatus&&typeof saved.availabilityStatus==='object')availabilityStatus=saved.availabilityStatus;if(saved&&Array.isArray(saved.fields)&&saved.fields.length>=0&&saved.fields.length<=100&&saved.fields.every(f=>typeof f.title==='string'&&(!f.module||(typeof f.module==='string'&&/^[1-9](?:-[1-9])+$/.test(f.module)&&[5,7,9,11].includes(f.playerCount)&&f.module.split('-').reduce((sum,n)=>sum+Number(n),0)===f.playerCount-1))&&Number.isInteger(f.duration)&&f.duration>0&&f.duration<=999&&Array.isArray(f.players)&&f.players.length<=11&&f.players.every(p=>typeof p.name==='string'&&typeof p.role==='string')))fields=saved.fields;}catch(error){message('Non è stato possibile caricare i quadranti salvati.');}}else{message('Parametri mancanti o non validi. Usa Aggiungi tempo/partita oppure torna alla rosa.');}if(incomingMatchDetails){matchDetails=incomingMatchDetails;save();}render();
if(!matchDetails.first||!matchDetails.second)setTimeout(editPageTitle,0);
