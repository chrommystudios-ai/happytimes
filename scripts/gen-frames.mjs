// Generates placeholder hero frames (SVG) + manifest. Replace /public/frames* with real frames later
// and update public/frames-manifest.json (count, ext, width, height).
import { mkdirSync, writeFileSync } from 'node:fs'

const sets = [
  { dir: 'frames', count: 180, w: 1280, h: 720 },
  { dir: 'frames-mobile', count: 90, w: 540, h: 960 },
]

function frame(t, w, h) {
  const cx = w / 2
  const base = h * 0.72
  const cw = Math.min(w, h) * 0.42
  const lh = cw * 0.16
  const ph = (a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
  s += `<rect width="${w}" height="${h}" fill="#FFD4CE"/>`
  for (let x = 0; x < w; x += 96) s += `<rect x="${x}" width="48" height="${h}" fill="#FECCC5"/>`
  s += `<ellipse cx="${cx}" cy="${base + 12}" rx="${cw * 0.85}" ry="${lh * 0.6}" fill="#F6F3EE"/>`
  // 1 mix: bowl and swirl
  const mix = 1 - ph(0.18, 0.26)
  if (mix > 0) {
    s += `<g opacity="${mix}"><path d="M${cx - cw / 2} ${base - cw * 0.5}h${cw}a${cw / 2} ${cw / 2} 0 0 1-${cw} 0z" fill="#B83249"/>`
    const a = t * 40
    s += `<ellipse cx="${cx}" cy="${base - cw * 0.5}" rx="${cw / 2}" ry="${lh * 0.4}" fill="#5a3a2a"/>`
    s += `<path d="M${cx + Math.cos(a) * cw * 0.3} ${base - cw * 0.5}a${cw * 0.15} ${lh * 0.2} 0 1 1 1 0" stroke="#F6F3EE" stroke-width="6" fill="none"/></g>`
  }
  // 2 bake: sponge rises
  const rise = ph(0.2, 0.4)
  // 3 layers
  const layers = rise < 1 ? 1 : 1 + Math.round(ph(0.4, 0.6) * 2)
  if (t >= 0.2) {
    for (let i = 0; i < layers; i++) {
      const hh = lh * (i === 0 ? rise : 1)
      const y = base - (i + 1) * lh - (i === 0 ? 0 : 0) + (lh - hh)
      s += `<rect x="${cx - cw / 2}" y="${y}" width="${cw}" height="${hh}" rx="10" fill="#6b3f2a"/>`
      if (i < layers - 1) s += `<rect x="${cx - cw / 2}" y="${y - 6}" width="${cw}" height="10" fill="#F6F3EE"/>`
    }
  }
  // 4 frost
  const fr = ph(0.6, 0.8)
  if (fr > 0) {
    const top = base - 3 * lh
    s += `<rect x="${cx - cw / 2 - 6}" y="${top - 8}" width="${cw + 12}" height="${3 * lh * fr + 8}" rx="14" fill="#F26673" opacity="0.95"/>`
  }
  // 5 decorate: cherries
  const dc = ph(0.8, 1)
  for (let i = 0; i < 5; i++) {
    const p = Math.min(1, Math.max(0, dc * 5 - i))
    if (p > 0) {
      const x = cx - cw * 0.4 + i * cw * 0.2
      s += `<circle cx="${x}" cy="${base - 3 * lh - 14 - (1 - p) * 60}" r="12" fill="#B83249" stroke="#333" stroke-width="3" opacity="${p}"/>`
    }
  }
  return s + '</svg>'
}

for (const { dir, count, w, h } of sets) {
  mkdirSync(`public/${dir}`, { recursive: true })
  for (let i = 0; i < count; i++) {
    writeFileSync(`public/${dir}/${String(i + 1).padStart(4, '0')}.svg`, frame(i / (count - 1), w, h))
  }
}

writeFileSync(
  'public/frames-manifest.json',
  JSON.stringify(
    {
      placeholder: true,
      desktop: { dir: '/frames', count: 180, ext: 'svg', width: 1280, height: 720 },
      mobile: { dir: '/frames-mobile', count: 90, ext: 'svg', width: 540, height: 960 },
      mobileMaxWidth: 767,
      preload: 20,
      captions: [
        { at: 0, text: 'Mix' },
        { at: 0.18, text: 'Bake' },
        { at: 0.36, text: 'Layer' },
        { at: 0.54, text: 'Frost' },
        { at: 0.72, text: 'Decorate' },
        { at: 0.9, text: 'Order your cake' },
      ],
    },
    null,
    2,
  ),
)
console.log('frames generated')
