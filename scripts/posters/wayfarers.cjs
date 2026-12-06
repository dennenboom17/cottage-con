const { r2, jewelFrame, grain, svg } = require('./lib.cjs');

const c = { dusk: '#4b2140', ember: '#d96f32', sun: '#f6b65a', parch: '#f1ddb0', ink: '#2a1710', teal: '#2f7d78', tealL: '#79bdb2', hill: '#7a3527', hill2: '#4d2119', gold: '#d9a441', edge: '#2a1710', jewel: '#2f7d78' };
const FONT = "font-family=\"Cinzel, Georgia, 'Times New Roman', serif\" font-weight=\"700\"";

// one point of the compass rose: a long diamond split into a light and a dark half
const point = (deg, len, wide) => `<g transform="rotate(${deg})"><path d="M0,${-len} L${-wide},0 L0,0 Z" fill="${c.parch}"/><path d="M0,${-len} L${wide},0 L0,0 Z" fill="${c.teal}"/><path d="M0,${-len} L${wide},0 L0,0 L${-wide},0 Z" fill="none" stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round"/></g>`;

const rose = `
  <g transform="translate(300,354)">
    <circle r="150" fill="${c.parch}" stroke="${c.ink}" stroke-width="5"/>
    <circle r="132" fill="none" stroke="${c.ink}" stroke-width="2"/>
    ${Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * 2 * Math.PI, r = i % 4 ? 140 : 134; return `<path d="M${r2(Math.cos(a) * r)},${r2(Math.sin(a) * r)} L${r2(Math.cos(a) * 148)},${r2(Math.sin(a) * 148)}" stroke="${c.ink}" stroke-width="2"/>`; }).join('')}
    <circle r="104" fill="${c.sun}" opacity=".55"/>
    ${[45, 135, 225, 315].map((d) => point(d, 116, 20)).join('')}
    ${[0, 90, 180, 270].map((d) => point(d, 166, 28)).join('')}
    <circle r="31" fill="${c.gold}" stroke="${c.ink}" stroke-width="3"/><circle r="9" fill="${c.ink}"/>
    <text x="0" y="-175" text-anchor="middle" ${FONT} font-size="22" fill="${c.parch}">N</text>
  </g>`;

const coin = (x, y, r) => `<g><circle cx="${x}" cy="${y}" r="${r}" fill="${c.gold}" stroke="${c.ink}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r2(r * .68)}" fill="none" stroke="${c.ink}" stroke-width="1.4"/><path d="M${x},${r2(y - r * .45)} L${r2(x + r * .32)},${y} L${x},${r2(y + r * .45)} L${r2(x - r * .32)},${y} Z" fill="${c.parch}"/></g>`;

// a lantern hanging from a chain at x
const lantern = (x) => `
  <g transform="translate(${x},150)">
    <path d="M0,0 V52" stroke="${c.ink}" stroke-width="3" stroke-dasharray="7 4"/>
    <circle cx="0" cy="92" r="46" fill="${c.sun}" opacity=".28"/>
    <path d="M-22,66 L0,50 L22,66 Z" fill="${c.ink}"/>
    <rect x="-18" y="66" width="36" height="48" rx="5" fill="${c.sun}" stroke="${c.ink}" stroke-width="4"/>
    <path d="M0,66 V114 M-18,90 H18" stroke="${c.ink}" stroke-width="2.4"/>
    <rect x="-22" y="114" width="44" height="9" rx="3" fill="${c.ink}"/>
  </g>`;

const defs = `
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.dusk}"/><stop offset=".55" stop-color="${c.ember}"/><stop offset="1" stop-color="${c.sun}"/></linearGradient>
  <radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
  ${grain()}`;

const body = `
  <rect width="600" height="900" fill="url(#bg)"/>
  <!-- the road over the hills -->
  <path d="M0,540 C90,486 170,520 250,548 C330,500 440,478 600,532 V900 H0 Z" fill="${c.hill}"/>
  <path d="M0,600 C140,560 230,590 300,566 C400,540 490,600 600,588 V900 H0 Z" fill="${c.hill2}"/>
  <path d="M296,566 C336,590 244,610 262,632 C284,660 214,668 176,690 L420,690 C388,666 318,660 318,636 C318,614 362,594 306,566 Z" fill="${c.parch}" stroke="${c.ink}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M302,580 C320,600 282,618 290,636 C298,658 292,672 296,688" stroke="${c.hill}" stroke-width="3" stroke-dasharray="12 10" fill="none"/>
  <rect width="600" height="900" fill="url(#vig)"/>
  ${jewelFrame(c)}

  <!-- header -->
  <path d="M52,60 H548 L530,86 L548,112 H52 L70,86 Z" fill="${c.ink}" stroke="${c.gold}" stroke-width="4" stroke-linejoin="round"/>
  <text x="300" y="96" text-anchor="middle" ${FONT} font-size="28" fill="${c.parch}" textLength="420" lengthAdjust="spacingAndGlyphs">THE WAYFARERS' GUILD</text>
  <text x="300" y="138" text-anchor="middle" ${FONT} font-size="13" fill="${c.parch}" textLength="180" lengthAdjust="spacingAndGlyphs" letter-spacing="3">COTTAGE CON</text>

  ${lantern(74)}
  ${lantern(526)}
  ${rose}

  <!-- the going rate -->
  ${coin(92, 628, 24)}${coin(122, 646, 24)}${coin(84, 660, 24)}
  ${coin(508, 628, 24)}${coin(478, 646, 24)}${coin(516, 660, 24)}

  <!-- slogan -->
  <rect x="44" y="690" width="512" height="154" fill="${c.parch}" stroke="${c.ink}" stroke-width="5"/>
  <rect x="54" y="700" width="492" height="134" fill="none" stroke="${c.teal}" stroke-width="2"/>
  <text x="300" y="754" text-anchor="middle" ${FONT} font-size="36" fill="${c.ink}" textLength="450" lengthAdjust="spacingAndGlyphs">EVERY ROAD HAS A PRICE</text>
  <text x="300" y="814" text-anchor="middle" ${FONT} font-size="44" fill="${c.teal}" textLength="450" lengthAdjust="spacingAndGlyphs">WE WALK THEM ALL</text>
  <text x="300" y="862" text-anchor="middle" ${FONT} font-size="11" fill="${c.parch}" textLength="300" lengthAdjust="spacingAndGlyphs">NO BANNER · NO BORDER · FAIR COIN</text>
  <rect width="600" height="900" filter="url(#grain)" opacity=".45" style="mix-blend-mode:multiply" pointer-events="none"/>`;

module.exports = svg({
  title: "The Wayfarers' Guild: Every Road Has a Price",
  desc: "Fantasy propaganda poster for the Wayfarers' Guild: a large compass rose over a winding road at dusk, with two hanging lanterns and stacks of gold coins.",
  defs, body,
});
