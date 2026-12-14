import assert from 'node:assert/strict';
import test from 'node:test';
import { removeMealItem, restoreMealItem, updateMealItems } from './mealRecords.js';

test('undo restores the exact meal entry in its original date, slot and position', () => {
  const day = '2026-12-14';
  const bread = { uid: 'bread', n: '食パン', cal: 140, p: 5, f: 2, c: 25, qty: 1.5 };
  const milk = { uid: 'milk', n: '牛乳', qty: 1 };
  const dinner = [{ uid: 'rice', n: 'ごはん' }];
  const added = { uid: 'apple', n: 'りんご' };
  const meals = { [day]: { breakfast: [bread, milk], dinner }, '2026-12-13': { breakfast: [bread] } };
  const deletion = { day, meal: 'breakfast', item: bread, index: 0 };

  const deleted = removeMealItem(meals, deletion);
  assert.deepEqual(deleted[day].breakfast, [milk]);
  const changed = updateMealItems(deleted, day, 'breakfast', () => [{ ...milk, qty: 2 }, added]);
  const restored = restoreMealItem(changed, deletion);

  assert.deepEqual(restored[day].breakfast, [bread, { ...milk, qty: 2 }, added]);
  assert.strictEqual(restored[day].dinner, dinner);
  assert.strictEqual(restored['2026-12-13'], meals['2026-12-13']);
  assert.strictEqual(restoreMealItem(restored, deletion), restored);
});

test('multiple deletions can be undone in reverse order, including older records without a UID', () => {
  const day = '2026-12-13';
  const first = { id: 'milk', n: '牛乳' };
  const second = { ...first };
  const third = { ...first };
  const meals = { [day]: { snack: [first, second, third] } };
  const firstDeletion = { day, meal: 'snack', item: second, index: 1 };
  const secondDeletion = { day, meal: 'snack', item: first, index: 0 };

  const afterFirst = removeMealItem(meals, firstDeletion);
  assert.strictEqual(afterFirst[day].snack[1], third);
  const afterBoth = removeMealItem(afterFirst, secondDeletion);
  assert.strictEqual(afterBoth[day].snack.length, 1);
  const restored = restoreMealItem(restoreMealItem(afterBoth, secondDeletion), firstDeletion);
  restored[day].snack.forEach((item, index) => assert.strictEqual(item, meals[day].snack[index]));
});
