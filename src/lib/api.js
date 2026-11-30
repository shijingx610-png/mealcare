// Calls to our own serverless routes. The OpenAI key never leaves the server.

async function postJSON(url, payload) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),65_000);
  try {
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data){
      const error=new Error(data?.error||'AIサービスに接続できません。通信状態とサーバー設定を確認してください。');
      error.status=response.status;
      throw error;
    }
    return data;
  } catch(error) {
    if(error.name==='AbortError') throw new Error('処理がタイムアウトしました。少し待って再試行してください。');
    throw error;
  } finally { clearTimeout(timer); }
}

// The endpoint returns a schema-validated shape, but a stray value must still
// never turn a day's totals into NaN.
function num(v) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
}

function normalizeAnnotation(annotation) {
  if (!annotation) return null;
  const { left, top, right, bottom, targetX, targetY, label, caption } = annotation;
  if (![left, top, right, bottom].every(n => Number.isFinite(n) && n >= 0 && n <= 100)
      || left >= right || top >= bottom || typeof label !== 'string' || !label.trim()
      || !Number.isFinite(targetX) || targetX < left || targetX > right
      || !Number.isFinite(targetY) || targetY < top || targetY > bottom) return null;
  const visibleCaption = typeof caption === 'string' ? caption.replace(/\s+/g, ' ').trim() : '';
  // A nutrient estimate can include hidden food, but a photo arrow needs a visible target.
  if (/隠れ|見えない|覆われ/.test(visibleCaption)) return null;
  return {
    left, top, right, bottom, targetX, targetY,
    label: label.replace(/\s+/g, ' ').trim().slice(0, 20),
    caption: visibleCaption,
  };
}

export function normalizeAIFood(f) {
  if (!f || typeof f !== 'object') return null;
  const name = typeof f.n === 'string' ? f.n.trim() : '';
  if (!name || ['cal','p','f','c'].some(k=>typeof f[k]!=='number'||!Number.isFinite(f[k])||f[k]<0)) return null;
  return {
    n: name,
    cal: Math.round(num(f.cal)),
    p: num(f.p),
    f: num(f.f),
    c: num(f.c),
    salt: typeof f.salt==='number'&&Number.isFinite(f.salt)&&f.salt>=0?num(f.salt):null,
    s: typeof f.s === 'string' ? f.s : '',
    confidence: f.confidence === 'high' || f.confidence === 'low' ? f.confidence : 'medium',
    annotation: normalizeAnnotation(f.annotation),
  };
}

// ── AI photo analysis ──
// `hint` lets the user correct the model ("half portion", "no dressing").
export function analyzePhoto(opts) {
  return postJSON('/api/analyze', {
    base64: opts.base64,
    mediaType: opts.mediaType,
    hint: opts.hint || '',
    mealLabel: opts.mealLabel || '',
  }).then(function (data) {
    const items = (Array.isArray(data.items) ? data.items : []).map(normalizeAIFood).filter(Boolean);
    if(items.length !== data.items?.length) throw new Error('解析結果の一部に不正な値があります。再試行してください。');
    if (items.length === 0) throw new Error(data.note || '食品を判別できませんでした。');
    return { items: items, note: data.note || '' };
  });
}
