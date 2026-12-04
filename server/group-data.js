import { z } from 'zod';

const day = z.iso.date();
const bounded = max => z.number().min(0).max(max);
const text = max => z.string().max(max);
const marker = z.union([text(128),z.number().finite()]);
const numeric = (min, max) => z.union([z.number(), z.string()])
  .transform(value => typeof value === 'string' && !value.trim() ? NaN : Number(value))
  .pipe(z.number().min(min).max(max));
const profile = z.object({
  name: z.string().trim().min(1).max(80),
  age: numeric(10, 100),
  gender: z.enum(['male','female']),
  height: numeric(100, 230),
  weight: numeric(25, 300),
  goal: z.enum(['diet','muscle','health','maintain']),
  activityLevel: z.enum(['sedentary','light','moderate','high','intense','']).optional(),
  monthlyLoss: z.union([z.literal(''), numeric(0, 100)]).optional(),
  targetCal: z.union([z.literal(''), numeric(1, 6000)]).optional(),
  targetWeight: z.union([z.literal(''), numeric(25, 300)]).optional(),
  goals: z.object({ cal: numeric(1,20_000), p: bounded(3000), f: bounded(3000), c: bounded(5000) }).optional(),
}).nullable();
const food = z.object({
  id: marker.optional(), uid: marker.optional(), n: z.string().min(1).max(200), s: text(500).optional(),
  g: bounded(10_000).optional(), qty: z.number().positive().max(20).optional(),
  cal: bounded(25_000), p: bounded(5000), f: bounded(5000), c: bounded(5000),
  salt: bounded(500).nullish(), confidence: z.enum(['low','medium','high']).optional(),
});
const meal = z.array(food).max(150);
const weight = z.object({ date: day, weight: numeric(20,300), fat: z.union([z.literal(''),numeric(0,100)]).nullish() });
export const EMPTY_RECORDS = { profile: null, meals: {}, weights: [], water: {} };
export const groupRecords = z.object({
  profile,
  meals: z.record(day, z.object({ breakfast: meal.optional(), lunch: meal.optional(), dinner: meal.optional(), snack: meal.optional() })),
  weights: z.array(weight).max(5000),
  water: z.record(day,bounded(100_000)),
});

export function groupToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}

export function groupProgress(data, start = data.profile?.weight, today = groupToday()) {
  const { profile, meals, weights } = data;
  let days = 0;
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(today + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - offset);
    const entry = meals[date.toISOString().slice(0,10)];
    if (entry && Object.values(entry).some(items => items.length > 0)) days++;
  }

  const target = profile?.targetWeight;
  const latest = weights.reduce((previous, entry) =>
    entry.date <= today && (!previous || entry.date > previous.date) ? entry : previous, null);
  const trajectory = profile?.goal === 'diet' ? target < start
    : profile?.goal === 'muscle' ? target > start : false;
  const weightProgress = trajectory && target && latest
    ? Math.round(Math.min(1, Math.max(0, (latest.weight - start) / (target - start))) * 100) : null;
  return { weightProgress, recordedDays: days };
}
