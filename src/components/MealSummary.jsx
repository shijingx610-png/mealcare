import { getMacros, pfcBalance } from '../lib/nutrition.js';

export function MealSummary({items, title='この食事の栄養まとめ', estimated=false}) {
  const m=getMacros(items), balance=pfcBalance(m);
  const prefix=estimated?'約 ':'';
  return <section className="meal-summary" aria-label={title}>
    <div className="summary-heading">{title}<span>{estimated?'写真からの推定':'記録した食品の合計'}</span></div>
    <div className="summary-energy">{prefix}{Math.round(m.cal).toLocaleString()} <small>kcal</small></div>
    <div className="summary-grid">
      {[['たんぱく質',m.p,'P'],['脂質',m.f,'F'],['炭水化物',m.c,'C']].map(([label,value,k])=><div key={k}><span>{label}</span><strong>{prefix}{value}<small> g</small></strong></div>)}
    </div>
    <div className="summary-salt"><span>食塩相当量</span><strong>{m.saltComplete?`${prefix}${m.salt} g`:m.salt>0?`${m.salt} g ＋ 未推定分`:'未推定'}</strong></div>
    <div className="summary-heading">PFCバランス<small>エネルギー比</small></div>
    <div className="pfc-bar" role="img" aria-label={`P ${balance.p}%、F ${balance.f}%、C ${balance.c}%`}>
      {['p','f','c'].map(k=><span key={k} className={'pfc-'+k} style={{width:balance[k]+'%'}}/>)}
    </div>
    <div className="pfc-labels"><span>P {balance.p}%</span><span>F {balance.f}%</span><span>C {balance.c}%</span></div>
    <p className="summary-note">P・Cは4kcal/g、Fは9kcal/gで計算。アルコール等のため総カロリーとは一致しないことがあります。{estimated?'量・調味料で数値は変わります。':''}</p>
  </section>;
}
