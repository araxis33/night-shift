// Base prices straight from KyberSwap, at the moment a snapshot is taken.
// Stock Check's feed is refreshed by a scheduled job that GitHub runs late or
// skips (2.11.2026: the Monday snapshot got prices seven hours old), so a record
// that is compared with the real open cannot lean on it. GitHub's runners reach
// KyberSwap fine; Cloudflare's addresses are the ones it limits.
const KYBER = 'https://aggregator-api.kyberswap.com/base/api/v1/routes';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const CORE = 'https://deftools.xyz/thesis-core.js'; // Coinbase's addresses, checked against base.org daily
const UA = { 'user-agent': 'Mozilla/5.0 (night.deftools.xyz data job)', 'x-client-id': 'night-shift' };
const DECIMALS = 8; // every Coinbase stock token on Base, checked onchain
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function stockAddresses() {
  const r = await fetch(CORE, { headers: UA });
  if (!r.ok) throw new Error(`thesis-core ${r.status}`);
  const m = { exports: {} };
  new Function('module', await r.text())(m);
  return Object.fromEntries(m.exports.TOKENS.map((t) => [t.s, t.a]));
}

const MAX_LOSS = 5; // % lost buying and selling $50 back: further from zero either way, the quote is not a price

async function amountOut(tokenIn, tokenOut, amountIn) {
  const r = await fetch(`${KYBER}?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${amountIn}`, { headers: UA });
  if (!r.ok) return null;
  const j = await r.json();
  const out = j.code === 0 ? j.data?.routeSummary?.amountOut : null;
  return Number(out) > 0 ? out : null;
}

// What $50 of USDC buys, as a price per share — the same number Stock Check shows — and what
// selling it straight back would lose, in %. When a stock's market maker stops quoting,
// KyberSwap still answers, through a nearly empty pool: on 21.12.2026 that gave CMG at
// $2,565,418. Selling back through such a pool returns almost nothing, so the round trip
// catches it, while a real move of any size passes. No honest quote in three tries → null.
export async function basePrice(address) {
  for (let i = 0; i < 3; i++) {
    await sleep(i ? 2000 : 400); // one at a time: parallel calls trip KyberSwap's limit
    try {
      const out = await amountOut(USDC, address, '50000000');
      if (!out) continue;
      await sleep(400);
      const back = await amountOut(address, USDC, out);
      if (!back) continue;
      const price = 50 / (Number(out) / 10 ** DECIMALS), loss = (1 - Number(back) / 50e6) * 100;
      if (Math.abs(loss) < MAX_LOSS) return { price, loss: Math.round(loss * 100) / 100 };
      console.log(`${address}: $50 buys at ${price.toFixed(2)}, selling back loses ${loss.toFixed(1)}%`);
    } catch (e) { /* try again */ }
  }
  return null;
}
