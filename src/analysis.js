import { ZONES, getDiagnostics, getForecast, getPriorities, formatNumber, formatPercent } from './data.js';

const $=selector=>document.querySelector(selector);
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decimal=value=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}).format(value);
const signed=(value,digits=0)=>`${value>0?'+':''}${new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)}`;
const change=(current,previous)=>previous?(current-previous)/previous:null;
const periodName=hours=>hours===24?'últimas 24 h':hours===168?'últimos 7 dias':'últimos 30 dias';

const actions={
  receiving:'Conferir manifesto, leitura de entrada e divergências por doca antes de liberar a triagem.',
  conveyor:'Inspecionar leitores por trecho e reprocessar as exceções de triagem com maior recorrência.',
  backlog:'Separar volumes por faixa de aging, responsável e posição; atacar primeiro os sem tratativa.',
  dispatch:'Cruzar conferência, leitura de saída e carregamento por rota antes da liberação.',
  destination:'Reconciliar comprovantes e baixas divergentes por rota e janela de entrega.',
};
const causeActions={
  'Falha de leitura':'Inspecionar pontos de leitura, identificar horários e volumes afetados e validar o reprocessamento.',
  'Aging acima do limite':'Ordenar os volumes por tempo parado e responsável, com tratativa das faixas mais antigas.',
  'Volume sem tratativa':'Atribuir responsáveis e verificar a fila de exceções pendentes por turno.',
  'Divergência de posição':'Confrontar localização física e registro digital dos volumes antes da próxima movimentação.',
  'Desvio de rota':'Revisar regras de roteamento e os eventos de exceção no trecho com maior ocorrência.',
  'Exceção na triagem':'Agrupar exceções por estação e turno para identificar a etapa mais recorrente.',
  'Divergência na descarga':'Cruzar manifesto e leitura na doca para localizar a origem da divergência.',
  'Leitura ausente':'Auditar cobertura dos leitores e registrar reprocessamentos de entrada.',
  'Volume não localizado':'Conferir posição física e último evento registrado por volume.',
  'Falha na conferência':'Revalidar o checklist de conferência e amostrar rotas com maior incidência.',
  'Saída sem leitura':'Verificar os pontos de leitura de saída e o fluxo de exceções antes do carregamento.',
  'Divergência no carregamento':'Confrontar rota planejada, gaiola e veículo antes da liberação.',
  'Comprovante pendente':'Priorizar comprovantes pelo tempo em aberto e conciliar com o evento de entrega.',
  'Exceção de entrega':'Classificar motivos por rota e validar tratativas de reentrega.',
  'Baixa divergente':'Confrontar status final, comprovante e evento de baixa por remessa.',
};

const owners={receiving:'Supervisão de recebimento',conveyor:'Liderança de triagem',backlog:'Inventário',dispatch:'Supervisão de expedição',destination:'Equipe de entregas'};
const levels={critical:'Prioritária',attention:'Atenção',normal:'No padrão'};
const nextStatus={new:'working',working:'resolved',resolved:'new'};
const buttonLabel={new:'Iniciar análise',working:'Marcar tratada',resolved:'Reabrir'};
const statusLabel={new:'A iniciar',working:'Em análise',resolved:'Tratada na demo'};

export function renderActionQueue(summary,statuses,onSelect,onStatus,showAll=false,onMore) {
  const priorities=getPriorities(summary),visible=showAll?priorities:priorities.slice(0,3);
  $('#action-queue').innerHTML=visible.map((item,index)=>{
    const zone=ZONES.find(row=>row.id===item.id);
    const key=`${item.id}-${item.stationId}-${zone.causes.indexOf(item.cause)}`;
    const saved=statuses[key]||{status:'new',count:0};
    // A new confirmed occurrence reopens a locally completed demonstration case.
    const caseCount=item.hotspot.causes[item.cause];
    if(saved.status==='resolved'&&caseCount>saved.count)statuses[key]={status:'new',count:caseCount};
    const status=statuses[key]?.status||'new';
    const suggestedHours=item.level==='critical'?2:item.level==='attention'?4:8;
    const next=nextStatus[status];
    return `<article class="action-item ${item.level} ${status==='resolved'?'resolved':''}">
      <div class="action-rank">${String(index+1).padStart(2,'0')}</div>
      <div class="action-body"><div class="action-tags"><span class="priority-tag ${item.level}">${levels[item.level]}</span><span class="action-state">${statusLabel[status]}</span></div>
        <h4>${escapeHTML(item.name)} <span>/ ${escapeHTML(item.hotspotName)}</span></h4>
        <p><b>${formatNumber(item.confirmed)} confirmações</b> na área · ${formatNumber(item.hotspot.confirmed)} no ponto · causa principal da área: ${escapeHTML(item.cause)}</p>
        <small>Investigar: ${escapeHTML(causeActions[item.cause]||actions[item.id])}</small></div>
      <div class="action-evidence"><b>${decimal(item.rate)} / 10 mil</b><span>referência sintética ${decimal(item.reference)}</span><span>${formatNumber(item.alerts)} alertas na área</span></div>
      <div class="action-owner"><span>RESPONSÁVEL SUGERIDO</span><b>${owners[item.id]}</b><small>Prazo sugerido: ${suggestedHours} h</small></div>
      <div class="action-buttons"><button data-action-zone="${item.id}" data-action-station="${item.stationId}" class="action-outline">Ver ponto ↗</button><button data-action-status="${key}" data-next="${next}" data-count="${caseCount}" class="action-primary">${buttonLabel[status]}</button></div>
    </article>`;
  }).join('')+(!showAll?'<button class="action-more" id="action-more">Ver as 5 áreas da fila ↓</button>':'<button class="action-more" id="action-more">Mostrar apenas as 3 prioritárias ↑</button>');
  $('#action-queue').querySelectorAll('[data-action-zone]').forEach(el=>el.addEventListener('click',()=>onSelect(el.dataset.actionZone,el.dataset.actionStation)));
  $('#action-queue').querySelectorAll('[data-action-status]').forEach(el=>el.addEventListener('click',()=>onStatus(el.dataset.actionStatus,el.dataset.next,Number(el.dataset.count))));
  $('#action-more').addEventListener('click',onMore);
}

let treeInitialized=false;
let lastSelected=null;

export function renderAnalysis(records,hours,selected,onSelect) {
  const report=getDiagnostics(records,hours,selected);
  const {current,previous,pareto,top,rows}=report;
  const scope=selected?ZONES.find(zone=>zone.id===selected):null;
  const period=periodName(hours);
  $('#analysis-zone').value=selected||'';
  $('#analysis-period').textContent=period[0].toUpperCase()+period.slice(1);
  $('#analysis-incidence').textContent=decimal(report.incidence);
  $('#analysis-incidence-unit').textContent=selected?'por 10 mil leituras da área':'eventos por 10 mil recebidos';
  const variation=$('#analysis-variation');
  variation.textContent=report.relativeChange===null?'sem base':`${signed(report.relativeChange*100,1)}%`;
  variation.className=report.relativeChange===null?'':report.relativeChange>0?'metric-negative':'metric-positive';
  $('#analysis-variation-detail').textContent=`${formatNumber(current.confirmed)} vs ${formatNumber(previous.confirmed)} na janela anterior`;
  $('#analysis-accuracy').textContent=formatPercent(current.accuracy);
  $('#analysis-accuracy-detail').textContent=`${signed(report.accuracyDeltaPP,2)} p.p. vs janela anterior`;
  $('#analysis-concentration').textContent=top?`${Math.round(top.share*100)}%`:'0%';
  $('#analysis-concentration-detail').textContent=top?top.name:'sem perdas confirmadas';

  $('#analysis-pareto-caption').textContent=selected?'Participação das causas':'Participação das áreas';
  const cutoff=pareto.findIndex(item=>item.cumulativeShare>=.8)+1;
  $('#analysis-pareto').innerHTML=pareto.map((item,index)=>{
    const tag=item.id?'button':'div';
    const click=item.id?` data-analysis-zone="${item.id}" title="Filtrar ${escapeHTML(item.name)}"`:'';
    return `<${tag} class="analysis-pareto-row${index<cutoff?' priority':''}"${click}><span class="analysis-pareto-name"><b>${escapeHTML(item.name)}</b><small>${item.id?'Área operacional':'Causa da perda'}</small></span><span class="analysis-pareto-count"><b>${formatNumber(item.count)}</b><small>antes ${formatNumber(item.previousCount)}</small></span><span class="analysis-pareto-cumulative"><span class="analysis-pareto-bar"><i style="width:${Math.round(item.cumulativeShare*100)}%"></i></span><b>${Math.round(item.cumulativeShare*100)}%</b></span></${tag}>`;
  }).join('');
  $('#analysis-pareto-note').textContent=current.confirmed?`As ${cutoff} primeiras ${selected?'causas':'áreas'} concentram ${Math.round(pareto[cutoff-1].cumulativeShare*100)}% das ${formatNumber(current.confirmed)} confirmações. O acumulado mostra onde investigar primeiro.`:'Sem perdas confirmadas nesta janela.';
  $('#analysis-pareto').querySelectorAll('[data-analysis-zone]').forEach(el=>el.addEventListener('click',()=>onSelect(el.dataset.analysisZone)));

  const previousTop=top?.previousCount||0;
  const direction=current.confirmed>previous.confirmed?'acima':current.confirmed<previous.confirmed?'abaixo':'no mesmo nível';
  const action=selected?causeActions[top?.name]||actions[selected]:actions[top?.id];
  $('#analysis-readout').innerHTML=top&&current.confirmed?`<p><span class="readout-index">01</span><strong>${escapeHTML(top.name)}</strong> responde por <strong>${Math.round(top.share*100)}%</strong> das confirmações nesta janela (${formatNumber(top.count)} casos; ${formatNumber(previousTop)} na anterior).</p><p><span class="readout-index">02</span>O total de <strong>${formatNumber(current.confirmed)}</strong> está <strong>${direction}</strong> da janela equivalente anterior (${formatNumber(previous.confirmed)}). ${scope?'Na área, a incidência':'Na operação, a densidade'} é de <strong>${decimal(report.incidence)}</strong> por 10 mil ${scope?'leituras processadas':'remessas recebidas'}.</p><p><span class="readout-index">03</span><strong>Próxima investigação:</strong> ${escapeHTML(action||'Revisar as ocorrências de maior participação e validar a classificação das causas.')}</p>`:'<p>Nenhuma perda confirmada nesta janela. Mantenha o acompanhamento das leituras e dos alertas.</p>';
  $('#analysis-scenario').textContent=`${formatNumber(report.potentialAvoided)} ocorrência${report.potentialAvoided===1?'':'s'}`;
  $('#analysis-scenario-detail').textContent=top?`Se as ocorrências de “${top.name}” caíssem 20% na janela, esse seria o volume evitado. Hipótese ilustrativa, sem previsão causal.`:'Sem causa principal para simular nesta janela.';
  const forecast=getForecast(records,selected);
  $('#analysis-forecast-value').textContent=formatNumber(forecast.projected);
  $('#analysis-forecast-detail').textContent=`${formatNumber(forecast.realized)} confirmadas no mês · faixa ${formatNumber(forecast.low)}–${formatNumber(forecast.high)} · ritmo ${decimal(forecast.dailyRate)}/dia`;

  const tree=$('#analysis-tree');
  const openIds=treeInitialized?new Set([...tree.querySelectorAll('details[open]')].map(el=>el.dataset.zone)):new Set([pareto[0]?.id||selected||'conveyor']);
  if(selected!==lastSelected&&selected)openIds.add(selected);
  treeInitialized=true;lastSelected=selected;
  const total=rows.reduce((sum,row)=>sum+row.confirmed,0);
  tree.innerHTML=`<div class="analysis-tree-root"><span>OPERAÇÃO · ${formatNumber(total)} CONFIRMAÇÕES</span><small>5 etapas monitoradas</small></div>${rows.map(row=>{
    const zone=ZONES.find(item=>item.id===row.id);
    const causes=aggregateCauses(current,records,hours,row.id);
    return `<details data-zone="${row.id}" ${openIds.has(row.id)?'open':''}><summary><span class="tree-bullet" style="background:${zone.color}"></span><b>${escapeHTML(row.name)}</b><span class="tree-rate">${decimal(row.incidence)} /10 mil</span><strong>${formatNumber(row.confirmed)}</strong></summary><div class="analysis-causes">${Object.entries(causes).sort((a,b)=>b[1]-a[1]).map(([name,count])=>`<div><span>${escapeHTML(name)}</span><b>${formatNumber(count)}</b></div>`).join('')}</div></details>`;
  }).join('')}`;

  $('#analysis-table-body').innerHTML=rows.map(row=>{
    const delta=change(row.confirmed,row.previous);
    return `<tr class="${selected===row.id?'highlighted':''}"><th scope="row"><button data-table-zone="${row.id}">${escapeHTML(row.name)}</button></th><td><strong>${formatNumber(row.confirmed)}</strong></td><td class="${delta===null?'':delta>0?'metric-negative':'metric-positive'}">${delta===null?'sem base':`${signed(delta*100,1)}%`}</td><td>${decimal(row.incidence)}</td><td>${formatNumber(row.alerts)}</td><td>${formatPercent(row.accuracy)}</td></tr>`;
  }).join('');
  $('#analysis-table-body').querySelectorAll('[data-table-zone]').forEach(el=>el.addEventListener('click',()=>onSelect(el.dataset.tableZone)));
  return report;
}

function aggregateCauses(current,records,hours,zoneId) {
  if(current.byZone[zoneId])return current.byZone[zoneId].causes;
  // In a single-area view, the tree still shows the entire operation.
  const values=Object.fromEntries(ZONES.find(zone=>zone.id===zoneId).causes.map(cause=>[cause,0]));
  for(const record of records.slice(-hours))for(const cause of Object.keys(values))values[cause]+=record.zoneData[zoneId].causes[cause];
  return values;
}
