import { useState } from 'react';
import App from '../App.jsx';
import './design.css';

const designs = [
  { id: 'line', name: 'A · ライン', detail: '細い線と控えめな緑のアクセント' },
  { id: 'tone', name: 'B · トーン', detail: '朝・昼・夜を落ち着いた色のタイルで区別' },
  { id: 'dock', name: 'C · ドック', detail: '太めの線と浮いたナビゲーション' },
];

function getPreview() {
  if (!import.meta.env.DEV) return null;
  const option = new URLSearchParams(window.location.search).get('design');
  return designs.find(design => design.id === option) ?? null;
}

export function DesignShell() {
  const [preview, setPreview] = useState(getPreview);
  function choose(design) {
    const url = new URL(window.location.href);
    url.searchParams.set('design', design.id);
    window.history.replaceState(null, '', url);
    setPreview(design);
  }

  return <div className="mc-shell" data-design={preview?.id ?? 'dock'}>
    {preview && <div className="mc-design-picker">
      <div className="mc-design-choices" role="group" aria-label="デザインの比較">
        {designs.map(design => <button key={design.id} type="button" aria-pressed={design.id === preview.id}
          onClick={() => choose(design)}>{design.name}</button>)}
      </div>
      <div className="mc-design-detail">{preview.detail}</div>
    </div>}
    <App/>
  </div>;
}
