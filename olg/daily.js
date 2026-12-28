(function () {
  'use strict';
  const models = window.models = window.models || {};
  const choose = (n, k) => {
    if (k < 0 || k > n) return 0;
    let value = 1;
    for (let i = 1; i <= Math.min(k, n - k); i++) value *= (n - i + 1) / i;
    return value;
  };
  const kenoPrizes = {
    2: [[2, 7]], 3: [[3, 25]], 4: [[4, 100]],
    5: [[5, 250], [4, 5]], 6: [[6, 1000], [5, 25]],
    7: [[7, 5000], [6, 50], [5, 5]],
    8: [[8, 25000], [7, 200], [6, 10]],
    9: [[9, 50000], [8, 1000], [7, 100], [6, 5]],
    10: [[10, 250000], [9, 5000], [8, 200], [7, 25], [0, 2]]
  };
  const kenoVariants = {};
  const kenoMax = 70;
  for (const [pick, prizes] of Object.entries(kenoPrizes)) {
    const n = Number(pick);
    kenoVariants[`${pick} Pick`] = {
      pick: {count: n, max: kenoMax},
      tiers: prizes.map(([match, prize]) => [`Match ${match}`, choose(20, match) * choose(50, n - match) / choose(kenoMax, n), prize]),
      note: `$1 per selection; choose ${pick} numbers. Prizes may be reduced if a prize category exceeds OLG's per-draw limit.`
    };
  }
  models['DAILY KENO'] = {
    source: 'https://www.olg.ca/content/dam/olg/web/product/rules-game-conditions/daily-keno-game-conditions.pdf',
    note: 'One $1 selection per draw; match probabilities are calculated from 20 numbers drawn from 70. ENCORE is excluded.',
    tiers: kenoVariants['2 Pick'].tiers,
    variants: kenoVariants
  };
  models['PICK-2'] = {
    pick: {digits: 2},
    source: 'https://www.olg.ca/en/lottery/play-pick-2/past-results.html',
    note: '$2 per selection; the first-digit prize excludes an exact match. ENCORE is excluded.',
    tiers: [['Both digits', 1 / 100, 99], ['First digit only', 9 / 100, 2]]
  };
  const pick3Note = '$1 per selection. Actual prizes depend on the pool and winning shares. The default illustrates a 50% payout with evenly distributed wagers. Enter a different prize estimate in Advanced. ENCORE excluded.';
  const pick3Variants = {
    'Straight': { tiers: [['Exact order', 1 / 1000, 500]], note: pick3Note },
    '3-way Box (two identical)': { pick: {groups: [2, 1]}, tiers: [['Any order', 3 / 1000, 500 / 3]], note: pick3Note },
    '6-way Box (three distinct)': { pick: {groups: [1, 1, 1]}, tiers: [['Any order', 6 / 1000, 500 / 6]], note: pick3Note }
  };
  for (const variant of Object.values(pick3Variants)) {
    const [label, chance, prize] = variant.tiers[0];
    variant.advanced = [['Estimated prize ($)', Math.round(prize * 100) / 100, 0, 1e12, {integer: false}]];
    variant.compute = ([estimatedPrize]) => [[label, chance, estimatedPrize]];
  }
  models['PICK-3'] = {
    pick: {digits: 3},
    source: 'https://www.olg.ca/en/lottery/play-pick-3/past-results.html',
    note: pick3Note, tiers: pick3Variants.Straight.tiers, variants: pick3Variants
  };
  const pick4Note = '$1 per selection. Prizes may be reduced if total draw prizes exceed $2 million; ENCORE excluded.';
  const pick4Variants = {};
  for (const [label, ways, prize, groups] of [['Straight', 1, 5000], ['4-way Box', 4, 1250, [3, 1]], ['6-way Box', 6, 800, [2, 2]], ['12-way Box', 12, 400, [2, 1, 1]], ['24-way Box', 24, 200, [1, 1, 1, 1]]]) {
    pick4Variants[label] = { pick: {groups}, tiers: [[label, ways / 10000, prize]], note: pick4Note };
  }
  models['PICK-4'] = {
    pick: {digits: 4},
    source: 'https://www.olg.ca/en/lottery/play-pick-4/past-results.html',
    note: pick4Note, tiers: pick4Variants.Straight.tiers, variants: pick4Variants
  };
  const cashData = {
    2: [[10,30.39],[14,71.43],[20,107.14],[30,187.50],[40,294.12],[50,937.50],[100,2624.99],[200,5000],[500,20000]],
    5: [[25,30.96],[35,75],[50,107.14],[75,172.41],[100,254.24],[125,769.23],[250,2500],[500,4687.50],[1250,20000]],
    10: [[50,31.88],[70,75],[100,107.14],[150,162.16],[200,238.10],[250,697.67],[500,1875],[1000,3947.37],[2500,20000]],
    20: [[100,32],[140,83.33],[200,114.50],[300,147.06],[400,204.08],[500,500],[1000,1500],[2000,3750],[5000,20000]]
  };
  const cashVariants = {};
  for (const [wager, payouts] of Object.entries(cashData)) {
    cashVariants[`$${wager} per POP`] = {
      price: Number(wager),
      tiers: payouts.map(([prize, odds]) => [`$${prize.toLocaleString('en-CA')} prize`, 1 / odds, prize]),
      note: `One POP and one draw, $${wager} wager. Odds are OLG's rounded published figures; the potential prize is randomly assigned when purchased.`
    };
  }
  models['CASH POP'] = {
    pick: {count: 1, max: 15},
    source: 'https://www.olg.ca/en/lottery/game-conditions/cash-pop.html',
    note: 'One $2 POP per draw. Odds use OLG’s rounded published figures; the potential prize is randomly assigned when purchased.',
    tiers: cashVariants['$2 per POP'].tiers, variants: cashVariants
  };
})();
