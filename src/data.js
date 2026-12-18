// Every value in this module is synthetic. No network request or real operational data is used.
export const ZONES = [
  { id:'receiving', name:'Recebimento', short:'Recebimento', color:'#40d7c5', factor:1, alertRate:.0016, lossRate:.00055, mismatchRate:.0055, causes:['Divergência na descarga','Leitura ausente','Volume não localizado'], position:[-25,5,-3], stations:[
    {id:'r01',name:'Doca R-01',weight:.38,position:[-29,3,-4],anchor:[.16,.59]}, {id:'r02',name:'Doca R-02',weight:.34,position:[-25,3,3],anchor:[.25,.66]}, {id:'r03',name:'Conferência R-03',weight:.28,position:[-20,3,-4],anchor:[.30,.54]}] },
  { id:'conveyor', name:'Esteiras', short:'Esteiras', color:'#ff9844', factor:.985, alertRate:.0033, lossRate:.00165, mismatchRate:.009, causes:['Falha de leitura','Desvio de rota','Exceção na triagem'], position:[-9,6,-5], stations:[
    {id:'e01',name:'Leitor E-01',weight:.34,position:[-15,3,-5],anchor:[.34,.54]}, {id:'e02',name:'Leitor E-02',weight:.40,position:[-8,3,-2],anchor:[.42,.58]}, {id:'e03',name:'Triagem E-03',weight:.26,position:[-1,3,2],anchor:[.48,.51]}] },
  { id:'backlog', name:'Backup / Backlog', short:'Backlog', color:'#f6bc53', factor:.95, alertRate:.0023, lossRate:.00105, mismatchRate:.012, causes:['Aging acima do limite','Volume sem tratativa','Divergência de posição'], position:[5,7,1], stations:[
    {id:'b01',name:'Rack B-01',weight:.36,position:[4,4,6],anchor:[.55,.48]}, {id:'b02',name:'Rack B-02',weight:.35,position:[8,4,6],anchor:[.61,.48]}, {id:'b03',name:'Exceções B-03',weight:.29,position:[4,3,-2],anchor:[.56,.62]}] },
  { id:'dispatch', name:'Expedição', short:'Expedição', color:'#f7767b', factor:.945, alertRate:.0018, lossRate:.00072, mismatchRate:.004, causes:['Falha na conferência','Saída sem leitura','Divergência no carregamento'], position:[20,6,-3], stations:[
    {id:'x01',name:'Conferência X-01',weight:.36,position:[16,3,-3],anchor:[.70,.52]}, {id:'x02',name:'Leitura X-02',weight:.37,position:[22,3,-3],anchor:[.77,.59]}, {id:'x03',name:'Doca X-03',weight:.27,position:[28,3,-5],anchor:[.84,.53]}] },
  { id:'destination', name:'Destino final', short:'Destino', color:'#40d7c5', factor:.91, alertRate:.0008, lossRate:.00021, mismatchRate:.005, causes:['Comprovante pendente','Exceção de entrega','Baixa divergente'], position:[35,5,-3], stations:[
    {id:'d01',name:'Rota D-01',weight:.38,position:[34,3,-3],anchor:[.87,.56]}, {id:'d02',name:'Rota D-02',weight:.34,position:[37,3,1],anchor:[.92,.60]}, {id:'d03',name:'Baixa D-03',weight:.28,position:[39,3,4],anchor:[.97,.55]}] },
];

const HOUR = 3_600_000;
const HISTORY_HOURS = 1_440; // 60 days support a previous, equally sized 30-day window.
const int = (v) => Math.max(0, Math.round(v));
export const formatNumber = (value) => new Intl.NumberFormat('pt-BR').format(value);
export const formatPercent = (value) => new Intl.NumberFormat('pt-BR', {style:'percent',minimumFractionDigits:2,maximumFractionDigits:2}).format(value);

export function mulberry32(seed) {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function sampleCount(n,p,rng) {
  let count = 0;
  // These per-hour volumes are small enough to sample Bernoulli events exactly.
  for(let i=0;i<n;i++) if(rng()<p) count++;
  return count;
}

function chooseStation(stations,rng) {
  const value=rng();let cumulative=0;
  for(const station of stations) {cumulative+=station.weight;if(value<cumulative)return station.id;}
  return stations.at(-1).id;
}

export function makeRecord(time, volume, rng) {
  const zoneData = {};
  for(const zone of ZONES) {
    const processed = int(volume * zone.factor);
    const alerts = sampleCount(processed,zone.alertRate,rng);
    // Confirmations are a separate stream, attributed to older simulated cohorts.
    const confirmed = sampleCount(processed,zone.lossRate,rng);
    const matched = processed - sampleCount(processed,zone.mismatchRate,rng);
    const causes = Object.fromEntries(zone.causes.map(c=>[c,0]));
    const stations=Object.fromEntries(zone.stations.map((station,index)=>[station.id,{
      processed:index===zone.stations.length-1?0:Math.floor(processed*station.weight),
      alerts:0,confirmed:0,matched:0,causes:Object.fromEntries(zone.causes.map(c=>[c,0])),
    }]));
    const allocated=zone.stations.slice(0,-1).reduce((sum,station)=>sum+stations[station.id].processed,0);
    stations[zone.stations.at(-1).id].processed=processed-allocated;
    for(let i=0;i<alerts;i++)stations[chooseStation(zone.stations,rng)].alerts++;
    const mismatches=processed-matched;
    for(let i=0;i<mismatches;i++)stations[chooseStation(zone.stations,rng)].matched++;
    for(const station of zone.stations)stations[station.id].matched=stations[station.id].processed-stations[station.id].matched;
    for(let i=0;i<confirmed;i++) {
      const roll = rng();
      const cause = zone.causes[roll<.58?0:roll<.83?1:2];
      causes[cause]++;
      const point=stations[chooseStation(zone.stations,rng)];
      point.confirmed++;point.causes[cause]++;
    }
    zoneData[zone.id] = {processed,alerts,confirmed,matched,causes,stations};
  }
  return {time,volume,zoneData};
}

function hourlyVolume(time,rng) {
  const date = new Date(time);
  const hour = date.getHours();
  const weekday = date.getDay();
  const shift = hour>=6&&hour<22 ? 1 : .58;
  const weekend = weekday===0||weekday===6 ? .78 : 1;
  const wave = 1+.16*Math.sin(hour*.68);
  return int((710 + rng()*370)*shift*weekend*wave);
}

export function createSimulator(now=Date.now(), seed=1612) {
  const endHour = Math.floor(now/HOUR)*HOUR;
  const rng = mulberry32(seed ^ Math.floor(endHour/HOUR));
  const records = [];
  for(let i=HISTORY_HOURS-1;i>=0;i--) {
    const time=endHour-i*HOUR;
    records.push(makeRecord(time,hourlyVolume(time,rng),rng));
  }
  const activity = [
    {type:'volume',message:'Fluxo de remessas iniciado no recebimento',time:now},
    {type:'alert',message:'Esteiras: verificação de leitura pendente',time:now-60_000},
    {type:'volume',message:'Expedição: conciliação de carregamento',time:now-120_000},
  ];
  return {records,activity,rng,updatedAt:now,sequence:0};
}

export function simulateTick(state,now=Date.now()) {
  const {records,rng,activity}=state;
  const currentHour=Math.floor(now/HOUR)*HOUR;
  if(records[records.length-1].time!==currentHour) {
    records.push(makeRecord(currentHour,0,rng));
    if(records.length>HISTORY_HOURS)records.shift();
  }
  const increment=22+Math.floor(rng()*32);
  const add=makeRecord(currentHour,increment,rng);
  const record=records[records.length-1];
  record.volume+=increment;
  let newAlerts=0,newLosses=0;
  const changed=[];
  for(const zone of ZONES) {
    const target=record.zoneData[zone.id];
    const src=add.zoneData[zone.id];
    for(const key of ['processed','alerts','confirmed','matched']) target[key]+=src[key];
    for(const cause of zone.causes) target.causes[cause]+=src.causes[cause];
    for(const station of zone.stations) {
      const dest=target.stations[station.id],part=src.stations[station.id];
      for(const key of ['processed','alerts','confirmed','matched'])dest[key]+=part[key];
      for(const cause of zone.causes)dest.causes[cause]+=part.causes[cause];
    }
    newAlerts+=src.alerts;
    newLosses+=src.confirmed;
    changed.push({zone,alerts:src.alerts,confirmed:src.confirmed});
  }
  const type=newLosses>0?'loss':newAlerts>0?'alert':'volume';
  const hotZone=changed.find(row=>type==='loss'?row.confirmed>0:row.alerts>0);
  const message=type==='loss'?`${hotZone.zone.name}: investigação confirmada (+${hotZone.confirmed})`:type==='alert'?`${hotZone.zone.name}: ${hotZone.alerts} alerta(s) no fluxo`:`Recebimento: +${increment} remessas processadas`;
  activity.unshift({type,message,time:now});
  activity.length=Math.min(4,activity.length);
  state.sequence++;
  state.updatedAt=now;
  return {increment,newAlerts,newLosses};
}

export function aggregate(records,hours=24,zoneId=null) {
  const slice=records.slice(-hours);
  const filteredZones=zoneId ? ZONES.filter(zone=>zone.id===zoneId) : ZONES;
  const byZone={};
  let alerts=0,confirmed=0,matched=0,reads=0,received=0;
  for(const zone of filteredZones) byZone[zone.id]={name:zone.name,alerts:0,confirmed:0,processed:0,matched:0,causes:Object.fromEntries(zone.causes.map(c=>[c,0])),stations:Object.fromEntries(zone.stations.map(point=>[point.id,{name:point.name,alerts:0,confirmed:0,processed:0,matched:0,causes:Object.fromEntries(zone.causes.map(c=>[c,0]))}]))};
  for(const rec of slice) {
    received+=rec.volume;
    for(const zone of filteredZones) {
      const src=rec.zoneData[zone.id],dest=byZone[zone.id];
      dest.alerts+=src.alerts;dest.confirmed+=src.confirmed;dest.processed+=src.processed;dest.matched+=src.matched;
      alerts+=src.alerts;confirmed+=src.confirmed;matched+=src.matched;reads+=src.processed;
      for(const cause of zone.causes) dest.causes[cause]+=src.causes[cause];
      for(const station of zone.stations){
        const target=dest.stations[station.id],part=src.stations[station.id];
        for(const key of ['processed','alerts','confirmed','matched'])target[key]+=part[key];
        for(const cause of zone.causes)target.causes[cause]+=part.causes[cause];
      }
    }
  }
  return {received,alerts,confirmed,accuracy:reads?matched/reads:1,byZone,records:slice};
}

// The reference rate is a synthetic demonstration rule, not an operational SLA.
export function getPriorities(summary) {
  return ZONES.map(zone=>{
    const data=summary.byZone[zone.id];
    const rate=data.processed?data.confirmed/data.processed*10_000:0;
    const reference=zone.lossRate*10_000;
    const ratio=reference?rate/reference:0;
    const score=data.confirmed*Math.max(.5,ratio);
    const level=score>=18||data.confirmed>=5&&ratio>=1.28?'critical':score>=5?'attention':'normal';
    const [stationId,hotspot]=Object.entries(data.stations).sort((a,b)=>b[1].confirmed-a[1].confirmed||b[1].alerts-a[1].alerts)[0];
    const [cause,causeCount]=Object.entries(data.causes).sort((a,b)=>b[1]-a[1])[0];
    return {id:zone.id,name:zone.name,level,rate,reference,confirmed:data.confirmed,alerts:data.alerts,
      stationId,hotspot,hotspotName:hotspot.name,cause,causeCount,score};
  }).sort((a,b)=>({critical:2,attention:1,normal:0}[b.level]-{critical:2,attention:1,normal:0}[a.level])||b.score-a.score||b.confirmed-a.confirmed);
}

export function getPareto(summary,zoneId=null) {
  if(zoneId) {
    const data=summary.byZone[zoneId];
    return Object.entries(data.causes).map(([name,count])=>({name,count,share:summary.confirmed?count/summary.confirmed:0})).sort((a,b)=>b.count-a.count);
  }
  return Object.entries(summary.byZone).map(([id,data])=>({id,name:data.name,count:data.confirmed,share:summary.confirmed?data.confirmed/summary.confirmed:0})).sort((a,b)=>b.count-a.count);
}

export function getTrend(records,hours=24,zoneId=null) {
  const sample=records.slice(-hours), bucketSize=hours===24?1:24;
  const buckets=[];
  for(let i=0;i<sample.length;i+=bucketSize) {
    const batch=sample.slice(i,i+bucketSize);
    const count=batch.reduce((sum,rec)=>sum+(zoneId?rec.zoneData[zoneId].confirmed:ZONES.reduce((n,z)=>n+rec.zoneData[z.id].confirmed,0)),0);
    buckets.push({time:batch[batch.length-1].time,count});
  }
  return buckets;
}

export function getForecast(records,zoneId=null,now=Date.now()) {
  const start=new Date(now);start.setDate(1);start.setHours(0,0,0,0);
  const monthRows=records.filter(rec=>rec.time>=start.getTime());
  const realized=monthRows.reduce((sum,rec)=>sum+(zoneId?rec.zoneData[zoneId].confirmed:ZONES.reduce((n,z)=>n+rec.zoneData[z.id].confirmed,0)),0);
  const recent=aggregate(records,168,zoneId).confirmed;
  const dailyRate=recent/7;
  const end=new Date(start);end.setMonth(end.getMonth()+1);
  const remainingDays=Math.max(0,(end.getTime()-now)/86_400_000);
  const projected=int(realized+dailyRate*remainingDays);
  return {realized,projected,low:int(projected*.86),high:int(projected*1.14),dailyRate};
}

// Comparisons use adjacent windows of identical length. A total across stages is
// an event density, not a probability that one shipment will be lost.
export function getDiagnostics(records,hours=24,zoneId=null) {
  const priorRecords=records.slice(-2*hours,-hours);
  const allCurrent=aggregate(records,hours);
  const allPrevious=aggregate(priorRecords,hours);
  const current=zoneId?aggregate(records,hours,zoneId):allCurrent;
  const previous=zoneId?aggregate(priorRecords,hours,zoneId):allPrevious;
  const denominator=zoneId?current.byZone[zoneId].processed:current.received;
  const previousDenominator=zoneId?previous.byZone[zoneId].processed:previous.received;
  const incidence=denominator?current.confirmed/denominator*10_000:0;
  const previousIncidence=previousDenominator?previous.confirmed/previousDenominator*10_000:0;
  const relativeChange=previous.confirmed?(current.confirmed-previous.confirmed)/previous.confirmed:null;
  let cumulative=0;
  const pareto=getPareto(current,zoneId).map(row=>{
    cumulative+=row.count;
    const previousCount=zoneId?previous.byZone[zoneId].causes[row.name]:previous.byZone[row.id].confirmed;
    return {...row,previousCount,cumulativeShare:current.confirmed?cumulative/current.confirmed:0};
  });
  const rows=ZONES.map(zone=>{
    const item=allCurrent.byZone[zone.id];
    const prior=allPrevious.byZone[zone.id];
    return {id:zone.id,name:zone.name,confirmed:item.confirmed,previous:prior.confirmed,
      alerts:item.alerts,accuracy:item.processed?item.matched/item.processed:1,
      processed:item.processed,incidence:item.processed?item.confirmed/item.processed*10_000:0};
  });
  return {current,previous,incidence,previousIncidence,relativeChange,
    accuracyDeltaPP:(current.accuracy-previous.accuracy)*100,pareto,rows,
    top:pareto[0]||null,potentialAvoided:Math.round((pareto[0]?.count||0)*.2)};
}
