import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, createSimulator, simulateTick, aggregate, getPareto, getTrend, getForecast, getDiagnostics } from '../src/data.js';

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
