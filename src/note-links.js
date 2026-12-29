// Link scritti nelle note delle tappe: nel testo restano indirizzi normali,
// ma nella scheda tappa vengono mostrati come pulsanti cliccabili separati.
// Solo http/https: altri schemi (javascript:, data:, ecc.) restano testo.
const URL_RE = /https?:\/\/[^\s<>"']+/gi;

function cleanUrl(raw) {
  let url = String(raw || '');
  // Toglie punteggiatura finale che appartiene alla frase, non all'indirizzo.
  while (/[.,;:!?]$/.test(url)) url = url.slice(0, -1);
  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    while (url.endsWith(close) && url.split(close).length > url.split(open).length) {
      url = url.slice(0, -1);
    }
  }
  return url;
}

export function noteLinkLabel(url) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return 'Apri link'; }
  if (host === 'park4night.com') return 'Park4Night';
  if (host === 'ioverlander.com') return 'iOverlander';
  if (host.endsWith('campercontact.com')) return 'Campercontact';
  if (host.endsWith('searchforsites.co.uk')) return 'Searchforsites';
  if (host === 'google.com' || host.endsWith('.google.com') || host === 'maps.app.goo.gl') return 'Google Maps';
  if (host === 'morovernight.com') return 'MoroVernight';
  return host || 'Apri link';
}

export function extractNoteLinks(text) {
  const found = [];
  const seen = new Set();
  for (const match of String(text || '').matchAll(URL_RE)) {
    const url = cleanUrl(match[0]);
    if (!url || seen.has(url)) continue;
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) continue;
    } catch { continue; }
    seen.add(url);
    found.push({ url, label: noteLinkLabel(url) });
  }
  return found;
}

// Testo da mostrare nella scheda: gli indirizzi lunghi spariscono perché
// diventano pulsanti sotto la nota; il resto resta com'era.
export function noteTextWithoutLinks(text) {
  return String(text || '')
    .replace(URL_RE, (raw) => {
      const url = cleanUrl(raw);
      return raw.slice(url.length);
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}
