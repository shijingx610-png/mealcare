export async function groupRequest(action, payload = {}) {
  const response = await fetch('/api/group', {
    method:'POST', headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ action, ...payload }),
    signal:AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'グループに接続できませんでした。');
    error.status = response.status;
    throw error;
  }
  return data;
}

// A draft belongs to a single signed-in participant and stays in the tab.
export function groupDraft(id) {
  try { return JSON.parse(sessionStorage.getItem('mealcare-group-draft:' + id)); }
  catch { return null; }
}
export function storeGroupDraft(id, draft) {
  try {
    const key = 'mealcare-group-draft:' + id;
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch { /* In-memory inputs still stay available for retry. */ }
}

export function currentInvite() {
  const value = new URLSearchParams(window.location.hash.slice(1)).get('invite');
  return /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : '';
}

export function downloadGroupDraft(data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], { type:'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mealcare-unsynced.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
