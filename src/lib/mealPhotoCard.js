import { getMacros, pfcBalance } from './nutrition.js';

const ink = '#fff7e9';
const accents = ['#ed9c9c', '#ebca74', '#a3c6e6'];
const fontFamily = '"MealCare Handwriting", "Klee", "Hiragino Maru Gothic ProN", sans-serif';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const right = box => box.x + box.w;
const bottom = box => box.y + box.h;
const center = box => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

function overlap(a, b, margin = 0) {
  return Math.max(0, Math.min(right(a), right(b) + margin) - Math.max(a.x, b.x - margin))
    * Math.max(0, Math.min(bottom(a), bottom(b) + margin) - Math.max(a.y, b.y - margin));
}

function nearestPoint(box, point) {
  return { x: clamp(point.x, box.x, right(box)), y: clamp(point.y, box.y, bottom(box)) };
}

function lettering(ctx, value, x, y, size, maxWidth, shadow = true) {
  ctx.save();
  ctx.font = `${size}px ${fontFamily}`;
  ctx.fillStyle = ink;
  if (shadow) {
    ctx.shadowColor = '#211509ee';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
    ctx.strokeStyle = '#30231e99';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    if (maxWidth) ctx.strokeText(value, x, y, maxWidth);
    else ctx.strokeText(value, x, y);
  }
  if (maxWidth) ctx.fillText(value, x, y, maxWidth);
  else ctx.fillText(value, x, y);
  ctx.restore();
}

function sketchFrame(ctx, box, radius = 13) {
  const { x, y, w } = box;
  ctx.beginPath();
  ctx.moveTo(x + radius, y + 1);
  ctx.quadraticCurveTo(x + w * .46, y - 3, x + w - radius, y + 1);
  ctx.quadraticCurveTo(right(box) + 1, y - 1, right(box), y + radius);
  ctx.lineTo(right(box) - 1, bottom(box) - radius);
  ctx.quadraticCurveTo(right(box) + 1, bottom(box), right(box) - radius, bottom(box));
  ctx.quadraticCurveTo(x + w * .49, bottom(box) + 3, x + radius, bottom(box));
  ctx.quadraticCurveTo(x - 1, bottom(box), x, bottom(box) - radius);
  ctx.lineTo(x + 1, y + radius);
  ctx.quadraticCurveTo(x - 1, y, x + radius, y + 1);
  ctx.stroke();
}

// Prefer quieter patches of the actual photo for text. Sample a small copy
// so layout stays quick when a portion or selection changes.
function makeTextureScore(photo, area) {
  const resolution = 96;
  const thumb = document.createElement('canvas');
  thumb.width = thumb.height = resolution;
  const ctx = thumb.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(photo, 0, 0, resolution, resolution);
  const pixels = ctx.getImageData(0, 0, resolution, resolution).data;
  const luminance = (x, y) => {
    const i = (y * resolution + x) * 4;
    return pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07;
  };

  return (box) => {
    let score = 0;
    let samples = 0;
    for (let j = 1; j <= 4; j++) {
      for (let i = 1; i <= 8; i++) {
        const px = (box.x + box.w * i / 9 - area.x) / area.w;
        const py = (box.y + box.h * j / 5 - area.y) / area.h;
        if (px < 0 || px > 1 || py < 0 || py > 1) continue;
        const x = clamp(Math.round(px * (resolution - 1)), 1, resolution - 2);
        const y = clamp(Math.round(py * (resolution - 1)), 1, resolution - 2);
        const level = luminance(x, y);
        score += level * .13 + Math.abs(level - luminance(x + 1, y)) + Math.abs(level - luminance(x, y + 1));
        samples++;
      }
    }
    return samples ? score / samples : 0;
  };
}

function photoBounds(annotation, area) {
  const { left, right, top, bottom } = annotation;
  return {
    x: area.x + area.w * left / 100,
    y: area.y + area.h * top / 100,
    w: area.w * (right - left) / 100,
    h: area.h * (bottom - top) / 100,
  };
}

function findLabel(box, target, w, h, width, safeBottom, occupied, dishes, textureScore) {
  const mid = center(box);
  const locations = [];
  for (const gap of [28, 72, 132]) {
    for (const x of [box.x, mid.x - w / 2, right(box) - w]) {
      locations.push({ x, y: box.y - gap - h }, { x, y: bottom(box) + gap });
    }
    for (const y of [box.y, mid.y - h / 2, bottom(box) - h]) {
      locations.push({ x: box.x - gap - w, y }, { x: right(box) + gap, y });
    }
  }

  let best = null;
  let bestScore = Infinity;
  for (const location of locations) {
    const candidate = {
      x: clamp(location.x, 22, width - w - 22),
      y: clamp(location.y, 18, safeBottom - h),
      w, h,
    };
    if (occupied.some(other => overlap(candidate, other, 12))) continue;
    const area = w * h;
    if (overlap(candidate, box, 9) > area * .10) continue;
    const dishOverlap = dishes.reduce((sum, dish) => sum + overlap(candidate, dish.box) / area, 0);
    const start = nearestPoint(candidate, target);
    const distance = Math.hypot(start.x - target.x, start.y - target.y);
    if (distance < 12 || distance > 400) continue;
    const score = textureScore(candidate) + distance * .21 + dishOverlap * 220;
    if (score < bestScore) {
      best = { ...candidate, start, target };
      bestScore = score;
    }
  }
  return best;
}

function arrow(ctx, start, target) {
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const angle = Math.atan2(dy, dx);
  const bend = Math.min(24, Math.hypot(dx, dy) * .2);
  const cx = (start.x + target.x) / 2 - Math.sin(angle) * bend;
  const cy = (start.y + target.y) / 2 + Math.cos(angle) * bend;
  const endAngle = Math.atan2(target.y - cy, target.x - cx);

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#24190eee';
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(cx, cy, target.x, target.y);
  for (const side of [-1, 1]) {
    const wing = endAngle + side * .56;
    ctx.moveTo(target.x - 11 * Math.cos(wing), target.y - 11 * Math.sin(wing));
    ctx.lineTo(target.x, target.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawTitle(ctx, box, mealLabel) {
  ctx.save();
  ctx.translate(box.x, box.y + 8);
  ctx.rotate(-.035);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.shadowColor = '#24190e';
  ctx.shadowBlur = 7;
  sketchFrame(ctx, { x: 0, y: 0, w: box.w, h: box.h });
  lettering(ctx, `${mealLabel || '食事'}のログ`, 16, 44, 39, box.w - 30);
  ctx.beginPath();
  ctx.setLineDash([9, 7]);
  ctx.moveTo(16, 55);
  ctx.lineTo(box.w - 16, 53);
  ctx.stroke();
  ctx.restore();
}

function drawFooter(ctx, width, height, foods, unplaced) {
  const y = height - 109;
  const macros = getMacros(foods);
  const pfc = pfcBalance(macros);
  const salt = macros.saltComplete ? `約 ${macros.salt} g` : macros.salt ? `${macros.salt} g＋不明` : '未推定';
  const metrics = [
    ['エネルギー', `約 ${Math.round(macros.cal).toLocaleString('ja-JP')} kcal`],
    ['たんぱく質', `約 ${macros.p} g`], ['脂質', `約 ${macros.f} g`],
    ['炭水化物', `約 ${macros.c} g`], ['食塩相当量', salt],
  ];
  const shade = ctx.createLinearGradient(0, y - 108, 0, height);
  shade.addColorStop(0, '#1b120900');
  shade.addColorStop(.53, '#20150bbd');
  shade.addColorStop(1, '#18100cde');
  ctx.fillStyle = shade;
  ctx.fillRect(0, y - 108, width, height - y + 108);
  if (unplaced.length) {
    const names = unplaced.map(food => food.annotation?.label || food.n);
    lettering(ctx, `料理メモ：${names.join('、')}`, 23, y - 13, 25, width - 46);
  }

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  lettering(ctx, 'ざっくり栄養まとめ（写真からの推定）', 23, y + 17, 25, 633);
  metrics.forEach(([label, value], index) => {
    const { x, w } = { x: 22 + index * 134, w: 125 };
    const box = { x, y: y + 25, w, h: 68 };
    sketchFrame(ctx, box, 11);
    ctx.textAlign = 'center';
    lettering(ctx, label, x + w / 2, y + 48, 20, w - 13);
    lettering(ctx, value, x + w / 2, y + 78, 25, w - 14);
    ctx.textAlign = 'left';
  });

  const chartX = 711;
  const chartWidth = width - chartX - 36;
  sketchFrame(ctx, { x: chartX - 12, y: y - 5, w: chartWidth + 24, h: 98 });
  lettering(ctx, 'PFC バランス（目安）', chartX, y + 18, 24, chartWidth);
  const ratios = [pfc.p, pfc.f, pfc.c];
  const barY = y + 31;
  ctx.fillStyle = '#ffedcc26';
  ctx.fillRect(chartX, barY, chartWidth, 23);
  let x = chartX;
  ratios.forEach((ratio, index) => {
    const w = chartWidth * ratio / 100;
    if (!w) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, barY, w, 23);
    ctx.clip();
    ctx.strokeStyle = accents[index];
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = -25; i < w; i += 6) {
      ctx.moveTo(x + i, barY + 23);
      ctx.lineTo(x + i + 25, barY);
    }
    ctx.stroke();
    ctx.restore();
    x += w;
  });
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(chartX, barY, chartWidth, 23);
  lettering(ctx, `P ${pfc.p}%    F ${pfc.f}%    C ${pfc.c}%`, chartX, y + 80, 24, chartWidth);
}

export function drawMealPhotoCard(canvas, photo, foods, mealLabel) {
  const width = 1080;
  const height = clamp(Math.round(width * photo.naturalHeight / photo.naturalWidth), 530, 2100);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#30231e';
  ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / photo.naturalWidth, height / photo.naturalHeight);
  const w = photo.naturalWidth * scale;
  const h = photo.naturalHeight * scale;
  const area = { x: (width - w) / 2, y: (height - h) / 2, w, h };
  ctx.drawImage(photo, area.x, area.y, w, h);

  const textureScore = makeTextureScore(photo, area);
  const dishes = foods.filter(food => food.annotation && food.showArrow !== false).map(food => ({
    ...food, box: photoBounds(food.annotation, area),
    target: {
      x: area.x + area.w * food.annotation.targetX / 100,
      y: area.y + area.h * food.annotation.targetY / 100,
    },
  }));
  const titleWidth = 244;
  const titleOptions = [24, (width - titleWidth) / 2, width - titleWidth - 32]
    .map(x => ({ x, y: 23, w: titleWidth, h: 65 }));
  const titleScore = box => textureScore(box)
    + dishes.reduce((sum, dish) => sum + overlap(box, dish.box) / 60, 0);
  const title = titleOptions.sort((a, b) => titleScore(a) - titleScore(b))[0];
  const occupied = [{ ...title, h: title.h + 14 }];
  const labels = [];

  for (const dish of dishes.slice(0, 8)) {
    const { label, caption } = dish.annotation;
    ctx.font = `31px ${fontFamily}`;
    const labelWidth = ctx.measureText(label).width;
    ctx.font = `23px ${fontFamily}`;
    const captionWidth = ctx.measureText(caption).width;
    const widthNeeded = clamp(Math.max(labelWidth, captionWidth) + 22, 90, 318);
    const placement = findLabel(dish.box, dish.target, widthNeeded, caption ? 65 : 39, width, height - 144, occupied, dishes, textureScore);
    if (!placement) continue;
    labels.push({ ...placement, dish });
    occupied.push(placement, { x: placement.target.x - 7, y: placement.target.y - 7, w: 14, h: 14 });
  }

  const placed = new Set(labels.map(label => label.dish.annotation));
  drawFooter(ctx, width, height, foods, foods.filter(food => !placed.has(food.annotation)));
  for (const label of labels) arrow(ctx, label.start, label.target);
  for (const [index, label] of labels.entries()) {
    ctx.save();
    ctx.translate(label.x + 10, label.y + 30);
    ctx.rotate(index % 2 === 0 ? -.04 : .025);
    lettering(ctx, label.dish.annotation.label, 0, 0, 31, label.w - 20);
    if (label.dish.annotation.caption) lettering(ctx, label.dish.annotation.caption, 0, 27, 23, label.w - 20);
    ctx.restore();
  }
  drawTitle(ctx, title, mealLabel);
  return true;
}
