// No network or dependencies: exercise the actual inline Night Shift calendar code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = (start, end) => {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'calendar entry point not found');
  return html.slice(a, b);
};
let now = '2026-12-29T10:00:00Z';
class Clock extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
}
const status = { innerHTML: '', classList: { toggle() {} } };
const openNote = { hidden: true };
let liveReads = 0;
const getJSON = async () => { liveReads++; return { NVDA: { price: 102 } }; };
const p = new Function('Date', '$', 'getJSON', 'SHARES',
  section('let sessions = []', 'function verdict(') +
  section('async function liveShares(', '// One public feed read') +
  'return {setCalendar, marketState, marketOpen, nextOpen, refPrice, liveShares, renderStatus};'
)(Clock, id => id === 'status' ? status : openNote, getJSON, 'mock:');
const row = (date, o = '14:30:00', c = '21:00:00') => ({
  date, open: Date.parse(date + 'T' + o + 'Z') / 1000, close: Date.parse(date + 'T' + c + 'Z') / 1000
});
// XNYS calendar around Christmas and New Year; Jan 1 and Dec 25 have no session.
const feed = {schema:1, market:{open:true,sessions:[
  row('2026-12-24','14:30:00','18:00:00'), row('2026-12-28'), row('2026-12-29'),
  row('2026-12-30'), row('2026-12-31'), row('2027-01-04'), row('2027-01-05')
]}};
assert.equal(p.setCalendar(feed), true);
for (const [t, state, next] of [
  ['2026-12-24T17:59:59Z','open','2026-12-28T14:30:00.000Z'],
  ['2026-12-24T18:00:00Z','closed','2026-12-28T14:30:00.000Z'],
  ['2026-12-25T15:00:00Z','closed','2026-12-28T14:30:00.000Z'],
  ['2026-12-31T21:01:00Z','closed','2027-01-04T14:30:00.000Z'],
  ['2027-01-01T14:31:00Z','closed','2027-01-04T14:30:00.000Z'],
  ['2027-01-02T15:00:00Z','closed','2027-01-04T14:30:00.000Z'],
  ['2027-01-04T14:29:59Z','closed','2027-01-04T14:30:00.000Z'],
  ['2027-01-04T14:30:00Z','open','2027-01-05T14:30:00.000Z'],
  ['2027-01-04T14:31:00Z','open','2027-01-05T14:30:00.000Z'],
  ['2027-01-04T21:00:00Z','closed','2027-01-05T14:30:00.000Z']
]) {
  now=t;
  assert.equal(p.marketState(),state,t);
  assert.equal(p.nextOpen()?.toISOString(),next,t);
}
now='2027-01-01T14:31:00Z';
p.renderStatus();
assert.match(status.innerHTML,/NYSE closed.*Mon 14:30 UTC/);
assert.equal(openNote.hidden,true);
assert.deepEqual(await p.liveShares({items:{NVDAc:{}}}),{});
assert.equal(liveReads,0);
assert.equal(p.refPrice('NVDA',{ah:100,close:99},{NVDA:{price:102}}),100);
now='2027-01-04T14:31:00Z';
p.renderStatus();
assert.match(status.innerHTML,/NYSE open/);
assert.equal(openNote.hidden,false);
assert.deepEqual(await p.liveShares({items:{NVDAc:{}}}),{NVDA:{price:102}});
assert.equal(liveReads,1);
assert.equal(p.refPrice('NVDA',{ah:100},{NVDA:{price:102}}),102);
assert.equal(p.refPrice('NVDA',{ah:100},{}),null);
now='2027-01-06T14:31:00Z';
assert.equal(p.marketState(),'unknown');
assert.equal(p.nextOpen(),null);
p.renderStatus();
assert.match(status.innerHTML,/calendar unavailable/);
assert.equal(p.refPrice('NVDA',{ah:100},{}),null);
assert.deepEqual(await p.liveShares({items:{NVDAc:{}}}),{});
assert.equal(liveReads,1);
assert.equal(p.setCalendar({schema:1,market:{sessions:[{open:2,close:1}]}}),false);
assert.equal(p.marketState(),'unknown');
assert.equal(p.setCalendar(null),false);
assert.equal(p.nextOpen(),null);
console.log('Night Shift calendar: holiday, early close, normal session, missing feed, expired feed and reference selection passed.');
