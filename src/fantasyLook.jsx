// The look of the fantasy theme: colours, icons and artwork. Emerald forest, bright royal gold, with sapphire, royal purple,
// crimson and ember as the kingdom's other heraldic colours.
// App.jsx swaps these in with applyLook() when the trip's theme is "fantasy"; the words are in fantasyStory.js.

export const FANTASY_LOOK = {
  // every key of T in App.jsx must be here, or the steampunk colour would show through
  colors: {
    bg:"#0A1B13", bgMid:"#12301F", surface:"#1A4029", surface2:"#235235", surface3:"#2E6845",
    border:"#2E6845", border2:"#B8923A", borderGlow:"#FFC933",
    text:"#FFF5DA", muted:"#EADBB0", hint:"#C2B88E",
    amber:"#F5BE2B", amberSoft:"#33280A", amberGlow:"#FFDC70",
    copper:"#EA8A3C", copperSoft:"#331A0A",
    steam:"#7DB4FF", steamSoft:"#112548", teal:"#3EDDA3", tealSoft:"#082E22", tealDim:"#9EC6FF",
    danger:"#FF7B6E", dangerBg:"#3D1519",
    ink:"#0A1B13", mist:"#C2B88E", mistSoft:"#1A4029", gold:"#F5BE2B", goldSoft:"#33280A",
    navBg:"rgba(10,27,19,0.96)", menuBg:"rgba(10,27,19,0.98)", onAccent:"#1E1704", panel:"#0E2218", panel2:"#2A5A3C",
    statSky:"#7DB8FF", statViolet:"#C89BFF", statGold:"#FFD84D", statRuby:"#FF6B7A", statLeaf:"#6EE08A",
    statEmber:"#FF9438", statFlame:"#FFC04A",
  },
  glyphs: { look:"fantasy", spark:"✨", mark:"✦", pack:"🎒", anchor:"🛡️", launch:"🐉", crew:"🧝", duty:"🧺", dossier:"✉️", board:"🔍" },
  // badges for the Crown (gold), the Covenant (green) and the Wayfarers (rust)
  factions: {
    empire:      { color:"#FFCB3D", bg:"#352807", border:"#B88A10", icon:"👑", glow:"#FFCB3D" },
    rebellion:   { color:"#6EE08A", bg:"#0F2E1A", border:"#2F8A4A", icon:"🌿", glow:"#6EE08A" },
    independent: { color:"#FF9A62", bg:"#38190A", border:"#B35520", icon:"🏮", glow:"#FF9A62" },
  },
  rankIcons: { "Officer":"👑", "Enlisted":"🗡️" },
  catIcons: { "Medium":"🛡️", "Heavy":"🐉" },
  tabIcons: {
    dashboard:"ti-building-castle", itinerary:"ti-map-2", games:"ti-chess-knight", potluck:"ti-meat",
    deckhands:"ti-sword", manifest:"ti-coin", engineroom:"ti-crown", profile:"ti-shield",
  },
  favicon: "/favicon-fantasy.svg",
  themeColor: "#12301F",
};

const STARS = [[70,70],[160,34],[255,118],[340,52],[430,150],[520,30],[610,96],[705,44],[790,132],[870,66],[950,28],
  [1030,170],[1205,40],[1290,150],[1362,84],[120,196],[480,232],[660,200],[905,214],[1335,262]];

// A pine as a stack of three triangles, standing on (x, y).
const pine = (x, y, h, fill, key) => (
  <path key={key} fill={fill} d={`M${x},${y-h} L${x+h*.2},${y-h*.62} H${x+h*.11} L${x+h*.28},${y-h*.32} H${x+h*.16} L${x+h*.36},${y} H${x-h*.36} L${x-h*.16},${y-h*.32} H${x-h*.28} L${x-h*.11},${y-h*.62} H${x-h*.2} Z`}/>
);

// A round tower with a pointed roof, a pennant and lit windows.
const tower = (x, y, w, h, key, flag = "#F5BE2B") => (
  <g key={key}>
    <rect x={x-w/2} y={y-h} width={w} height={h} fill="#3A5C48"/>
    <path d={`M${x-w*.72},${y-h} L${x},${y-h-w*1.5} L${x+w*.72},${y-h} Z`} fill="#7B3FA0"/>
    <path d={`M${x},${y-h-w*1.5} v-22 l22,7 l-22,7`} fill={flag} stroke={flag} strokeWidth="1.5"/>
    {[.78,.5].map(f=><rect key={f} x={x-4} y={y-h*f} width="8" height="13" rx="4" fill="#FFDC70"/>)}
  </g>
);

// Full-page background: a moonlit forest with a castle on the hill and a dragon passing.
export function FantasyBackdrop() {
  return (
    <div data-testid="backdrop-fantasy" aria-hidden="true" style={{position:"fixed",inset:0,zIndex:0,overflow:"hidden",pointerEvents:"none"}}>
      <svg viewBox="0 0 1400 800" style={{width:"100%",height:"100%",opacity:.5}} preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="fbSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B1148"/>
            <stop offset="35%" stopColor="#2B1F63"/>
            <stop offset="62%" stopColor="#1B4A3C"/>
            <stop offset="100%" stopColor="#0A1B13"/>
          </linearGradient>
          <radialGradient id="fbMoon" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE9A8" stopOpacity=".7"/>
            <stop offset="100%" stopColor="#FFE9A8" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1400" height="800" fill="url(#fbSky)"/>
        {STARS.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3===0?2.2:1.3} fill={i%5===0?"#FFDC70":"#FFF5DA"} opacity={.55+(i%4)*.12}/>)}

        {/* moon */}
        <circle cx="1130" cy="130" r="130" fill="url(#fbMoon)"/>
        <circle cx="1130" cy="130" r="54" fill="#FFF0C4"/>
        <g fill="#E8D49A"><circle cx="1112" cy="116" r="11"/><circle cx="1146" cy="146" r="7"/><circle cx="1148" cy="108" r="5"/></g>

        {/* dragon */}
        <g transform="translate(330,170) scale(1.25)" fill="#E8654A">
          <path d="M0,0 C-14,-4 -22,-14 -36,-14 C-30,-8 -30,-4 -34,2 C-22,2 -14,8 -2,10 C18,16 34,14 52,6 C70,-2 84,2 98,14 C90,0 74,-8 56,-6 C46,-4 36,-2 28,-4 Z"/>
          <path d="M10,-2 C0,-30 -14,-48 -44,-58 C-22,-40 -22,-30 -26,-20 C-12,-28 -4,-22 -2,-12 C6,-18 14,-12 16,-2 Z"/>
          <path d="M26,-3 C34,-32 54,-52 90,-60 C68,-42 66,-32 70,-22 C56,-30 46,-24 44,-12 C38,-18 30,-14 32,-4 Z"/>
          <path d="M98,14 l14,-2 l-9,12 Z"/>
        </g>

        {/* far mountains */}
        <path d="M0,560 L170,380 L290,500 L430,340 L600,540 L760,430 L900,560 L1080,360 L1230,520 L1400,400 V800 H0 Z" fill="#2A3F63"/>
        <path d="M430,340 l-34,40 l22,-6 l14,18 l16,-18 l20,8 Z M1080,360 l-32,36 l22,-6 l12,16 l16,-16 l18,8 Z" fill="#E6EEFF" opacity=".6"/>

        {/* castle on its hill */}
        <path d="M600,660 Q830,470 1090,660 Z" fill="#1E4A2B"/>
        <g>
          <rect x="762" y="500" width="140" height="80" fill="#3A5C48"/>
          {Array.from({length:7},(_,i)=><rect key={i} x={764+i*20} y="490" width="12" height="12" fill="#3A5C48"/>)}
          {tower(762,580,34,128,"l","#E8454F")}
          {tower(832,540,46,120,"m")}
          {tower(902,580,34,112,"r","#5C9BFF")}
          <path d="M816,580 v-30 a16,16 0 0 1 32,0 v30 Z" fill="#0A1B13"/>
          <g fill="#FFDC70"><rect x="790" y="528" width="8" height="13" rx="4"/><rect x="866" y="528" width="8" height="13" rx="4"/></g>
        </g>

        {/* forest, back row then front row */}
        <path d="M0,640 Q350,590 700,650 T1400,630 V800 H0 Z" fill="#17402A"/>
        {Array.from({length:30},(_,i)=>pine(18+i*48, 668+(i%3)*9, 74+(i%4)*16, "#1F5733", i))}
        <path d="M0,712 Q420,676 800,726 T1400,704 V800 H0 Z" fill="#102E1B"/>
        {Array.from({length:18},(_,i)=>pine(30+i*82, 790+(i%2)*14, 118+((i*7)%5)*17, "#0A2214", i))}

        {/* fireflies */}
        {[[140,640],[260,700],[420,612],[560,690],[980,668],[1120,712],[1260,640],[700,736]].map(([x,y],i)=>(
          <g key={i} fill="#FFDC70"><circle cx={x} cy={y} r="7" opacity=".3"/><circle cx={x} cy={y} r="2.4"/></g>
        ))}
      </svg>
    </div>
  );
}

// The logo: a gold-rimmed shield bearing a twenty-sided die.
export function CrestLogo({size=48}) {
  return (
    <svg data-testid="logo-fantasy" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24,2 L43,8 V23 C43,34 35,42 24,46 C13,42 5,34 5,23 V8 Z" fill="#2A1A5E" stroke="#F5BE2B" strokeWidth="2.6" strokeLinejoin="round"/>
      <path d="M24,10 L36,17 V31 L24,38 L12,31 V17 Z" fill="#1A4029" stroke="#FFDC70" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M24,16 L32,29 H16 Z" fill="#F5BE2B" stroke="#FFDC70" strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M24,10 V16 M36,17 L32,29 M36,31 L32,29 M24,38 L32,29 M24,38 L16,29 M12,31 L16,29 M12,17 L16,29 M12,17 L24,16 L36,17" stroke="#FFDC70" strokeWidth="1" fill="none"/>
    </svg>
  );
}

// Card corner: a small gold stud with four leaves (symmetrical, so one drawing suits every corner).
export function CornerFlourish({style={}}) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{position:"absolute",flexShrink:0,...style}}>
      <path d="M8,0 Q10,4 8,6 Q6,4 8,0 Z M16,8 Q12,10 10,8 Q12,6 16,8 Z M8,16 Q6,12 8,10 Q10,12 8,16 Z M0,8 Q4,6 6,8 Q4,10 0,8 Z" fill="#6EE08A"/>
      <path d="M8,4 L12,8 L8,12 L4,8 Z" fill="#F5BE2B" stroke="#FFDC70" strokeWidth="1"/>
    </svg>
  );
}

const NUMERALS = ["VI","VII","VIII","IX","X","XI","XII","I","II","III","IV","V","VI"];
// The dial is an ellipse seen at an angle. A fraction of the wait (0 → 1) runs round its near edge, left to right.
const DIAL = { cx:170, cy:128, rx:152, ry:66 };
const onDial = (fraction, r = 1) => {
  const a = Math.PI * (1 - fraction);
  return [DIAL.cx + Math.cos(a) * DIAL.rx * r, DIAL.cy + Math.sin(a) * DIAL.ry * r].map(n => Math.round(n * 10) / 10);
};

// A sundial: the sun crosses the sky and the gnomon's shadow creeps round the dial as the wait passes.
function Sundial({ pct }) {
  const c = FANTASY_LOOK.colors;
  const f = Math.min(1, Math.max(0, pct / 100));
  const { cx, cy, rx, ry } = DIAL;
  const angle = Math.PI * (1 - f);
  const sun = [cx - Math.cos(angle) * 134, 58 - Math.sin(angle) * 38];
  const [tipX, tipY] = onDial(f, .93);
  // the shadow's foot is set square to the way it points, so it keeps its width even when lying almost flat
  const reach = Math.hypot(tipX - cx, tipY - cy) || 1;
  const [footX, footY] = [-(tipY - cy) / reach * 10, (tipX - cx) / reach * 10];
  const shadow = `M${(cx - footX).toFixed(1)},${(cy - footY).toFixed(1)} L${tipX},${tipY} L${(cx + footX).toFixed(1)},${(cy + footY).toFixed(1)} Z`;
  const swept = `M${onDial(0, .95)} ${Array.from({ length: 24 }, (_, i) => `L${onDial(f * (i + 1) / 24, .95)}`).join(" ")}`;
  return (
    <svg data-testid="sundial" role="img" aria-label={`Sundial: ${pct.toFixed(1)}% of the wait has passed`} viewBox="0 0 340 222" style={{width:"100%",maxWidth:420,display:"block",margin:"0 auto"}}>
      {/* sun */}
      <g data-testid="sundial-sun" transform={`translate(${sun[0].toFixed(1)},${sun[1].toFixed(1)})`}>
        <circle r="17" fill={c.amberGlow} opacity=".18"/>
        {Array.from({length:8},(_,i)=><path key={i} transform={`rotate(${i*45})`} d="M0,-15 L2.4,-10 L-2.4,-10 Z" fill={c.amberGlow}/>)}
        <circle r="8" fill={c.amberGlow}/>
      </g>

      {/* stone drum */}
      <path d={`M${cx-rx},${cy} v14 A${rx},${ry} 0 0 0 ${cx+rx},${cy+14} v-14 Z`} fill="#4A5744" stroke={c.bg} strokeWidth="1.5"/>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#8D9479" stroke={c.amber} strokeWidth="3"/>
      <ellipse cx={cx} cy={cy} rx={rx*.9} ry={ry*.9} fill="#B9B896" stroke="#5C6347" strokeWidth="1"/>
      <ellipse cx={cx} cy={cy} rx={rx*.6} ry={ry*.6} fill="none" stroke="#5C6347" strokeWidth="1" strokeDasharray="2 4"/>

      {/* hour lines and numerals */}
      {NUMERALS.map((n,i)=>{
        const [x1,y1] = onDial(i/12, .6), [x2,y2] = onDial(i/12, .68), [tx,ty] = onDial(i/12, .79);
        return <g key={i}>
          <path d={`M${x1},${y1} L${x2},${y2}`} stroke="#3E4630" strokeWidth="1.5"/>
          <text x={tx} y={ty+3.5} textAnchor="middle" fontFamily="'Cinzel',Georgia,serif" fontSize="10" fontWeight="700" fill="#22281A">{n}</text>
        </g>;
      })}

      {/* the part of the wait already behind us */}
      {f>0&&<path d={swept} fill="none" stroke={c.copper} strokeWidth="4" strokeLinecap="round"/>}

      {/* shadow, then the gnomon that casts it */}
      <path data-testid="sundial-shadow" d={shadow} fill="#10140C" opacity=".68"/>
      <ellipse cx={cx} cy={cy} rx="15" ry="6" fill="#4A5744"/>
      <path d={`M${cx-11},${cy} L${cx},${cy-70} L${cx+3},${cy-70} L${cx+11},${cy} Z`} fill={c.amber} stroke="#5E4716" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d={`M${cx},${cy-70} L${cx-1},${cy} L${cx-11},${cy} Z`} fill={c.amberGlow}/>
      <circle cx={cx+1.5} cy={cy-72} r="4" fill={c.amberGlow} stroke="#5E4716" strokeWidth="1"/>
    </svg>
  );
}

// The countdown card's contents on a fantasy trip: the sundial beside the time left, carved on four tablets.
export function SundialCountdown({ time, departureText, pct }) {
  const c = FANTASY_LOOK.colors;
  const cinzel = "'Cinzel',serif";
  const units = [["DAYS",time.days],["HOURS",time.hours],["MINUTES",time.minutes],["SECONDS",time.seconds]];
  return (
    <>
      <div style={{fontFamily:cinzel,fontSize:13,color:c.amber,fontWeight:700,letterSpacing:".08em",textTransform:"uppercase",textAlign:"center",marginBottom:6}}>
        ✦ The Sundial — <span style={{display:"inline-block"}}>we set out {departureText}</span>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:18}}>
        <div style={{flex:"1 1 260px",minWidth:0}}>
          <Sundial pct={pct}/>
          <div style={{textAlign:"center",fontSize:11,color:c.hint,fontFamily:cinzel,marginTop:2}}>
            The shadow has crept {pct.toFixed(1)}% of the way
          </div>
        </div>
        <div style={{flex:"1 1 230px",display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:10}}>
          {units.map(([label,value])=>(
            <div key={label} style={{textAlign:"center",padding:"12px 6px 8px",background:`linear-gradient(180deg,${c.surface3},${c.panel})`,border:`2px solid ${c.border2}`,borderRadius:"22px 22px 6px 6px"}}>
              <div style={{fontFamily:cinzel,fontSize:"clamp(24px,5vw,32px)",fontWeight:700,color:c.text,lineHeight:1,textShadow:"0 2px 0 rgba(0,0,0,.6)"}}>
                {String(value).padStart(2,"0")}
              </div>
              <div style={{fontFamily:cinzel,fontSize:9,color:c.amber,fontWeight:700,letterSpacing:".14em",marginTop:5}}>{label}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
