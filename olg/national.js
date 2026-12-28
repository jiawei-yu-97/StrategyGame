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
    source: 'https://www.olg.ca/en/frequently-asked-questions/lottery-games/lotto-max.html',
    note: 'Four selections. Main prizes assume no split and pool shares estimated from OLG allocations. Extra draws use the entered counts and prize per draw.',
    tiers: [
      ['7/7 jackpot', max(7, false), 10000000, true],
      ['6/7 + bonus', max(6, true), 150000, true],
      ['6/7', max(6, false), 5000, true],
      ['5/7 + bonus', max(5, true), 1000, true],
      ['5/7', max(5, false), 100, true],
      ['4/7 + bonus', max(4, true), 50, true],
      ['4/7', max(4, false), 20, false],
      ['3/7 + bonus', max(3, true), 20, false],
      ['3/7 free play', max(3, false), 0, true],
      ['MAXPLUS', maxPick.lines / maxTotal, 1000000, true],
      ['MAXMILLIONS', maxPick.lines / maxTotal, 0, true]
    ]
  };
  const maxModel = window.models['LOTTO MAX'];
  // OLG allocates $1.19 per play to lower tiers, counting replays at $2.88.
  const fund=1.19-max(4,false)*20-max(3,true)*20-max(3,false)*2.88;
  [0.185,0.1885,0.1225,0.275,0.229].forEach((share,i)=>{
    const tier=maxModel.tiers[i+1];
    tier[2]=Math.round(fund*share/tier[1]*100)/100;
  });
  maxModel.inputs = [['MAXPLUS draws', 10, 0, 90], ['MAXMILLIONS draws', 0, 0, 1000]];
  maxModel.compute = ([plus, millions]) => maxModel.tiers.map((tier, i) => i === 9 ? [tier[0], maxPick.lines * plus / maxTotal, 100000, true] : i === 10 ? [tier[0], maxPick.lines * millions / maxTotal, 1000000, true] : tier.slice());
  maxModel.tiers = maxModel.compute([10, 0]);

  window.models['LOTTO 6/49'] = {
    pick: classicPick,
    pickNote: 'Classic Draw numbers. OLG assigns the Gold Ball number at purchase.',
    source: 'https://www.olg.ca/en/lottery/play-lotto-649-encore/odds-and-payouts.html',
    note: 'Classic prizes assume sample shares. Gold Ball defaults to 5M plays and a new cycle.',
    tiers: [
      ['6/6 classic jackpot', classic(6, false), 5000000, true],
      ['5/6 + bonus', classic(5, true), 100000, true],
      ['5/6', classic(5, false), 2000, true],
      ['4/6', classic(4, false) + classic(4, true), 100, true],
      ['3/6', classic(3, false) + classic(3, true), 10, false],
      ['2/6 + bonus', classic(2, true), 5, false],
      ['2/6 free play', classic(2, false), 0, true],
      ['Gold Ball: white ball', 29 / (30 * 5000000), 1000000, true],
      ['Gold Ball: jackpot', 1 / (30 * 5000000), 10000000, true]
    ]
  };
  const classicModel = window.models['LOTTO 6/49'];
  classicModel.inputs = [['Gold Ball issued plays', 5000000, 1, 1000000000], ['Balls remaining', 30, 1, 30], ['Gold Ball jackpot ($)', 10000000, 0, 68000000]];
  classicModel.compute = ([sales, balls, jackpot]) => classicModel.tiers.map((tier, i) => i === 7 ? [tier[0], (balls - 1) / (balls * sales), 1000000, false] : i === 8 ? [tier[0], 1 / (balls * sales), jackpot, false] : tier.slice());

  window.models['DAILY GRAND'] = {
    pick: grandPick,
    source: 'https://www.olg.ca/en/lottery/play-daily-grand-encore/past-results.html',
    note: 'Top prizes use lump sums before sharing. Edit for a split or different annuity value.',
    tiers: [
      ['5/5 + Grand', grand(5, true), 7000000, true],
      ['5/5', grand(5, false), 500000, true],
      ['4/5 + Grand', grand(4, true), 1000, false],
      ['4/5', grand(4, false), 500, false],
      ['3/5 + Grand', grand(3, true), 100, false],
      ['3/5', grand(3, false), 20, false],
      ['2/5 + Grand', grand(2, true), 10, false],
      ['1/5 + Grand', grand(1, true), 4, false],
      ['0/5 + Grand free play', grand(0, true), 0, true]
    ]
  };
})();
