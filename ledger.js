// الحسبة كلها هنا، من غير أي علاقة بالشاشة أو بقاعدة البيانات.
// entry: { id, pair: [a, b], payer, amount, desc, type: 'split' | 'full' | 'settle', time }

export const pairOf = (a, b) => [a, b].sort();
export const other = (e, me) => e.pair[0] === me ? e.pair[1] : e.pair[0];

// بكام اتغير حساب "me" بسبب السجل ده: موجب = ليه، سالب = عليه
export function effect(e, me) {
  const share = e.type === 'split' ? e.amount / 2 : e.amount;
  return e.payer === me ? share : -share;
}

export function balance(entries, me, them) {
  const sum = entries.filter(e => e.pair.includes(me) && e.pair.includes(them))
    .reduce((s, e) => s + effect(e, me), 0);
  const r = Math.round(sum * 100) / 100;
  return Math.abs(r) < 0.01 ? 0 : r;
}

export const newestFirst = list => [...list].sort((a, b) => b.time.localeCompare(a.time));
export const money = n => Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
