import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIVITIES, calculateSheetGoals, roundedSheetGoals } from './energyGoals.js';

const workbookExample = {
  age:30, gender:'male', height:177, weight:80, activityLevel:'moderate',
  goal:'diet', monthlyLoss:1, targetCal:'',
};

test('the workbook example reproduces the saved maintenance, intake and PFC values', () => {
  const result = calculateSheetGoals(workbookExample);
  assert.ok(Math.abs(result.resting - 1839.235) < 1e-8);
  assert.ok(Math.abs(result.maintenance - 2850.81425) < 1e-8);
  assert.equal(result.adjustment, -240);
  assert.ok(Math.abs(result.goals.cal - 2610.81425) < 1e-8);
  assert.deepEqual(roundedSheetGoals(result.goals), { cal:2611, p:160, f:73.9, c:326.4 });
});

test('activity, sex, zero monthly loss, and manual calories use the applicable workbook values', () => {
  assert.deepEqual(ACTIVITIES.map(level => level.factor), [1.2, 1.375, 1.55, 1.725, 1.9]);
  const maintenance = calculateSheetGoals({ ...workbookExample, gender:'female', activityLevel:'light', monthlyLoss:0 });
  assert.ok(Math.abs(maintenance.resting - 1605.799) < 1e-8);
  assert.equal(maintenance.goals.cal, maintenance.maintenance);
  const manual = calculateSheetGoals({ ...workbookExample, targetCal:2200 });
  assert.deepEqual(roundedSheetGoals(manual.goals), { cal:2200, p:160, f:51.1, c:275 });
  assert.ok(Math.abs(manual.goals.p * 4 + manual.goals.f * 9 + manual.goals.c * 4 - 2200) < 1e-8);
});

test('missing activity, age outside the adult range, and exceptionally low targets produce no advice', () => {
  for (const input of [{activityLevel:''}, {age:17}, {monthlyLoss:9}, {targetCal:800}, {monthlyLoss:''}]) {
    const result = calculateSheetGoals({ ...workbookExample, ...input });
    assert.ok(result.error);
    assert.equal(result.goals, undefined);
  }
});
