// node --test src/data/foods/foods.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOODS, getFoodServing, searchFoods, normalize, scaleFood, scaleFoodAmount } from './index.js';

test('データは十分な件数があり、すべての数値が正しい', function () {
  assert.ok(FOODS.length >= 900, '件数: ' + FOODS.length);
  FOODS.forEach(function (f) {
    ['g', 'cal', 'p', 'f', 'c'].forEach(function (k) {
      assert.ok(Number.isFinite(f[k]) && f[k] >= 0, f.n + ' の ' + k + ' が不正: ' + f[k]);
    });
    assert.ok(f.g > 0, f.n + ' のグラムが 0');
  });
});

test('同じ名前の食品が重複していない', function () {
  var seen = {};
  FOODS.forEach(function (f) {
    assert.ok(!seen[f.n], '重複: ' + f.n);
    seen[f.n] = true;
  });
});

// 成分表（八訂）は食物繊維・糖アルコールを別係数で計算するため、野菜・いも・果物は簡易式とずれる
var SKIP_CATS = ['お酒', '野菜', 'きのこ・海藻', '果物'];
test('カロリーが PFC から計算した値と大きくずれていない（お酒・野菜などは除く）', function () {
  var bad = FOODS.filter(function (f) {
    if (SKIP_CATS.indexOf(f.cat) >= 0 || f.cal < 30) return false;
    var est = f.p * 4 + f.f * 9 + f.c * 4;
    return Math.abs(est - f.cal) / f.cal > 0.3;
  }).map(function (f) { return f.n + '(' + f.cal + ' vs ' + Math.round(f.p * 4 + f.f * 9 + f.c * 4) + ')'; });
  assert.deepEqual(bad, []);
});

test('ひらがな・カタカナ・別名のどれでも見つかる', function () {
  assert.equal(normalize('カラアゲ'), 'からあげ');
  assert.ok(searchFoods('からあげ').some(function (f) { return f.n.indexOf('唐揚げ') >= 0; }));
  assert.ok(searchFoods('マック ポテト').some(function (f) { return f.n === 'フライドポテト M'; }));
  assert.ok(searchFoods('すき家').length > 0);
  assert.equal(searchFoods('鶏むね肉 皮なし')[0].n, '鶏むね肉 皮なし');
});

test('グラムを変えると比例して計算される', function () {
  var rice = FOODS.find(function (f) { return f.n === '白米ごはん'; });
  var s = scaleFood(rice, 300);
  assert.equal(s.cal, rice.cal * 2);
  assert.equal(s.s, '300g');
});

test('食パンは枚数、おにぎりは個数で記録できる', function () {
  const bread = FOODS.find(food => food.n === '食パン 8枚切り');
  const riceBall = FOODS.find(food => food.n === 'ローソン おにぎり 鮭');
  const breadServing = getFoodServing(bread);
  const riceBallServing = getFoodServing(riceBall);
  assert.deepEqual(breadServing, { amount: 1, unit: '枚' });
  assert.deepEqual(riceBallServing, { amount: 1, unit: '個' });
  assert.deepEqual(scaleFoodAmount(bread, '0.5', breadServing), {
    ...scaleFood(bread, 22.5), s: '0.5枚',
  });
  assert.deepEqual(scaleFoodAmount(riceBall, '2', riceBallServing), {
    ...scaleFood(riceBall, 210), s: '2個',
  });
  assert.equal(scaleFoodAmount(bread, '45').s, '45g');
});

test('基準が複数個や半分の食品でも基準量から換算する', function () {
  const dumplings = FOODS.find(food => food.n === '冷凍餃子');
  const tofu = FOODS.find(food => food.n === '木綿豆腐');
  assert.deepEqual(getFoodServing(dumplings), { amount: 6, unit: '個' });
  assert.deepEqual(getFoodServing(tofu), { amount: 0.5, unit: '丁' });
  assert.equal(scaleFoodAmount(dumplings, '3', getFoodServing(dumplings)).g, 60);
  assert.equal(scaleFoodAmount(tofu, '1', getFoodServing(tofu)).g, 300);
});

test('食品に個数の基準がなければグラムで記録し、不正な量は追加しない', function () {
  const chicken = FOODS.find(food => food.n === '鶏むね肉 皮なし');
  assert.equal(getFoodServing(chicken), null);
  assert.deepEqual(scaleFoodAmount(chicken, '150'), scaleFood(chicken, 150));
  assert.equal(scaleFoodAmount(chicken, ''), null);
  assert.equal(scaleFoodAmount(chicken, '0'), null);
  assert.equal(scaleFoodAmount(chicken, '-1'), null);
  assert.equal(scaleFoodAmount(chicken, 'Infinity'), null);
});
