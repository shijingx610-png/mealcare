import { useEffect, useRef, useState } from 'react';
import { drawMealPhotoCard } from '../lib/mealPhotoCard.js';

export function MealPhotoCard({ preview, foods, mealLabel }) {
  const canvas = useRef(null);
  const [source, setSource] = useState(null);
  const [error, setError] = useState('');
  const photo = source?.url === preview ? source.photo : null;

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.onload = async () => {
      await document.fonts?.load('26px "MealCare Handwriting"').catch(() => {});
      if (!cancelled) setSource({ url: preview, photo: image });
    };
    image.onerror = () => setSource({ url: preview, photo: null });
    image.src = preview;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [preview]);

  useEffect(() => {
    if (photo && canvas.current) drawMealPhotoCard(canvas.current, photo, foods, mealLabel);
  }, [photo, foods, mealLabel]);

  function download() {
    setError('');
    canvas.current.toBlob(blob => {
      if (!blob) {
        setError('画像を保存できませんでした。もう一度お試しください。');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'MealCare-食事ログ.jpg';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, 'image/jpeg', 0.94);
  }

  return <section className="photo-card" aria-label="食事ログ画像">
    {photo ? <canvas ref={canvas} role="img" aria-label="食事写真に選択中の料理と栄養を載せた食事ログ"/>
      : <img className="meal-photo" src={preview} alt="解析した食事写真"/>}
    <button type="button" className="photo-card-download" disabled={!photo} onClick={download}>食事ログ画像を保存</button>
    {error && <p role="alert">{error}</p>}
    {source?.url === preview && !photo && <p role="alert">プレビューを表示できませんでした。別の写真をお試しください。</p>}
  </section>;
}
