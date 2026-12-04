import { groupService, sessionSeconds } from '../server/group-service.js';
import { productionGroupDatabase } from '../server/group-db.js';

function sameOrigin(req) {
  try {
    const origin = new URL(req.headers.origin);
    const deployed = Boolean(process.env.VERCEL);
    return origin.host === req.headers.host
      && (origin.protocol === 'https:' || (!deployed && origin.protocol === 'http:' && ['localhost','127.0.0.1'].includes(origin.hostname)));
  } catch { return false; }
}

const attempts = new Map();
function loginRateLimited(req) {
  // Vercel sets the forwarding header. Tokens are random and never user passwords.
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  let entry = attempts.get(ip);
  if (!entry || entry.until <= now) entry = { until:now + 60_000, count:0 };
  attempts.set(ip,entry);
  if (attempts.size > 1500) {
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    if (attempts.size > 1500) attempts.delete(attempts.keys().next().value);
  }
  return ++entry.count > 30;
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method !== 'POST') return res.status(405).json({ error:'POSTのみ利用できます。' });
  if (!sameOrigin(req) || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(403).json({ error:'MealCareの画面から操作してください。' });
  }
  let input;
  try { input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { input = null; }
  if (!input || typeof input.action !== 'string') return res.status(400).json({ error:'リクエストを確認してください。' });
  if (['join','login'].includes(input.action) && loginRateLimited(req)) {
    return res.status(429).json({ error:'少し時間をおいてから、もう一度お試しください。' });
  }

  try {
    const database = await (req.mealcareDevDatabase ?? productionGroupDatabase());
    const coachKey = process.env.MEALCARE_COACH_KEY;
    if (!database || !/^[A-Za-z0-9_-]{43}$/.test(coachKey || '')) {
      return input.action === 'session' ? res.status(200).json({ enabled:false, account:null })
        : res.status(503).json({ error:'グループはまだ利用できません。' });
    }
    const secure = req.headers.origin.startsWith('https:');
    const name = secure ? '__Host-mealcare_session' : 'mealcare_dev_session';
    const cookie = String(req.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(name + '='))?.slice(name.length+1);
    const output = await groupService(database,coachKey)(input,cookie);
    if (output.session !== undefined) {
      res.setHeader('Set-Cookie', `${name}=${output.session ?? ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${output.session ? sessionSeconds : 0}${secure ? '; Secure' : ''}`);
    }
    return res.status(output.status).json({ ...output.body, enabled:true });
  } catch {
    console.error('MealCare group request failed');
    return res.status(503).json({ error:'記録の保存先に接続できませんでした。しばらくしてからお試しください。' });
  }
}
