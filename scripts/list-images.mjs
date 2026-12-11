// Génère public/cartes/LISTE-DES-IMAGES.md à partir du catalogue (noms de fichiers attendus).
import { readFileSync, writeFileSync } from 'node:fs';
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const src = readFileSync(new URL('../src/catalog/characters.ts', import.meta.url), 'utf8');
const roster = [...src.matchAll(/'?([a-z-]+)'?: \[('[^\]]+')\]/g)].map((m) => [m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])]);
const cards = readFileSync(new URL('../src/catalog/seasonCards.ts', import.meta.url), 'utf8');
let out = '# Images attendues\n\nDéposez chaque image exactement à ce chemin (dans `public/`). Format WebP (optimisé) ; un PNG ou JPG du même nom est aussi accepté. Une image par carte.\n\n## Personnages\n\n';
for (const [fam, names] of roster) { out += `### ${fam}\n`; for (const n of names) out += `- ${n} → \`cartes/personnages/${fam}/${slug(n)}.webp\`\n`; out += `- Talent de famille (si carte dédiée) → \`cartes/personnages/${fam}/talent.webp\`\n\n`; }
out += '## Cartes Saison\n\n';
for (const m of cards.matchAll(/name: '([^']+)'.*image: '([^']+)'/g)) out += `- ${m[1]} → \`${m[2]}\`\n`;
out += '\n## Lieux\n\n' + ['gue', 'berges', 'foret', 'ruines', 'col'].map((l) => `- \`cartes/lieux/${l}.webp\``).join('\n') + '\n';
writeFileSync(new URL('../public/cartes/LISTE-DES-IMAGES.md', import.meta.url), out);
