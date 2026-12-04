import { useEffect, useMemo, useRef, useState } from 'react';
import { groupRequest, storeGroupDraft } from './groups.js';

function serialize(value) {
  return JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key,item[key]])) : item);
}

export function useGroupSync(member, records, initialVersion) {
  const outgoing = useMemo(() => serialize(records), [records]);
  const [synced, setSynced] = useState(() => member ? serialize(member.data) : outgoing);
  const version = useRef(initialVersion);
  const inFlight = useRef(false);
  const [status, setStatus] = useState({ error:'', conflict:false });
  const [attempt, setAttempt] = useState(0);
  const dirty = Boolean(member) && outgoing !== synced;

  useEffect(() => {
    if (!member) return;
    if (!dirty) {
      storeGroupDraft(member.id,null);
      return;
    }
    storeGroupDraft(member.id,{ version:version.current, data:records });
    if (status.error || inFlight.current) return;

    const timer = setTimeout(async () => {
      inFlight.current = true;
      try {
        const saved = await groupRequest('save', { version:version.current, data:records });
        version.current = saved.version;
        setSynced(outgoing);
      } catch (error) {
        setStatus({ error:error.message || '同期に失敗しました。', conflict:error.status === 409 });
      } finally {
        inFlight.current = false;
        setAttempt(value => value + 1);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [member, records, outgoing, dirty, status.error, attempt]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event) { event.preventDefault(); event.returnValue = ''; }
    window.addEventListener('beforeunload',warn);
    return () => window.removeEventListener('beforeunload',warn);
  }, [dirty]);

  return { ...status, dirty, retry:() => setStatus({ error:'', conflict:false }) };
}
