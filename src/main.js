import './style.css';
import './analysis.css';
import './theme.css';
import { ZONES, createSimulator, simulateTick, aggregate, getPareto, getTrend, getForecast, formatNumber, formatPercent } from './data.js';
import { createPlant } from './scene.js';
import { renderAnalysis } from './analysis.js';

const $=selector=>document.querySelector(selector);
const state=createSimulator();
let selected=null,windowHours=24,paused=false,view='mapa';
const plant=createPlant($('#scene'),{onSelect:selectZone});
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const hourTime=(t)=>new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(t);
const dateTime=(t)=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(t);

function selectZone(id) {
  setZone(id===selected?null:id);
}

function setZone(id) {
  selected=id||null;
  plant.setSelection(selected);
  render();
}

function renderMarkers(summary) {
  const holder=$('#zone-markers');
  holder.innerHTML=ZONES.map(zone=>{
    const stat=summary.byZone[zone.id];
    const ratio=stat.processed?stat.confirmed/stat.processed:0;
    const status=ratio>zone.lossRate*1.12&&stat.confirmed>0?'danger':ratio>zone.lossRate*.78?'warn':'normal';
    return `<button class="zone-marker ${status} ${zone.id===selected?'selected':''}" data-zone="${zone.id}" aria-label="Selecionar ${escapeHTML(zone.name)}"><span class="marker-beacon"></span><span class="marker-label">${escapeHTML(zone.name.toUpperCase())}</span></button>`;
  }).join('');
  holder.querySelectorAll('[data-zone]').forEach(el=>el.addEventListener('click',()=>selectZone(el.dataset.zone)));
  positionMarkers();
}

function positionMarkers() {
  const canvas=$('#scene'),width=canvas.clientWidth,height=canvas.clientHeight;
  ZONES.forEach(zone=>{
    const marker=$(`[data-zone="${zone.id}"]`);
    if(!marker)return;
    const point=plant.project(zone.position);
    if(!point){marker.style.display='none';return;}
    marker.style.display=point.visible?'':'none';
    marker.style.left=`${Math.min(width-48,Math.max(46,point.x))}px`;
    marker.style.top=`${Math.min(height-102,Math.max(104,point.y))}px`;
  });
}

function renderInspector(summary) {
  const el=$('#zone-inspector');
  if(!selected){el.classList.add('hidden');$('#scene-title').textContent='Fluxo da operação';return;}
  const zone=ZONES.find(item=>item.id===selected),data=summary.byZone[selected];
  $('#scene-title').textContent=`Área selecionada: ${zone.name}`;
  el.classList.remove('hidden');
  el.innerHTML=`<div class="inspector-top"><b style="color:${zone.color}">${escapeHTML(zone.name.toUpperCase())}</b><button id="inspector-close" aria-label="Fechar detalhe">✕</button></div><div class="inspector-stats"><div class="inspector-stat"><span>Confirmadas</span><strong>${formatNumber(data.confirmed)}</strong></div><div class="inspector-stat"><span>Alertas</span><strong>${formatNumber(data.alerts)}</strong></div><div class="inspector-stat"><span>Acurácia</span><strong>${formatPercent(data.processed?data.matched/data.processed:1)}</strong></div></div><p class="inspector-detail">${formatNumber(data.processed)} leituras esperadas. Confirmações podem refletir ocorrências de remessas mais antigas.</p>`;
  $('#inspector-close').onclick=()=>selectZone(selected);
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
  const forecast=getForecast(state.records,selected);
  $('#kpi-alerts').textContent=formatNumber(summary.alerts);
  $('#kpi-losses').textContent=formatNumber(summary.confirmed);
  $('#kpi-accuracy').textContent=formatPercent(summary.accuracy);
  $('#kpi-forecast').textContent=formatNumber(forecast.projected);
  $('#kpi-forecast-sub').textContent=`faixa ${formatNumber(forecast.low)}–${formatNumber(forecast.high)} · simulação`;
  $('#volume-value').textContent=formatNumber(summary.received);
  $('#trend-loss-total').textContent=formatNumber(summary.confirmed);
  $('#scene-updated').textContent=`Atualizado ${hourTime(state.updatedAt)}`;
  $('#updated-footer').textContent=dateTime(state.updatedAt);
  renderMarkers(all);renderInspector(summary);renderPareto(summary);renderTree(summary);renderTrend(summary);renderActivity();
  const diagnostics=renderAnalysis(state.records,windowHours,selected,setZone);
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
  $('#analysis-view').classList.toggle('hidden',next==='mapa');
  document.querySelectorAll('.rail-button[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===next));
  if(next==='mapa')requestAnimationFrame(positionMarkers);
  const target=next==='forecast'?'#analysis-forecast':next==='analise'?'#analysis-view':'#scene';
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
