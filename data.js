// Gridiron GM Pro V3 - League Teams, Helmets, Colleges, Coaches & Playbook Diagrams
var GameData = (() => {
  const FRANCHISES = [
    { id:1,  city:"Boston",      name:"Minutemen", abbr:"BOS", conf:"AC", div:"AC East",  col:"#1d4ed8", sec:"#dc2626", tend:0.57, style:"West Coast" },
    { id:2,  city:"Miami",       name:"Sharks",    abbr:"MIA", conf:"AC", div:"AC East",  col:"#0284c7", sec:"#fb923c", tend:0.63, style:"Air Raid" },
    { id:3,  city:"New York",    name:"Titans",    abbr:"NYC", conf:"AC", div:"AC East",  col:"#0f766e", sec:"#f8fafc", tend:0.55, style:"Balanced" },
    { id:4,  city:"Buffalo",     name:"Blizzard",  abbr:"BUF", conf:"AC", div:"AC East",  col:"#1e40af", sec:"#ef4444", tend:0.58, style:"Vertical Pass" },
    { id:5,  city:"Austin",      name:"Outlaws",   abbr:"AUS", conf:"AC", div:"AC West",  col:"#b45309", sec:"#fef3c7", tend:0.61, style:"Pass Heavy" },
    { id:6,  city:"Denver",      name:"Peaks",     abbr:"DEN", conf:"AC", div:"AC West",  col:"#ea580c", sec:"#1e293b", tend:0.54, style:"Balanced" },
    { id:7,  city:"Seattle",     name:"Storm",     abbr:"SEA", conf:"AC", div:"AC West",  col:"#065f46", sec:"#a3e635", tend:0.58, style:"Spread Option" },
    { id:8,  city:"Las Vegas",   name:"Aces",      abbr:"LVG", conf:"AC", div:"AC West",  col:"#334155", sec:"#facc15", tend:0.56, style:"Pro Style" },
    { id:9,  city:"Chicago",     name:"Ironclads", abbr:"CHI", conf:"NC", div:"NC North", col:"#1e3a8a", sec:"#ea580c", tend:0.50, style:"Ground & Pound" },
    { id:10, city:"Detroit",     name:"Forgers",   abbr:"DET", conf:"NC", div:"NC North", col:"#0369a1", sec:"#cbd5e1", tend:0.51, style:"Smashmouth" },
    { id:11, city:"Minnesota",   name:"Frost",     abbr:"MIN", conf:"NC", div:"NC North", col:"#6d28d9", sec:"#facc15", tend:0.59, style:"West Coast" },
    { id:12, city:"Green Bay",   name:"Pines",     abbr:"GBY", conf:"NC", div:"NC North", col:"#15803d", sec:"#facc15", tend:0.57, style:"Balanced Pass" },
    { id:13, city:"Atlanta",     name:"Phantoms",  abbr:"ATL", conf:"NC", div:"NC South", col:"#b91c1c", sec:"#111827", tend:0.60, style:"Spread" },
    { id:14, city:"Dallas",      name:"Lonestars", abbr:"DAL", conf:"NC", div:"NC South", col:"#1d4ed8", sec:"#cbd5e1", tend:0.56, style:"Balanced" },
    { id:15, city:"New Orleans", name:"Voodoo",    abbr:"NOL", conf:"NC", div:"NC South", col:"#78350f", sec:"#fcd34d", tend:0.61, style:"Air Raid" },
    { id:16, city:"Los Angeles", name:"Eclipse",   abbr:"LAR", conf:"NC", div:"NC South", col:"#4338ca", sec:"#fbbf24", tend:0.59, style:"McVay Spread" }
  ];

  const COLLEGES = [
    "Alabama","Ohio State","Georgia","Texas","Michigan","Oregon","LSU","USC",
    "Penn State","Notre Dame","Florida State","Clemson","Oklahoma","Washington","Tennessee","Miami"
  ];

  const COACH_SCHEMES_OFF = [
    { name:"West Coast", passBonus:0.03, runBonus:0.2, devBonus:1 },
    { name:"Air Raid", passBonus:0.05, runBonus:-0.3, devBonus:1 },
    { name:"Smashmouth", passBonus:-0.02, runBonus:0.6, devBonus:1 },
    { name:"Pro Balanced", passBonus:0.02, runBonus:0.2, devBonus:2 }
  ];

  const COACH_SCHEMES_DEF = [
    { name:"4-3 Base", sackBonus:0.01, covBonus:0.02, runDef:0.3 },
    { name:"3-4 Blitz", sackBonus:0.03, covBonus:0.0, runDef:0.2 },
    { name:"Cover 2 Zone", sackBonus:0.0, covBonus:0.04, runDef:0.1 },
    { name:"Man Press", sackBonus:0.015, covBonus:0.03, runDef:0.2 }
  ];

  const FNAMES = ["Marcus","Jalen","Caleb","Liam","Trey","Darius","Cooper","Devon","Tyreek","Noah","Brock","Micah","Bryce","Justin","Xavier","Cole","Malik","Connor","Damon","Eli","Gavin","Hunter","Isaiah","Kyler","Derrick","Lamar","Tua","Aiden","Garrett","Drake"];
  const LNAMES = ["Vance","Mercer","Thornton","Hawkins","Sterling","Kowalski","Brooks","Callahan","Ramirez","Jennings","Whitaker","Boone","Diaz","Fletcher","Bishop","Cross","Garrett","Hayes","Lawson","Monroe","Pryor","Vega","Stroud","Nabers","Parsons","Bosa","Jefferson","Chase"];

  function helmetSvg(team, cls = "helmet") {
    return `<svg class="${cls}" viewBox="0 0 32 26">
      <path d="M5 14 C5 5, 22 3, 25 12 C26 16, 23 19, 19 20 L13 20 L10 17 L6 17 Z" fill="${team.col}" stroke="#e2e8f0" stroke-width="1.4"/>
      <path d="M13 6 L19 6 L20 11 L14 11 Z" fill="${team.sec}" opacity="0.85"/>
      <path d="M19 16 L28 16 L27 21 L18 21" fill="none" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="11" cy="14" r="1.5" fill="#fff"/>
    </svg>`;
  }

  const PLAY_SVGS = {
    inside_run:   `<path d="M6 12 H28" stroke="#4ade80" stroke-width="2.2"/>`,
    outside_toss: `<path d="M6 12 Q14 20 26 19" fill="none" stroke="#4ade80" stroke-width="2.2"/>`,
    qb_sneak:     `<path d="M8 12 H20" stroke="#4ade80" stroke-width="2.5"/>`,
    screen_pass:  `<path d="M8 12 Q12 18 18 18 L28 18" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3,2"/>`,
    quick_slant:  `<path d="M6 5 H14 L24 12" fill="none" stroke="#38bdf8" stroke-width="2"/><path d="M6 19 H14 L24 12" fill="none" stroke="#38bdf8" stroke-width="1.5"/>`,
    med_cross:    `<path d="M6 5 H18 L28 17" fill="none" stroke="#38bdf8" stroke-width="2"/><path d="M6 19 H16 L26 7" fill="none" stroke="#93c5fd" stroke-width="1.5"/>`,
    pa_bootleg:   `<path d="M6 14 Q14 20 20 14 L28 6" fill="none" stroke="#fbbf24" stroke-width="2"/>`,
    deep_post:    `<path d="M6 5 H16 L29 11" fill="none" stroke="#fbbf24" stroke-width="2.2"/><path d="M6 19 H28" fill="none" stroke="#fde68a" stroke-width="1.5"/>`,
    hail_mary:    `<path d="M6 5 H29 M6 12 H29 M6 19 H29" stroke="#f87171" stroke-width="1.8"/>`,
    fg:           `<path d="M10 12 Q18 3 27 12" fill="none" stroke="#e2e8f0" stroke-width="2" stroke-dasharray="2,2"/><path d="M27 5 V19" stroke="#facc15" stroke-width="2"/>`,
    goal_line:    `<path d="M10 5 V19 M16 5 V19 M22 5 V19" stroke="#f87171" stroke-width="2"/>`,
    stuff_run:    `<circle cx="14" cy="8" r="2" fill="#f87171"/><circle cx="14" cy="16" r="2" fill="#f87171"/><path d="M20 6 V18" stroke="#f87171" stroke-width="2"/>`,
    balanced:     `<circle cx="12" cy="12" r="3" fill="#94a3b8"/><circle cx="22" cy="7" r="3" fill="#94a3b8"/><circle cx="22" cy="17" r="3" fill="#94a3b8"/>`,
    cover_2:      `<ellipse cx="23" cy="7" rx="6" ry="4" fill="rgba(56,189,248,0.4)" stroke="#38bdf8"/><ellipse cx="23" cy="17" rx="6" ry="4" fill="rgba(56,189,248,0.4)" stroke="#38bdf8"/>`,
    cover_3:      `<ellipse cx="24" cy="5" rx="5" ry="3" fill="rgba(56,189,248,0.4)" stroke="#38bdf8"/><ellipse cx="24" cy="12" rx="5" ry="3" fill="rgba(56,189,248,0.4)" stroke="#38bdf8"/><ellipse cx="24" cy="19" rx="5" ry="3" fill="rgba(56,189,248,0.4)" stroke="#38bdf8"/>`,
    man_press:    `<path d="M10 6 H22 M10 12 H22 M10 18 H22" stroke="#38bdf8" stroke-width="2" stroke-dasharray="2,2"/>`,
    qb_spy:       `<circle cx="17" cy="12" r="4" fill="none" stroke="#fbbf24" stroke-width="2"/><circle cx="17" cy="12" r="1.5" fill="#fbbf24"/>`,
    zone_blitz:   `<path d="M24 5 L8 12 M24 19 L8 12" stroke="#fbbf24" stroke-width="2.2"/>`
  };

  function playIcon(code) {
    const inner = PLAY_SVGS[code] || "";
    return `<svg class="play-svg" viewBox="0 0 34 24">${inner}</svg>`;
  }

  return { FRANCHISES, COLLEGES, COACH_SCHEMES_OFF, COACH_SCHEMES_DEF, FNAMES, LNAMES, helmetSvg, playIcon };
})();

// === END OF data.js ===