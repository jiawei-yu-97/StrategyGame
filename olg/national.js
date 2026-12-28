(() => {
  window.models = window.models || {};
  const choose = (n, k) => {
    let x = 1;
    for (let i = 1; i <= k; i++) x = x * (n - i + 1) / i;
    return x;
  };
  const maxPick = {count: 7, max: 52, lines: 4};
  const classicPick = {count: 6, max: 49};
  const grandPick = {count: 5, max: 49, extra: 7};
  const maxTotal = choose(maxPick.max, maxPick.count);
  const max = (matched, bonus) => maxPick.lines * choose(7, matched) * (bonus ? choose(44, 6 - matched) : choose(44, 7 - matched)) / maxTotal;
  const classicTotal = choose(classicPick.max, classicPick.count);
  const classic = (matched, bonus) => choose(6, matched) * (bonus ? choose(42, 5 - matched) : choose(42, 6 - matched)) / classicTotal;
  const grandTotal = choose(grandPick.max, grandPick.count) * grandPick.extra;
  const grand = (matched, hasGrand) => choose(5, matched) * choose(44, 5 - matched) * (hasGrand ? 1 : 6) / grandTotal;

  window.models['LOTTO MAX'] = {
    pick: maxPick,
    source: 'https://www.olg.ca/en/lottery/game-conditions/lotto-max.html',
    note: 'Four selections. Main prizes assume no split, with pool shares estimated from OLG allocations. Standard MAXPLUS adds one draw per $1 million of jackpot. At $50 million or more, enter the announced MAXMILLIONS count in Advanced to include it in the return estimate.',
    tiers: [
      ['7/7 jackpot', max(7, false), 10000000],
      ['6/7 + bonus', max(6, true), 150000],
      ['6/7', max(6, false), 5000],
      ['5/7 + bonus', max(5, true), 1000],
      ['5/7', max(5, false), 100],
      ['4/7 + bonus', max(4, true), 50],
      ['4/7', max(4, false), 20],
      ['3/7 + bonus', max(3, true), 20],
      ['3/7 free play', max(3, false), 0],
      ['MAXPLUS', maxPick.lines / maxTotal, 100000],
      ['MAXMILLIONS', maxPick.lines / maxTotal, 1000000]
    ]
  };
  const maxModel = window.models['LOTTO MAX'];
  // OLG allocates $1.19 per play to lower tiers, counting replays at $2.88.
  const fund=1.19-max(4,false)*20-max(3,true)*20-max(3,false)*2.88;
  [0.185,0.1885,0.1225,0.275,0.229].forEach((share,i)=>{
    const tier=maxModel.tiers[i+1];
    tier[2]=Math.round(fund*share/tier[1]*100)/100;
  });
  maxModel.inputs = [['Jackpot ($)', maxModel.tiers[0][2], maxModel.tiers[0][2], 90000000]];
  maxModel.advanced = [
    ['Extra MAXPLUS draws', 0, 0, 1000],
    ['MAXPLUS prize per draw ($)', maxModel.tiers[9][2], maxModel.tiers[9][2]],
    ['Announced MAXMILLIONS draws', undefined, 0, 1000, {optional: true}]
  ];
  maxModel.compute = ([jackpot, extraPlus, plusPrize, millions]) => {
    const plus = Math.floor(jackpot / 1000000) + extraPlus;
    const millionsCount = jackpot >= 50000000 ? millions : 0;
    const tiers = maxModel.tiers.map(tier => tier.slice());
    tiers[0][2] = jackpot;
    tiers[9] = [`MAXPLUS · ${plus} draws`, tiers[0][1] * plus, plusPrize, true];
    tiers[10] = [
      `MAXMILLIONS · ${millionsCount === undefined ? 'count unknown' : millionsCount + ' draws'}`,
      tiers[0][1] * (millionsCount ?? 0), tiers[10][2], true
    ];
    return tiers;
  };

  window.models['LOTTO 6/49'] = {
    pick: classicPick,
    pickNote: 'Classic Draw numbers. OLG assigns the Gold Ball number at purchase.',
    source: 'https://www.olg.ca/en/lottery/play-lotto-649-encore/odds-and-payouts.html',
    note: 'Classic prizes use sample shares. The Gold Ball jackpot sets the number of balls remaining. Gold Ball odds default to 5 million issued plays, adjustable in Advanced.',
    tiers: [
      ['6/6 classic jackpot', classic(6, false), 5000000],
      ['5/6 + bonus', classic(5, true), 100000],
      ['5/6', classic(5, false), 2000],
      ['4/6', classic(4, false) + classic(4, true), 100],
      ['3/6', classic(3, false) + classic(3, true), 10],
      ['2/6 + bonus', classic(2, true), 5],
      ['2/6 free play', classic(2, false), 0],
      ['Gold Ball: white ball', 29 / (30 * 5000000), 1000000],
      ['Gold Ball: jackpot', 1 / (30 * 5000000), 10000000]
    ]
  };
  const classicModel = window.models['LOTTO 6/49'];
  const goldJackpots = Array.from({length: 30}, (_, i) => classicModel.tiers[8][2] + i * 2000000);
  classicModel.inputs = [['Gold Ball jackpot ($)', goldJackpots[0], 0, 0, {choices: goldJackpots}]];
  classicModel.advanced = [['Gold Ball issued plays', 5000000, 1, 1000000000]];
  classicModel.compute = ([jackpot, sales]) => {
    const balls = goldJackpots.length - goldJackpots.indexOf(jackpot);
    const tiers = classicModel.tiers.map(tier => tier.slice());
    tiers[7][1] = (balls - 1) / (balls * sales);
    tiers[8][1] = 1 / (balls * sales);
    tiers[8][2] = jackpot;
    return tiers;
  };

  window.models['DAILY GRAND'] = {
    pick: grandPick,
    source: 'https://www.olg.ca/en/lottery/play-daily-grand-encore/past-results.html',
    note: 'Top prizes use lump sums before sharing.',
    tiers: [
      ['5/5 + Grand', grand(5, true), 7000000],
      ['5/5', grand(5, false), 500000],
      ['4/5 + Grand', grand(4, true), 1000],
      ['4/5', grand(4, false), 500],
      ['3/5 + Grand', grand(3, true), 100],
      ['3/5', grand(3, false), 20],
      ['2/5 + Grand', grand(2, true), 10],
      ['1/5 + Grand', grand(1, true), 4],
      ['0/5 + Grand free play', grand(0, true), 0]
    ]
  };
})();
