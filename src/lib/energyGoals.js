// The activity labels and coefficients follow 食事管理シート(週間)!E8:E9.
export const ACTIVITIES = [
  { id: 'sedentary', label: 'ほとんど運動をしない（座っていることが多い）', factor: 1.2 },
  { id: 'light', label: '週1〜3日の運動', factor: 1.375 },
  { id: 'moderate', label: '週3〜5日の運動', factor: 1.55 },
  { id: 'high', label: '週6〜7日の運動', factor: 1.725 },
  { id: 'intense', label: '毎日、負荷の高い運動をする', factor: 1.9 },
];

const LOSS_KCAL_PER_KG = 7200;
const DAYS_PER_MONTH = 30;
const EXISTING_MUSCLE_SURPLUS = 300;

export function calculateSheetGoals(profile) {
  const { age, height, weight } = { age: Number(profile.age), height: Number(profile.height), weight: Number(profile.weight) };
  const activity = ACTIVITIES.find(level => level.id === profile.activityLevel);
  if (!Number.isInteger(age) || age < 18 || age > 100 || !Number.isFinite(height) || height < 100 || height > 230
    || !Number.isFinite(weight) || weight < 25 || weight > 250 || !activity
    || !['male', 'female'].includes(profile.gender)) {
    return { error: '成人の年齢・身長・体重・活動量を確認してください。' };
  }

  // C11 / E11: revised Harris–Benedict and estimated maintenance calories.
  const resting = profile.gender === 'female'
    ? 9.247 * weight + 3.098 * height - 4.33 * age + 447.593
    : 13.397 * weight + 4.799 * height - 5.677 * age + 88.362;
  const maintenance = resting * activity.factor;
  const losing = profile.goal === 'diet';
  const monthlyLoss = losing ? Number(profile.monthlyLoss) : 0;
  if (losing && (profile.monthlyLoss === '' || profile.monthlyLoss == null || !Number.isFinite(monthlyLoss) || monthlyLoss < 0)) {
    return { error: '1か月の減量目標を0以上の数値で入力してください。' };
  }
  // E24 / G24: the workbook models loss. Muscle gain retains MealCare's existing surplus.
  const adjustment = losing ? -monthlyLoss * LOSS_KCAL_PER_KG / DAYS_PER_MONTH
    : profile.goal === 'muscle' ? EXISTING_MUSCLE_SURPLUS : 0;
  const automatic = maintenance + adjustment;
  const manual = profile.targetCal != null && profile.targetCal !== '';
  const cal = manual ? Number(profile.targetCal) : automatic;
  const breakdown = { resting, maintenance, factor: activity.factor, adjustment, automatic, manual };
  if (!Number.isFinite(cal) || cal <= 0 || (manual && cal > 6000)) {
    return { ...breakdown, error: '摂取カロリーを確認してください。手入力は6,000 kcal/日までです。' };
  }
  if (cal < resting) {
    return { ...breakdown, error: '目標が推定基礎代謝を下回ります。減量のペースか入力したカロリーを見直してください。' };
  }
  if (cal < maintenance && weight / (height / 100) ** 2 < 18.5) {
    return { ...breakdown, error: '現在の体格では減量向けの目標を提示できません。維持を選ぶか、専門家にご相談ください。' };
  }

  // C18:E19: 2 g/kg of the weight in F8, half the energy from carbs, remainder from fat.
  const p = weight * 2;
  const c = cal * 0.5 / 4;
  const f = (cal - p * 4 - c * 4) / 9;
  if (f <= 0) return { ...breakdown, error: 'このカロリーではシートのPFC配分を適用できません。摂取カロリーを見直してください。' };
  return { ...breakdown, goals: { cal, p, f, c } };
}

export function roundedSheetGoals(goals) {
  const gram = value => Math.round(value * 10) / 10;
  return { cal: Math.round(goals.cal), p: gram(goals.p), f: gram(goals.f), c: gram(goals.c) };
}
