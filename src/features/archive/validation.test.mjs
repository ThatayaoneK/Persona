import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEntryDraft } from './validation.ts';

test('requires a non-blank title', () => {
  assert.equal(validateEntryDraft({ title: '  ', progress: 0 }), 'Add a title before saving.');
});

test('accepts a title and progress from zero through one hundred', () => {
  assert.equal(validateEntryDraft({ title: 'A record', progress: 0 }), null);
  assert.equal(validateEntryDraft({ title: 'A record', progress: 100 }), null);
});

test('rejects non-finite and out-of-range progress', () => {
  for (const progress of [NaN, Infinity, -1, 101]) {
    assert.equal(validateEntryDraft({ title: 'A record', progress }), 'Progress must be a number from 0 to 100.');
  }
});
