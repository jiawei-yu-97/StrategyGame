window.models = window.models || {};
window.models['ONTARIO 49'] = {
  pick: {count: 6, max: 49},
  source: 'https://www.olg.ca/en/lottery/play-ontario-49-encore/odds-and-payouts.html',
  note: 'One selection. Top two prizes assume no split.',
  tiers: [
    ['6/6', 1/13983816, 2000000], ['5/6 + Bonus', 1/2330636, 50000],
    ['5/6', 1/55492, 500], ['4/6', 1/1033, 50],
    ['3/6', 1/56.7, 10], ['2/6 + Bonus', 1/81.2, 3],
    ['2/6 free play', 1/8.3, 0]
  ]
};
window.models['LOTTARIO'] = {
  pick: {count: 6, max: 45, lines: 2},
  source: 'https://www.olg.ca/en/lottery/play-lottario-encore/odds-and-payouts.html',
  note: 'Two selections. Jackpot assumes no split. Early Bird defaults to a $200 share of $50,000. Enter zero in Advanced if ineligible.',
  tiers: [
    ['6/6', 1/4072530, 250000], ['5/6 + Bonus', 1/678755, 10000],
    ['5/6', 1/17862, 500], ['4/6 + Bonus', 1/7145, 30],
    ['4/6', 1/386, 10], ['3/6 + Bonus', 1/290, 5],
    ['3/6', 1/24.1, 4], ['0/6 + Bonus free play', 1/8.1, 0],
    ['Early Bird 4/4', 1/4967, 200]
  ]
};
const lottario = window.models['LOTTARIO'];
lottario.inputs = [['Jackpot ($)', lottario.tiers[0][2], 250000]];
lottario.advanced = [['Early Bird share ($)', lottario.tiers.at(-1)[2], 0, 50000, {integer: false}]];
lottario.compute = ([jackpot, earlyBird]) => {
  const tiers = lottario.tiers.map(tier => tier.slice());
  tiers[0][2] = jackpot;
  tiers.at(-1)[2] = earlyBird;
  if(earlyBird === 0)tiers.at(-1)[1] = 0;
  return tiers;
};
window.models['ENCORE'] = {
  pick: {digits: 7},
  pickNote: 'Sample number. OLG assigns ENCORE numbers at purchase.',
  source: 'https://www.olg.ca/en/lottery/play-encore/odds-and-payouts.html',
  note: 'Add-on only. Cost excludes the host ticket. Combined matches are separate tiers.',
  tiers: [
    ['All 7', 1/10000000, 1000000], ['Last 6', 1/1111111, 100000],
    ['Last 5', 1/111111, 1000], ['Last 4', 1/11223, 100],
    ['Last 3', 1/1122, 10], ['Last 2', 1/112, 5], ['Last 1', 1/11.22, 2],
    ['First 6', 1/1111111, 10000], ['First 5', 1/123457, 500],
    ['First 4', 1/12346, 50], ['First 3', 1/1235, 10], ['First 2', 1/123.46, 5],
    ['First 5 + Last 1', 1/1111111, 502], ['First 4 + Last 2', 1/1111111, 55],
    ['First 4 + Last 1', 1/123457, 52], ['First 3 + Last 3', 1/1111111, 20],
    ['First 3 + Last 2', 1/123457, 15], ['First 3 + Last 1', 1/12346, 12],
    ['First 2 + Last 4', 1/1111111, 105], ['First 2 + Last 3', 1/123457, 15],
    ['First 2 + Last 2', 1/12346, 10], ['First 2 + Last 1', 1/1235, 7]
  ]
};
