const { rays, jewelFrame, grain, svg } = require('./lib.cjs');

const c = { bg1: '#3d2a7a', bg2: '#140b30', cream: '#f4ead0', gold: '#e8bd4a', goldL: '#fbe08a', goldDark: '#8a6417', plum: '#251650', crimson: '#9c2b3a', stone: '#cfc6e4', edge: '#1c1206', jewel: '#9c2b3a' };
const FONT = "font-family=\"Cinzel, Georgia, 'Times New Roman', serif\" font-weight=\"700\"";

// a crown of five points sitting on (300, y)
const crown = (y) => `
  <g transform="translate(300,${y})">
    <path d="M-112,0 L-132,-92 L-72,-46 L-54,-112 L0,-58 L54,-112 L72,-46 L132,-92 L112,0 Z" fill="url(#gold)" stroke="${c.edge}" stroke-width="4" stroke-linejoin="round"/>
    <rect x="-116" y="-2" width="232" height="30" rx="6" fill="url(#gold)" stroke="${c.edge}" stroke-width="4"/>
    ${[[-132, -92], [-54, -112], [54, -112], [132, -92]].map(([x, py]) => `<circle cx="${x}" cy="${py - 6}" r="11" fill="${c.goldL}" stroke="${c.edge}" stroke-width="3"/>`).join('')}
    <path d="M0,-92 L15,-66 L0,-40 L-15,-66 Z" fill="${c.crimson}" stroke="${c.edge}" stroke-width="3"/>
    ${[-80, -40, 0, 40, 80].map((x, i) => `<circle cx="${x}" cy="13" r="8" fill="${i % 2 ? c.bg1 : c.crimson}" stroke="${c.edge}" stroke-width="2"/>`).join('')}
  </g>`;

// a hanging banner with a swallow tail, centred on x
const banner = (x) => `
  <g transform="translate(${x},168)">
    <path d="M-30,0 H30 V246 L0,214 L-30,246 Z" fill="${c.crimson}" stroke="${c.gold}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-38,0 H38" stroke="${c.gold}" stroke-width="7" stroke-linecap="round"/>
    ${[52, 108, 164].map((y) => `<path d="M0,${y - 18} L13,${y} L0,${y + 18} L-13,${y} Z" fill="${c.goldL}" stroke="${c.edge}" stroke-width="1.5"/>`).join('')}
  </g>`;

const castle = `
  <g transform="translate(300,472) scale(.88)" fill="${c.stone}" stroke="${c.edge}" stroke-width="2.5" stroke-linejoin="round">
    <path d="M-84,92 V-6 h14 v14 h12 v-14 h14 v14 h12 v-14 h12 V92 Z"/>
    <path d="M20,92 V-6 h12 v14 h12 v-14 h14 v14 h12 v-14 h14 V92 Z"/>
    <path d="M-30,92 V-44 H30 V92 Z"/>
    <path d="M-40,-44 L0,-100 L40,-44 Z" fill="${c.crimson}"/>
    <path d="M0,-100 V-124 l26,8 l-26,8" fill="${c.gold}"/>
    <path d="M-16,92 V56 a16,16 0 0 1 32,0 V92 Z" fill="${c.plum}"/>
    <g fill="${c.gold}" stroke="none"><rect x="-7" y="-24" width="14" height="24" rx="7"/><rect x="-62" y="30" width="11" height="19" rx="5"/><rect x="51" y="30" width="11" height="19" rx="5"/></g>
  </g>`;

const defs = `
  <radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${c.bg1}"/><stop offset="1" stop-color="${c.bg2}"/></radialGradient>
  <radialGradient id="vig" cx="50%" cy="50%" r="72%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.goldL}"/><stop offset=".5" stop-color="${c.gold}"/><stop offset="1" stop-color="${c.goldDark}"/></linearGradient>
  ${grain()}`;

const body = `
  <rect width="600" height="900" fill="url(#bg)"/>
  <g opacity=".16">${rays(300, 430, 36, 800, c.goldL, 2, 0.04)}</g>
  <rect width="600" height="900" fill="url(#vig)"/>
  ${jewelFrame(c)}

  <!-- header plaque -->
  <path d="M70,62 H530 L548,84 L530,106 H70 L52,84 Z" fill="${c.cream}" stroke="${c.gold}" stroke-width="4"/>
  <text x="300" y="93" text-anchor="middle" ${FONT} font-size="24" fill="${c.plum}" textLength="410" lengthAdjust="spacingAndGlyphs">BY ORDER OF THE GILDED CROWN</text>
  <text x="300" y="134" text-anchor="middle" ${FONT} font-size="13" fill="${c.gold}" textLength="180" lengthAdjust="spacingAndGlyphs" letter-spacing="3">COTTAGE CON</text>

  ${banner(86)}
  ${banner(514)}
  ${crown(286)}

  <!-- the shield -->
  <path d="M160,332 H440 V462 C440,548 384,602 300,636 C216,602 160,548 160,462 Z" fill="url(#gold)" stroke="${c.edge}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M178,348 H422 V462 C422,536 374,584 300,616 C226,584 178,536 178,462 Z" fill="${c.plum}" stroke="${c.edge}" stroke-width="3" stroke-linejoin="round"/>
  ${castle}

  <!-- slogan -->
  <rect x="44" y="660" width="512" height="184" fill="${c.bg2}" opacity=".94" stroke="${c.gold}" stroke-width="3"/>
  <rect x="52" y="668" width="496" height="168" fill="none" stroke="${c.gold}" stroke-width="1" opacity=".7"/>
  <text x="300" y="729" text-anchor="middle" ${FONT} font-size="64" fill="${c.cream}" textLength="420" lengthAdjust="spacingAndGlyphs">ONE CROWN</text>
  <text x="300" y="791" text-anchor="middle" ${FONT} font-size="64" fill="${c.gold}" textLength="420" lengthAdjust="spacingAndGlyphs">ONE PEACE</text>
  <text x="300" y="822" text-anchor="middle" ${FONT} font-size="15" fill="${c.stone}" textLength="440" lengthAdjust="spacingAndGlyphs">Bring whispers from the corridors to a loyal servant of the throne.</text>
  <text x="300" y="862" text-anchor="middle" ${FONT} font-size="11" fill="${c.cream}" opacity=".85" textLength="300" lengthAdjust="spacingAndGlyphs">SEALED WITH THE GREAT SEAL OF THE REALM</text>
  <rect width="600" height="900" filter="url(#grain)" opacity=".45" style="mix-blend-mode:multiply" pointer-events="none"/>`;

module.exports = svg({
  title: 'The Gilded Crown: One Crown, One Peace',
  desc: 'Fantasy propaganda poster for the Gilded Crown: a jewelled gold crown above a shield bearing a castle, between two crimson banners, on royal purple.',
  defs, body,
});
