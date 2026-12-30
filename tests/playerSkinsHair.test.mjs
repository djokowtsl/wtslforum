import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { choosePlayerSkin } from '../components/DmoPlayerSkins.ts';
import { makeHumanHairFor } from '../components/DmoPlayerHair.ts';

const base = new URL('../public/models/dmo-humans/', import.meta.url);
const skins = JSON.parse(await readFile(new URL('player-skins/player-skins.json', base), 'utf8'));

test('each player gets the photo skin nearest their complexion', () => {
  assert.match(choosePlayerSkin(skins.skins, 'female', 0x805440), /^(dark-female|medium-dark)$/);
  assert.match(choosePlayerSkin(skins.skins, 'male', 0xf0c8b0), /^light-male$/);
  assert.match(choosePlayerSkin(skins.skins, 'male', 0x4a3020), /^dark-male$/);
  for (const gender of ['male', 'female']) {
    for (const tone of [0xf2d0bb, 0xcda080, 0xa87658, 0x6b4630, 0x3c271c]) {
      const key = choosePlayerSkin(skins.skins, gender, tone);
      const entry = skins.skins.find(skin => skin.key === key);
      assert.ok(entry && (entry.gender === gender || entry.gender === 'both'), `${gender} ${tone.toString(16)} -> ${key}`);
    }
  }
});

test('skin files exist, stay web-sized and credit their CC0 authors', async () => {
  const notice = await readFile(new URL('player-skins/LICENSE.md', base), 'utf8');
  for (const skin of skins.skins) {
    const { size } = await stat(new URL(`player-skins/${skin.file}`, base));
    assert.ok(size > 50_000 && size < 450_000, `${skin.file} is ${size} bytes`);
    assert.ok(notice.includes(skin.credit), `${skin.key} is credited`);
  }
});

test('tennis hair styles map to fitted MakeHuman hair; the rest keep sculpted hair', async () => {
  assert.equal(makeHumanHairFor('ponytail'), 'ponytail01');
  assert.equal(makeHumanHairFor('high-ponytail'), 'ponytail01');
  assert.equal(makeHumanHairFor('side-part'), 'short01');
  assert.equal(makeHumanHairFor('man-bun'), null);
  assert.equal(makeHumanHairFor('afro'), null);
  assert.equal(makeHumanHairFor('braid'), null);
  for (const style of ['short01', 'short02', 'short04', 'ponytail01']) {
    const { size } = await stat(new URL(`player-hair/${style}.glb`, base));
    assert.ok(size > 100_000 && size < 1_200_000, `${style}.glb is ${size} bytes`);
  }
});
