const fs = require('fs');
const path = require('path');

const items = [
  { color: '#FF4444', accent: '#CC2222', label: '1', name: 'Cherry' },
  { color: '#8B44FF', accent: '#6622CC', label: '2', name: 'Grape' },
  { color: '#FF8C00', accent: '#CC6600', label: '3', name: 'Orange' },
  { color: '#FFD700', accent: '#CCAA00', label: '4', name: 'Lemon' },
  { color: '#DC143C', accent: '#AA0022', label: '5', name: 'Apple' },
  { color: '#9ACD32', accent: '#6B8E23', label: '6', name: 'Pear' },
  { color: '#FF69B4', accent: '#CC4488', label: '7', name: 'Peach' },
  { color: '#DAA520', accent: '#AA8010', label: '8', name: 'Pineapple' },
  { color: '#98FB98', accent: '#66CC66', label: '9', name: 'Melon' },
  { color: '#FF6B6B', accent: '#CC4444', label: '10', name: 'Watermelon' },
];

const outDir = path.join(__dirname, 'public', 'items');
fs.mkdirSync(outDir, { recursive: true });

items.forEach((item, i) => {
  const num = String(i + 1).padStart(2, '0');
  const size = 128;
  const r = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="g" cx="35%" cy="30%" r="65%">
      <stop offset="0%" stop-color="white" stop-opacity="0.4"/>
      <stop offset="100%" stop-color="${item.color}" stop-opacity="0"/>
    </radialGradient>
    <filter id="s">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.2"/>
    </filter>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${item.color}" filter="url(#s)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g)"/>
  <circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="${item.accent}" stroke-width="2" opacity="0.3"/>
  <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-size="36" font-weight="bold" fill="white" opacity="0.9">${item.label}</text>
</svg>`;

  fs.writeFileSync(path.join(outDir, `${num}.svg`), svg);
  console.log(`Created ${num}.svg - ${item.name}`);
});

console.log('Done! Generated', items.length, 'placeholder items.');
