import './style.css';
import './analysis.css';
import './theme.css';
import './improvements.css';
import { ZONES, createSimulator, simulateTick, aggregate, getPareto, getTrend, getForecast, getPriorities, formatNumber, formatPercent } from './data.js';
import { createPlant } from './scene.js';
import { renderAnalysis, renderActionQueue } from './analysis.js';

const $=selector=>document.querySelector(selector);
const state=createSimulator();
let selected=null,selectedStation=null,windowHours=24,paused=false,view='mapa',showAllActions=false;
const actionStatuses={};
const plant=createPlant($('#scene'),{onSelect:selectZone});
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const hourTime=(t)=>new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(t);
const dateTime=(t)=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(t);

function selectZone(id) {
  setZone(id===selected?null:id);
}

function setZone(id) {
  if(id!==selected)selectedStation=null;
  selected=id||null;
  plant.setSelection(selected);
  plant.setStation(selectedStation);
  render();
}

function selectStation(zoneId,stationId) {
  selected=zoneId;selectedStation=stationId;
  plant.setSelection(zoneId);
  plant.setStation(stationId);
  render();
}

function renderMarkers(summary,priorities) {
  const holder=$('#zone-markers');
  holder.innerHTML=ZONES.map(zone=>{
    const item=priorities.find(row=>row.id===zone.id);
    const status=item.level==='critical'?'danger':item.level==='attention'?'warn':'normal';
    const label=item.level==='critical'?'prioritária':item.level==='attention'?'atenção':'no padrão';
    const code={receiving:'REC',conveyor:'EST',backlog:'BCK',dispatch:'EXP',destination:'DST'}[zone.id];
    return `<button class="zone-marker ${status} ${zone.id===selected?'selected':''}" data-zone="${zone.id}" aria-label="Selecionar ${escapeHTML(zone.name)}: ${formatNumber(item.confirmed)} perdas, prioridade ${label}" title="${escapeHTML(zone.name)} · ${formatNumber(item.confirmed)} perdas · ${item.rate.toFixed(1).replace('.',',')} por 10 mil leituras"><span class="marker-beacon"></span><span class="marker-label"><span class="marker-name">${escapeHTML(zone.name.toUpperCase())}</span><span class="marker-code">${code}</span><b>${formatNumber(item.confirmed)}</b></span></button>`;
  }).join('');
  holder.querySelectorAll('[data-zone]').forEach(el=>el.addEventListener('click',()=>selectZone(el.dataset.zone)));
  positionMarkers();
}

function renderStationMarkers(summary) {
  const holder=$('#station-markers');
  if(!selected){holder.replaceChildren();return;}
  const zone=ZONES.find(row=>row.id===selected);
  holder.innerHTML=zone.stations.map(point=>{
    const data=summary.byZone[selected].stations[point.id];
    return `<button class="station-marker ${point.id===selectedStation?'active':''}" data-station="${point.id}" aria-label="${escapeHTML(point.name)}: ${formatNumber(data.confirmed)} perdas confirmadas" title="${escapeHTML(point.name)} · ${formatNumber(data.confirmed)} confirmações"><span>${escapeHTML(point.id.toUpperCase())}</span><b>${formatNumber(data.confirmed)}</b></button>`;
  }).join('');
  holder.querySelectorAll('[data-station]').forEach(el=>el.addEventListener('click',()=>selectStation(selected,el.dataset.station)));
  positionMarkers();
}

function positionMarkers() {
  const canvas=$('#scene'),width=canvas.clientWidth,height=canvas.clientHeight;
  ZONES.forEach(zone=>{
    const marker=$(`#zone-markers [data-zone="${zone.id}"]`);
    if(!marker)return;
    const point=plant.project(zone.position);
    if(!point){marker.style.display='none';return;}
    marker.style.display=point.visible?'':'none';
    marker.style.left=`${Math.min(width-48,Math.max(46,point.x))}px`;
    marker.style.top=`${Math.min(height-102,Math.max(104,point.y))}px`;
  });
  if(selected){
    const zone=ZONES.find(row=>row.id===selected);
    for(const station of zone.stations){
      const marker=$(`#station-markers [data-station="${station.id}"]`),point=plant.project(station.position,station.anchor);
      if(!marker||!point)continue;
      marker.style.display=point.visible?'':'none';
      marker.style.left=`${Math.min(width-36,Math.max(32,point.x))}px`;
      marker.style.top=`${Math.min(height-60,Math.max(148,point.y))}px`;
    }
  }
}

function renderInspector(summary) {
  const el=$('#zone-inspector');
  if(!selected){el.classList.add('hidden');$('#scene-title').textContent='Fluxo da operação';return;}
  const zone=ZONES.find(item=>item.id===selected),data=summary.byZone[selected];
  const point=selectedStation?data.stations[selectedStation]:null;
  $('#scene-title').textContent=point?`${zone.name} / ${point.name}`:`Área selecionada: ${zone.name}`;
  el.classList.remove('hidden');
  const viewData=point||data;
  const top=Object.entries(viewData.causes).sort((a,b)=>b[1]-a[1])[0];
  el.innerHTML=`<div class="inspector-top"><b style="color:${zone.color}">${escapeHTML(point?point.name.toUpperCase():zone.name.toUpperCase())}</b><button id="inspector-close" aria-label="Fechar detalhe">✕</button></div><div class="inspector-stats"><div class="inspector-stat"><span>Confirmadas</span><strong>${formatNumber(viewData.confirmed)}</strong></div><div class="inspector-stat"><span>Alertas</span><strong>${formatNumber(viewData.alerts)}</strong></div><div class="inspector-stat"><span>Acurácia</span><strong>${formatPercent(viewData.processed?viewData.matched/viewData.processed:1)}</strong></div></div><p class="inspector-detail">${formatNumber(viewData.processed)} leituras esperadas${point?` · causa principal: ${escapeHTML(top[0])} (${formatNumber(top[1])})`:'. Selecione um ponto na planta para localizar as ocorrências.'}</p>`;
  $('#inspector-close').onclick=()=>{if(selectedStation){selectedStation=null;plant.setStation(null);render();}else selectZone(selected);};
}

function renderStationBoard(summary) {
  const rows=ZONES.flatMap(zone=>zone.stations.map(point=>({zone,point,data:summary.byZone[zone.id].stations[point.id]})));
  const visible=(selected?rows.filter(row=>row.zone.id===selected):rows.sort((a,b)=>b.data.confirmed-a.data.confirmed||b.data.alerts-a.data.alerts).slice(0,3));
  $('#station-board-title').textContent=selected?`Pontos de ${ZONES.find(zone=>zone.id===selected).name}`:'Pontos com maior concentração';
  $('#station-board-note').textContent=selected?'Os três pontos conciliam com as perdas da área.':'Os pontos mostram onde começar a investigação neste recorte.';
  $('#station-board-list').innerHTML=visible.map(({zone,point,data},i)=>{
    const rate=data.processed?data.confirmed/data.processed*10_000:0;
    const share=summary.byZone[zone.id].confirmed?data.confirmed/summary.byZone[zone.id].confirmed:0;
    return `<button class="station-card ${point.id===selectedStation?'active':''}" data-board-zone="${zone.id}" data-board-station="${point.id}"><span class="station-top"><b>${String(i+1).padStart(2,'0')} / ${escapeHTML(zone.name)}</b><i>VER NO MAPA ↗</i></span><strong>${escapeHTML(point.name)}</strong><span class="station-figures"><span><b>${formatNumber(data.confirmed)}</b> perdas</span><span><b>${formatNumber(data.alerts)}</b> alertas</span><span><b>${rate.toFixed(1).replace('.',',')}</b> /10 mil</span></span><span class="station-share"><span style="width:${Math.round(share*100)}%"></span></span><small>${Math.round(share*100)}% das confirmações da área</small></button>`;
  }).join('');
  $('#station-board-list').querySelectorAll('[data-board-station]').forEach(el=>el.addEventListener('click',()=>selectStation(el.dataset.boardZone,el.dataset.boardStation)));
}

function renderFocus(priorities){
  const top=priorities[0];
  $('#focus-strip').dataset.level=top.level;
  $('#focus-level').textContent=top.level==='critical'?'PRIORITÁRIA':top.level==='attention'?'ATENÇÃO':'MONITORAMENTO';
  $('#focus-heading').textContent=`${top.name} · ${top.hotspotName}`;
  $('#focus-detail').textContent=`${formatNumber(top.confirmed)} confirmações na área, ${formatNumber(top.hotspot.confirmed)} neste ponto · causa na área: ${top.cause} · ${top.rate.toFixed(1).replace('.',',')} / 10 mil leituras`;
  $('#focus-cta').dataset.zone=top.id;
  $('#focus-cta').dataset.station=top.stationId;
}

function renderPareto(summary) {
  const pareto=getPareto(summary,selected);
  $('#pareto-title').textContent=selected?'PARETO DE CAUSAS':'PARETO DE PERDAS';
  $('#pareto-back').hidden=!selected;
  $('#pareto-note').textContent=selected?'Participação por causa nas perdas confirmadas da área.':'Participação por área nas perdas confirmadas.';
  $('#pareto-chart').innerHTML=pareto.map(item=>`<button class="pareto-row" ${item.id?`data-pareto-zone="${item.id}"`:''} title="${escapeHTML(item.name)}: ${formatNumber(item.count)} perdas confirmadas"><span class="pareto-name">${escapeHTML(item.name)}</span><span class="pareto-track"><span class="pareto-fill" style="display:block;width:${Math.max(item.count?3:0,item.share*100)}%"></span></span><span class="pareto-share">${Math.round(item.share*100)}%</span></button>`).join('');
  $('#pareto-chart').querySelectorAll('[data-pareto-zone]').forEach(el=>el.addEventListener('click',()=>selectZone(el.dataset.paretoZone)));
}

function renderTree(summary) {
  const total=summary.confirmed;
  const entries=getPareto(summary,selected).slice(0,5);
  $('#loss-tree').innerHTML=`<div class="tree-root"><span>PERDAS</span><strong>${formatNumber(total)}</strong></div><div class="tree-branches">${entries.map(item=>`<button class="tree-branch" ${item.id?`data-tree-zone="${item.id}"`:''} title="${escapeHTML(item.name)}"><small>${escapeHTML(item.name)}</small><b>${formatNumber(item.count)}</b></button>`).join('')}</div>`;
  $('#loss-tree').querySelectorAll('[data-tree-zone]').forEach(el=>el.addEventListener('click',()=>selectZone(el.dataset.treeZone)));
}

function renderTrend(summary) {
  const buckets=getTrend(state.records,windowHours,selected),max=Math.max(1,...buckets.map(b=>b.count));
  const n=buckets.length,top=13,bottom=105,w=940;
  const points=buckets.map((item,i)=>({x:28+(i/(n-1||1))*(w-55),y:bottom-item.count/max*(bottom-top),item}));
  const path=points.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area=path+` L${points[points.length-1].x.toFixed(1)},${bottom} L${points[0].x.toFixed(1)},${bottom} Z`;
  const label=windowHours===24?'ÚLTIMAS 24 H':windowHours===168?'ÚLTIMOS 7 DIAS':'ÚLTIMOS 30 DIAS';
  $('#trend-title').textContent=`PERDAS · ${label}`;
  $('#window-pill').textContent=windowHours===24?'24 H':windowHours===168?'7 DIAS':'30 DIAS';
  $('#trend-chart').innerHTML=`<svg viewBox="0 0 940 135" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f17856" stop-opacity=".48"/><stop offset="100%" stop-color="#f17856" stop-opacity=".02"/></linearGradient></defs>${[0,.5,1].map(f=>`<line x1="28" x2="910" y1="${top+(bottom-top)*f}" y2="${top+(bottom-top)*f}" stroke="var(--chart-grid)" stroke-width="1"/>`).join('')}<path d="${area}" fill="url(#trend-fill)"/><path d="${path}" fill="none" stroke="#f07551" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${points.at(-1).x}" cy="${points.at(-1).y}" r="4.2" fill="#f58a5a" stroke="#fff" stroke-width="1.3"/><text x="3" y="19" fill="var(--chart-label)" font-size="11">${max}</text><text x="14" y="108" fill="var(--chart-label)" font-size="11">0</text>${points.filter((_,i)=>i%Math.max(1,Math.ceil(n/6))===0).map(p=>`<text x="${p.x}" y="129" text-anchor="middle" fill="var(--chart-label)" font-size="10">${windowHours===24?new Date(p.item.time).getHours()+'h':new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit'}).format(p.item.time)}</text>`).join('')}</svg>`;
  $('#trend-chart').setAttribute('aria-label',`Tendência de ${formatNumber(summary.confirmed)} perdas confirmadas em ${label.toLowerCase()}`);
}

function renderActivity(){
  $('#activity-list').innerHTML=state.activity.map(event=>`<div class="activity-item ${event.type}"><i class="activity-dot"></i><span>${escapeHTML(event.message)}</span><time>${hourTime(event.time)}</time></div>`).join('');
}

function render() {
  const summary=aggregate(state.records,windowHours,selected);
  const all=selected?aggregate(state.records,windowHours):summary;
  const priorities=getPriorities(all);
  const forecast=getForecast(state.records,selected);
  $('#kpi-alerts').textContent=formatNumber(summary.alerts);
  $('#kpi-losses').textContent=formatNumber(summary.confirmed);
  $('#kpi-accuracy').textContent=formatPercent(summary.accuracy);
  $('#kpi-forecast').textContent=formatNumber(forecast.projected);
  $('#kpi-forecast-sub').textContent=`faixa ${formatNumber(forecast.low)}–${formatNumber(forecast.high)} · simulação`;
  $('#volume-label').textContent=selected?'Leituras da área':'Volume recebido';
  $('#volume-value').textContent=formatNumber(selected?summary.byZone[selected].processed:summary.received);
  $('#volume-unit').textContent=selected?'leituras esperadas':'remessas simuladas';
  $('#trend-loss-total').textContent=formatNumber(summary.confirmed);
  $('#scene-updated').textContent=`Atualizado ${hourTime(state.updatedAt)}`;
  $('#updated-footer').textContent=dateTime(state.updatedAt);
  renderMarkers(all,priorities);renderStationMarkers(all);renderInspector(summary);renderFocus(priorities);renderStationBoard(all);renderPareto(summary);renderTree(summary);renderTrend(summary);renderActivity();
  const diagnostics=renderAnalysis(state.records,windowHours,selected,setZone);
  renderActionQueue(all,actionStatuses,(id,station)=>{selectStation(id,station);setView('mapa');},(key,next,count)=>{actionStatuses[key]={status:next,count};render();},showAllActions,()=>{showAllActions=!showAllActions;render();});
  const base=selected?summary.byZone[selected].processed:summary.received;
  const unit=selected?'leituras':'recebidos';
  const rate=value=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(base?value/base*10_000:0);
  const accuracyDelta=Math.round(diagnostics.accuracyDeltaPP*100)/100;
  $('#kpi-alerts-sub').textContent=`${rate(summary.alerts)} por 10 mil ${unit}`;
  $('#kpi-losses-sub').textContent=`${rate(summary.confirmed)} por 10 mil ${unit}`;
  $('#kpi-accuracy-sub').textContent=`${accuracyDelta>0?'+':''}${accuracyDelta.toFixed(2).replace('.',',')} p.p. vs janela anterior`;
  plant.update(all);
}

$('#period-select').addEventListener('change',event=>{windowHours=Number(event.target.value);render();});
$('#analysis-zone').addEventListener('change',event=>setZone(event.target.value));
$('#focus-cta').addEventListener('click',event=>selectStation(event.currentTarget.dataset.zone,event.currentTarget.dataset.station));
$('#project-explore').addEventListener('click',()=>setView('mapa'));
$('#pareto-back').addEventListener('click',()=>{selected=null;plant.reset();render();});
$('#reset-camera').addEventListener('click',()=>{selected=null;plant.reset();render();});
$('#pause-button').addEventListener('click',()=>{
  paused=!paused;$('#pause-button').textContent=paused?'▶':'Ⅱ';
  $('#pause-button').setAttribute('aria-label',paused?'Continuar simulação':'Pausar simulação');
  $('#live-label').textContent=paused?'SIMULAÇÃO PAUSADA':'SIMULANDO AGORA';
  $('.live-dot').style.background=paused?'#e4a74d':'#37dcc6';
});
const modal=$('#concept-modal');
const openConcept=()=>{modal.classList.remove('hidden');$('#close-modal').focus();};
const closeConcept=()=>modal.classList.add('hidden');
$('#concept-button').addEventListener('click',openConcept);
$('#concept-rail').addEventListener('click',openConcept);
$('#close-modal').addEventListener('click',closeConcept);
modal.addEventListener('click',e=>{if(e.target===modal)closeConcept();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeConcept();});
function setView(next) {
  view=next;
  $('#map-view').classList.toggle('hidden',next!=='mapa');
  $('#analysis-view').classList.toggle('hidden',next==='mapa'||next==='projeto');
  $('#project-view').classList.toggle('hidden',next!=='projeto');
  document.querySelectorAll('.rail-button[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===next));
  if(next==='mapa')requestAnimationFrame(positionMarkers);
  const target=next==='forecast'?'#analysis-forecast':next==='analise'?'#analysis-view':next==='projeto'?'#project-view':'#scene';
  requestAnimationFrame(()=>$(target).scrollIntoView({behavior:'smooth',block:next==='forecast'?'center':'start'}));
}
document.querySelectorAll('.rail-button[data-view]').forEach(btn=>btn.addEventListener('click',()=>setView(btn.dataset.view)));
function setTheme(theme) {
  document.documentElement.dataset.theme=theme;
  $('#theme-icon').textContent=theme==='light'?'☾':'☀';
  $('#theme-label').textContent=theme==='light'?'Modo escuro':'Modo claro';
  $('#theme-toggle').setAttribute('aria-label',`Ativar modo ${theme==='light'?'escuro':'claro'}`);
  $('meta[name="theme-color"]').content=theme==='light'?'#f3f6f9':'#081321';
  try{localStorage.setItem('loss-map-theme',theme);}catch{}
}
setTheme(document.documentElement.dataset.theme==='dark'?'dark':'light');
$('#theme-toggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='light'?'dark':'light'));
setInterval(()=>{if(!paused){simulateTick(state);render();}},2400);
setInterval(()=>{if(view==='mapa')positionMarkers();},100);
render();
