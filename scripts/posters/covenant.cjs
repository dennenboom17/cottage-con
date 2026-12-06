const { r2, jewelFrame, grain, svg } = require('./lib.cjs');

const c = { night: '#08170f', sky: '#16452f', moss: '#2f6b3f', leaf: '#5fae68', leafL: '#9fdc9a', moon: '#eef3d2', cream: '#eee7c8', bark: '#2a1c10', barkL: '#6b4d2c', gold: '#c9b45c', edge: '#0b1208', jewel: '#5fae68' };
const FONT = "font-family=\"Cinzel, Georgia, 'Times New Roman', serif\" font-weight=\"700\"";

// one leaf, pointed at both ends
const leaf = (x, y, len, deg, fill) => `<path transform="translate(${r2(x)},${r2(y)}) rotate(${deg})" d="M${-len},0 Q0,${r2(-len * .75)} ${len},0 Q0,${r2(len * .75)} ${-len},0 Z" fill="${fill}"/>`;

// the canopy: leaves laid out on a golden-angle spiral, so it looks grown but is the same every time
const canopy = Array.from({ length: 210 }, (_, i) => {
  const a = i * 2.39996, d = Math.sqrt((i + 1) / 210);
  const fill = [c.moss, c.leaf, c.moss, c.leafL, c.moss, c.leaf][i % 6];
  return leaf(300 + Math.cos(a) * d * 200, 322 + Math.sin(a) * d * 146, 17 + (i % 4) * 2, (i * 47) % 360, fill);
}).join('');

const roots = [
  'M292,556 C270,590 218,592 176,640 C150,668 112,668 84,672',
  'M296,566 C288,602 250,616 238,656',
  'M308,556 C330,590 382,592 424,640 C450,668 488,668 516,672',
  'M304,566 C312,602 350,616 362,656',
  'M300,566 C298,600 306,626 298,662',
].map((d, i) => `<path d="${d}" stroke="${c.barkL}" stroke-width="${i % 2 ? 7 : i === 4 ? 6 : 12}" fill="none" stroke-linecap="round"/>`).join('');

// a thorn vine running down one side of the page
const vine = (x, dir) => {
  const turns = [150, 250, 350, 450, 550];
  const path = `M${x},150 ` + turns.map((y, i) => `q${dir * (i % 2 ? -22 : 22)},50 0,100`).join(' ');
  const thorns = turns.map((y, i) => {
    const side = dir * (i % 2 ? -1 : 1), tx = x + side * 11;
    return `<path d="M${tx},${y + 40} l${side * 18},4 l${-side * 18},12 Z" fill="${c.gold}"/>${leaf(x - side * 4, y + 92, 12, side * 35, c.leaf)}`;
  }).join('');
  return `<path d="${path}" stroke="${c.gold}" stroke-width="4" fill="none" stroke-linecap="round"/>${thorns}`;
};

const fireflies = [[104, 214], [498, 188], [132, 470], [472, 492], [196, 556], [412, 566], [520, 372], [88, 342]]
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${c.moon}" opacity=".16"/><circle cx="${x}" cy="${y}" r="3" fill="${c.moon}"/>`).join('');

const defs = `
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.night}"/><stop offset=".5" stop-color="${c.sky}"/><stop offset="1" stop-color="${c.night}"/></linearGradient>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset=".55" stop-color="${c.moon}" stop-opacity=".5"/><stop offset="1" stop-color="${c.moon}" stop-opacity="0"/></radialGradient>
  <radialGradient id="vig" cx="50%" cy="50%" r="72%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
  ${grain()}`;

const body = `
  <rect width="600" height="900" fill="url(#bg)"/>
  <circle cx="300" cy="350" r="290" fill="url(#glow)"/>
  <circle cx="300" cy="350" r="190" fill="${c.moon}" opacity=".92"/>
  <rect width="600" height="900" fill="url(#vig)"/>
  ${vine(64, 1)}
  ${vine(536, -1)}
  ${jewelFrame(c)}

  <!-- header -->
  <text x="300" y="92" text-anchor="middle" ${FONT} font-size="32" fill="${c.cream}" textLength="470" lengthAdjust="spacingAndGlyphs">THE THORNWOOD COVENANT</text>
  <path d="M110,110 H274 M326,110 H490" stroke="${c.gold}" stroke-width="2"/>
  ${leaf(288, 110, 12, -24, c.leafL)}${leaf(312, 110, 12, 24, c.leafL)}
  <text x="300" y="138" text-anchor="middle" ${FONT} font-size="13" fill="${c.gold}" textLength="180" lengthAdjust="spacingAndGlyphs" letter-spacing="3">COTTAGE CON</text>

  <!-- the old tree -->
  ${roots}
  <path d="M272,566 C288,520 286,468 276,420 L240,366 L252,358 L288,400 L292,330 L308,330 L312,400 L348,358 L360,366 L324,420 C314,468 312,520 328,566 Z" fill="${c.bark}" stroke="${c.edge}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M290,550 C300,500 298,460 292,432 M308,548 C304,510 306,478 310,448" stroke="${c.barkL}" stroke-width="3" fill="none" stroke-linecap="round"/>
  ${canopy}
  ${fireflies}

  <!-- slogan -->
  <path d="M44,672 C150,652 450,652 556,672 V844 H44 Z" fill="${c.night}" opacity=".95" stroke="${c.gold}" stroke-width="3"/>
  <text x="300" y="732" text-anchor="middle" ${FONT} font-size="58" fill="${c.cream}" textLength="400" lengthAdjust="spacingAndGlyphs">THE FOREST</text>
  <text x="300" y="792" text-anchor="middle" ${FONT} font-size="62" fill="${c.leafL}" textLength="430" lengthAdjust="spacingAndGlyphs">REMEMBERS</text>
  <text x="300" y="824" text-anchor="middle" ${FONT} font-size="17" fill="${c.gold}" textLength="300" lengthAdjust="spacingAndGlyphs">Roots run deeper than thrones.</text>
  <text x="300" y="862" text-anchor="middle" ${FONT} font-size="11" fill="${c.cream}" opacity=".85" textLength="300" lengthAdjust="spacingAndGlyphs">PASSED HAND TO HAND BENEATH THE LEAVES</text>
  <rect width="600" height="900" filter="url(#grain)" opacity=".45" style="mix-blend-mode:multiply" pointer-events="none"/>`;

module.exports = svg({
  title: 'The Thornwood Covenant: The Forest Remembers',
  desc: 'Fantasy propaganda poster for the Thornwood Covenant: a great old tree with deep roots before a full moon, framed by thorn vines and fireflies, in forest green.',
  defs, body,
});
