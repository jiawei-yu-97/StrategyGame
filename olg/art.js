// Decorative illustrations follow the order of window.draws in draw.js.
(() => {
  const art = [
    // A rocket for the biggest dreams.
    `<path fill="#f7c84b" d="M52 64C50 42 67 20 89 12c5 23-3 48-23 59z"/><path fill="#f47f6b" d="M52 56 37 67l18 3m18-5 1 19 11-17"/><circle cx="72" cy="39" r="8" fill="#fff3d9"/><path fill="#f47f6b" d="M54 72c-3 12-12 13-18 16 3-8 5-16 16-19z"/><path d="m31 27 3 7 7 3-7 3-3 7-3-7-7-3 7-3zm72 32 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f7c84b"/>`,
    // Golden ball and numbered companions.
    `<circle cx="72" cy="49" r="31" fill="#f7c84b"/><path d="M54 30c8-8 21-11 31-5" fill="none"/><circle cx="42" cy="70" r="15" fill="#fff3d9"/><circle cx="101" cy="70" r="15" fill="#f47f6b"/><path d="m69 35-8 14h12l-5 13 14-19H70l5-8z" fill="#fff3d9"/><path d="m27 23 2 5 5 2-5 2-2 5-2-5-5-2 5-2zm83 5 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f47f6b"/>`,
    // A sunrise and a daily calendar.
    `<path d="M22 78h96M34 72a36 36 0 0 1 72 0" fill="#f7c84b"/><path d="M70 15v8M30 30l6 6m74-6-6 6M19 56h9m93 0h-9" fill="none"/><rect x="49" y="42" width="42" height="39" rx="5" fill="#fff3d9"/><path d="M49 52h42M59 37v10m22-10v10" fill="none"/><path d="m62 66 6 6 12-13" fill="none" stroke="#f47f6b" stroke-width="5"/>`,
    // Ontario landscape and maple leaf.
    `<path d="M18 77 43 46l16 17 17-29 45 43z" fill="#f7c84b"/><path d="m45 77 24-22 20 22" fill="#fff3d9"/><path d="m70 13 4 10 7-4-2 9 9 2-9 6 2 9-11-5-11 5 2-9-9-6 9-2-2-9 7 4z" fill="#f47f6b"/><path d="M22 82h96" fill="none"/>`,
    // A cheerful early bird.
    `<path d="M29 74c1-25 17-40 40-40 20 0 34 13 34 31 0 13-11 20-28 20H43c-9 0-14-4-14-11z" fill="#f7c84b"/><path d="M53 65c8-14 25-15 33-4-6 12-21 18-33 4z" fill="#f47f6b"/><circle cx="84" cy="48" r="3" fill="#172139" stroke="none"/><path d="m102 50 15 7-15 6z" fill="#fff3d9"/><path d="m47 84-5 6m23-6-3 6M30 35l-7-6m17 0-3-9m13 9 2-8" fill="none"/>`,
    // Keno cage with scattered balls.
    `<circle cx="70" cy="45" r="30" fill="#fff3d9"/><path d="M43 31h54M40 46h60M45 61h50M57 18c-9 17-9 37 0 54m26-54c9 17 9 37 0 54M70 75v9m-20 5h40" fill="none"/><circle cx="59" cy="41" r="8" fill="#f47f6b"/><circle cx="76" cy="52" r="8" fill="#f7c84b"/><circle cx="82" cy="32" r="6" fill="#f7c84b"/><circle cx="32" cy="75" r="7" fill="#f47f6b"/><circle cx="107" cy="77" r="7" fill="#fff3d9"/>`,
    // Two cherries.
    `<path d="M48 56c4-23 16-31 25-34M92 56C87 35 82 28 73 22c12-8 21-8 28-4-4 8-14 12-28 9" fill="none"/><circle cx="46" cy="68" r="17" fill="#f47f6b"/><circle cx="94" cy="68" r="17" fill="#f47f6b"/><path d="M37 63c2-4 5-6 9-6m39 6c2-4 5-6 9-6" fill="none" stroke="#fff3d9" stroke-width="4"/>`,
    // Three rolling dice.
    `<rect x="17" y="44" width="32" height="32" rx="6" transform="rotate(-12 33 60)" fill="#fff3d9"/><rect x="54" y="25" width="34" height="34" rx="6" transform="rotate(8 71 42)" fill="#f7c84b"/><rect x="91" y="46" width="32" height="32" rx="6" transform="rotate(13 107 62)" fill="#f47f6b"/><g fill="#172139" stroke="none"><circle cx="33" cy="60" r="3"/><circle cx="65" cy="36" r="3"/><circle cx="77" cy="48" r="3"/><circle cx="101" cy="55" r="3"/><circle cx="107" cy="62" r="3"/><circle cx="113" cy="69" r="3"/></g>`,
    // Four lucky clover leaves.
    `<path d="M70 51C46 44 43 19 57 19c7 0 11 6 13 13 2-7 6-13 13-13 14 0 11 25-13 32zm0 0C46 44 25 49 30 62c3 7 10 8 17 7-6 5-8 11-3 16 10 10 26-7 26-34zm0 0c24-7 45-2 40 11-3 7-10 8-17 7 6 5 8 11 3 16-10 10-26-7-26-34z" fill="#f7c84b"/><path d="M70 51v36" fill="none"/><circle cx="70" cy="51" r="7" fill="#f47f6b"/>`,
    // A popping burst and coin.
    `<path d="m70 10 9 17 18-9-2 20 20 2-13 14 14 14-20 2 1 20-18-9-9 17-9-17-18 9 2-20-20-2 14-14-13-14 20-2-2-20 18 9z" fill="#f47f6b"/><circle cx="70" cy="54" r="24" fill="#f7c84b"/><path d="M77 43c-3-4-15-4-15 3 0 8 16 4 16 12 0 7-12 9-17 4m9-24v31" fill="none"/>`,
    // A curtain call with a star.
    `<path d="M22 18h96v64H22z" fill="#fff3d9"/><path d="M22 18h96v16c-10 4-17 1-24-7-5 13-15 16-24 5-9 11-19 8-24-5-7 8-14 11-24 7zM22 34c12 3 19 16 17 48H22zm96 0c-12 3-19 16-17 48h17z" fill="#f47f6b"/><path d="m70 36 6 11 12 2-9 9 2 13-11-6-11 6 2-13-9-9 12-2z" fill="#f7c84b"/><path d="M18 84h104" fill="none"/>`
  ];
  window.ticketArt = index => `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g stroke="#172139" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${art[index] || ''}</g></svg>`;
})();
