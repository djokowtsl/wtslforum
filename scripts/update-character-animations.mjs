#!/usr/bin/env node
/**
 * Regenerates public/dmo-character-animations.json from the XKT(WTSL) mod's
 * character files: the Tennis Elbow animation each character's main version
 * uses for every stroke (the Forum keys characters by name, without versions,
 * so replays and live streams follow the main version, as in the game's
 * roster list).
 *
 *   node scripts/update-character-animations.mjs "<path to XKT(WTSL)/Profiles>"
 *
 * Run it on every WTSL release so replays and live streams follow the mod.
 * A stroke that uses one of the game's own numbered animations is stored as
 * null: those are not in the Forum's animation bundle, so the court keeps its
 * usual choice for that stroke.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { dmoCharacterNameKey } from '../lib/dmoCharacterAppearance.mjs';

const root = process.argv[2];
if (!root) {
  console.error('Usage: node scripts/update-character-animations.mjs "<path to XKT(WTSL)/Profiles>"');
  process.exit(1);
}

const STROKE_FIELDS = [
  ['forehand', 'AnimFH'],
  ['backhand', 'AnimBH'],
  ['serve', 'AnimServe'],
  ['slice-forehand', 'AnimSliceFH'],
  ['slice-backhand', 'AnimSliceBH'],
];

function iniFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return iniFiles(path);
    return name.toLowerCase().endsWith('.ini') ? [path] : [];
  });
}

function field(text, key) {
  const match = new RegExp(`^${key}[ \\t]*=[ \\t]*(.*?)[ \\t]*\\r?$`, 'm').exec(text);
  return match ? match[1] : '';
}

const characters = new Map();
const versions = new Map();
for (const file of iniFiles(root).sort()) {
  // "178 - Nick Kyrgios v2 (ATP).ini" -> "Nick Kyrgios", version 2.
  const stem = basename(file).replace(/\.ini$/i, '').replace(/^\d+\s*-\s*/, '').replace(/\s*\((ATP|WTA)\)\s*$/i, '');
  const version = Number(/\sv(\d+)$/i.exec(stem)?.[1] ?? 1);
  const name = stem.replace(/\sv\d+$/i, '').trim();
  const key = dmoCharacterNameKey(name);
  if (!key) continue;
  const text = readFileSync(file, 'latin1');
  const strokes = Object.fromEntries(STROKE_FIELDS.map(([stroke, key]) => {
    const value = field(text, key);
    return [stroke, value && !/^\d+$/.test(value) ? value : null];
  }));
  // The main version is the one without a "vN" suffix (the lowest version).
  if (versions.has(key) && versions.get(key) <= version) continue;
  versions.set(key, version);
  characters.set(key, { name, strokes });
}

const sorted = Object.fromEntries([...characters.entries()].sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(
  new URL('../public/dmo-character-animations.json', import.meta.url),
  `${JSON.stringify({ source: 'XKT(WTSL)', characters: sorted })}\n`,
);
console.log(`Wrote ${characters.size} characters.`);
