window.models = window.models || {};
window.models['ONTARIO 49'] = {
  pick: {count: 6, max: 49},
  source: 'https://www.olg.ca/en/lottery/play-ontario-49-encore/odds-and-payouts.html',
  note: 'One selection. Top two prizes assume no split. Adjust for sharing.',
  tiers: [
    ['6/6', 1/13983816, 2000000, true], ['5/6 + Bonus', 1/2330636, 50000, true],
    ['5/6', 1/55492, 500, false], ['4/6', 1/1033, 50, false],
    ['3/6', 1/56.7, 10, false], ['2/6 + Bonus', 1/81.2, 3, false],
    ['2/6 free play', 1/8.3, 0, true]
  ]
};
window.models['LOTTARIO'] = {
  pick: {count: 6, max: 45, lines: 2},
  source: 'https://www.olg.ca/en/lottery/play-lottario-encore/odds-and-payouts.html',
  note: 'Two selections. Starting jackpot assumes no split. Early Bird assumes a $200 share of $50,000. Enter zero if ineligible.',
  tiers: [
    ['6/6', 1/4072530, 250000, true], ['5/6 + Bonus', 1/678755, 10000, false],
    ['5/6', 1/17862, 500, false], ['4/6 + Bonus', 1/7145, 30, false],
    ['4/6', 1/386, 10, false], ['3/6 + Bonus', 1/290, 5, false],
    ['3/6', 1/24.1, 4, false], ['0/6 + Bonus free play', 1/8.1, 0, true],
    ['Early Bird 4/4', 1/4967, 200, true]
  ]
};
window.models['ENCORE'] = {
  pick: {digits: 7},
  pickNote: 'Sample number. OLG assigns ENCORE numbers at purchase.',
  source: 'https://www.olg.ca/en/lottery/play-encore/odds-and-payouts.html',
  note: 'Add-on only. Cost excludes the host ticket. Combined matches are separate tiers.',
  tiers: [
    ['All 7', 1/10000000, 1000000, false], ['Last 6', 1/1111111, 100000, false],
    ['Last 5', 1/111111, 1000, false], ['Last 4', 1/11223, 100, false],
    ['Last 3', 1/1122, 10, false], ['Last 2', 1/112, 5, false], ['Last 1', 1/11.22, 2, false],
    ['First 6', 1/1111111, 10000, false], ['First 5', 1/123457, 500, false],
    ['First 4', 1/12346, 50, false], ['First 3', 1/1235, 10, false], ['First 2', 1/123.46, 5, false],
    ['First 5 + Last 1', 1/1111111, 502, false], ['First 4 + Last 2', 1/1111111, 55, false],
    ['First 4 + Last 1', 1/123457, 52, false], ['First 3 + Last 3', 1/1111111, 20, false],
    ['First 3 + Last 2', 1/123457, 15, false], ['First 3 + Last 1', 1/12346, 12, false],
    ['First 2 + Last 4', 1/1111111, 105, false], ['First 2 + Last 3', 1/123457, 15, false],
    ['First 2 + Last 2', 1/12346, 10, false], ['First 2 + Last 1', 1/1235, 7, false]
  ]
};
