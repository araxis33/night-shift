// Monday check, in two runs.
//   node scripts/monday.mjs night  — 50 and 20 minutes before the open: Base price of every
//                                    stock with a real market, next to Friday's last trade.
//   node scripts/monday.mjs open   — after the open: how each stock really opened.
// One file per Monday in data/checks/, listed in data/checks/index.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { baseStocks, chart, sleep } from './yahoo.mjs';
import { stockAddresses, basePrice } from './kyber.mjs';

const TRAP = 5; // % lost on a $1,000 round trip: above this the Base price means nothing
const mode = process.argv[2];
const date = new Date().toISOString().slice(0, 10);
const file = `data/checks/${date}.json`;
const indexFile = 'data/checks/index.json';

// Minutes since midnight in New York, and the weekday there. GitHub runs scheduled jobs late,
// sometimes by hours, so each run checks the clock itself: a "night" record written after the
// bell would hold daytime prices, and an "open" run before the bell would find no open yet.
const ny = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
  .formatToParts(new Date()).map((x) => [x.type, x.value]));
const nyMin = (+ny.hour % 24) * 60 + +ny.minute;
const force = process.argv.includes('--force');
if (!force && mode === 'night' && ny.weekday === 'Mon' && nyMin >= 570) { console.log('night: the market is already open, nothing written'); process.exit(0); }
if (!force && mode === 'open' && !(ny.weekday === 'Mon' && nyMin >= 575)) { console.log('open: too early, the market has not opened yet'); process.exit(0); }

if (mode === 'night') {
  const closes = JSON.parse(readFileSync('data/closes.json', 'utf8')).items;
  const items = {};
  const addr = await stockAddresses();
  // Which stocks have a real market comes from Stock Check's round trips (they move slowly);
  // the price itself is asked of KyberSwap now, so the record never holds a stale one.
  for (const s of await baseStocks()) {
    const c = closes[s.ticker];
    if (!c || !addr[s.symbol] || s.loss == null || s.loss >= TRAP) continue;
    if (s.mult == null) { console.log(`${s.ticker}: no multiplier`); items[s.ticker] = { base: null, ref: c.ah ?? c.close }; continue; }
    const quote = await basePrice(addr[s.symbol]);
    // No honest price: keep the stock without one, so its open is still recorded for the game.
    if (!quote) { console.log(`${s.ticker}: no honest quote`); items[s.ticker] = { base: null, ref: c.ah ?? c.close }; continue; }
    items[s.ticker] = { base: quote.price / s.mult, ref: c.ah ?? c.close, loss: quote.loss }; // base per real share
  }
  writeFileSync(file, JSON.stringify({ date, nightAt: Math.floor(Date.now() / 1000), items }, null, 1) + '\n');
  const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : [];
  if (!index.includes(date)) index.unshift(date);
  writeFileSync(indexFile, JSON.stringify(index) + '\n');
  console.log(`night: ${Object.values(items).filter((i) => i.base != null).length} of ${Object.keys(items).length} stocks priced`);
} else if (mode === 'open') {
  const check = JSON.parse(readFileSync(file, 'utf8'));
  for (const [ticker, it] of Object.entries(check.items)) {
    const res = await chart(ticker, 'interval=1m&range=1d');
    await sleep(250);
    if (!res) continue;
    const start = res.meta.currentTradingPeriod?.regular?.start;
    const t = res.timestamp || [];
    const o = res.indicators?.quote?.[0]?.open || [];
    for (let i = 0; i < t.length; i++) {
      if (t[i] >= start && o[i] != null) { it.open = o[i]; break; }
    }
  }
  check.openAt = Math.floor(Date.now() / 1000);
  writeFileSync(file, JSON.stringify(check, null, 1) + '\n');
  console.log(`open: ${Object.values(check.items).filter((i) => i.open != null).length} stocks`);
} else {
  console.error('usage: monday.mjs night|open');
  process.exit(1);
}
