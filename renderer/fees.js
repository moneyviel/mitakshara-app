'use strict';
/* Court fee (ad valorem, on plaint / memorandum of appeal) for every State and UT, stamp duty helper,
   and the limitation periods most used in practice. Rates checked on 27 Dec 2026.
   status: 'checked' = read from the Act's own text; 'published' = from published court-fee tables, matching
   two independent compilations; 'partial' = confirmed only for the range shown; 'unconfirmed' = not built in. */
const FEES_CHECKED_ON = '27 Dec 2026';
const SRC = {
  rj: 'https://www.indiacode.nic.in/handle/123456789/18719', mh: 'https://www.indiacode.nic.in/bitstream/123456789/17278/3/maharashtra.pdf',
  tn: 'https://www.indiacode.nic.in/', c1870: 'https://www.indiacode.nic.in/bitstream/123456789/2293/1/a18707.pdf',
  pb: 'https://www.highcourtchd.gov.in/', pub: 'Published court-fee tables (centurylawfirm.in, asklawxperts.com), Dec 2026',
};
const INF = Infinity;
// bands: { to, pct } percent on the part of the value inside the band, or { to, per, fee } fee for every 'per' rupees or part.
// flat: [upto, fee] fee for the first part. base: fee at the start of a band (when the Act states it). from: table starts here.
const S1870 = { flat: [5, 0.375], bands: [{ to: 100, per: 5, fee: 0.375 }, { to: 1000, per: 10, fee: 0.75 }, { to: 5000, per: 100, fee: 5 }, { to: 10000, per: 250, fee: 10 }, { to: 20000, per: 500, fee: 15 }, { to: 30000, per: 1000, fee: 20 }, { to: 50000, per: 2000, fee: 20 }, { to: INF, per: 5000, fee: 25 }], cap: 3000 };
const SPUNJAB = { flat: [5, 0.5], bands: [{ to: 100, per: 5, fee: 0.5 }, { to: 500, per: 10, fee: 1 }, { to: 1000, per: 10, fee: 2 }, { to: 5000, per: 100, fee: 12.2 }, { to: 10000, per: 250, fee: 24.4 }, { to: 20000, per: 500, fee: 36.5 }, { to: 30000, per: 1000, fee: 48.8 }, { to: 50000, per: 2000, fee: 48.8 }, { to: INF, per: 5000, fee: 48.8 }] };
const SRAJ = { bands: [[15000, 2.5], [75000, 7.5], [250000, 7], [500000, 6.5], [750000, 6], [1000000, 5.5], [1500000, 5], [2000000, 4.5], [2500000, 4], [3000000, 3.5], [4000000, 3], [10000000, 2.5], [15000000, 2], [20000000, 1.5], [30000000, 1], [INF, 0.5]].map(([to, pct]) => ({ to, pct })), roundUp: true };
const SKAR = { bands: [[15000, 2.5], [75000, 7.5], [250000, 7], [500000, 6.5], [750000, 6], [1000000, 5.5], [1500000, 5], [2000000, 4.5], [2500000, 4], [3000000, 3.5], [4000000, 3], [5000000, 2.5], [6000000, 2], [7000000, 1.5], [8000000, 1], [INF, 0.5]].map(([to, pct]) => ({ to, pct })) };
const SHAR = { bands: [...[[15000, 2.5], [27000, 3.5], [39000, 4.5], [51000, 5.5], [63000, 6.5], [75000, 7.5], [500000, 6.5], [1000000, 5.5], [2000000, 4.5], [3000000, 3.5], [4500000, 2.5], [6000000, 1.5], [7500000, 0.5]].map(([to, pct]) => ({ to, pct })), { to: INF, per: 5000, fee: 25 }] };
const SMAH = { flat: [1000, 200], bands: [{ to: 5000, per: 100, fee: 12 }, { to: 10000, per: 100, fee: 15 }, { to: 20000, per: 500, fee: 75 }, { to: 30000, per: 1000, fee: 100 }, { to: 50000, per: 2000, fee: 100 }, { to: 100000, per: 5000, fee: 150 }, { to: 1100000, per: 10000, fee: 200 }, { to: INF, per: 100000, fee: 1200 }], cap: 300000 };
const SAP = { bands: [{ to: 100, per: 5, fee: 0.6 }, { to: 1000, per: 10, fee: 1.1 }, { to: 10000, per: 100, fee: 7.5 }, { to: 20000, per: 500, fee: 30 }, { to: 30000, per: 1000, fee: 40 }, { to: 50000, per: 2000, fee: 60 }, { to: 100000, per: 4000, fee: 80 }, { to: INF, per: 10000, fee: 100 }] };
const SUP = { bands: [{ to: 100, per: 5, fee: 0.5 }, { to: 300, per: 10, fee: 1.25 }, { to: 500, per: 10, fee: 1.5 }, { to: 1000, per: 10, fee: 2.25 }, { to: 5000, per: 100, fee: 12 }, { to: 10000, per: 200, fee: 20 }, { to: INF, per: 500, fee: 37.5 }] };
const COURT_FEES = {
  'Andaman and Nicobar Islands': { act: 'Court-fees (Andaman and Nicobar Islands Amendment) Regulation, 1957', status: 'unconfirmed', note: 'Maximum fee Rs 10,000.' },
  'Andhra Pradesh': { act: 'Andhra Pradesh Court-fees and Suits Valuation Act, 1956, Sch. I Art. 1(c)', status: 'published', s: SAP },
  'Arunachal Pradesh': { act: 'Arunachal Pradesh Court Fees Act, 2023', status: 'unconfirmed', note: 'Published tables disagree with the Act\'s own table. Maximum fee Rs 11,000.' },
  'Assam': { act: 'Court-fees Act, 1870 as amended by Assam (1972), Sch. I Art. 1', status: 'partial', from: 50000, s: { from: 50000, base: 2319.10, bands: [{ to: INF, per: 5000, fee: 41.25 }], cap: 11000 }, note: 'Built in for Rs 50,000 and above. Maximum fee Rs 11,000.' },
  'Bihar': { act: 'Court-fees Act, 1870 as amended by Bihar', status: 'unconfirmed', note: 'Published tables follow two different amendments (1995: maximum Rs 50,000; 2008: maximum Rs 3,00,000). Please confirm with the court.' },
  'Chandigarh': { act: 'Court-fees Act, 1870 (as applied by the Punjab & Haryana High Court)', status: 'published', s: SPUNJAB, src: SRC.pb },
  'Chhattisgarh': { act: 'Court-fees Act, 1870 as amended by Chhattisgarh, Sch. I Art. 1-A', status: 'published', s: { bands: [{ to: 10000, pct: 10 }, { to: 500000, pct: 12 }, { to: 1000000, pct: 6 }, { to: INF, pct: 3 }], min: 1 }, note: 'Published tables only; an official copy was not available.' },
  'Dadra and Nagar Haveli and Daman and Diu': { act: 'Court-fees Act, 1870, Sch. I Art. 1', status: 'checked', s: S1870, src: SRC.c1870 },
  'Delhi': { act: 'Court-fees Act, 1870 as in force in Delhi, Sch. I Art. 1 (the 2012 Delhi amendment is not in force)', status: 'published', s: SPUNJAB },
  'Goa': { act: 'Goa Court-Fees Act, 2024, Sch. I Art. 1', status: 'published', s: SMAH },
  'Gujarat': { act: 'Gujarat Court-fees Act, 2004, Sch. I', status: 'partial', from: 100000, s: { from: 100000, base: 5950, bands: [{ to: 1000000, per: 10000, fee: 200 }, { to: 2000000, per: 100000, fee: 1200 }, { to: INF, per: 100000, fee: 500 }], cap: 75000 }, note: 'Built in for Rs 1 lakh and above (matches the district court ready reckoner). Maximum fee Rs 75,000.' },
  'Haryana': { act: 'Court-fees Act, 1870 as amended by Haryana Act 16 of 2009, Sch. I', status: 'published', s: SHAR },
  'Himachal Pradesh': { act: 'Himachal Pradesh Court Fees Act, 1968, Sch. I', status: 'partial', from: 100000, s: { from: 100000, base: 3560, bands: [{ to: INF, per: 10000, fee: 100 }] }, note: 'Built in for Rs 1 lakh and above.' },
  'Jammu and Kashmir': { act: 'Court-fees Act, 1870 (central Act, since 31 Oct 2019), Sch. I Art. 1', status: 'checked', s: S1870, src: SRC.c1870 },
  'Jharkhand': { act: 'Court Fees (Jharkhand Amendment) Act, 2022, Sch. I', status: 'published', s: { bands: [{ to: 30000, pct: 15 }, { to: 50000, pct: 10, base: 4500 }, { to: 2000000, pct: 3, base: 6500 }, { to: 10000000, pct: 0.5, base: 65500 }, { to: INF, pct: 0.3, base: 105500 }], cap: 300000 } },
  'Karnataka': { act: 'Karnataka Court-fees and Suits Valuation Act, 1958, Sch. I Art. 1', status: 'published', s: SKAR },
  'Kerala': { act: 'Kerala Court-fees and Suits Valuation Act, 1959, Sch. I Art. 1', status: 'published', s: { flat: [100, 4], bands: [{ to: 15000, per: 100, fee: 4 }, { to: 50000, per: 100, fee: 8 }, { to: 1000000, per: 100, fee: 10 }, { to: 10000000, per: 100, fee: 8 }, { to: INF, per: 100, fee: 1 }] }, note: 'Kerala also levies extra fees (for example the advocates\' welfare fund) that are not included.' },
  'Ladakh': { act: 'Court-fees Act, 1870 (central Act, since 31 Oct 2019), Sch. I Art. 1', status: 'checked', s: S1870, src: SRC.c1870 },
  'Lakshadweep': { act: 'Court-fees Act, 1870, Sch. I Art. 1', status: 'checked', s: S1870, src: SRC.c1870 },
  'Madhya Pradesh': { act: 'Court-fees Act, 1870 as amended by M.P. Act 6 of 2008, Sch. I Art. 1-A', status: 'published', s: { bands: [{ to: 500000, pct: 12 }, { to: 1000000, pct: 7 }, { to: INF, pct: 3 }], min: 100, cap: 150000 } },
  'Maharashtra': { act: 'Maharashtra Court-fees Act, 1959, Sch. I Art. 1 (text as on 9 May 2024)', status: 'checked', s: SMAH, src: SRC.mh },
  'Manipur': { act: 'Court Fees (Manipur Amendment) Act, 2021, Sch. I Art. 1', status: 'published', s: { bands: [{ to: 100, per: 5, fee: 1.5 }, { to: 150, per: 10, fee: 5.25 }, { to: 1000, per: 10, fee: 3.6 }, { to: 7500, per: 100, fee: 22.5 }, { to: 10000, per: 250, fee: 45 }, { to: 20000, per: 500, fee: 67.5 }, { to: 50000, per: 1000, fee: 90 }, { to: INF, per: 5000, fee: 112.5 }], cap: 11000 } },
  'Meghalaya': { act: 'Court-fees Act, 1870 as amended by Meghalaya (1993)', status: 'unconfirmed', note: 'Maximum fee Rs 11,000.' },
  'Mizoram': { act: 'Court-fees Act, 1870 as amended by Mizoram, Sch. I Art. 1', status: 'partial', upto: 7500000, s: { bands: [...[[15000, 2.5], [27000, 3.5], [39000, 4.5], [51000, 5.5], [63000, 6.5], [75000, 7.5], [500000, 6.5], [1000000, 5.5], [2000000, 4.5], [3000000, 3.5], [4500000, 2.5], [6000000, 1.5], [7500000, 1]].map(([to, pct]) => ({ to, pct }))] }, note: 'Built in up to Rs 75 lakh.' },
  'Nagaland': { act: 'Court-fees Act, 1870 as amended by Nagaland', status: 'unconfirmed' },
  'Odisha': { act: 'Court-fees Act, 1870 as amended by Odisha, plus 50% surcharge', status: 'partial', from: 100000, s: { from: 100000, base: 4185, bands: [{ to: INF, per: 5000, fee: 150 }] }, note: 'Built in for Rs 1 lakh and above, surcharge included.' },
  'Puducherry': { act: 'Puducherry Court-fees and Suits Valuation Act, 1972, Sch. I Art. 1', status: 'published', s: { flat: [5, 0.4], bands: [{ to: 100, per: 5, fee: 0.4 }, { to: INF, per: 10, fee: 0.75 }] } },
  'Punjab': { act: 'Court-fees Act, 1870 (un-amended, as applied by the Punjab & Haryana High Court; the 2009 Punjab schedules are stayed)', status: 'published', s: SPUNJAB, src: SRC.pb },
  'Rajasthan': { act: 'Rajasthan Court Fees and Suits Valuation Act, 1961, Sch. I Art. 1 (as substituted by Act 4 of 2007)', status: 'checked', s: SRAJ, src: SRC.rj, note: 'A part of a rupee is rounded up to the next rupee.' },
  'Sikkim': { act: 'Sikkim Court Fees and Stamps on Documents (Amendment) Act, 2013', status: 'published', whole: [[300000, 1], [600000, 1.25], [1000000, 1.5], [1500000, 1.75], [2500000, 2], [4000000, 2.25], [6000000, 2.5], [10000000, 2.75], [INF, 3]], note: 'One published table only. The rate applies to the whole value.' },
  'Tamil Nadu': { act: 'Tamil Nadu Court-fees and Suits Valuation Act, 1955, Sch. I Art. 1 (as substituted in 2017)', status: 'checked', s: { bands: [{ to: INF, pct: 3 }], roundUp: true }, src: SRC.tn, note: 'Three per cent of the value; a part of a rupee counts as one rupee.' },
  'Telangana': { act: 'Telangana (A.P.) Court-fees and Suits Valuation Act, 1956, Sch. I Art. 1(c)', status: 'published', s: SAP },
  'Tripura': { act: 'Court-fees Act, 1870 as extended to Tripura, Sch. I Art. 1', status: 'published', s: { bands: [{ to: 100, per: 5, fee: 0.5 }, { to: 150, per: 10, fee: 1.75 }, { to: 1000, per: 10, fee: 1.2 }, { to: 7500, per: 100, fee: 7.5 }, { to: 10000, per: 250, fee: 15 }, { to: 20000, per: 500, fee: 22.5 }, { to: 50000, per: 1000, fee: 30 }, { to: INF, per: 5000, fee: 37.5 }], cap: 10000 } },
  'Uttar Pradesh': { act: 'Court-fees Act, 1870 as amended in Uttar Pradesh, Sch. I Art. 1', status: 'published', s: SUP },
  'Uttarakhand': { act: 'Court-fees Act, 1870 as amended in Uttar Pradesh (applies in Uttarakhand), Sch. I Art. 1', status: 'published', s: SUP },
  'West Bengal': { act: 'West Bengal Court-fees Act, 1970, Sch. I Art. 1 (as amended 2002)', status: 'published', s: { bands: [{ to: 1000, per: 100, fee: 10 }, { to: 7500, per: 100, fee: 8 }, { to: 10000, per: 250, fee: 16 }, { to: 20000, per: 500, fee: 30 }, { to: 50000, per: 1000, fee: 50 }, { to: 100000, per: 5000, fee: 350 }, { to: 200000, per: 5000, fee: 370 }, { to: 300000, per: 5000, fee: 210 }, { to: INF, per: 10000, fee: 100 }], cap: 50000 } },
};
/* work out the ad valorem fee; returns { fee, rows[] } or { error } */
function courtFee(state, value) {
  const c = COURT_FEES[state]; const v = Number(value);
  if (!c) return { error: 'Choose the State or UT.' };
  if (!(v > 0)) return { error: 'Enter the value of the suit or appeal.' };
  if (c.status === 'unconfirmed') return { error: `The fee table for ${state} is not built in yet. ${c.note || ''}`, act: c.act };
  if (c.from && v < c.from) return { error: `For ${state}, Mitakshara has the table for ${money(c.from)} and above only. For smaller values please check the court's fee chart.`, act: c.act };
  if (c.upto && v > c.upto) return { error: `For ${state}, Mitakshara has the table up to ${money(c.upto)} only. Please check the court's fee chart.`, act: c.act };
  const rows = [];
  if (c.whole) { const [to, pct] = c.whole.find(([t]) => v <= t); const fee = v * pct / 100; rows.push([`${pct}% of the whole value (slab up to ${to === INF ? 'any value' : money(to)})`, fee]); return { fee: round2(fee), rows, act: c.act }; }
  const s = c.s; let fee = 0, at = 0;
  if (s.from) { fee = s.base; at = s.from; rows.push([`Fee at ${money(s.from)} (from the table)`, s.base]); }
  if (s.flat && v > 0) { const part = Math.min(v, s.flat[0]); fee += s.flat[1]; at = s.flat[0]; rows.push([`Up to ${money(s.flat[0])}`, s.flat[1]]); if (v <= part) at = v; }
  for (const b of s.bands) {
    if (v <= at) break;
    if (b.to <= at) continue;
    if (b.base !== undefined) fee = b.base;
    const part = Math.min(v, b.to) - at; if (part <= 0) continue;
    const add = b.pct !== undefined ? part * b.pct / 100 : Math.ceil(part / b.per - 1e-9) * b.fee;
    rows.push([b.pct !== undefined ? `${b.pct}% on ${money(part)} (${money(at)} to ${b.to === INF ? 'more' : money(Math.min(v, b.to))})` : `${money(b.fee)} for every ${money(b.per)} or part on ${money(part)} (${Math.ceil(part / b.per - 1e-9)} × ${money(b.fee)})`, add]);
    fee += add; at = Math.min(v, b.to);
  }
  if (s.min && fee < s.min) { rows.push([`Minimum fee`, s.min - fee]); fee = s.min; }
  let capped = false; if (s.cap && fee > s.cap) { fee = s.cap; capped = true; }
  if (s.roundUp) fee = Math.ceil(fee - 1e-9);
  return { fee: round2(fee), rows, capped, cap: s.cap, act: c.act };
}
const round2 = x => Math.round(x * 100) / 100;
const money2 = x => '₹' + Number(x).toLocaleString('en-IN', { minimumFractionDigits: Number(x) % 1 ? 2 : 0, maximumFractionDigits: 2 });

/* ---- stamp duty on property transfer (sale/conveyance): starting rates, editable by the lawyer ---- */
const STAMP_DEFAULTS = {
  'Andhra Pradesh': { men: 5, women: 5, extra: 1.5, extraName: 'transfer duty', reg: 1 },
  'Delhi': { men: 6, women: 4, reg: 1, note: 'Plus Rs 100 pasting fee.' },
  'Gujarat': { men: 4.9, women: 4.9, reg: 1, note: 'Registration fee is waived for women buyers.' },
  'Haryana': { men: 7, women: 5, joint: 6, reg: '', note: 'Urban rates (rural: 5% / 3% / 4%). Registration fee is a fixed slab.' },
  'Kerala': { men: 8, women: 8, reg: 2 },
  'Maharashtra': { men: 6, women: 5, reg: 1, note: 'Mumbai rate shown (includes 1% metro cess). Registration capped at Rs 30,000.' },
  'Punjab': { men: 7, women: 5, joint: 6, reg: 1, note: 'Registration capped at Rs 2 lakh.' },
  'Rajasthan': { men: 6, women: 5, reg: 1, note: 'Rajasthan also adds surcharges on the stamp duty (revised Feb 2026). Add the current surcharge in "Extra".' },
  'Tamil Nadu': { men: 7, women: 7, reg: 2 },
  'Telangana': { men: 4, women: 4, extra: 1.5, extraName: 'transfer duty', reg: 0.5 },
  'Uttar Pradesh': { men: 7, women: 6, reg: 1, note: 'Women\'s rate applies up to a limit set by the State.' },
  'West Bengal': { men: 6, women: 6, reg: 1, note: '7% above Rs 1 crore in corporation areas; lower outside corporations.' },
};
const STAMP_INSTRUMENTS = ['Sale deed / conveyance', 'Gift deed', 'Agreement to sell', 'Lease deed', 'Mortgage deed', 'General power of attorney', 'Special power of attorney', 'Partnership deed', 'Affidavit', 'Indemnity bond', 'Agreement (general)', 'Will'];

/* ---- limitation: the periods most used (Limitation Act, 1963 Schedule, and special Acts) ---- */
const LIMITATION = [
  // [group, what, period { d: days | m: months | y: years }, from, law, notes]
  ['Appeals and revisions (civil)', 'First appeal / appeal from order to the High Court (CPC)', { d: 90 }, 'Date of the decree or order', 'Limitation Act, Sch. Art. 116(a)', 'Time to get the certified copy is excluded (s. 12).', true],
  ['Appeals and revisions (civil)', 'Appeal to the District Court / any other court (CPC)', { d: 30 }, 'Date of the decree or order', 'Limitation Act, Art. 116(b)', 'Time to get the certified copy is excluded (s. 12).', true],
  ['Appeals and revisions (civil)', 'Second appeal (s. 100 CPC) to the High Court', { d: 90 }, 'Date of the decree', 'Limitation Act, Art. 116(a)', 'Copy time excluded.', true],
  ['Appeals and revisions (civil)', 'Letters Patent / intra-court appeal', { d: 30 }, 'Date of the decree or order', 'Limitation Act, Art. 117', 'Copy time excluded.', true],
  ['Appeals and revisions (civil)', 'Revision (s. 115 CPC)', { d: 90 }, 'Date of the decree or order', 'Limitation Act, Art. 131', 'Copy time excluded.', true],
  ['Appeals and revisions (civil)', 'Review of judgment (except Supreme Court)', { d: 30 }, 'Date of the decree or order', 'Limitation Act, Art. 124', 'Copy time excluded.', true],
  ['Appeals and revisions (civil)', 'Special Leave Petition to the Supreme Court', { d: 90 }, 'Date of the High Court judgment', 'Supreme Court Rules, 2013, Order XXII', 'Copy time excluded.', true],
  ['Applications in suits', 'Set aside an ex-parte decree (O. 9 R. 13 CPC)', { d: 30 }, 'Date of the decree, or of knowledge if summons not served', 'Limitation Act, Art. 123', ''],
  ['Applications in suits', 'Restore a suit dismissed in default (O. 9 R. 9 CPC)', { d: 30 }, 'Date of dismissal', 'Limitation Act, Art. 122', ''],
  ['Applications in suits', 'Bring legal heirs on record (O. 22 CPC)', { d: 90 }, 'Date of death', 'Limitation Act, Art. 120', 'Abatement follows; set aside abatement within 60 days (Art. 121).'],
  ['Applications in suits', 'Execution of a decree (other than mandatory injunction)', { y: 12 }, 'Date the decree becomes enforceable', 'Limitation Act, Art. 136', ''],
  ['Criminal', 'Appeal against conviction to the High Court', { d: 60 }, 'Date of the sentence or order', 'Limitation Act, Art. 115(b)(i)', 'Copy time excluded.', true],
  ['Criminal', 'Appeal against conviction to the Sessions Court / other court', { d: 30 }, 'Date of the sentence or order', 'Limitation Act, Art. 115(b)(ii)', 'Copy time excluded.', true],
  ['Criminal', 'Appeal from a sentence of death', { d: 30 }, 'Date of the sentence', 'Limitation Act, Art. 115(a)', 'Copy time excluded.', true],
  ['Criminal', 'Appeal against acquittal by the State (with leave)', { d: 90 }, 'Date of the order of acquittal', 'Limitation Act, Art. 114(a)', 'Copy time excluded.', true],
  ['Criminal', 'Criminal revision', { d: 90 }, 'Date of the order', 'Limitation Act, Art. 131', 'Copy time excluded.', true],
  ['Cheque bounce (s. 138 NI Act)', 'Demand notice to the drawer', { d: 30 }, 'Date the bank\'s return memo is received', 's. 138(b) NI Act', 'The drawer then has 15 days to pay.'],
  ['Cheque bounce (s. 138 NI Act)', 'File the complaint', { m: 1 }, 'Day after the 15 days to pay end (cause of action)', 's. 142(1)(b) NI Act', 'Delay can be condoned for sufficient cause.'],
  ['Family', 'Appeal from a Family Court', { d: 30 }, 'Date of the judgment or order', 's. 19(3) Family Courts Act', 'Copy time excluded.', true],
  ['Family', 'Appeal under s. 28 Hindu Marriage Act', { d: 90 }, 'Date of the decree or order', 's. 28(4) Hindu Marriage Act', 'Copy time excluded.', true],
  ['Consumer', 'Consumer complaint', { y: 2 }, 'Date the cause of action arose', 's. 69 Consumer Protection Act, 2019', ''],
  ['Consumer', 'Appeal to the State Commission', { d: 45 }, 'Date of the District Commission order', 's. 41 Consumer Protection Act, 2019', ''],
  ['Consumer', 'Appeal to the National Commission', { d: 30 }, 'Date of the State Commission order', 's. 51 Consumer Protection Act, 2019', ''],
  ['Arbitration', 'Set aside an arbitral award (s. 34)', { m: 3 }, 'Date the award is received', 's. 34(3) Arbitration Act', 'Court may allow 30 more days for sufficient cause, not beyond.'],
  ['Motor accident', 'MACT claim petition', { m: 6 }, 'Date of the accident', 's. 166(3) Motor Vehicles Act (as amended 2019)', 'Check the latest rulings on this limit.'],
  ['Labour', 'Industrial dispute by a dismissed workman (s. 2A)', { y: 3 }, 'Date of discharge / dismissal', 's. 2A(3) Industrial Disputes Act', ''],
  ['Suits', 'Recovery of money lent / price of goods / services', { y: 3 }, 'Date of the loan or when payment became due', 'Limitation Act, Arts. 14-25', ''],
  ['Suits', 'Suit not otherwise provided for', { y: 3 }, 'When the right to sue accrues', 'Limitation Act, Art. 113', ''],
  ['Suits', 'Specific performance of a contract', { y: 3 }, 'Date fixed for performance, or date of refusal', 'Limitation Act, Art. 54', ''],
  ['Suits', 'Declaration / cancellation of an instrument', { y: 3 }, 'When the right to sue first accrues / facts become known', 'Limitation Act, Arts. 58-59', ''],
  ['Suits', 'Possession of immovable property based on title', { y: 12 }, 'When the defendant\'s possession becomes adverse', 'Limitation Act, Art. 65', ''],
  ['Suits', 'Possession based on previous possession (dispossessed)', { y: 12 }, 'Date of dispossession', 'Limitation Act, Art. 64', ''],
  ['Suits', 'Defamation (libel or slander)', { y: 1 }, 'Date of publication / words spoken', 'Limitation Act, Arts. 75-76', ''],
  ['Suits', 'Malicious prosecution', { y: 1 }, 'Date of acquittal / prosecution ends', 'Limitation Act, Art. 74', ''],
  ['Suits', 'Redemption of a mortgage', { y: 30 }, 'When the right to redeem accrues', 'Limitation Act, Art. 61', ''],
];
function addPeriod(iso, p) {
  const d = new Date(iso + 'T00:00:00');
  if (p.d) { d.setDate(d.getDate() + p.d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  const months = (p.m || 0) + (p.y || 0) * 12; const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + months); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/* last date: the start day is not counted (s. 12(1)); copy time excluded (s. 12(2)); if the court is closed, next working day (s. 4) */
function limitationDate({ from, period, copyApplied, copyReady, closed }) {
  const dayIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let last = addPeriod(from, period); const steps = [`Counted from the day after ${fd(from)}: ${period.d ? period.d + ' days' : period.m ? period.m + ' month' + (period.m > 1 ? 's' : '') : period.y + ' year' + (period.y > 1 ? 's' : '')} → ${fd(last)}`];
  if (copyApplied && copyReady && copyReady >= copyApplied) {
    const ex = Math.round((new Date(copyReady + 'T12:00:00') - new Date(copyApplied + 'T12:00:00')) / 864e5) + 1;
    const d = new Date(last + 'T00:00:00'); d.setDate(d.getDate() + ex); last = dayIso(d);
    steps.push(`Certified copy time excluded: ${ex} day${ex === 1 ? '' : 's'} (${fd(copyApplied)} to ${fd(copyReady)}) → ${fd(last)}`);
  }
  let shifted = 0; const d = new Date(last + 'T00:00:00');
  while (closed && closed(dayIso(d)) && shifted < 60) { d.setDate(d.getDate() + 1); shifted++; }
  if (shifted) { const nl = dayIso(d); steps.push(`${fd(last)} is a court holiday / Sunday, so it can be filed on the next working day (s. 4) → ${fd(nl)}`); last = nl; }
  return { last, steps };
}
if (typeof module !== 'undefined') module.exports = { COURT_FEES, courtFee, LIMITATION, limitationDate, addPeriod };
