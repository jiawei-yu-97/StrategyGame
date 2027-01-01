'use strict';
// Extract only explicitly edited terrain/height cells for the Han sample.
const fs = require('node:fs');
const grid = require('../../asia-grid.js');
const editor = require('../../asia-editor.js');
const [file, leftArg, topArg, nArg] = process.argv.slice(2);
if (!file || leftArg === undefined || topArg === undefined || nArg === undefined) throw Error('Usage: node han_edits.cjs map.asia left top size');
const [left, top, n] = [leftArg, topArg, nArg].map(Number);
if (![left, top, n].every(Number.isInteger) || n <= 0) throw Error('Invalid bounds');
const save = JSON.parse(fs.readFileSync(file, 'utf8'));
editor.validateSave(save, grid);
if (!save.base || save.base.height?.length !== grid.n * grid.m || save.base.terrain?.length !== grid.n * grid.m) throw Error('Invalid base');
const edits = [];
for (const [key, edit] of Object.entries(save.edits)) {
 const k = Number(key), col = k % grid.n - left, row = Math.floor(k / grid.n) - top;
 if (col < 0 || col >= n || row < 0 || row >= n) continue;
 if (edit.height === undefined && edit.terrain === undefined) continue;
 const entry = {col, row};
 if (edit.height !== undefined) entry.height = edit.height;
 if (edit.terrain !== undefined) entry.terrain = edit.terrain;
 edits.push(entry);
}
process.stdout.write(JSON.stringify(edits));
