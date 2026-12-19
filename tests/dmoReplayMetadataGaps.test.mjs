import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDmoSubmissionMetadataGaps,
  listIncompleteDmoSubmissions,
} from '../lib/dmoReplayMetadataGaps.mjs';

test('complete submission reports no metadata gaps', () => {
  const gaps = getDmoSubmissionMetadataGaps({
    tournament: 'Basel',
    round_name: 'Round of 16',
    player1: 'Squeaky',
    player2: 'maastodontee',
    player1_character: 'Roger Federer',
    player2_character: 'Roger Federer',
    private_blob_pathname: 'dmo/basel-r16.dmo',
  });
  assert.deepEqual(gaps, []);
});

test('missing characters, tournament, round, and recording are flagged', () => {
  const gaps = getDmoSubmissionMetadataGaps({
    tournament: '  ',
    round_name: '',
    player1: 'elmanzanas',
    player2: 'Bigwill',
    player1_character: null,
    player2_character: '',
    private_blob_pathname: null,
    external_url: null,
  });
  assert.deepEqual(gaps, [
    'Tournament',
    'Round',
    'Player 1 character',
    'Player 2 character',
    'Recording file',
  ]);
});

test('listIncompleteDmoSubmissions skips hidden and complete replays', () => {
  const rows = listIncompleteDmoSubmissions([
    {
      id: 1,
      tournament: 'Almaty',
      round_name: 'Semi-Final',
      player1: 'elmanzanas',
      player2: 'Parham',
      player1_character: 'Roger Federer',
      player2_character: 'Rafael Nadal',
      private_blob_pathname: 'dmo/1.dmo',
    },
    {
      id: 12,
      tournament: 'WTA Roland Garros',
      round_name: 'Losers Round 5',
      player1: 'Riachsoup',
      player2: 'VocalBeast',
      player1_character: null,
      player2_character: null,
      private_blob_pathname: 'dmo/12.dmo',
    },
    {
      id: 99,
      tournament: 'Hidden Event',
      round_name: 'R1',
      player1: 'A',
      player2: 'B',
      player1_character: null,
      player2_character: null,
      private_blob_pathname: 'dmo/99.dmo',
      hidden_at: '2026-12-01T00:00:00Z',
    },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].submission.id, 12);
  assert.deepEqual(rows[0].missingFields, ['Player 1 character', 'Player 2 character']);
});
