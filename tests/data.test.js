import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, createSimulator, simulateTick, aggregate, getPareto, getTrend, getForecast, getDiagnostics, getPriorities } from '../src/data.js';

const now=new Date('2026-12-18T14:00:00.000Z').getTime();

test('Pareto, tree and causes reconcile without double counting an area',()=>{
  const simulator=createSimulator(now,81);
  const summary=aggregate(simulator.records,24);
  assert.equal(getPareto(summary).reduce((n,row)=>n+row.count,0),summary.confirmed);
  for(const zone of ZONES) {
    const area=aggregate(simulator.records,24,zone.id);
    assert.equal(Object.values(area.byZone[zone.id].causes).reduce((a,b)=>a+b,0),area.confirmed);
    assert.equal(getPareto(area,zone.id).reduce((n,row)=>n+row.count,0),area.confirmed);
    assert.ok(area.byZone[zone.id].matched<=area.byZone[zone.id].processed);
    const points=Object.values(area.byZone[zone.id].stations);
    for(const metric of ['processed','alerts','confirmed','matched'])
      assert.equal(points.reduce((sum,point)=>sum+point[metric],0),area.byZone[zone.id][metric]);
    for(const cause of zone.causes)
      assert.equal(points.reduce((sum,point)=>sum+point.causes[cause],0),area.byZone[zone.id].causes[cause]);
  }
});

test('Live simulation adds only synthetic production and preserves metric invariants',()=>{
  const simulator=createSimulator(now,32);
  const before=aggregate(simulator.records,24);
  const delta=simulateTick(simulator,now+2_400);
  const after=aggregate(simulator.records,24);
  assert.equal(after.received-before.received,delta.increment);
  assert.equal(after.alerts-before.alerts,delta.newAlerts);
  assert.equal(after.confirmed-before.confirmed,delta.newLosses);
  assert.equal(simulator.activity.length,4);
  assert.equal(getPareto(after).reduce((n,row)=>n+row.count,0),after.confirmed);
  for(const zone of ZONES)assert.equal(Object.values(after.byZone[zone.id].stations).reduce((n,row)=>n+row.confirmed,0),after.byZone[zone.id].confirmed);
});

test('Priority ranks trace back to the synthetic area and its highest-concentration point',()=>{
  const simulator=createSimulator(now,48);
  const summary=aggregate(simulator.records,24);
  const priorities=getPriorities(summary);
  assert.equal(priorities.length,ZONES.length);
  for(const item of priorities){
    const area=summary.byZone[item.id];
    assert.equal(item.confirmed,area.confirmed);
    assert.equal(item.hotspot.confirmed,area.stations[item.stationId].confirmed);
    assert.equal(item.rate,area.confirmed/area.processed*10_000);
    assert.ok(['critical','attention','normal'].includes(item.level));
  }
  const level={critical:2,attention:1,normal:0};
  assert.ok(priorities.every((row,index)=>index===0||level[priorities[index-1].level]>level[row.level]||level[priorities[index-1].level]===level[row.level]&&priorities[index-1].score>=row.score));
});

test('Time windows and forecast keep expected independent scopes',()=>{
  const simulator=createSimulator(now,22);
  assert.equal(simulator.records.length,1440);
  assert.equal(getTrend(simulator.records,24).length,24);
  assert.equal(getTrend(simulator.records,168).length,7);
  assert.equal(getTrend(simulator.records,720).length,30);
  assert.ok(aggregate(simulator.records,168).confirmed>=aggregate(simulator.records,24).confirmed);
  const forecast=getForecast(simulator.records,null,now);
  assert.ok(forecast.projected>=forecast.realized);
  assert.ok(forecast.low<=forecast.projected&&forecast.high>=forecast.projected);
});

test('Analysis compares adjacent windows and its cumulative Pareto reconciles',()=>{
  const simulator=createSimulator(now,52);
  for(const hours of [24,168,720]) {
    const report=getDiagnostics(simulator.records,hours);
    const prior=aggregate(simulator.records.slice(-2*hours,-hours),hours);
    assert.equal(report.previous.confirmed,prior.confirmed);
    assert.equal(report.rows.reduce((sum,row)=>sum+row.confirmed,0),report.current.confirmed);
    assert.equal(report.pareto.at(-1).cumulativeShare,1);
    assert.equal(report.incidence,report.current.confirmed/report.current.received*10_000);
  }
  const area=getDiagnostics(simulator.records,168,'backlog');
  assert.equal(area.pareto.reduce((sum,row)=>sum+row.count,0),area.current.confirmed);
  assert.equal(area.pareto.at(-1).cumulativeShare,1);
  assert.equal(area.potentialAvoided,Math.round(area.top.count*.2));
});
