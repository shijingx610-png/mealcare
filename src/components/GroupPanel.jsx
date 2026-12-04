import { useCallback, useEffect, useState } from 'react';
import { downloadGroupDraft, groupRequest } from '../lib/groups.js';
import { Icon } from './Icon.jsx';
import './group.css';

function Progress({ weightProgress, recordedDays }) {
  return <dl className="group-progress">
    <div><dt>体重目標の進捗</dt><dd>{weightProgress == null ? '—' : weightProgress + '％'}</dd></div>
    <div><dt>食事を記録した日</dt><dd>{recordedDays}/7 日</dd></div>
  </dl>;
}

function Community({ account, onAccountChange }) {
  const [entries,setEntries] = useState([]);
  const [alias,setAlias] = useState(account.alias || '');
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const response = await groupRequest('community');
      setEntries(response.entries);
      setError('');
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const start = setTimeout(refresh,0);
    const interval = setInterval(() => { if (!document.hidden) refresh(); },15000);
    return () => { clearTimeout(start); clearInterval(interval); };
  }, [refresh]);
  async function share(enabled) {
    setBusy(true);
    try {
      const response = await groupRequest('sharing',{ enabled,alias });
      onAccountChange(response.alias);
      await refresh();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <>
    <section className="group-card">
      <h2>みんなの進捗</h2>
      <p>体重目標は開始時からの進み具合。食事の記録日数は今日を含む直近7日間です。</p>
      {loading && <p role="status">読み込み中…</p>}
      {!loading && !entries.length && !error && <p>共有中のメンバーはまだいません。</p>}
      <div className="group-list">
        {entries.map((entry,index) => <article key={index} className="group-item">
          <strong>{entry.alias}</strong><Progress {...entry}/>
        </article>)}
      </div>
    </section>
    {account.role === 'member' && <section className="group-card">
      <h2>自分の共有設定</h2>
      <p>{account.alias ? '達成率を共有中です。' : '他の参加者に達成率を共有していません。'} 食事の内訳・体重の数値は担当コーチにだけ表示されます。</p>
      <form onSubmit={event=>{event.preventDefault();share(true);}}>
        <label>表示するニックネーム
          <input value={alias} onChange={event=>setAlias(event.target.value)} maxLength={24} required/>
        </label>
        <div className="group-actions">
          <button disabled={busy}>{account.alias ? 'ニックネームを更新' : '達成率を共有する'}</button>
          {account.alias && <button type="button" className="group-secondary" disabled={busy} onClick={()=>share(false)}>共有を停止</button>}
        </div>
      </form>
    </section>}
    {error && <p role="alert" className="group-error">{error}</p>}
  </>;
}

const mealLabels = { breakfast:'朝食', lunch:'昼食', dinner:'夕食', snack:'間食' };
const fmtTime = value => value ? new Date(value).toLocaleString('ja-JP',{ timeZone:'Asia/Tokyo' }) : '未入力';
const goalsLabels = { diet:'減量',muscle:'筋肉をつける',health:'健康維持',maintain:'体重維持' };

function MemberDetails({ record }) {
  const { profile, meals, weights, water } = record;
  const dates = [...new Set([...Object.keys(meals), ...Object.keys(water), ...weights.map(entry=>entry.date)])].sort().reverse();
  const [pickedDate,setPickedDate] = useState('');
  const date = pickedDate && dates.includes(pickedDate) ? pickedDate : dates[0];
  const dayWeight = weights.find(entry=>entry.date === date);
  const dailyMeals = meals[date] || {};
  const dailyKcal = Object.values(dailyMeals).flat().reduce((sum,item)=>sum + item.cal * (item.qty ?? 1),0);
  return <>
    <section className="group-card">
      <h2>{profile?.name || 'プロフィール未入力'}</h2>
      <p>同期 {fmtTime(record.updatedAt)}</p>
      <Progress {...record}/>
      {profile && <dl className="group-details">
        <div><dt>年齢</dt><dd>{profile.age} 歳</dd></div>
        <div><dt>性別</dt><dd>{profile.gender==='female'?'女性':'男性'}</dd></div>
        <div><dt>身長</dt><dd>{profile.height} cm</dd></div>
        <div><dt>活動量</dt><dd>{({sedentary:'ほぼ運動なし',light:'週1〜3日',moderate:'週3〜5日',high:'週6〜7日',intense:'毎日高負荷'})[profile.activityLevel] || '未設定'}</dd></div>
        <div><dt>開始時の体重</dt><dd>{record.startWeight ?? profile.weight} kg</dd></div>
        <div><dt>目標</dt><dd>{goalsLabels[profile.goal]}{profile.targetWeight ? ' · ' + profile.targetWeight + ' kg' : ''}</dd></div>
        <div><dt>目標摂取量</dt><dd>{profile.goals?.cal ? profile.goals.cal + ' kcal/日' : '未設定'}</dd></div>
        {profile.goals&&<div><dt>目標PFC</dt><dd>{profile.goals.p} / {profile.goals.f} / {profile.goals.c} g</dd></div>}
      </dl>}
    </section>
    <section className="group-card">
      <h2>日ごとの入力</h2>
      {!date ? <p>食事・水分・体重の記録はまだありません。</p> : <>
        <label>日付<select value={date} onChange={event=>setPickedDate(event.target.value)}>{dates.map(day=><option key={day}>{day}</option>)}</select></label>
        <dl className="group-details">
          <div><dt>摂取カロリー</dt><dd>{Math.round(dailyKcal)} kcal</dd></div>
          <div><dt>水分</dt><dd>{water[date] == null ? '未記録' : water[date] + ' ml'}</dd></div>
          <div><dt>体重</dt><dd>{dayWeight ? dayWeight.weight + ' kg' : '未記録'}</dd></div>
          <div><dt>体脂肪率</dt><dd>{dayWeight?.fat === '' || dayWeight?.fat == null ? '未記録' : dayWeight.fat + '％'}</dd></div>
        </dl>
        <div className="group-list">
          {Object.entries(mealLabels).map(([key,label])=><div key={key} className="group-item">
            <strong>{label}</strong>
            {dailyMeals[key]?.length ? <ul>{dailyMeals[key].map((item,index)=>{
              const qty=item.qty ?? 1;
              return <li key={index}>{item.n}{item.s && ' · ' + item.s}{qty !== 1 && ' × ' + qty}<small>
                {Math.round(item.cal*qty)} kcal · P {(item.p*qty).toFixed(1)} · F {(item.f*qty).toFixed(1)} · C {(item.c*qty).toFixed(1)} g
              </small></li>;
            })}</ul> : <p>記録なし</p>}
          </div>)}
        </div>
      </>}
    </section>
  </>;
}

function CoachPanel() {
  const [members,setMembers] = useState([]);
  const [memberId,setMemberId] = useState('');
  const [record,setRecord] = useState(null);
  const [invite,setInvite] = useState('');
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      if (document.hidden) return;
      try {
        const list = await groupRequest('members');
        if (!cancelled) setMembers(list.members);
        if (memberId) {
          const response = await groupRequest('detail',{ id:memberId });
          if (!cancelled) setRecord(response.record);
        }
      } catch (failure) {
        if (!cancelled) { setError(failure.message); setRecord(null); }
      }
    }
    const timer = setTimeout(refresh,0);
    const interval = setInterval(refresh,10000);
    return () => { cancelled = true; clearTimeout(timer); clearInterval(interval); };
  }, [memberId]);
  async function makeInvite() {
    setBusy(true); setError('');setNotice('');
    try {
      const response = await groupRequest('invite');
      setInvite(window.location.origin + '/#invite=' + response.code);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function revoke() {
    const member = members.find(item=> item.id===memberId);
    if (!member || !window.confirm(member.name + ' さんのグループ利用とコミュニティ共有を停止しますか？')) return;
    setBusy(true);setError('');
    try {
      await groupRequest('revoke',{id:member.id});
      setMembers(items=>items.filter(item=> item.id!==member.id));
      setMemberId('');setRecord(null);setNotice('参加を停止しました。');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function copyInvite() {
    try { await navigator.clipboard.writeText(invite);setNotice('招待リンクをコピーしました。'); }
    catch { setNotice('招待欄からリンクを選択してコピーしてください。'); }
  }
  return <>
    <section className="group-card">
      <h2>担当メンバー</h2>
      <p>各メンバーの端末から同期された記録を表示します。</p>
      <button type="button" onClick={makeInvite} disabled={busy}><Icon name="plus"/> 招待リンクを作る</button>
      {invite && <div className="group-invite">
        <label>招待リンク（72時間・1人のみ）<input value={invite} readOnly onFocus={event=>event.target.select()}/></label>
        <button type="button" className="group-secondary" onClick={copyInvite}>リンクをコピー</button>
      </div>}
      <div className="group-list">
        {members.map(member=><button type="button" className="group-item group-member" key={member.id} aria-pressed={member.id===memberId}
          onClick={()=>{setRecord(null);setError('');setMemberId(member.id);}}>
          <strong>{member.name}</strong><small>同期 {fmtTime(member.updatedAt)}</small><Progress {...member}/>
        </button>)}
      </div>
      {!members.length && <p>参加者はまだいません。</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="group-error">{error}</p>}
    </section>
    {record && <><MemberDetails key={memberId} record={record}/><button type="button" className="group-secondary" onClick={revoke} disabled={busy}>このメンバーの参加を停止</button></>}
  </>;
}

function SignIn({ invite, onSignedIn, localRecords, enabled }) {
  const [mode,setMode] = useState(invite ? 'join' : 'login');
  const [code,setCode] = useState(invite);
  const [consent,setConsent] = useState(false);
  const [importLocal,setImportLocal] = useState(false);
  const [newAccount,setNewAccount] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const hasLocalRecords = Boolean(localRecords.profile || localRecords.weights.length || Object.keys(localRecords.meals).length || Object.keys(localRecords.water).length);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);setError('');
    try {
      const response = await groupRequest(mode, {
        code: code.trim(), consent,
        ...(mode === 'join' && importLocal ? { data:localRecords } : {}),
      });
      if (response.loginCode) { setNewAccount(response); setCode(''); }
      else onSignedIn(response.account);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(newAccount.loginCode);setError(''); }
    catch { setError('コードを選択してコピーしてください。'); }
  }
  if (!enabled) return <section className="group-card"><h2>グループへの参加</h2><p>グループは現在ご利用いただけません。</p></section>;
  if (newAccount) return <section className="group-card">
    <h2>ログインコードを保管してください</h2>
    <p>別の端末やログアウト後に使う、ご本人専用のコードです。</p>
    <label>あなたのログインコード<input value={newAccount.loginCode} readOnly onFocus={event=>event.target.select()}/></label>
    <div className="group-actions"><button type="button" className="group-secondary" onClick={copyCode}>コピー</button>
      <button type="button" onClick={()=>onSignedIn(newAccount.account)}>保管したので進む</button></div>
    {error && <p role="alert" className="group-error">{error}</p>}
  </section>;
  return <section className="group-card">
    <div className="group-actions" role="group" aria-label="グループへの接続方法">
      <button type="button" className="group-secondary" aria-pressed={mode==='login'} onClick={()=>{setMode('login');setCode('');setError('');}}>ログイン</button>
      <button type="button" className="group-secondary" aria-pressed={mode==='join'} onClick={()=>{setMode('join');setCode(invite);setError('');}}>招待で参加</button>
    </div>
    <form onSubmit={submit}>
      <label>{mode==='join'?'招待コード':'ログインコード'}
        <input value={code} onChange={event=>setCode(event.target.value)} required type="password" autoComplete="off" spellCheck="false"/>
      </label>
      {mode==='join'&&<>
        <p>参加後に入力したプロフィール、食事、体重・体脂肪、水分の記録を担当コーチと共有します。</p>
        <label className="group-checkbox"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)} required/>コーチに記録を共有することに同意する</label>
        {hasLocalRecords && <label className="group-checkbox"><input type="checkbox" checked={importLocal} onChange={event=>setImportLocal(event.target.checked)}/>この端末の過去の記録も引き継いで共有する</label>}
      </>}
      <button type="submit" disabled={busy}>{busy?'処理中…':mode==='join'?'同意して参加する':'ログインする'}</button>
    </form>
    {error && <p role="alert" className="group-error">{error}</p>}
  </section>;
}

export function GroupPanel({ account, invite, enabled, localRecords, records, sync, onClose, onSignedIn, onSignOut, onAccountChange, onReload }) {
  const [tab,setTab] = useState(account?.role==='coach' ? 'coach' : 'community');
  const [error,setError] = useState('');
  async function signOut() {
    try { await groupRequest('logout');onSignOut(); }
    catch (failure) { setError(failure.message); }
  }
  return <div className="group-modal">
    <header className="group-header">
      <h1>{account?.role==='coach'?'コーチ管理':'グループ'}</h1>
      {onClose && <button className="group-secondary" type="button" onClick={onClose}><Icon name="close"/> 閉じる</button>}
    </header>
    {!account ? <SignIn key={invite} {...{invite,enabled,localRecords,onSignedIn}}/> : <>
      {account.role==='coach' && <div className="group-actions" role="group" aria-label="コーチ画面">
        <button type="button" className="group-secondary" aria-pressed={tab==='coach'} onClick={()=>setTab('coach')}>メンバー管理</button>
        <button type="button" className="group-secondary" aria-pressed={tab==='community'} onClick={()=>setTab('community')}>コミュニティ</button>
      </div>}
      {tab==='coach' ? <CoachPanel/> : <Community account={account} onAccountChange={onAccountChange}/>}
      {sync?.dirty && <section className="group-card">
        <p role={sync.error?'alert':'status'}>{sync.error || '入力内容を同期しています…'}</p>
        <div className="group-actions">
          {sync.error && !sync.conflict && <button type="button" onClick={sync.retry}>同期を再試行</button>}
          {sync.error && <button type="button" className="group-secondary" onClick={()=>downloadGroupDraft(records)}>未同期内容を保存</button>}
          {sync.conflict && <button type="button" className="group-secondary" onClick={onReload}>サーバーの最新記録に戻す</button>}
        </div>
      </section>}
      <button type="button" className="group-secondary" disabled={sync?.dirty} onClick={signOut}>ログアウト</button>
    </>}
    {error && <p role="alert" className="group-error">{error}</p>}
  </div>;
}
