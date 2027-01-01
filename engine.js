// Gridiron GM Pro - Simulation & Franchise Engine
const Engine = (() => {
  const SAVE_KEY = "gridiron_gm_pro_v1";
  const MAX_ROSTER = 28;
  const TEMPLATE = [["QB",1],["RB",2],["WR",3],["TE",1],["OL",5],["DL",4],["LB",3],["DB",4],["K",1]];
  const MIN_POS = { QB:1, RB:2, WR:3, TE:1, OL:5, DL:4, LB:3, DB:4, K:1 };
  const FRANCHISES = [
    { id:1, city:"Austin",  name:"Outlaws",   abbr:"AUS", tend:0.61, col:"#b45309", sec:"#fef3c7", style:"Pass Heavy" },
    { id:2, city:"Chicago", name:"Ironclads", abbr:"CHI", tend:0.51, col:"#1e3a8a", sec:"#ea580c", style:"Ground & Pound" },
    { id:3, city:"Seattle", name:"Storm",     abbr:"SEA", tend:0.58, col:"#0f766e", sec:"#a3e635", style:"Balanced Pass" },
    { id:4, city:"Miami",   name:"Sharks",    abbr:"MIA", tend:0.62, col:"#0284c7", sec:"#fb923c", style:"Air Raid" },
    { id:5, city:"Denver",  name:"Peaks",     abbr:"DEN", tend:0.54, col:"#ea580c", sec:"#1e293b", style:"Balanced" },
    { id:6, city:"Boston",  name:"Minutemen", abbr:"BOS", tend:0.57, col:"#1d4ed8", sec:"#dc2626", style:"West Coast" },
    { id:7, city:"Atlanta", name:"Phantoms",  abbr:"ATL", tend:0.59, col:"#b91c1c", sec:"#111827", style:"Spread" },
    { id:8, city:"Detroit", name:"Forgers",   abbr:"DET", tend:0.50, col:"#0369a1", sec:"#cbd5e1", style:"Smashmouth" },
  ];
  const FNAMES = ["Marcus","Jalen","Caleb","Liam","Trey","Darius","Cooper","Devon","Tyreek","Noah","Brock","Micah","Bryce","Justin","Xavier","Cole","Malik","Connor","Damon","Eli","Gavin","Hunter","Isaiah","Kyler"];
  const LNAMES = ["Vance","Mercer","Thornton","Hawkins","Sterling","Kowalski","Brooks","Callahan","Ramirez","Jennings","Whitaker","Boone","Diaz","Fletcher","Bishop","Cross","Garrett","Hayes","Lawson","Monroe","Pryor","Vega"];
  const STAT_KEYS = ["pa","pc","py","pt","pi","skt","ra","ry","rt","fl","tgt","rec","cy","ct","tk","tfl","sk","di","pd","fgm","fga","xpm","xpa"];

  let db = null;

  const rInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const randn = (mean, std) => mean + std * Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random());
  const sname = (n) => { const p = n.split(" "); return p.length >= 2 ? `${p[0][0]}. ${p[1]}`.slice(0, 13) : n.slice(0, 13); };
  const fmtYl = (yl) => yl === 50 ? "50" : (yl < 50 ? `OWN ${yl}` : `OPP ${100 - yl}`);
  const fmtClk = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  function emptyStats() {
    const o = { gp: 0 };
    STAT_KEYS.forEach(k => o[k] = 0);
    return o;
  }

  function calcOvr(p) {
    const a = p.attrs;
    if (p.pos === "QB") return Math.floor(a.tha * 0.45 + a.thp * 0.30 + a.awr * 0.25);
    if (p.pos === "RB") return Math.floor(a.elu * 0.45 + a.spd * 0.35 + a.cat * 0.20);
    if (p.pos === "WR" || p.pos === "TE") return Math.floor(a.rte * 0.40 + a.cat * 0.35 + a.spd * 0.25);
    if (p.pos === "OL") return Math.floor(a.pbk * 0.50 + a.rbk * 0.50);
    if (p.pos === "DL" || p.pos === "LB") return Math.floor(a.prs * 0.35 + a.rdf * 0.35 + a.tkl * 0.30);
    if (p.pos === "DB") return Math.floor(a.cov * 0.50 + a.spd * 0.30 + a.tkl * 0.20);
    return Math.floor(a.kpw * 0.50 + a.kac * 0.50);
  }

  function tradeValue(p) {
    const ageMod = Math.max(0.35, 1.35 - Math.max(0, p.age - 22) * 0.08);
    const posMult = p.pos === "QB" ? 1.35 : (["WR","DL","DB"].includes(p.pos) ? 1.15 : 1.0);
    return Math.floor(Math.max(10, (calcOvr(p) - 45) * 4 * ageMod * posMult));
  }

  function passerRating(s) {
    if (!s.pa) return 0;
    const a = clamp(((s.pc / s.pa) - 0.3) * 5, 0, 2.375);
    const b = clamp(((s.py / s.pa) - 3) * 0.25, 0, 2.375);
    const c = clamp((s.pt / s.pa) * 20, 0, 2.375);
    const d = clamp(2.375 - ((s.pi / s.pa) * 25), 0, 2.375);
    return ((a + b + c + d) / 6) * 100;
  }

  function makePlayer(teamId, pos, age, draftYr, depth = 1) {
    const p = {
      id: db.nextPid++, teamId, name: `${pick(FNAMES)} ${pick(LNAMES)}`,
      pos, age, draftYr, depth, retired: false, hof: false, injWks: 0,
      attrs: {
        spd: ["WR","RB","DB"].includes(pos) ? rInt(66,95) : rInt(50,75),
        awr: rInt(64,93),
        thp: pos === "QB" ? rInt(74,96) : rInt(40,55),
        tha: pos === "QB" ? rInt(72,95) : rInt(40,55),
        elu: ["RB","WR"].includes(pos) ? rInt(70,94) : rInt(45,70),
        rte: ["WR","TE"].includes(pos) ? rInt(70,94) : rInt(45,65),
        cat: ["WR","TE","RB"].includes(pos) ? rInt(70,95) : rInt(45,65),
        rbk: ["OL","TE"].includes(pos) ? rInt(70,93) : rInt(40,60),
        pbk: pos === "OL" ? rInt(70,93) : rInt(40,60),
        prs: ["DL","LB"].includes(pos) ? rInt(70,95) : rInt(40,55),
        rdf: ["DL","LB"].includes(pos) ? rInt(70,93) : rInt(50,70),
        tkl: ["LB","DB","DL"].includes(pos) ? rInt(72,94) : rInt(40,55),
        cov: ["DB","LB"].includes(pos) ? rInt(70,95) : rInt(40,55),
        kpw: pos === "K" ? rInt(80,96) : rInt(40,50),
        kac: pos === "K" ? rInt(78,95) : rInt(40,50),
      },
      career: emptyStats(),
      seasons: {}
    };
    db.players.push(p);
    return p;
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) db = JSON.parse(raw);
    } catch (e) { db = null; }
    return db;
  }

  function resetLeague() {
    db = null;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }

  function logTx(season, week, type, pid, details) {
    db.transactions.unshift({ season, week, type, pid, details });
    if (db.transactions.length > 80) db.transactions.length = 80;
  }

  function genSchedule(season) {
    const tids = db.teams.map(t => t.id).sort(() => Math.random() - 0.5);
    const n = tids.length, ring = tids.slice();
    const first = [];
    for (let w = 1; w < n; w++) {
      const wg = [];
      for (let i = 0; i < n / 2; i++) {
        const t1 = ring[i], t2 = ring[n - 1 - i];
        wg.push((w + i) % 2 === 0 ? [t1, t2] : [t2, t1]);
      }
      first.push([w, wg]);
      ring.splice(1, 0, ring.pop());
    }
    first.forEach(([w, wg]) => wg.forEach(([h, a]) => {
      db.schedule.push({ id: db.schedule.length + 1, season, week: w, homeId: h, awayId: a, isPlayoff: false, round: "REG", played: false, gameId: null });
      db.schedule.push({ id: db.schedule.length + 1, season, week: w + n - 1, homeId: a, awayId: h, isPlayoff: false, round: "REG", played: false, gameId: null });
    }));
  }

  function createLeague(userTeamId) {
    db = {
      season: 2027, week: 1, phase: "REG_SEASON", userTeamId: Number(userTeamId),
      nextPid: 1, nextGid: 1,
      teams: FRANCHISES.map(f => ({ ...f })),
      players: [], schedule: [], games: [], seasons: [],
      records: { pass: null, rush: null, rec: null },
      transactions: [], liveGame: null
    };
    db.teams.forEach(t => {
      TEMPLATE.forEach(([pos, cnt]) => {
        for (let i = 0; i < cnt; i++) {
          const age = rInt(21, 31);
          const p = makePlayer(t.id, pos, age, 2027 - (age - 21), i + 1);
          logTx(2027, 0, "SIGNED", p.id, `Original roster (${t.abbr})`);
        }
      });
    });
    TEMPLATE.forEach(([pos]) => {
      for (let i = 0; i < 3; i++) makePlayer(null, pos, rInt(22, 30), 2027 - rInt(1, 9), 1);
    });
    genSchedule(2027);
    save();
  }

  const getTeam = (id) => db.teams.find(t => t.id === id);
  const getPlayers = (tid) => db.players.filter(p => p.teamId === tid && !p.retired).sort((a,b) => a.depth - b.depth || a.id - b.id);
  const getPlayer = (pid) => db.players.find(p => p.id === pid);

  function byPosMap(tid) {
    const map = {};
    getPlayers(tid).forEach(p => { (map[p.pos] = map[p.pos] || []).push(p); });
    return map;
  }

  function pickPos(map, allPlayers, pos, idx = 0) {
    const healthy = (map[pos] || []).filter(p => p.injWks === 0);
    const arr = healthy.length ? healthy : (map[pos] || []);
    return arr.length ? arr[idx % arr.length] : allPlayers[0];
  }

  function avgAttr(arr, k) {
    const act = arr.filter(p => p.injWks === 0);
    const pool = act.length ? act : arr;
    return pool.length ? pool.reduce((s, p) => s + p.attrs[k], 0) / pool.length : 70;
  }

  function initLiveGame(sched) {
    const awayP = getPlayers(sched.awayId), homeP = getPlayers(sched.homeId);
    const gstats = {}, fatigue = {};
    [...awayP, ...homeP].forEach(p => { gstats[p.id] = emptyStats(); fatigue[p.id] = 0; });
    const firstRecv = Math.random() < 0.5 ? 0 : 1;
    const startYl = Math.random() < 0.65 ? 25 : rInt(18, 34);
    const weathers = ["Clear","Clear","Clear","Windy","Windy","Rain","Snow"];
    const weather = pick(weathers);
    const aTeam = getTeam(sched.awayId), hTeam = getTeam(sched.homeId);
    return {
      schedId: sched.id, season: sched.season, week: sched.week, isPlayoff: sched.isPlayoff,
      awayId: sched.awayId, homeId: sched.homeId,
      scores: [0, 0], timeouts: [3, 3], twoMin: [false, false], weather,
      quarter: 1, clock: 900, poss: firstRecv, firstRecv,
      yl: startYl, down: 1, toGo: 10, patPending: false, hurryUp: false, toCalled: false,
      finished: false, gstats, fatigue, injuries: [], lastAnim: null,
      log: [`Weather: ${weather}. Kickoff! ${firstRecv===0 ? aTeam.abbr : hTeam.abbr} @ OWN ${startYl}.`]
    };
  }

  function cpuOffPlay(off, st) {
    const { down, toGo, yl, quarter: q, clock: clk, scores, poss } = st;
    const diff = scores[poss] - scores[1 - poss];
    if (st.patPending) return (q >= 4 && [-2,-1,1,5,12].includes(diff)) ? "two_pt" : "xp";
    if (down === 4) {
      if ((100 - yl) + 17 <= 55 && !(q >= 4 && diff < -3 && clk < 180)) return "fg";
      if ((toGo <= 1 && yl >= 45) || (q >= 4 && diff < 0 && clk < 240)) return toGo <= 1 ? "qb_sneak" : "quick_slant";
      return "punt";
    }
    if (q >= 4 && diff < -3 && clk < 35 && yl < 60) return "hail_mary";
    let pp = off.tend;
    if (down === 3 && toGo >= 7) pp = 0.88;
    else if (down === 3 && toGo <= 2) pp = 0.34;
    if (q >= 4 && diff < -7 && clk < 360) pp = 0.88;
    else if (q >= 4 && diff > 8 && clk < 300) pp = 0.16;
    if (Math.random() < pp) {
      const r = Math.random();
      return r < 0.30 ? "quick_slant" : (r < 0.44 ? "screen_pass" : (r < 0.72 ? "med_cross" : (r < 0.88 ? "pa_bootleg" : "deep_post")));
    }
    const r = Math.random();
    return r < 0.55 ? "inside_run" : (r < 0.95 ? "outside_toss" : "qb_sneak");
  }

  function cpuDefPlay(st) {
    const { down, toGo, yl } = st;
    if (yl >= 95 || (down >= 3 && toGo <= 1)) return pick(["goal_line","goal_line","stuff_run","qb_spy"]);
    if (down === 3 && toGo >= 9) return pick(["cover_3","cover_3","cover_2","zone_blitz","man_press"]);
    return pick(["balanced","balanced","cover_2","cover_3","man_press","stuff_run","zone_blitz","qb_spy"]);
  }

  function stepPlay(st, uOff = null, uDef = null) {
    if (st.finished) return st;
    const away = getTeam(st.awayId), home = getTeam(st.homeId);
    const teams = [away, home], poss = st.poss;
    const off = teams[poss], dfn = teams[1 - poss];
    const offAll = getPlayers(off.id), dfnAll = getPlayers(dfn.id);
    const offMap = byPosMap(off.id), dfnMap = byPosMap(dfn.id);
    const gs = st.gstats, fat = st.fatigue, wth = st.weather;

    const offPlay = uOff || cpuOffPlay(off, st);
    const defPlay = uDef || cpuDefPlay(st);
    const addLog = (m) => { st.log.unshift(m); if (st.log.length > 35) st.log.length = 35; };
    const setAnim = (type, sYl, eYl, outcome, banner, role = "WR1") => {
      st.lastAnim = { type, offPlay, defPlay, startYl: sYl, endYl: eYl, outcome, banner, poss, role };
    };
    const kickoff = (recv) => {
      st.poss = recv; st.yl = Math.random() < 0.65 ? 25 : rInt(18, 34);
      st.down = 1; st.toGo = 10; st.patPending = false;
      Object.keys(fat).forEach(id => fat[id] = Math.max(0, fat[id] - 12));
    };
    const runClock = (minS, maxS, stop = false) => {
      let used;
      if (stop || st.toCalled) { used = rInt(4, 7); st.toCalled = false; }
      else if (st.hurryUp) { used = rInt(11, 16); }
      else if ((st.quarter === 2 || st.quarter === 4) && st.clock <= 130 && (st.scores[1 - poss] - st.scores[poss]) < 0 && st.timeouts[1 - poss] > 0) {
        st.timeouts[1 - poss]--; used = rInt(5, 8);
        addLog(` -> ${dfn.abbr} calls TIMEOUT (${st.timeouts[1-poss]} left)`);
      } else { used = rInt(minS, maxS); }
      const oldC = st.clock;
      let newC = Math.max(0, oldC - used);
      if (st.quarter === 2 || st.quarter === 4) {
        const idx = st.quarter === 2 ? 0 : 1;
        if (!st.twoMin[idx] && oldC > 120 && newC <= 120) {
          st.twoMin[idx] = true; newC = 120;
          addLog("*** TWO-MINUTE WARNING ***");
        }
      }
      st.clock = newC;
    };
    const assignTackle = (tfl = false) => {
      const pool = [...(dfnMap.LB||[]), ...(dfnMap.LB||[]), ...(dfnMap.LB||[]), ...(dfnMap.DB||[]), ...(dfnMap.DB||[]), ...(dfnMap.DL||[])];
      const tkl = pool.length ? pick(pool) : dfnAll[0];
      gs[tkl.id].tk++; if (tfl) gs[tkl.id].tfl++;
      return tkl;
    };
    const checkInj = (p) => {
      if (p.injWks === 0 && Math.random() < 0.005) {
        const wks = rInt(1, 3);
        st.injuries.push({ pid: p.id, wks });
        addLog(`!! INJURY: ${sname(p.name)} (${p.pos}) out ${wks}w`);
      }
    };

    // PAT / 2-PT
    if (st.patPending) {
      if (offPlay === "two_pt") {
        const olR = avgAttr(offMap.OL || [], "rbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[])], "rdf");
        const mod = (defPlay === "cover_2" || defPlay === "cover_3") ? 0.10 : (defPlay === "goal_line" ? -0.10 : 0);
        if (Math.random() < clamp(0.48 + (olR - dlR) * 0.008 + mod, 0.30, 0.70)) {
          st.scores[poss] += 2;
          addLog(`${off.abbr} 2-PT CONVERSION GOOD! (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`);
          setAnim("run", 98, 100, "td", "2-PT GOOD!");
        } else {
          addLog(`${off.abbr} 2-PT CONVERSION FAILED!`);
          setAnim("run", 98, 99, "stop", "2-PT FAILED");
        }
      } else {
        const k = pickPos(offMap, offAll, "K", 0);
        gs[k.id].xpa++;
        const wPen = (wth === "Windy" || wth === "Snow") ? 0.04 : 0;
        if (Math.random() < 0.92 + (k.attrs.kac - 70) * 0.0025 - wPen) {
          gs[k.id].xpm++; st.scores[poss] += 1;
          addLog(`${off.abbr} Extra Point GOOD (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`);
          setAnim("kick", 85, 100, "good", "XP GOOD (+1)");
        } else {
          addLog(`${off.abbr} Extra Point MISSED!`);
          setAnim("kick", 85, 99, "miss", "XP MISSED");
        }
      }
      if (st.quarter >= 5 && st.scores[0] !== st.scores[1]) { st.patPending = false; st.finished = true; return st; }
      kickoff(1 - poss);
      return st;
    }

    let { yl, down, toGo, quarter: q, clock: clk } = st;
    const pfx = `Q${q} ${fmtClk(clk)} ${off.abbr} ${down}&${toGo} ${fmtYl(yl)}`;

    // Penalty check (~6%)
    if (offPlay !== "fg" && offPlay !== "punt" && Math.random() < 0.06) {
      const pen = pick(["false_start","holding","offside"]);
      if (pen === "false_start" && yl > 6) {
        yl = Math.max(1, yl - 5); st.yl = yl; st.toGo += 5; runClock(4, 6, true);
        addLog(`${pfx} -> PENALTY: False Start (-5y)`); setAnim("penalty", yl + 5, yl, "pen", "FALSE START (-5y)");
        return st;
      } else if (pen === "holding" && yl > 11) {
        yl = Math.max(1, yl - 10); st.yl = yl; st.toGo += 10; runClock(8, 14, true);
        addLog(`${pfx} -> PENALTY: Holding (-10y)`); setAnim("penalty", yl + 10, yl, "pen", "HOLDING (-10y)");
        return st;
      } else if (pen === "offside") {
        const gain = Math.min(5, 100 - yl); yl += gain; st.yl = yl;
        if (gain >= toGo) { st.down = 1; st.toGo = Math.min(10, 100 - yl); } else st.toGo -= gain;
        runClock(4, 6, true);
        addLog(`${pfx} -> PENALTY: Offside (+${gain}y)`); setAnim("penalty", yl - gain, yl, "pen", "OFFSIDE (+5y)");
        return st;
      }
    }

    if (offPlay === "fg") {
      const dist = (100 - yl) + 17, k = pickPos(offMap, offAll, "K", 0);
      gs[k.id].fga++;
      const wPen = (wth === "Windy" || wth === "Snow") ? 0.07 : (wth === "Rain" ? 0.03 : 0);
      const prob = 1.08 - dist * 0.01 + (k.attrs.kac - 80) * 0.005 + (dist > 50 ? (k.attrs.kpw - 85) * 0.008 : 0) - wPen;
      runClock(4, 6, true);
      if (dist <= 63 && Math.random() < clamp(prob, 0.15, 0.99)) {
        gs[k.id].fgm++; st.scores[poss] += 3;
        addLog(`${pfx} -> ${dist}y FG GOOD! (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`);
        setAnim("kick", yl, 100, "good", `${dist}y FG GOOD!`); kickoff(1 - poss);
      } else {
        addLog(`${pfx} -> ${dist}y FG MISSED!`);
        setAnim("kick", yl, 98, "miss", `${dist}y FG MISSED`);
        st.poss = 1 - poss; st.yl = Math.max(20, 100 - yl); st.down = 1; st.toGo = 10;
      }
    } else if (offPlay === "punt") {
      const dist = rInt(39, 53) - (wth === "Windy" ? 4 : 0), spot = yl + dist;
      runClock(5, 8, true);
      setAnim("kick", yl, Math.min(100, spot), "punt", `PUNT ${dist} YDS`);
      st.poss = 1 - poss; st.yl = spot >= 100 ? 20 : 100 - spot; st.down = 1; st.toGo = 10;
      addLog(`${pfx} -> Punts ${dist}y (${spot >= 100 ? "TB" : fmtYl(st.yl)})`);
    } else if (["screen_pass","quick_slant","med_cross","pa_bootleg","deep_post","hail_mary"].includes(offPlay)) {
      const qb = pickPos(offMap, offAll, "QB", 0);
      const olP = avgAttr(offMap.OL || [], "pbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[]).slice(0,1)], "prs");
      const sMap = { screen_pass:0.35, quick_slant:0.45, med_cross:1.0, pa_bootleg:0.85, deep_post:1.45, hail_mary:1.8 };
      let dSack = { zone_blitz:2.2, qb_spy:1.3, goal_line:1.1, cover_3:0.8, cover_2:0.85 }[defPlay] || 1.0;
      if (offPlay === "pa_bootleg" && defPlay === "stuff_run") dSack *= 0.6;
      const sackP = clamp((0.062 + (dlR - olP) * 0.0025) * sMap[offPlay] * dSack, 0.015, 0.24);

      if (Math.random() < sackP) {
        const loss = rInt(4, 9), newYl = yl - loss;
        gs[qb.id].skt++;
        const rusher = pick([...(dfnMap.DL||[]), ...(dfnMap.LB||[])]);
        gs[rusher.id].sk++; gs[rusher.id].tk++; gs[rusher.id].tfl++;
        runClock(28, 38);
        if (newYl <= 0) {
          st.scores[1 - poss] += 2; addLog(`${pfx} -> SACKED in endzone by ${sname(rusher.name)}! SAFETY!`);
          setAnim("sack", yl, 1, "safety", "SAFETY! (+2 DEF)");
          st.poss = 1 - poss; st.yl = 35; st.down = 1; st.toGo = 10;
        } else {
          st.yl = newYl; st.down++; st.toGo += loss;
          addLog(`${pfx} -> ${sname(qb.name)} SACKED -${loss}y by ${sname(rusher.name)}`);
          setAnim("sack", yl, newYl, "sack", `SACKED -${loss} YDS`);
        }
      } else {
        const wr1 = pickPos(offMap, offAll, "WR", 0), wr2 = pickPos(offMap, offAll, "WR", 1), wr3 = pickPos(offMap, offAll, "WR", 2);
        const te = pickPos(offMap, offAll, "TE", 0), rb1 = pickPos(offMap, offAll, "RB", 0);
        let tgt = wr1, role = "WR1", air = 5;
        if (offPlay === "screen_pass") { tgt = rb1; role = "RB"; air = rInt(-3, 2); }
        else if (offPlay === "quick_slant") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"],[te,"TE"]]); air = rInt(2, 7); }
        else if (offPlay === "med_cross") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"],[te,"TE"],[wr3,"WR3"]]); air = rInt(8, 16); }
        else if (offPlay === "pa_bootleg") { [tgt, role] = pick([[te,"TE"],[wr1,"WR1"],[wr2,"WR2"]]); air = rInt(10, 21); }
        else if (offPlay === "deep_post") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"]]); air = rInt(18, 36); }
        else { tgt = wr1; role = "WR1"; air = rInt(28, 52); }
        air = Math.min(air, 100 - yl);

        const dbCov = avgAttr(dfnMap.DB || [], "cov");
        gs[qb.id].pa++; gs[tgt.id].tgt++;
        const wPen = (wth === "Rain" || wth === "Snow") ? -0.06 : ((wth === "Windy" && air > 15) ? -0.04 : 0);
        let cp = 0.72 - air * 0.011 + (qb.attrs.tha - 78) * 0.004 + (tgt.attrs.rte + tgt.attrs.cat - 2 * dbCov) * 0.0025 + wPen;
        if (offPlay === "screen_pass") cp += (defPlay === "zone_blitz" || defPlay === "cover_3") ? 0.16 : ((defPlay === "qb_spy" || defPlay === "stuff_run") ? -0.15 : 0.05);
        else if (offPlay === "quick_slant" && (defPlay === "zone_blitz" || defPlay === "cover_3")) cp += 0.12;
        else if (offPlay === "pa_bootleg") cp += (defPlay === "stuff_run" || defPlay === "goal_line") ? 0.15 : (defPlay === "qb_spy" ? -0.12 : 0);
        else if (offPlay === "deep_post") cp += (["man_press","stuff_run","goal_line"].includes(defPlay)) ? 0.12 : (defPlay === "cover_3" ? -0.15 : 0);
        else if (offPlay === "hail_mary") cp = 0.22;

        if (Math.random() < clamp(cp, 0.15, 0.92)) {
          const defTkl = avgAttr([...(dfnMap.DB||[]), ...(dfnMap.LB||[])], "tkl");
          let yacBase = offPlay === "screen_pass" ? (defPlay === "zone_blitz" ? 11.5 : 6.0) : 3.2;
          let yac = yl + air >= 100 ? 0 : Math.max(0, Math.floor(randn(yacBase + (tgt.attrs.elu - defTkl) * 0.08, 3.2)));
          if (Math.random() < 0.05 && tgt.attrs.spd > 85) yac += rInt(10, 26);
          const tot = clamp(air + yac, -2, 100 - yl), newYl = yl + tot;
          gs[qb.id].pc++; gs[qb.id].py += tot; gs[tgt.id].rec++; gs[tgt.id].cy += tot;
          if (newYl >= 100) {
            gs[qb.id].pt++; gs[tgt.id].ct++; st.scores[poss] += 6;
            st.yl = 98; st.patPending = true; runClock(6, 10, true);
            addLog(`${pfx} -> ${tot}y TD PASS ${sname(qb.name)} to ${sname(tgt.name)}!`);
            setAnim("pass", yl, 100, "td", `TOUCHDOWN! +${tot}y`, role);
          } else {
            const tkl = assignTackle(tot < 0); checkInj(tgt);
            runClock(24, 36, tot >= 12 && Math.random() < 0.35);
            st.yl = newYl; const fd = tot >= toGo;
            st.down = fd ? 1 : down + 1; st.toGo = fd ? Math.min(10, 100 - newYl) : toGo - tot;
            addLog(`${pfx} -> ${sname(qb.name)} to ${sname(tgt.name)} +${tot}y (tkl: ${sname(tkl.name)})`);
            setAnim("pass", yl, newYl, fd ? "fd" : "comp", `+${tot} YDS${fd ? " • 1ST DOWN!" : ""}`, role);
          }
        } else {
          if (["med_cross","pa_bootleg","deep_post"].includes(offPlay) && Math.random() < (defPlay === "man_press" ? 0.09 : 0.04)) {
            const piYds = Math.min(rInt(10, 24), 100 - yl), newYl = yl + piYds;
            gs[qb.id].pa--; gs[tgt.id].tgt--;
            st.yl = newYl; st.down = 1; st.toGo = Math.min(10, 100 - newYl); runClock(5, 8, true);
            addLog(`${pfx} -> PENALTY: Pass Interference (+${piYds}y, 1st!)`);
            setAnim("penalty", yl, newYl, "pen", `PASS INT (+${piYds}y)`);
            return st;
          }
          const intP = 0.055 + (dbCov - qb.attrs.awr) * 0.002 + (["deep_post","hail_mary"].includes(offPlay) ? 0.04 : 0) + (["cover_2","cover_3"].includes(defPlay) ? 0.025 : 0);
          runClock(4, 7, true);
          if (Math.random() < clamp(intP, 0.02, 0.20)) {
            gs[qb.id].pi++; const db = pick(dfnMap.DB || dfnAll); gs[db.id].di++;
            const spot = yl + Math.max(1, air);
            setAnim("pass", yl, Math.min(99, spot), "int", "INTERCEPTED!", role);
            st.poss = 1 - poss; st.yl = spot >= 100 ? 20 : Math.max(1, 100 - spot); st.down = 1; st.toGo = 10;
            addLog(`${pfx} -> INTERCEPTED by ${sname(db.name)}!`);
          } else {
            const db = pick(dfnMap.DB || dfnAll); gs[db.id].pd++; st.down++;
            addLog(`${pfx} -> Incomplete to ${sname(tgt.name)} (PD: ${sname(db.name)})`);
            setAnim("pass", yl, Math.min(99, yl + Math.max(2, air)), "inc", "INCOMPLETE", role);
          }
        }
      }
    } else {
      let runner, mb = 4.2, std = 2.3;
      if (offPlay === "qb_sneak") { runner = pickPos(offMap, offAll, "QB", 0); mb = 2.1; std = 1.2; }
      else {
        const rb1 = pickPos(offMap, offAll, "RB", 0), rb2 = pickPos(offMap, offAll, "RB", 1);
        runner = Math.random() < ((fat[rb1.id] || 0) > 35 ? 0.55 : 0.78) ? rb1 : rb2;
        mb = offPlay === "inside_run" ? 4.2 : 4.5; std = offPlay === "inside_run" ? 2.3 : 4.3;
      }
      fat[runner.id] = Math.min(100, (fat[runner.id] || 0) + 9);
      const olR = avgAttr(offMap.OL || [], "rbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[])], "rdf");
      let mean = mb + (olR - dlR) * 0.07 + Math.max(-4, runner.attrs.elu - 78 - fat[runner.id] * 0.15) * 0.05;
      if (defPlay === "goal_line") mean -= (offPlay === "outside_toss" ? 0.8 : 1.8);
      else if (defPlay === "stuff_run") mean -= 1.5;
      else if (defPlay === "cover_2" || defPlay === "cover_3") mean += 1.4;
      else if (defPlay === "qb_spy" && offPlay !== "inside_run") mean -= 1.3;
      else if (defPlay === "zone_blitz") mean += (offPlay === "outside_toss" ? 1.5 : -1.2);

      let yds = Math.round(randn(mean, std));
      if (offPlay !== "qb_sneak" && Math.random() < (offPlay === "outside_toss" ? 0.075 : 0.03) && runner.attrs.spd > 82) yds += rInt(12, 30);
      yds = clamp(yds, -5, 100 - yl);

      if (Math.random() < (offPlay === "qb_sneak" ? 0.004 : 0.011)) {
        gs[runner.id].ra++; gs[runner.id].fl++; runClock(12, 20);
        setAnim("run", yl, Math.max(1, yl + yds), "fum", "FUMBLE! TURNOVER");
        st.poss = 1 - poss; st.yl = clamp(100 - (yl + Math.max(0, yds)), 1, 99); st.down = 1; st.toGo = 10;
        addLog(`${pfx} -> ${sname(runner.name)} FUMBLES! Turnover!`);
      } else {
        const newYl = yl + yds; gs[runner.id].ra++; gs[runner.id].ry += yds;
        if (newYl <= 0) {
          st.scores[1 - poss] += 2; runClock(6, 9, true);
          addLog(`${pfx} -> ${sname(runner.name)} tackled in endzone! SAFETY!`);
          setAnim("run", yl, 1, "safety", "SAFETY! (+2 DEF)");
          st.poss = 1 - poss; st.yl = 35; st.down = 1; st.toGo = 10;
        } else if (newYl >= 100) {
          gs[runner.id].rt++; st.scores[poss] += 6; st.yl = 98; st.patPending = true; runClock(5, 9, true);
          addLog(`${pfx} -> ${sname(runner.name)} ${yds}y RUSHING TD!`);
          setAnim("run", yl, 100, "td", `TOUCHDOWN! +${yds}y`);
        } else {
          const tkl = assignTackle(yds < 0); checkInj(runner); runClock(28, 40);
          st.yl = newYl; const fd = yds >= toGo;
          st.down = fd ? 1 : down + 1; st.toGo = fd ? Math.min(10, 100 - newYl) : toGo - yds;
          addLog(`${pfx} -> ${sname(runner.name)} rush ${yds}y (tkl: ${sname(tkl.name)})`);
          setAnim("run", yl, newYl, fd ? "fd" : "run", `${yds >= 0 ? "+" : ""}${yds} YDS${fd ? " • 1ST DOWN!" : ""}`);
        }
      }
    }

    if (!st.patPending && st.down > 4) {
      st.poss = 1 - st.poss; st.yl = clamp(100 - st.yl, 1, 99); st.down = 1; st.toGo = 10;
      addLog(` -> TURNOVER ON DOWNS! ${teams[st.poss].abbr} ball`);
    }
    if (st.clock <= 0 && !st.patPending) {
      if (st.quarter === 2) {
        addLog(`*** HALFTIME: ${away.abbr} ${st.scores[0]} - ${home.abbr} ${st.scores[1]} ***`);
        kickoff(1 - st.firstRecv); st.timeouts = [3, 3]; st.quarter = 3; st.clock = 900;
      } else if (st.quarter === 1 || st.quarter === 3) {
        st.quarter++; st.clock = 900; addLog(`--- End of Q${st.quarter - 1} ---`);
      } else if (st.quarter === 4) {
        if (st.scores[0] !== st.scores[1]) st.finished = true;
        else { st.quarter = 5; st.clock = 600; st.timeouts = [2, 2]; kickoff(Math.random() < 0.5 ? 0 : 1); addLog("--- OVERTIME! ---"); }
      } else {
        if (st.scores[0] !== st.scores[1] || !st.isPlayoff) st.finished = true;
        else { st.quarter++; st.clock = 600; kickoff(Math.random() < 0.5 ? 0 : 1); addLog(`--- OVERTIME ${st.quarter - 4}! ---`); }
      }
    }
    return st;
  }

  function finalizeGame(lg) {
    const gid = db.nextGid++;
    const box = {};
    Object.entries(lg.gstats).forEach(([pidStr, s]) => {
      const p = getPlayer(Number(pidStr));
      if (!p) return;
      if (!p.seasons[lg.season]) p.seasons[lg.season] = emptyStats();
      p.career.gp++; p.seasons[lg.season].gp++;
      STAT_KEYS.forEach(k => { p.career[k] += s[k]; p.seasons[lg.season][k] += s[k]; });
      const active = STAT_KEYS.some(k => s[k] > 0);
      if (active) box[pidStr] = s;
      // Single-game records
      if (!db.records.pass || s.py > db.records.pass.yds) db.records.pass = { pid: p.id, yds: s.py, td: s.pt, season: lg.season };
      if (!db.records.rush || s.ry > db.records.rush.yds) db.records.rush = { pid: p.id, yds: s.ry, td: s.rt, season: lg.season };
      if (!db.records.rec  || s.cy > db.records.rec.yds)  db.records.rec  = { pid: p.id, yds: s.cy, td: s.ct, season: lg.season };
    });
    lg.injuries.forEach(({ pid, wks }) => { const p = getPlayer(pid); if (p) p.injWks = Math.max(p.injWks, wks); });
    const keepBox = lg.isPlayoff || lg.awayId === db.userTeamId || lg.homeId === db.userTeamId;
    db.games.push({ id: gid, season: lg.season, week: lg.week, isPlayoff: lg.isPlayoff, homeId: lg.homeId, awayId: lg.awayId, homeScore: lg.scores[1], awayScore: lg.scores[0], box: keepBox ? box : null });
    const sc = db.schedule.find(x => x.id === lg.schedId);
    if (sc) { sc.played = true; sc.gameId = gid; }
    return gid;
  }

  function getStandings(season) {
    const map = {};
    db.teams.forEach(t => map[t.id] = { tid: t.id, abbr: t.abbr, city: t.city, name: t.name, w:0, l:0, t:0, pf:0, pa:0 });
    db.games.filter(g => g.season === season && !g.isPlayoff).forEach(g => {
      const h = map[g.homeId], a = map[g.awayId];
      h.pf += g.homeScore; h.pa += g.awayScore; a.pf += g.awayScore; a.pa += g.homeScore;
      if (g.homeScore > g.awayScore) { h.w++; a.l++; }
      else if (g.awayScore > g.homeScore) { a.w++; h.l++; }
      else { h.t++; a.t++; }
    });
    return Object.values(map).sort((x, y) => {
      const wx = (x.w + 0.5 * x.t) / Math.max(1, x.w + x.l + x.t);
      const wy = (y.w + 0.5 * y.t) / Math.max(1, y.w + y.l + y.t);
      return (wy - wx) || ((y.pf - y.pa) - (x.pf - x.pa)) || (y.pf - x.pf);
    });
  }

  function advanceWeekIfReady() {
    if (db.phase === "OFFSEASON") return;
    db.schedule.filter(s => s.season === db.season && s.week === db.week && !s.played).forEach(m => {
      const lg = initLiveGame(m);
      while (!lg.finished) stepPlay(lg);
      finalizeGame(lg);
    });
    db.players.forEach(p => { if (p.injWks > 0) p.injWks--; });

    if (db.phase === "REG_SEASON") {
      if (db.week < 14) db.week++;
      else {
        const st = getStandings(db.season);
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 15, homeId: st[0].tid, awayId: st[3].tid, isPlayoff: true, round: "SEMIFINAL", played: false, gameId: null });
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 15, homeId: st[1].tid, awayId: st[2].tid, isPlayoff: true, round: "SEMIFINAL", played: false, gameId: null });
        db.week = 15; db.phase = "PLAYOFFS";
      }
    } else if (db.phase === "PLAYOFFS") {
      if (db.week === 15) {
        const semis = db.games.filter(g => g.season === db.season && g.week === 15 && g.isPlayoff);
        const w1 = semis[0].homeScore > semis[0].awayScore ? semis[0].homeId : semis[0].awayId;
        const w2 = semis[1].homeScore > semis[1].awayScore ? semis[1].homeId : semis[1].awayId;
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 16, homeId: w1, awayId: w2, isPlayoff: true, round: "CHAMPIONSHIP", played: false, gameId: null });
        db.week = 16;
      } else {
        const cg = db.games.find(g => g.season === db.season && g.week === 16 && g.isPlayoff);
        const champId = cg.homeScore > cg.awayScore ? cg.homeId : cg.awayId;
        let mvp = db.players[0], best = -1;
        db.players.forEach(p => {
          const s = p.seasons[db.season];
          if (!s) return;
          const sc = s.py + s.pt * 25 - s.pi * 30 + s.ry * 1.5 + s.rt * 30 + s.cy * 1.5 + s.ct * 30;
          if (sc > best) { best = sc; mvp = p; }
        });
        db.seasons.unshift({ season: db.season, champId, mvpId: mvp.id });
        db.phase = "OFFSEASON";
      }
    }
    save();
  }

  function runOffseason() {
    if (db.phase !== "OFFSEASON") return "";
    const newYr = db.season + 1;
    let retCnt = 0, draftCnt = 0; const hofNames = [];
    db.players.forEach(p => {
      p.injWks = 0;
      if (p.retired) return;
      p.age++;
      const [lo, hi] = p.age <= 24 ? [0, 4] : (p.age <= 29 ? [-1, 2] : [-4, 0]);
      Object.keys(p.attrs).forEach(k => p.attrs[k] = clamp(p.attrs[k] + rInt(lo, hi), 40, 99));
      const retires = p.age >= 36 || (p.age >= 32 && Math.random() < 0.35) || (p.teamId === null && p.age >= 30);
      if (retires) {
        retCnt++; p.retired = true; p.teamId = null;
        const c = p.career, mvps = db.seasons.filter(s => s.mvpId === p.id).length;
        if (c.py >= 22000 || c.pt >= 160 || c.ry >= 6500 || c.rt >= 55 || c.cy >= 6500 || c.ct >= 50 || c.sk >= 55 || c.di >= 22 || c.tk >= 450 || mvps >= 2) {
          p.hof = true; hofNames.push(p.name);
        }
        logTx(newYr, 0, "RETIRED", p.id, `Age ${p.age}${p.hof ? " [HOF!]" : ""}`);
      }
    });
    db.teams.forEach(t => {
      const map = byPosMap(t.id);
      TEMPLATE.forEach(([pos, req]) => {
        const have = (map[pos] || []).length;
        for (let i = 0; i < Math.max(0, req - have); i++) {
          const np = makePlayer(t.id, pos, rInt(21, 22), newYr, have + i + 1);
          logTx(newYr, 0, "DRAFTED", np.id, `Drafted by ${t.abbr}`);
          draftCnt++;
        }
      });
    });
    for (let i = 0; i < 8; i++) makePlayer(null, pick(TEMPLATE)[0], 21, newYr, 1);
    // Keep saved storage light across decades
    db.games = db.games.filter(g => g.season >= newYr - 2 || g.isPlayoff);
    genSchedule(newYr);
    db.season = newYr; db.week = 1; db.phase = "REG_SEASON"; db.liveGame = null;
    save();
    return `${newYr} Ready! ${retCnt} retired, ${draftCnt} drafted.` + (hofNames.length ? ` HOF: ${hofNames.join(", ")}` : "");
  }

  return {
    get db() { return db; }, MAX_ROSTER, MIN_POS, FRANCHISES, load, save, resetLeague, createLeague,
    calcOvr, tradeValue, passerRating, sname, fmtYl, fmtClk, getTeam, getPlayers, getPlayer, getStandings,
    startLiveGame() {
      const m = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === db.userTeamId || s.awayId === db.userTeamId));
      if (m && !db.liveGame) { db.liveGame = initLiveGame(m); save(); }
      return db.liveGame;
    },
    playLive(action, code) {
      const lg = db.liveGame;
      if (!lg) return null;
      const uidx = lg.awayId === db.userTeamId ? 0 : 1;
      if (action === "play") lg.poss === uidx ? stepPlay(lg, code, null) : stepPlay(lg, null, code);
      else if (action === "sim_def") { let g = 0; while (!lg.finished && lg.poss !== uidx && g++ < 40) stepPlay(lg); }
      else if (action === "sim_drive") { const sp = lg.poss; let g = 0; while (!lg.finished && lg.poss === sp && g++ < 30) stepPlay(lg); }
      else if (action === "sim_rest") { while (!lg.finished) stepPlay(lg); }
      if (lg.finished) {
        const gid = finalizeGame(lg);
        db.liveGame = null; advanceWeekIfReady();
        return { finished: true, gid, lg };
      }
      save();
      return { finished: false, lg };
    },
    callTimeout() {
      const lg = db.liveGame; if (!lg) return;
      const uidx = lg.awayId === db.userTeamId ? 0 : 1;
      if (lg.timeouts[uidx] > 0 && !lg.toCalled) {
        lg.timeouts[uidx]--; lg.toCalled = true;
        lg.log.unshift(`TIMEOUT called by ${getTeam(db.userTeamId).abbr} (${lg.timeouts[uidx]} left)`);
        save();
      }
    },
    toggleHurry() { if (db.liveGame) { db.liveGame.hurryUp = !db.liveGame.hurryUp; save(); } },
    simWeek() {
      if (db.liveGame) { while (!db.liveGame.finished) stepPlay(db.liveGame); finalizeGame(db.liveGame); db.liveGame = null; }
      advanceWeekIfReady();
    },
    simSeason() {
      while (db.phase !== "OFFSEASON") {
        if (db.liveGame) { while (!db.liveGame.finished) stepPlay(db.liveGame); finalizeGame(db.liveGame); db.liveGame = null; }
        advanceWeekIfReady();
      }
    },
    runOffseason,
    promotePlayer(pid) {
      const p = getPlayer(pid); if (!p || p.teamId !== db.userTeamId) return;
      getPlayers(db.userTeamId).filter(x => x.pos === p.pos).forEach(x => x.depth++);
      p.depth = 1; save();
    },
    cutPlayer(pid) {
      const p = getPlayer(pid); if (!p || p.teamId !== db.userTeamId) return false;
      if (getPlayers(db.userTeamId).filter(x => x.pos === p.pos).length <= MIN_POS[p.pos]) return false;
      p.teamId = null; logTx(db.season, db.week, "CUT", p.id, `Released by ${getTeam(db.userTeamId).abbr}`); save(); return true;
    },
    signFA(pid) {
      const p = getPlayer(pid); if (!p || p.teamId !== null || p.retired) return false;
      if (getPlayers(db.userTeamId).length >= MAX_ROSTER) return false;
      p.teamId = db.userTeamId; p.depth = 9;
      logTx(db.season, db.week, "SIGNED", p.id, `Signed by ${getTeam(db.userTeamId).abbr}`); save(); return true;
    },
    proposeTrade(myPid, thPid) {
      const mp = getPlayer(myPid), tp = getPlayer(thPid);
      if (!mp || !tp || mp.teamId !== db.userTeamId || !tp.teamId || tp.teamId === db.userTeamId) return false;
      const mc = getPlayers(mp.teamId).filter(x => x.pos === mp.pos).length;
      const tc = getPlayers(tp.teamId).filter(x => x.pos === tp.pos).length;
      const okPos = mp.pos === tp.pos || (mc > MIN_POS[mp.pos] && tc > MIN_POS[tp.pos]);
      if (okPos && tradeValue(mp) >= tradeValue(tp) * 0.90) {
        const t1 = getTeam(mp.teamId), t2 = getTeam(tp.teamId);
        mp.teamId = t2.id; mp.depth = 9; tp.teamId = t1.id; tp.depth = 9;
        logTx(db.season, db.week, "TRADED", mp.id, `${t1.abbr}->${t2.abbr} for ${tp.name}`);
        logTx(db.season, db.week, "TRADED", tp.id, `${t2.abbr}->${t1.abbr} for ${mp.name}`);
        save(); return true;
      }
      return false;
    }
  };
})();

// === END OF engine.js ===