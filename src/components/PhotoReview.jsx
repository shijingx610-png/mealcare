import { MealPhotoCard } from './MealPhotoCard.jsx';
import { MealSummary } from './MealSummary.jsx';

export function PhotoReview({items,onChange,onAdd,note,preview,mealLabel}) {
  const selected=items.filter(f=>f.selected!==false);
  function update(i,patch){onChange(items.map((f,j)=>i===j?{...f,...patch}:f));}
  const valid=selected.length>0 && selected.every(f=>f.n.trim()&&Number.isFinite(Number(f.qty??1))&&Number(f.qty??1)>0&&Number(f.qty??1)<=20&&['cal','p','f','c'].every(k=>f[k]!==''&&Number.isFinite(Number(f[k]))&&Number(f[k])>=0)&& (f.salt==null||f.salt===''||Number.isFinite(Number(f.salt))&&Number(f.salt)>=0));
  return <div className="photo-review">
    {preview && (valid
      ? <MealPhotoCard preview={preview} foods={selected.map(f=>({...f,qty:Number(f.qty??1)}))} mealLabel={mealLabel}/>
      : <img className="meal-photo" src={preview} alt="解析した食事写真"/>)}
    <MealSummary items={selected} estimated/>
    {note&&<p className="analysis-note">{note}</p>}
    <h3>食品・分量を確認</h3>
    <p className="summary-note">食べないものはチェックを外してください。推定値は「修正」から変更できます。</p>
    {items.map((f,i)=><article className="photo-food" key={i}>
      <div className="photo-food-heading"><label><input type="checkbox" checked={f.selected!==false} onChange={e=>update(i,{selected:e.target.checked})}/><strong>{f.n}</strong></label><span className={'confidence confidence-'+f.confidence}>{f.confidence==='high'?'確度 高':f.confidence==='low'?'要確認':'確度 中'}</span></div>
      <div className="photo-food-meta">{f.s} · {Math.round(f.cal*(f.qty||1))} kcal</div>
      <label className="quantity-label">食べた量（倍）<input aria-label={`${f.n}の分量`} type="number" min="0.1" max="20" step="0.1" value={f.qty??1} onChange={e=>update(i,{qty:e.target.value===''?'':Number(e.target.value)})}/></label>
      <details><summary>食品名・栄養値を修正</summary>
        <label>食品名<input value={f.n} onChange={e=>update(i,{n:e.target.value,annotation:f.annotation&&{...f.annotation,label:e.target.value,caption:''}})}/></label>
        {f.annotation && <label className="photo-arrow-toggle"><input type="checkbox" checked={f.showArrow!==false} onChange={e=>update(i,{showArrow:e.target.checked})}/>「{f.n}」の矢印を写真に表示</label>}
        <label>基準の量<input value={f.s} onChange={e=>update(i,{s:e.target.value})}/></label>
        <div className="photo-edit-grid">{[['cal','kcal'],['p','P (g)'],['f','F (g)'],['c','C (g)'],['salt','食塩 (g)']].map(([k,label])=><label key={k}>{label}<input type="number" min="0" step="0.1" value={f[k]??''} placeholder={k==='salt'?'未推定':''} onChange={e=>update(i,{[k]:e.target.value===''?(k==='salt'?null:''):Number(e.target.value)})}/></label>)}</div>
        <p className="summary-note">基準の量あたりの値です。食べた量の倍率は自動で反映されます。</p>
      </details>
    </article>)}
    <button className="photo-save" disabled={!valid} onClick={()=>onAdd(selected.map(f=>{const {selected:_selected,annotation:_annotation,showArrow:_showArrow,...food}=f;return {...food,qty:Number(food.qty||1)};}))}>選択した{selected.length}品を記録する</button>
  </div>;
}
