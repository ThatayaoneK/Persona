import test from 'node:test';
import assert from 'node:assert/strict';
import { maxTitle, nameFromKept, nameFromWords } from './naming.ts';

test('the first sentence or line becomes the title and the rest the note', () => {
  assert.deepEqual(nameFromWords(' Swam today '), { title: 'Swam today', note: '' });
  assert.deepEqual(nameFromWords('Talked with my sister. We sat outside.\n\nIt got dark.'), { title: 'Talked with my sister', note: 'We sat outside.\n\nIt got dark.' });
  assert.deepEqual(nameFromWords('Groceries\nmilk\neggs'), { title: 'Groceries', note: 'milk\neggs' });
  assert.deepEqual(nameFromWords('Did I do it? Yes!'), { title: 'Did I do it?', note: 'Yes!' });
  assert.deepEqual(nameFromWords('And then... nothing'), { title: 'And then...', note: 'nothing' });
  assert.deepEqual(nameFromWords('  \n '), { title: '', note: '' });
});

test('short forms and numbers do not end the title', () => {
  assert.equal(nameFromWords('Had lunch with Dr. Smith. Good food.').title, 'Had lunch with Dr. Smith');
  assert.equal(nameFromWords('Ran 5.5 km before work').title, 'Ran 5.5 km before work');
});

test('a long beginning is shortened in the title and kept whole in the note', () => {
  const long = 'word '.repeat(40).trim();
  const { title, note } = nameFromWords(long);
  assert.ok(title.length <= maxTitle && title.endsWith('word…'));
  assert.equal(note, long);
  assert.ok(nameFromWords('x'.repeat(300)).title.length <= maxTitle);
});

test('an entry without words is named after what was added', () => {
  const at = { recordedAt: '2026-12-28T15:39:00.000Z' };
  assert.match(nameFromKept([{ ...at, name: '', mimeType: 'audio/webm' }], ''), /^Voice note, Dec 28, /);
  assert.match(nameFromKept([{ ...at, name: 'IMG_1.jpg', mimeType: 'image/jpeg' }], ''), /^Photo, Dec 28, /);
  assert.equal(nameFromKept([{ ...at, name: 'plan.pdf', mimeType: 'application/pdf' }], ''), 'plan.pdf');
  assert.equal(nameFromKept([], 'example.com/page'), 'example.com/page');
  assert.equal(nameFromKept([], ''), '');
});
