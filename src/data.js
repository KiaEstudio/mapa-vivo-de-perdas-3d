// Every value in this module is synthetic. No network request or real operational data is used.
export const ZONES = [
  { id:'receiving', name:'Recebimento', short:'Recebimento', color:'#40d7c5', factor:1, alertRate:.0016, lossRate:.00055, mismatchRate:.0055, causes:['Divergência na descarga','Leitura ausente','Volume não localizado'], position:[-25,5,-3] },
  { id:'conveyor', name:'Esteiras', short:'Esteiras', color:'#ff9844', factor:.985, alertRate:.0033, lossRate:.00165, mismatchRate:.009, causes:['Falha de leitura','Desvio de rota','Exceção na triagem'], position:[-9,6,-5] },
  { id:'backlog', name:'Backup / Backlog', short:'Backup / Backlog', color:'#f6bc53', factor:.95, alertRate:.0023, lossRate:.00105, mismatchRate:.012, causes:['Aging acima do limite','Volume sem tratativa','Divergência de posição'], position:[5,7,1] },
  { id:'dispatch', name:'Expedição', short:'Expedição', color:'#f7767b', factor:.945, alertRate:.0018, lossRate:.00072, mismatchRate:.004, causes:['Falha na conferência','Saída sem leitura','Divergência no carregamento'], position:[20,6,-3] },
  { id:'destination', name:'Destino final', short:'Destino final', color:'#40d7c5', factor:.91, alertRate:.0008, lossRate:.00021, mismatchRate:.005, causes:['Comprovante pendente','Exceção de entrega','Baixa divergente'], position:[35,5,-3] },
];

const HOUR = 3_600_000;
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

export function makeRecord(time, volume, rng) {
  const zoneData = {};
  for(const zone of ZONES) {
    const processed = int(volume * zone.factor);
    const alerts = sampleCount(processed,zone.alertRate,rng);
    // Confirmations are a separate stream, attributed to older simulated cohorts.
    const confirmed = sampleCount(processed,zone.lossRate,rng);
    const matched = processed - sampleCount(processed,zone.mismatchRate,rng);
    const causes = Object.fromEntries(zone.causes.map(c=>[c,0]));
    for(let i=0;i<confirmed;i++) {
      const roll = rng();
      const cause = zone.causes[roll<.58?0:roll<.83?1:2];
      causes[cause]++;
    }
    zoneData[zone.id] = {processed,alerts,confirmed,matched,causes};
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
  for(let i=719;i>=0;i--) {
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
    records.shift();
  }
  const increment=22+Math.floor(rng()*32);
  const add=makeRecord(currentHour,increment,rng);
  const record=records[records.length-1];
  record.volume+=increment;
  let newAlerts=0,newLosses=0;
  for(const zone of ZONES) {
    const target=record.zoneData[zone.id];
    const src=add.zoneData[zone.id];
    for(const key of ['processed','alerts','confirmed','matched']) target[key]+=src[key];
    for(const cause of zone.causes) target.causes[cause]+=src.causes[cause];
    newAlerts+=src.alerts;
    newLosses+=src.confirmed;
  }
  const hotZone=ZONES[Math.floor(rng()*ZONES.length)];
  const type=newLosses>0?'loss':newAlerts>0?'alert':'volume';
  const message=type==='loss'?`${hotZone.name}: investigação confirmada (+${newLosses})`:type==='alert'?`${hotZone.name}: ${newAlerts} alerta(s) no fluxo`:`Recebimento: +${increment} remessas processadas`;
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
  for(const zone of filteredZones) byZone[zone.id]={name:zone.name,alerts:0,confirmed:0,processed:0,matched:0,causes:Object.fromEntries(zone.causes.map(c=>[c,0]))};
  for(const rec of slice) {
    received+=rec.volume;
    for(const zone of filteredZones) {
      const src=rec.zoneData[zone.id],dest=byZone[zone.id];
      dest.alerts+=src.alerts;dest.confirmed+=src.confirmed;dest.processed+=src.processed;dest.matched+=src.matched;
      alerts+=src.alerts;confirmed+=src.confirmed;matched+=src.matched;reads+=src.processed;
      for(const cause of zone.causes) dest.causes[cause]+=src.causes[cause];
    }
  }
  return {received,alerts,confirmed,accuracy:reads?matched/reads:1,byZone,records:slice};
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
