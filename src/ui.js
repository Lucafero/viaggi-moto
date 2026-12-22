// Elementi grafici: icone, copertine, avatar, grafici. Solo disegno, nessun dato.
import { MOROCCO_COVER } from './marocco-cover.js';

const svg = (body, color, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

// Icone delle categorie di spesa: [disegno, colore icona, colore sfondo]
const CAT_ICONS = {
  spesa: ['<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11l2-8H6"/>', '#4fbf86', 'rgba(79,191,134,.16)'],
  carburante: ['<path d="M3 21h11V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path d="M14 10h2a2 2 0 0 1 2 2v4a2 2 0 0 0 4 0V8l-3-3"/><path d="M7 7h3"/>', '#a77bf0', 'rgba(167,123,240,.17)'],
  pernotto: ['<path d="M3 20 12 4l9 16z"/><path d="M12 20v-6"/>', '#f08a6c', 'rgba(240,138,108,.17)'],
  ristorante: ['<path d="M4 3v8a3 3 0 0 0 6 0V3M7 3v18"/><path d="M17 3c-2 2-3 5-3 8h4V3zM18 11v10"/>', '#e8b43c', 'rgba(232,180,60,.17)'],
  trasporti: ['<path d="M3 17l2 4h14l2-4z"/><path d="M5 17V9h14v8"/><path d="M12 3v6M9 6h6"/>', '#4aa8e8', 'rgba(74,168,232,.17)'],
  moto: ['<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.5-.5-.5-2.5z"/>', '#59c3c8', 'rgba(89,195,200,.17)'],
  altro: ['<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', '#a8998a', 'rgba(168,153,138,.18)'],
  rimborso: ['<path d="M7 7h13l-4-4M17 17H4l4 4"/>', '#e0703f', 'rgba(224,112,63,.16)'],
};
export const CAT_COLORS = Object.fromEntries(Object.entries(CAT_ICONS).map(([k, v]) => [k, v[1]]));
export function catIcon(cat) {
  const [body, color, bg] = CAT_ICONS[cat] || CAT_ICONS.altro;
  return `<div class="ic" style="background:${bg}">${svg(body, color)}</div>`;
}

// Colori fissi dei partecipanti, nell'ordine in cui sono nel viaggio.
const PALETTE = ['#f4c25b', '#7fb3ff', '#6cc38f', '#ff8a7a', '#c9a7ff', '#4dd0e1', '#f48fb1', '#aed581'];
export const memberColor = (members, id) => PALETTE[Math.max(0, members.findIndex((m) => m.id === id)) % PALETTE.length];
export function avatar(members, id, name, size = 20) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return `<span class="av" style="background:${memberColor(members, id)};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px">${initial}</span>`;
}

// Icone della barra in basso.
const NAV = {
  spese: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  saldi: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  tappe: '<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/>',
  bacheca: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
  viaggio: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
};
export const navIcon = (k) => `<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${NAV[k]}</svg>`;

// Copertine dei viaggi (disegni vettoriali, funzionano anche offline).
export const COVERS = {
  marocco: { name: 'Marocco', art: '' },
  deserto: { name: 'Deserto', art: `
    <defs><linearGradient id="cv-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8432a"/><stop offset=".6" stop-color="#e0703f"/><stop offset="1" stop-color="#f0a35c"/></linearGradient></defs>
    <rect width="400" height="200" fill="url(#cv-d)"/>
    <circle cx="305" cy="112" r="44" fill="#f9d77a" opacity=".95"/>
    <path d="M0 140 Q95 98 185 132 T400 118 V200 H0Z" fill="#e8a868"/>
    <path d="M0 170 Q125 132 235 164 T400 152 V200 H0Z" fill="#d68a4f"/>
    <g fill="#3b2a1e" opacity=".8"><path d="M255 140l6-13 6 13z"/><rect x="246" y="139" width="30" height="3.5" rx="1.7"/></g>` },
  montagna: { name: 'Montagna', art: `
    <defs><linearGradient id="cv-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d5f8a"/><stop offset="1" stop-color="#8ec5e8"/></linearGradient></defs>
    <rect width="400" height="200" fill="url(#cv-m)"/>
    <circle cx="320" cy="58" r="22" fill="#fff6d5" opacity=".9"/>
    <path d="M0 150 L80 70 L140 125 L215 45 L300 130 L350 90 L400 125 V200 H0Z" fill="#46637d"/>
    <path d="M215 45 L238 70 L224 66 L212 78 L198 62Z M80 70 L98 88 L86 86 L76 94 L66 84Z" fill="#fff" opacity=".9"/>
    <path d="M0 175 Q100 140 200 168 T400 158 V200 H0Z" fill="#2f4a3a"/>` },
  mare: { name: 'Mare', art: `
    <defs><linearGradient id="cv-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8fb8"/><stop offset=".55" stop-color="#7fd0e8"/><stop offset=".56" stop-color="#1c7fa6"/><stop offset="1" stop-color="#145f80"/></linearGradient></defs>
    <rect width="400" height="200" fill="url(#cv-s)"/>
    <circle cx="300" cy="96" r="30" fill="#ffe08a"/>
    <g stroke="#bfefff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"><path d="M40 140h50M150 158h70M260 142h60M90 176h80"/></g>
    <path d="M0 200 Q60 165 130 175 T260 172 Q330 168 400 185 V200Z" fill="#e9cf9a"/>` },
  bosco: { name: 'Bosco', art: `
    <defs><linearGradient id="cv-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7d4f"/><stop offset="1" stop-color="#a8d08d"/></linearGradient></defs>
    <rect width="400" height="200" fill="url(#cv-b)"/>
    <circle cx="90" cy="60" r="26" fill="#fff3c4" opacity=".85"/>
    <g fill="#24553a">${[40, 95, 150, 205, 260, 315, 370].map((x, i) => `<path d="M${x} ${150 - (i % 3) * 18} l22 50 h-44z M${x} ${125 - (i % 3) * 18} l17 38 h-34z"/>`).join('')}</g>
    <path d="M0 185 Q200 160 400 185 V200 H0Z" fill="#1d3f2b"/>` },
};
export const coverSvg = (key, animated = false) => key === 'marocco'
  ? `<div class="cover-photo"><img src="${MOROCCO_COVER}" alt="">${animated ? '<canvas data-morocco-flag aria-hidden="true"></canvas>' : ''}<div class="cover-shade"></div></div>`
  : `<svg class="cover-art" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">${(COVERS[key] || COVERS.deserto).art}</svg>`;

// Anima soltanto la bandiera già presente nella fotografia: ridisegna sottili
// strisce verticali con un'onda lenta, senza video e senza file aggiuntivi.
export function initCoverAnimations(root = document) {
  root.querySelectorAll('canvas[data-morocco-flag]:not([data-started])').forEach((canvas) => {
    canvas.dataset.started = '1';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.src = MOROCCO_COVER;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let last = 0;

    const draw = (time = 0) => {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height || !img.naturalWidth) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(box.width * dpr);
      const height = Math.round(box.height * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      // Stesso ritaglio di object-fit: cover; object-position: 62% 58%.
      const aspect = width / height;
      const cropW = Math.min(img.naturalWidth, img.naturalHeight * aspect);
      const cropH = cropW / aspect;
      const cropX = (img.naturalWidth - cropW) * 0.62;
      const cropY = (img.naturalHeight - cropH) * 0.58;
      const scaleX = width / cropW;
      const scaleY = height / cropH;
      const mapX = (x) => (x - cropX) * scaleX;
      const mapY = (y) => (y - cropY) * scaleY;

      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, width, height);

      // Zona della bandiera nella fotografia 1400×700; l'asta è a x≈1299.
      const flag = { x: 1028, y: 88, w: 270, h: 234, pole: 1298 };
      // Copre la bandiera ferma con cielo vicino, poi la ridisegna a strisce.
      ctx.save();
      ctx.beginPath();
      ctx.rect(mapX(flag.x), mapY(flag.y), flag.w * scaleX, flag.h * scaleY);
      ctx.clip();
      ctx.filter = `blur(${Math.max(1, dpr)}px)`;
      ctx.drawImage(img, 752, flag.y, flag.w, flag.h,
        mapX(flag.x), mapY(flag.y), flag.w * scaleX, flag.h * scaleY);
      ctx.filter = 'none';

      for (let sx = flag.x; sx < flag.pole; sx += 3) {
        const distance = (flag.pole - sx) / flag.w;
        const amplitude = 5.2 * Math.pow(distance, 0.8);
        const phase = time * 0.0021 - sx * 0.018;
        const dy = (Math.sin(phase) + Math.sin(phase * 0.63 + 1.3) * 0.35) * amplitude;
        const dx = mapX(sx);
        const dw = 3 * scaleX + 1;
        ctx.drawImage(img, sx, flag.y, 3, flag.h,
          dx, mapY(flag.y) + dy * scaleY, dw, flag.h * scaleY);
        const light = Math.cos(phase) * 0.045 * distance;
        if (light) {
          ctx.fillStyle = light > 0
            ? `rgba(255,255,255,${light})`
            : `rgba(70,0,0,${-light})`;
          ctx.fillRect(dx, mapY(flag.y) + dy * scaleY, dw, flag.h * scaleY);
        }
      }
      ctx.restore();

      // L'asta resta ferma sopra il tessuto.
      ctx.drawImage(img, 1293, 68, 12, 562,
        mapX(1293), mapY(68), 12 * scaleX, 562 * scaleY);
      return true;
    };

    const frame = (time) => {
      if (!canvas.isConnected) return;
      if (!document.hidden && time - last >= 33) {
        if (draw(time)) last = time;
      }
      requestAnimationFrame(frame);
    };

    const start = () => {
      if (reduced) draw(0);
      else requestAnimationFrame(frame);
    };
    if (img.complete && img.naturalWidth) start();
    else {
      img.addEventListener('load', start, { once: true });
      img.addEventListener('error', () => canvas.remove(), { once: true });
    }
  });
}

// Grafico a ciambella. parts: [{value, color}]
export function donut(parts, centerText) {
  const tot = parts.reduce((s, p) => s + p.value, 0) || 1;
  let off = 25;
  const rings = parts.map((p) => {
    const pct = (p.value / tot) * 100;
    const el = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${p.color}" stroke-width="6" stroke-dasharray="${pct.toFixed(2)} ${(100 - pct).toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>`;
    off -= pct;
    return el;
  }).join('');
  return `<svg class="donut" viewBox="0 0 42 42" width="112" height="112"><circle cx="21" cy="21" r="15.9" fill="none" stroke="var(--soft)" stroke-width="6"/>${rings}
    <text x="21" y="22.6" text-anchor="middle" font-size="5.6" font-weight="800" fill="currentColor">${centerText}</text></svg>`;
}
