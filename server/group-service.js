import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { EMPTY_RECORDS, groupProgress, groupRecords } from './group-data.js';

const coachId = 'mealcare-coach';
const sessionSeconds = 30 * 24 * 3600;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
const token = () => randomBytes(32).toString('base64url');
const hash = value => createHash('sha256').update(value).digest('hex');
const validCode = code => typeof code === 'string' && tokenFormat.test(code);
const errors = {
  auth: [401, 'ログインコードが正しくないか、ログインが切れています。'],
  forbidden: [403, 'このアカウントでは操作できません。'],
  invite: [400, '招待コードが無効です。期限や使用済みでないかをご確認ください。'],
  records: [400, '共有できない形式の記録があります。入力内容をご確認ください。'],
  conflict: [409, '別の画面・端末から記録が更新されました。現在の入力は保留しています。'],
};

const result = (body, session) => ({ status: 200, body, session });
const fail = (status, error) => ({ status, body: { error } });
const deny = key => fail(...errors[key]);

async function newSession(db, id, coachKeyHash = null) {
  const session = token();
  await db.query(
    "INSERT INTO mc_sessions (token_hash, account_id, expires_at, coach_key_hash) VALUES ($1, $2, CURRENT_TIMESTAMP + interval '30 days', $3)",
    [hash(session),id,coachKeyHash],
  );
  return session;
}

async function currentAccount(db, session, coachKey) {
  if (!validCode(session)) return null;
  const { rows } = await db.query(`
    SELECT a.id, a.role, a.share_alias FROM mc_accounts a
    JOIN mc_sessions s ON s.account_id = a.id
    WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP AND a.active
    AND (a.role <> 'coach' OR s.coach_key_hash = $2)
    FOR UPDATE OF a
  `, [hash(session),hash(coachKey)]);
  return rows[0];
}

async function accountState(db, account) {
  if (!account) return { account: null };
  const base = { id: account.id, role: account.role, alias: account.share_alias };
  if (account.role === 'coach') return { account: base };
  const { rows: [record] } = await db.query(
    'SELECT data, version FROM mc_records WHERE account_id = $1', [account.id],
  );
  return { account: { ...base, ...record } };
}

async function join(db, input) {
  if (!validCode(input.code)) return deny('invite');
  if (input.consent !== true) return fail(400, 'コーチが記録を確認できることを確認してください。');
  const initial = groupRecords.safeParse(input.data ?? EMPTY_RECORDS);
  if (!initial.success) return deny('records');

  const fingerprint = hash(input.code);
  const { rows: [invite] } = await db.query(
    'SELECT code_hash FROM mc_invites WHERE code_hash = $1 AND used_by IS NULL AND expires_at > CURRENT_TIMESTAMP FOR UPDATE',
    [fingerprint],
  );
  if (!invite) return deny('invite');
  const id = randomUUID();
  const loginCode = token();
  await db.query("INSERT INTO mc_accounts (id, role, access_hash) VALUES ($1, 'member', $2)", [id,hash(loginCode)]);
  await db.query('INSERT INTO mc_records (account_id, data, start_weight, updated_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)',
    [id,JSON.stringify(initial.data),initial.data.profile?.weight ?? null]);
  await db.query('UPDATE mc_invites SET used_by = $1 WHERE code_hash = $2', [id,fingerprint]);
  return result({ account: { id, role: 'member', alias: null, data: initial.data, version: 0 }, loginCode }, await newSession(db,id));
}

async function login(db, input, coachKey) {
  if (!validCode(input.code)) return deny('auth');
  let account;
  if (validCode(coachKey) && timingSafeEqual(Buffer.from(hash(input.code)), Buffer.from(hash(coachKey)))) {
    await db.query("INSERT INTO mc_accounts (id, role) VALUES ($1, 'coach') ON CONFLICT (id) DO NOTHING", [coachId]);
    account = { id: coachId, role: 'coach', share_alias: null };
  } else {
    const { rows: [member] } = await db.query(
      "SELECT id, role, share_alias FROM mc_accounts WHERE access_hash = $1 AND role = 'member' AND active FOR SHARE",
      [hash(input.code)],
    );
    if (!member) return deny('auth');
    account = member;
  }
  const coachKeyHash = account.role === 'coach' ? hash(coachKey) : null;
  return result(await accountState(db, account), await newSession(db,account.id,coachKeyHash));
}

async function save(db, account, input) {
  if (account.role !== 'member') return deny('forbidden');
  const data = groupRecords.safeParse(input.data);
  if (!data.success || !Number.isSafeInteger(input.version) || input.version < 0) return deny('records');
  const { rows: [saved] } = await db.query(`
    UPDATE mc_records SET data = $1, version = version + 1, updated_at = CURRENT_TIMESTAMP,
      start_weight = COALESCE(start_weight, $4)
    WHERE account_id = $2 AND version = $3 RETURNING version
  `, [JSON.stringify(data.data),account.id,input.version,data.data.profile?.weight ?? null]);
  return saved ? result(saved) : deny('conflict');
}

async function changeSharing(db, account, input) {
  if (account.role !== 'member') return deny('forbidden');
  const enabled = input.enabled === true;
  const alias = typeof input.alias === 'string' ? input.alias.trim() : '';
  if (enabled && (!alias || alias.length > 24 || /\p{Cc}/u.test(alias))) {
    return fail(400,'コミュニティに表示するニックネームを24文字以内で入力してください。');
  }
  await db.query('UPDATE mc_accounts SET share_alias = $1 WHERE id = $2', [enabled ? alias : null,account.id]);
  return result({ alias: enabled ? alias : null });
}

async function community(db) {
  const { rows } = await db.query(`
    SELECT a.share_alias, r.data, r.start_weight FROM mc_accounts a JOIN mc_records r ON r.account_id = a.id
    WHERE a.role = 'member' AND a.active AND a.share_alias IS NOT NULL
    ORDER BY a.share_alias, a.id
  `);
  // Public-to-group data contract. Never return a profile, member ID, exact weight or meal here.
  return result({ entries: rows.map(row => ({ alias: row.share_alias, ...groupProgress(row.data,row.start_weight ?? undefined) })) });
}

async function coachAction(db, input) {
  if (input.action === 'invite') {
    const code = token();
    await db.query("INSERT INTO mc_invites (code_hash,expires_at) VALUES ($1,CURRENT_TIMESTAMP + interval '72 hours')",[hash(code)]);
    return result({ code });
  }
  if (input.action === 'members') {
    const { rows } = await db.query(`
      SELECT a.id, r.updated_at, r.data, r.start_weight FROM mc_accounts a JOIN mc_records r ON r.account_id = a.id
      WHERE a.role = 'member' AND a.active ORDER BY r.updated_at DESC NULLS LAST, a.id
    `);
    return result({ members: rows.map(row => ({
      id: row.id, name: row.data.profile?.name || 'プロフィール未入力', updatedAt: row.updated_at,
      ...groupProgress(row.data,row.start_weight ?? undefined),
    })) });
  }
  const id = input.id;
  if (typeof id !== 'string' || id.length !== 36) return fail(400,'メンバーを選び直してください。');
  if (input.action === 'revoke') {
    const { rowCount } = await db.query("UPDATE mc_accounts SET active = false, share_alias = NULL WHERE id = $1 AND role = 'member' AND active",[id]);
    if (!rowCount) return fail(404,'メンバーが見つかりません。');
    await db.query('DELETE FROM mc_sessions WHERE account_id = $1',[id]);
    return result({ ok: true });
  }
  const { rows: [member] } = await db.query(`
    SELECT r.data, r.updated_at, r.start_weight FROM mc_records r JOIN mc_accounts a ON a.id = r.account_id
    WHERE a.id = $1 AND a.role = 'member' AND a.active
  `, [id]);
  return member ? result({ record: { ...member.data, updatedAt:member.updated_at, startWeight:member.start_weight, ...groupProgress(member.data,member.start_weight ?? undefined) } })
    : fail(404,'メンバーが見つかりません。');
}

export function groupService(database, coachKey) {
  return (input, session) => database.transaction(async db => {
    if (input.action === 'login') return login(db,input,coachKey);
    if (input.action === 'join') return join(db,input);
    if (input.action === 'logout') {
      if (validCode(session)) await db.query('DELETE FROM mc_sessions WHERE token_hash = $1',[hash(session)]);
      return result({ ok:true },null);
    }

    const account = await currentAccount(db,session,coachKey);
    if (input.action === 'session') return result(await accountState(db,account));
    if (!account) return deny('auth');
    if (input.action === 'save') return save(db,account,input);
    if (input.action === 'sharing') return changeSharing(db,account,input);
    if (input.action === 'community') return community(db);
    if (['invite','members','detail','revoke'].includes(input.action)) {
      return account.role === 'coach' ? coachAction(db,input) : deny('forbidden');
    }
    return fail(400,'操作が見つかりません。');
  });
}

export { sessionSeconds };
