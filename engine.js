// Gridiron GM Pro V4.1 - Realistic NFL Passing/Rushing Math, Long Plays & Penalties
const Engine = (() => {
  const SAVE_KEY = "gridiron_gm_v3_save";
  const CAP = 250.0, MAX_ROSTER = 28;
  const TEMPLATE = [["QB",1],["RB",2],["WR",3],["TE",1],["OL",5],["DL",4],["LB",3],["DB",4],["K",1]];
  const MIN_POS = { QB:1, RB:2, WR:3, TE:1, OL:5, DL:4, LB:3, DB:4, K:1 };
  const STAT_KEYS = ["pa","pc","py","pt","pi","skt","ra","ry","rt","fl","tgt","rec","cy","ct","tk","tfl","sk","di","pd","fgm","fga","xpm","xpa"];
  const MAX_KEYS = ["lpy","lry","lcy"];

  let db = null;
  const rInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const round1 = (v) => Math.round(v * 10) / 10;
  const randn = (m, s) => m + s * Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random());
  const sname = (n) => { const p = n.split(" "); return p.length >= 2 ? `${p[0][0]}. ${p[1]}`.slice(0, 13) : n.slice(0, 13); };
  const fmtYl = (yl) => yl === 50 ? "50" : (yl < 50 ? `OWN ${yl}` : `OPP ${100 - yl}`);
  const fmtClk = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  function emptyStats() { const o = { gp: 0 }; STAT_KEYS.forEach(k => o[k] = 0); MAX_KEYS.forEach(k => o[k] = 0); return o; }
  function emptyTeamStats() { return { py:0, ry:0, pf:0, pya:0, rya:0, pa:0, rzAtt:0, rzTd:0, fd:0, to:0, pen:0, penYds:0 }; }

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

  function calcSalary(ovr, pos) {
    const base = ovr < 70 ? 1.0 + Math.max(0, ovr - 55) * 0.12 : 2.8 + Math.pow(ovr - 70, 1.38) * 0.35;
    const mult = pos === "QB" ? 1.35 : (["WR","DL","DB"].includes(pos) ? 1.08 : (pos === "K" ? 0.45 : 0.88));
    return round1(clamp(base * mult, 0.9, 46.0));
  }

  function potGrade(pot) {
    if (pot >= 90) return ["A+", "pot-A"]; if (pot >= 83) return ["A", "pot-A"];
    if (pot >= 76) return ["B+", "pot-B"]; if (pot >= 70) return ["B", "pot-B"];
    if (pot >= 62) return ["C",  "pot-C"]; return ["D", "pot-D"];
  }

  function tradeValue(p) {
    const ageMod = Math.max(0.35, 1.35 - Math.max(0, p.age - 22) * 0.08);
    const posMult = p.pos === "QB" ? 1.35 : (["WR","DL","DB"].includes(p.pos) ? 1.15 : 1.0);
    return Math.floor(Math.max(10, (calcOvr(p) - 45) * 4 * ageMod * posMult));
  }

  function pickValue(pk) {
    const yrDisc = pk.year === db.season ? 1.0 : (pk.year === db.season + 1 ? 0.82 : 0.68);
    return Math.floor((pk.round === 1 ? 140 : (pk.round === 2 ? 75 : 38)) * yrDisc);
  }

  function passerRating(s) {
    if (!s.pa) return 0;
    const a = clamp(((s.pc / s.pa) - 0.3) * 5, 0, 2.375), b = clamp(((s.py / s.pa) - 3) * 0.25, 0, 2.375);
    const c = clamp((s.pt / s.pa) * 20, 0, 2.375), d = clamp(2.375 - ((s.pi / s.pa) * 25), 0, 2.375);
    return ((a + b + c + d) / 6) * 100;
  }

  function makeCoach(role) {
    return { name: `${pick(GameData.FNAMES)} ${pick(GameData.LNAMES)}`, scheme: pick(role === "dc" ? GameData.COACH_SCHEMES_DEF : GameData.COACH_SCHEMES_OFF).name, ovr: rInt(68, 92) };
  }

  function makePlayer(teamId, pos, age, draftYr, depth = 1, draftInfo = "UDFA", salOverride = null) {
    const spd = ["WR","RB","DB"].includes(pos) ? rInt(66,95) : rInt(50,75);
    const p = {
      id: db.nextPid++, teamId, name: `${pick(GameData.FNAMES)} ${pick(GameData.LNAMES)}`,
      pos, age, draftYr, draftInfo, college: pick(GameData.COLLEGES),
      depth, retired: false, hof: false, injWks: 0, ovrDelta: 0,
      pot: rInt(60, 96), forty: Number((5.35 - (spd - 45) * 0.019 + (Math.random() * 0.08 - 0.04)).toFixed(2)),
      salary: 1.0, yearsLeft: rInt(1, 4), awards: [],
      attrs: {
        spd, awr: rInt(64,93),
        thp: pos === "QB" ? rInt(74,96) : rInt(40,55), tha: pos === "QB" ? rInt(72,95) : rInt(40,55),
        elu: ["RB","WR"].includes(pos) ? rInt(70,94) : rInt(45,70), rte: ["WR","TE"].includes(pos) ? rInt(70,94) : rInt(45,65),
        cat: ["WR","TE","RB"].includes(pos) ? rInt(70,95) : rInt(45,65), rbk: ["OL","TE"].includes(pos) ? rInt(70,93) : rInt(40,60),
        pbk: pos === "OL" ? rInt(70,93) : rInt(40,60), prs: ["DL","LB"].includes(pos) ? rInt(70,95) : rInt(40,55),
        rdf: ["DL","LB"].includes(pos) ? rInt(70,93) : rInt(50,70), tkl: ["LB","DB","DL"].includes(pos) ? rInt(72,94) : rInt(40,55),
        cov: ["DB","LB"].includes(pos) ? rInt(70,95) : rInt(40,55), kpw: pos === "K" ? rInt(80,96) : rInt(40,50), kac: pos === "K" ? rInt(78,95) : rInt(40,50),
      },
      career: emptyStats(), seasons: {}
    };
    p.salary = salOverride !== null ? salOverride : calcSalary(calcOvr(p), pos);
    db.players.push(p); return p;
  }

  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(db)); } catch (e) {} }
  function load() {
    try {
      const r = localStorage.getItem(SAVE_KEY);
      if (r) {
        db = JSON.parse(r); db.news = db.news || []; db.powerPrev = db.powerPrev || {};
        db.players.forEach(p => { if (p.ovrDelta === undefined) p.ovrDelta = 0; });
      }
    } catch (e) { db = null; }
    return db;
  }
  function resetLeague() { db = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function exportSave() { return JSON.stringify(db); }
  function importSave(str) {
    try {
      const p = JSON.parse(str);
      if (!p || !p.teams || !p.players || !p.season) return false;
      db = p; db.news = db.news || []; db.powerPrev = db.powerPrev || {}; save(); return true;
    } catch (e) { return false; }
  }
  function addNews(text) { db.news.unshift({ season: db.season, week: db.week, text }); if (db.news.length > 30) db.news.length = 30; }
  function logTx(season, week, type, pid, details) { db.transactions.unshift({ season, week, type, pid, details }); if (db.transactions.length > 100) db.transactions.length = 100; }

  function ensurePicksForYear(yr) {
    if (db.picks.some(pk => pk.year === yr)) return;
    db.teams.forEach(t => { for (let rd = 1; rd <= 3; rd++) db.picks.push({ id: db.nextPickId++, year: yr, round: rd, origId: t.id, ownerId: t.id, used: false, pid: null }); });
  }

  function genSchedule(season) {
    const tids = db.teams.map(t => t.id).sort(() => Math.random() - 0.5), n = tids.length, ring = tids.slice();
    for (let w = 1; w < n; w++) {
      for (let i = 0; i < n / 2; i++) {
        const t1 = ring[i], t2 = ring[n - 1 - i], [h, a] = (w + i) % 2 === 0 ? [t1, t2] : [t2, t1];
        db.schedule.push({ id: db.schedule.length + 1, season, week: w, homeId: h, awayId: a, isPlayoff: false, round: "REG", played: false, gameId: null });
      }
      ring.splice(1, 0, ring.pop());
    }
    const divs = {}; db.teams.forEach(t => (divs[t.div] = divs[t.div] || []).push(t.id));
    Object.values(divs).forEach(([a, b, c, d]) => {
      db.schedule.push({ id: db.schedule.length + 1, season, week: 16, homeId: a, awayId: b, isPlayoff: false, round: "REG", played: false, gameId: null });
      db.schedule.push({ id: db.schedule.length + 1, season, week: 16, homeId: c, awayId: d, isPlayoff: false, round: "REG", played: false, gameId: null });
      db.schedule.push({ id: db.schedule.length + 1, season, week: 17, homeId: c, awayId: a, isPlayoff: false, round: "REG", played: false, gameId: null });
      db.schedule.push({ id: db.schedule.length + 1, season, week: 17, homeId: d, awayId: b, isPlayoff: false, round: "REG", played: false, gameId: null });
    });
  }

  function createLeague(userTeamId) {
    db = {
      season: 2027, week: 1, phase: "REG_SEASON", userTeamId: Number(userTeamId),
      nextPid: 1, nextGid: 1, nextPickId: 1,
      teams: GameData.FRANCHISES.map(f => ({
        ...f, coaches: { hc: makeCoach("hc"), oc: makeCoach("oc"), dc: makeCoach("dc") },
        gameplan: { passBias: 0, defBias: 0 }, history: { w:0, l:0, t:0, titles:0, confTitles:0, seasons:[] }, teamStats: {}
      })),
      players: [], picks: [], schedule: [], games: [], seasons: [],
      records: { pass: null, rush: null, rec: null },
      transactions: [], news: [{ season:2027, week:1, text:"2027 Season Kickoff! 16 franchises battle for the Gridiron Bowl." }],
      powerPrev: {}, deadCap: {}, expiring: [], draft: null, liveGame: null
    };
    db.teams.forEach(t => {
      db.deadCap[t.id] = 0; t.teamStats[2027] = emptyTeamStats();
      TEMPLATE.forEach(([pos, cnt]) => {
        for (let i = 0; i < cnt; i++) {
          const age = rInt(21, 31), dYr = 2027 - (age - 21);
          const p = makePlayer(t.id, pos, age, dYr, i + 1, `Rd ${rInt(1,3)} #${rInt(1,48)}`);
          logTx(2027, 0, "SIGNED", p.id, `Original (${t.abbr})`);
        }
      });
    });
    TEMPLATE.forEach(([pos]) => { for (let i = 0; i < 3; i++) makePlayer(null, pos, rInt(22, 30), 2027 - rInt(1, 9), 1); });
    ensurePicksForYear(2027); ensurePicksForYear(2028); ensurePicksForYear(2029);
    genSchedule(2027); save();
  }

  const getTeam = (id) => db.teams.find(t => t.id === id);
  const getPlayers = (tid) => db.players.filter(p => p.teamId === tid && !p.retired).sort((a,b) => a.depth - b.depth || a.id - b.id);
  const getPlayer = (pid) => db.players.find(p => p.id === pid);
  function byPosMap(tid) { const m = {}; getPlayers(tid).forEach(p => (m[p.pos] = m[p.pos] || []).push(p)); return m; }
  function pickPos(m, all, pos, idx = 0) { const h = (m[pos] || []).filter(p => p.injWks === 0); const a = h.length ? h : (m[pos] || []); return a.length ? a[idx % a.length] : all[0]; }
  function avgAttr(arr, k) { const act = arr.filter(p => p.injWks === 0); const p = act.length ? act : arr; return p.length ? p.reduce((s, x) => s + x.attrs[k], 0) / p.length : 70; }

  function calcWinProb(lg) {
    const hDiff = lg.scores[1] - lg.scores[0], secs = lg.quarter <= 4 ? ((4 - lg.quarter) * 900 + lg.clock) : 60;
    const pAdj = lg.poss === 1 ? (1.5 + lg.yl * 0.03) : -(1.5 + lg.yl * 0.03);
    const z = (hDiff + pAdj) / (1.8 + 11.5 * Math.sqrt(Math.max(0.02, secs / 3600)));
    return Math.round(clamp(100 / (1 + Math.exp(-z)), 1, 99));
  }

  function initLiveGame(sched) {
    const awayP = getPlayers(sched.awayId), homeP = getPlayers(sched.homeId), gstats = {}, fatigue = {};
    [...awayP, ...homeP].forEach(p => { gstats[p.id] = emptyStats(); fatigue[p.id] = 0; });
    const firstRecv = Math.random() < 0.5 ? 0 : 1, startYl = Math.random() < 0.65 ? 25 : rInt(18, 34);
    const weather = pick(["Clear","Clear","Clear","Clear","Windy","Rain","Snow"]);
    return {
      schedId: sched.id, season: sched.season, week: sched.week, isPlayoff: sched.isPlayoff, round: sched.round,
      awayId: sched.awayId, homeId: sched.homeId, scores: [0, 0], qScores: [[0,0,0,0,0],[0,0,0,0,0]],
      timeouts: [3, 3], twoMin: [false, false], weather, quarter: 1, clock: 900, poss: firstRecv, firstRecv,
      yl: startYl, down: 1, toGo: 10, inRz: false, patPending: false, onsidePending: false, hurryUp: false, toCalled: false,
      finished: false, gstats, fatigue, injuries: [], lastAnim: null,
      tStats: { [sched.awayId]: emptyTeamStats(), [sched.homeId]: emptyTeamStats() },
      log: [`Weather: ${weather}. Kickoff! ${getTeam(firstRecv===0?sched.awayId:sched.homeId).abbr} @ OWN ${startYl}.`]
    };
  }

  function cpuOffPlay(off, st) {
    const { down, toGo, yl, quarter: q, clock: clk, scores, poss } = st, diff = scores[poss] - scores[1 - poss];
    if (st.onsidePending) return ((diff < 0 && diff >= -8 && clk <= 120) || (diff < -8 && clk <= 240)) ? "onside" : "kickoff";
    if (st.patPending) return (q >= 4 && [-2,-1,1,5,12].includes(diff)) ? "two_pt" : "xp";
    if (q === 4 && diff > 0 && diff <= 8 && clk <= 65 && st.timeouts[1 - poss] === 0) return "qb_kneel";
    if (down === 4) {
      if ((100 - yl) + 17 <= 55 && !(q >= 4 && diff < -3 && clk < 180)) return "fg";
      if ((toGo <= 1 && yl >= 45) || (q >= 4 && diff < 0 && clk < 240)) return toGo <= 1 ? "qb_sneak" : "quick_slant";
      return "punt";
    }
    if (q >= 4 && diff < -3 && clk < 35 && yl < 60) return "hail_mary";
    let pp = off.tend + (off.gameplan.passBias * 0.09);
    if (down === 3 && toGo >= 7) pp = 0.88; else if (down === 3 && toGo <= 2) pp = 0.34;
    if (q >= 4 && diff < -7 && clk < 360) pp = 0.88; else if (q >= 4 && diff > 8 && clk < 300) pp = 0.16;
    if (Math.random() < clamp(pp, 0.15, 0.90)) {
      const r = Math.random();
      return r < 0.32 ? "quick_slant" : (r < 0.46 ? "screen_pass" : (r < 0.75 ? "med_cross" : (r < 0.88 ? "pa_bootleg" : (r < 0.97 ? "deep_post" : "flea_flicker"))));
    }
    const r = Math.random();
    return r < 0.55 ? "inside_run" : (r < 0.95 ? "outside_toss" : "qb_sneak");
  }

  function cpuDefPlay(dfn, st) {
    const { down, toGo, yl } = st;
    if (yl >= 95 || (down >= 3 && toGo <= 1)) return pick(["goal_line","goal_line","stuff_run","qb_spy"]);
    if (down === 3 && toGo >= 9) return pick(["cover_3","cover_3","cover_2","zone_blitz","man_press"]);
    if (dfn.gameplan.defBias < 0) return pick(["stuff_run","stuff_run","balanced","qb_spy","zone_blitz"]);
    if (dfn.gameplan.defBias > 0) return pick(["cover_2","cover_3","man_press","balanced","zone_blitz"]);
    return pick(["balanced","balanced","cover_2","cover_3","man_press","stuff_run","zone_blitz","qb_spy"]);
  }

  function stepPlay(st, uOff = null, uDef = null) {
    if (st.finished) return st;
    st.qScores = st.qScores || [[0,0,0,0,0],[0,0,0,0,0]];
    const away = getTeam(st.awayId), home = getTeam(st.homeId), teams = [away, home], poss = st.poss;
    const off = teams[poss], dfn = teams[1 - poss], offAll = getPlayers(off.id), dfnAll = getPlayers(dfn.id);
    const offMap = byPosMap(off.id), dfnMap = byPosMap(dfn.id), gs = st.gstats, fat = st.fatigue, wth = st.weather;
    const ocSch = GameData.COACH_SCHEMES_OFF.find(x => x.name === off.coaches.oc.scheme) || GameData.COACH_SCHEMES_OFF[0];
    const dcSch = GameData.COACH_SCHEMES_DEF.find(x => x.name === dfn.coaches.dc.scheme) || GameData.COACH_SCHEMES_DEF[0];

    const offPlay = uOff || cpuOffPlay(off, st), defPlay = uDef || cpuDefPlay(dfn, st);
    const addPts = (idx, pts) => { st.scores[idx] += pts; st.qScores[idx][Math.min(4, st.quarter - 1)] += pts; };
    const addLog = (m) => { st.log.unshift(m); if (st.log.length > 35) st.log.length = 35; };
    const setAnim = (type, sYl, eYl, outcome, banner, role = "WR1", actor = "") => {
      st.lastAnim = { type, offPlay, defPlay, startYl: sYl, endYl: eYl, outcome, banner, poss, role, actor };
    };
    const kickoff = (recv) => {
      st.poss = recv; st.yl = Math.random() < 0.65 ? 25 : rInt(18, 34);
      st.down = 1; st.toGo = 10; st.patPending = false; st.onsidePending = false; st.inRz = false;
      Object.keys(fat).forEach(id => fat[id] = Math.max(0, fat[id] - 12));
    };
    const enterRzCheck = (newYl) => { if (!st.inRz && newYl >= 80 && newYl < 100) { st.inRz = true; st.tStats[off.id].rzAtt++; } };
    const runClock = (minS, maxS, stop = false) => {
      let used;
      if (stop || st.toCalled) { used = rInt(4, 7); st.toCalled = false; }
      else if (st.hurryUp) { used = rInt(11, 16); }
      else if ((st.quarter === 2 || st.quarter === 4) && st.clock <= 130 && (st.scores[1 - poss] - st.scores[poss]) < 0 && st.timeouts[1 - poss] > 0) {
        st.timeouts[1 - poss]--; used = rInt(5, 8); addLog(` -> ${dfn.abbr} calls TIMEOUT (${st.timeouts[1-poss]} left)`);
      } else { used = rInt(minS, maxS); }
      const oldC = st.clock; let newC = Math.max(0, oldC - used);
      if (st.quarter === 2 || st.quarter === 4) {
        const idx = st.quarter === 2 ? 0 : 1;
        if (!st.twoMin[idx] && oldC > 120 && newC <= 120) { st.twoMin[idx] = true; newC = 120; addLog("*** TWO-MINUTE WARNING ***"); }
      }
      st.clock = newC;
    };
    const assignTackle = (tfl = false) => {
      const pool = [...(dfnMap.LB||[]), ...(dfnMap.LB||[]), ...(dfnMap.LB||[]), ...(dfnMap.DB||[]), ...(dfnMap.DB||[]), ...(dfnMap.DL||[])];
      const tkl = pool.length ? pick(pool) : dfnAll[0]; gs[tkl.id].tk++; if (tfl) gs[tkl.id].tfl++; return tkl;
    };
    const checkInj = (p) => { if (p.injWks === 0 && Math.random() < 0.004) { const wks = rInt(1, 3); st.injuries.push({ pid: p.id, wks }); addLog(`!! INJURY: ${sname(p.name)} (${p.pos}) out ${wks}w`); } };

    if (st.onsidePending) {
      st.onsidePending = false;
      if (offPlay === "onside" && Math.random() < 0.18) {
        st.yl = 45; st.down = 1; st.toGo = 10; st.inRz = false;
        addLog(`ONSIDE KICK RECOVERED by ${off.abbr} @ OWN 45!`); setAnim("kick", 35, 45, "good", "ONSIDE RECOVERED!", "RB", off.abbr);
      } else if (offPlay === "onside") {
        st.poss = 1 - poss; st.yl = 55; st.down = 1; st.toGo = 10; st.inRz = false;
        addLog(`Onside kick failed! ${dfn.abbr} takes over @ OPP 45.`); setAnim("kick", 35, 45, "miss", "ONSIDE FAILED", "RB", dfn.abbr);
      } else {
        kickoff(1 - poss); addLog(`${off.abbr} kicks off deep. ${teams[st.poss].abbr} @ OWN ${st.yl}.`); setAnim("kick", 35, 100 - st.yl, "punt", "KICKOFF");
      }
      return st;
    }

    if (st.patPending) {
      if (offPlay === "two_pt") {
        const olR = avgAttr(offMap.OL || [], "rbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[])], "rdf");
        const mod = (defPlay === "cover_2" || defPlay === "cover_3") ? 0.10 : (defPlay === "goal_line" ? -0.10 : 0);
        if (Math.random() < clamp(0.48 + (olR - dlR) * 0.008 + mod, 0.30, 0.70)) {
          addPts(poss, 2); addLog(`${off.abbr} 2-PT CONVERSION GOOD! (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`); setAnim("run", 98, 100, "td", "2-PT GOOD!");
        } else { addLog(`${off.abbr} 2-PT FAILED!`); setAnim("run", 98, 99, "stop", "2-PT FAILED"); }
      } else {
        const k = pickPos(offMap, offAll, "K", 0); gs[k.id].xpa++;
        if (Math.random() < 0.93 + (k.attrs.kac - 70) * 0.002 - ((wth === "Windy" || wth === "Snow") ? 0.03 : 0)) {
          gs[k.id].xpm++; addPts(poss, 1); addLog(`${off.abbr} XP GOOD (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`); setAnim("kick", 85, 100, "good", "XP GOOD (+1)");
        } else { addLog(`${off.abbr} XP MISSED!`); setAnim("kick", 85, 99, "miss", "XP MISSED"); }
      }
      st.patPending = false;
      if (st.quarter >= 5 && st.scores[0] !== st.scores[1]) { st.finished = true; return st; }
      if (st.quarter === 4 && st.clock <= 240 && st.scores[poss] < st.scores[1 - poss]) { st.onsidePending = true; return st; }
      kickoff(1 - poss); return st;
    }

    let { yl, down, toGo, quarter: q, clock: clk } = st;
    const pfx = `Q${q} ${fmtClk(clk)} ${off.abbr} ${down}&${toGo} ${fmtYl(yl)}`;

    if (offPlay === "qb_kneel") {
      const qb = pickPos(offMap, offAll, "QB", 0), newYl = Math.max(1, yl - 1);
      gs[qb.id].ra++; gs[qb.id].ry -= 1; st.tStats[off.id].ry -= 1;
      st.yl = newYl; st.down++; st.toGo++; runClock(38, 42);
      addLog(`${pfx} -> ${sname(qb.name)} takes a KNEE (-1y)`); setAnim("run", yl, newYl, "run", "QB KNEEL (-1y)", "QB", sname(qb.name));
    } else if (offPlay === "spike") {
      const qb = pickPos(offMap, offAll, "QB", 0); gs[qb.id].pa++; st.down++; st.clock = Math.max(0, clk - 2);
      addLog(`${pfx} -> ${sname(qb.name)} SPIKES the ball`); setAnim("pass", yl, yl, "inc", "CLOCK SPIKE", "QB", sname(qb.name));
    } else if (offPlay === "fake_punt") {
      const rb = pickPos(offMap, offAll, "RB", 0); runClock(6, 10, true);
      if (Math.random() < 0.42) {
        const gain = Math.min(rInt(12, 24), 100 - yl), newYl = yl + gain;
        gs[rb.id].ra++; gs[rb.id].ry += gain; gs[rb.id].lry = Math.max(gs[rb.id].lry, gain);
        st.tStats[off.id].ry += gain; st.tStats[off.id].fd++;
        if (newYl >= 100) { gs[rb.id].rt++; addPts(poss, 6); st.yl = 98; st.patPending = true; addLog(`${pfx} -> FAKE PUNT! ${sname(rb.name)} ${gain}y TD!!`); setAnim("run", yl, 100, "td", `FAKE PUNT TD! +${gain}y`, "RB", sname(rb.name)); }
        else { st.yl = newYl; st.down = 1; st.toGo = Math.min(10, 100 - newYl); enterRzCheck(newYl); addLog(`${pfx} -> FAKE PUNT WORKS! +${gain}y!`); setAnim("run", yl, newYl, "fd", `FAKE PUNT +${gain}y!`, "RB", sname(rb.name)); }
      } else {
        const gain = rInt(-2, 2), newYl = Math.max(1, yl + gain); gs[rb.id].ra++; gs[rb.id].ry += gain; st.yl = newYl; st.down = 5;
        addLog(`${pfx} -> FAKE PUNT STUFFED! (${gain}y)`); setAnim("run", yl, newYl, "sack", "FAKE PUNT STUFFED!", "RB", sname(rb.name));
      }
    } else if (offPlay !== "fg" && offPlay !== "punt" && Math.random() < 0.055) {
      const pen = pick(["false_start","holding","offside"]);
      if (pen === "false_start" && yl > 6) {
        yl = Math.max(1, yl - 5); st.yl = yl; st.toGo += 5; st.tStats[off.id].pen++; st.tStats[off.id].penYds += 5; runClock(4, 6, true);
        addLog(`${pfx} -> PENALTY: False Start (-5y)`); setAnim("penalty", yl + 5, yl, "pen", "FALSE START (-5y)"); return st;
      } else if (pen === "holding" && yl > 11) {
        yl = Math.max(1, yl - 10); st.yl = yl; st.toGo += 10; st.tStats[off.id].pen++; st.tStats[off.id].penYds += 10; runClock(8, 14, true);
        addLog(`${pfx} -> PENALTY: Holding (-10y)`); setAnim("penalty", yl + 10, yl, "pen", "HOLDING (-10y)"); return st;
      } else if (pen === "offside") {
        const gain = Math.min(5, 100 - yl); yl += gain; st.yl = yl; st.tStats[dfn.id].pen++; st.tStats[dfn.id].penYds += gain;
        if (gain >= toGo) { st.down = 1; st.toGo = Math.min(10, 100 - yl); st.tStats[off.id].fd++; } else st.toGo -= gain;
        runClock(4, 6, true); addLog(`${pfx} -> PENALTY: Offside (+${gain}y)`); setAnim("penalty", yl - gain, yl, "pen", "OFFSIDE (+5y)"); return st;
      }
    } else if (offPlay === "fg") {
      const dist = (100 - yl) + 17, k = pickPos(offMap, offAll, "K", 0); gs[k.id].fga++;
      const wPen = (wth === "Windy" || wth === "Snow") ? 0.06 : (wth === "Rain" ? 0.02 : 0);
      const prob = 1.09 - dist * 0.0095 + (k.attrs.kac - 80) * 0.005 + (dist > 50 ? (k.attrs.kpw - 85) * 0.008 : 0) - wPen;
      runClock(4, 6, true);
      if (dist <= 63 && Math.random() < clamp(prob, 0.20, 0.99)) {
        gs[k.id].fgm++; addPts(poss, 3); addLog(`${pfx} -> ${dist}y FG GOOD! (${away.abbr} ${st.scores[0]}-${st.scores[1]} ${home.abbr})`);
        setAnim("kick", yl, 100, "good", `${dist}y FG GOOD!`, "K", sname(k.name));
        if (st.quarter === 4 && st.clock <= 240 && st.scores[poss] < st.scores[1 - poss]) { st.onsidePending = true; return st; }
        kickoff(1 - poss);
      } else {
        addLog(`${pfx} -> ${dist}y FG MISSED!`); setAnim("kick", yl, 98, "miss", `${dist}y FG MISSED`, "K", sname(k.name));
        st.poss = 1 - poss; st.yl = Math.max(20, 100 - yl); st.down = 1; st.toGo = 10; st.inRz = false;
      }
    } else if (offPlay === "punt") {
      const dist = rInt(39, 53) - (wth === "Windy" ? 4 : 0), spot = yl + dist;
      runClock(5, 8, true); setAnim("kick", yl, Math.min(100, spot), "punt", `PUNT ${dist} YDS`);
      st.poss = 1 - poss; st.yl = spot >= 100 ? 20 : 100 - spot; st.down = 1; st.toGo = 10; st.inRz = false;
      addLog(`${pfx} -> Punts ${dist}y (${spot >= 100 ? "TB" : fmtYl(st.yl)})`);
    } else if (["screen_pass","quick_slant","med_cross","pa_bootleg","deep_post","flea_flicker","hail_mary"].includes(offPlay)) {
      const qb = pickPos(offMap, offAll, "QB", 0);
      const olP = avgAttr(offMap.OL || [], "pbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[]).slice(0,1)], "prs");
      const sMap = { screen_pass:0.35, quick_slant:0.45, med_cross:1.0, pa_bootleg:0.85, deep_post:1.4, flea_flicker:1.55, hail_mary:1.8 };
      let dSack = { zone_blitz:2.1, qb_spy:1.25, goal_line:1.1, cover_3:0.8, cover_2:0.85 }[defPlay] || 1.0;
      if (offPlay === "pa_bootleg" && defPlay === "stuff_run") dSack *= 0.6;
      const sackP = clamp((0.058 + dcSch.sackBonus + (dlR - olP) * 0.0025) * sMap[offPlay] * dSack, 0.015, 0.22);

      if (Math.random() < sackP) {
        const loss = rInt(4, 9), newYl = yl - loss; gs[qb.id].skt++;
        const rusher = pick([...(dfnMap.DL||[]), ...(dfnMap.LB||[])]);
        gs[rusher.id].sk++; gs[rusher.id].tk++; gs[rusher.id].tfl++; runClock(28, 38);
        if (newYl <= 0) {
          addPts(1 - poss, 2); addLog(`${pfx} -> SACKED in endzone by ${sname(rusher.name)}! SAFETY!`);
          setAnim("sack", yl, 1, "safety", "SAFETY! (+2 DEF)", "QB", sname(rusher.name));
          st.poss = 1 - poss; st.yl = 35; st.down = 1; st.toGo = 10; st.inRz = false;
        } else {
          st.yl = newYl; st.down++; st.toGo += loss;
          addLog(`${pfx} -> ${sname(qb.name)} SACKED -${loss}y by ${sname(rusher.name)}`);
          setAnim("sack", yl, newYl, "sack", `SACKED -${loss} YDS`, "QB", sname(rusher.name));
        }
      } else {
        const wr1 = pickPos(offMap, offAll, "WR", 0), wr2 = pickPos(offMap, offAll, "WR", 1), wr3 = pickPos(offMap, offAll, "WR", 2);
        const te = pickPos(offMap, offAll, "TE", 0), rb1 = pickPos(offMap, offAll, "RB", 0);
        let tgt = wr1, role = "WR1", air = 5;
        if (offPlay === "screen_pass") { tgt = rb1; role = "RB"; air = rInt(-2, 3); }
        else if (offPlay === "quick_slant") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"],[wr1,"WR1"],[te,"TE"],[wr3,"WR3"]]); air = rInt(2, 7); }
        else if (offPlay === "med_cross") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"],[wr1,"WR1"],[te,"TE"],[wr3,"WR3"]]); air = rInt(8, 16); }
        else if (offPlay === "pa_bootleg") { [tgt, role] = pick([[te,"TE"],[wr1,"WR1"],[wr2,"WR2"]]); air = rInt(10, 21); }
        else if (offPlay === "deep_post") { [tgt, role] = pick([[wr1,"WR1"],[wr1,"WR1"],[wr2,"WR2"]]); air = rInt(18, 34); }
        else if (offPlay === "flea_flicker") { [tgt, role] = pick([[wr1,"WR1"],[wr2,"WR2"]]); air = rInt(22, 42); }
        else { tgt = wr1; role = "WR1"; air = rInt(28, 50); }
        air = Math.min(air, 100 - yl);

        const dbCov = avgAttr(dfnMap.DB || [], "cov"); gs[qb.id].pa++; gs[tgt.id].tgt++;
        const wPen = (wth === "Rain" || wth === "Snow") ? -0.04 : ((wth === "Windy" && air > 15) ? -0.03 : 0);
        // Tuned NFL realistic ~64-66% completion rate!
        let cp = 0.81 + ocSch.passBonus - dcSch.covBonus - air * 0.0085 + (qb.attrs.tha - 75) * 0.0045 + (tgt.attrs.rte + tgt.attrs.cat - 2 * dbCov) * 0.0025 + wPen;
        if (offPlay === "screen_pass") cp += (defPlay === "zone_blitz" || defPlay === "cover_3") ? 0.14 : ((defPlay === "qb_spy" || defPlay === "stuff_run") ? -0.09 : 0.05);
        else if (offPlay === "quick_slant" && (defPlay === "zone_blitz" || defPlay === "cover_3")) cp += 0.10;
        else if (offPlay === "pa_bootleg") cp += (defPlay === "stuff_run" || defPlay === "goal_line") ? 0.12 : (defPlay === "qb_spy" ? -0.08 : 0);
        else if (offPlay === "deep_post") cp += (["man_press","stuff_run","goal_line"].includes(defPlay)) ? 0.10 : (defPlay === "cover_3" ? -0.07 : 0);
        else if (offPlay === "flea_flicker") cp += (["cover_2","stuff_run","goal_line"].includes(defPlay)) ? 0.14 : -0.04;
        else if (offPlay === "hail_mary") cp = 0.24;

        if (Math.random() < clamp(cp, 0.22, 0.94)) {
          const defTkl = avgAttr([...(dfnMap.DB||[]), ...(dfnMap.LB||[])], "tkl");
          let yacBase = offPlay === "screen_pass" ? (defPlay === "zone_blitz" ? 11.5 : 6.2) : (offPlay === "flea_flicker" ? 7.0 : 3.5);
          let yac = yl + air >= 100 ? 0 : Math.max(0, Math.floor(randn(yacBase + (tgt.attrs.elu - defTkl) * 0.08, 3.2)));
          if (Math.random() < 0.05 && tgt.attrs.spd > 85) yac += rInt(10, 26);
          const tot = clamp(air + yac, -2, 100 - yl), newYl = yl + tot;
          gs[qb.id].pc++; gs[qb.id].py += tot; gs[qb.id].lpy = Math.max(gs[qb.id].lpy, tot);
          gs[tgt.id].rec++; gs[tgt.id].cy += tot; gs[tgt.id].lcy = Math.max(gs[tgt.id].lcy, tot);
          st.tStats[off.id].py += tot; st.tStats[dfn.id].pya += tot;

          if (newYl >= 100) {
            gs[qb.id].pt++; gs[tgt.id].ct++; addPts(poss, 6); st.tStats[off.id].fd++;
            if (st.inRz) st.tStats[off.id].rzTd++;
            st.yl = 98; st.patPending = true; runClock(6, 10, true);
            addLog(`${pfx} -> ${tot}y TD PASS ${sname(qb.name)} to ${sname(tgt.name)}!`);
            setAnim("pass", yl, 100, "td", `TOUCHDOWN! +${tot}y`, role, sname(tgt.name));
          } else {
            const tkl = assignTackle(tot < 0); checkInj(tgt); enterRzCheck(newYl);
            runClock(24, 36, tot >= 12 && Math.random() < 0.35);
            st.yl = newYl; const fd = tot >= toGo; if (fd) st.tStats[off.id].fd++;
            st.down = fd ? 1 : down + 1; st.toGo = fd ? Math.min(10, 100 - newYl) : toGo - tot;
            addLog(`${pfx} -> ${sname(qb.name)} to ${sname(tgt.name)} +${tot}y (tkl: ${sname(tkl.name)})`);
            setAnim("pass", yl, newYl, fd ? "fd" : "comp", `+${tot} YDS${fd ? " • 1ST DOWN!" : ""}`, role, sname(tgt.name));
          }
        } else {
          if (["med_cross","pa_bootleg","deep_post","flea_flicker"].includes(offPlay) && Math.random() < (defPlay === "man_press" ? 0.09 : 0.04)) {
            const piYds = Math.min(rInt(10, 24), 100 - yl), newYl = yl + piYds;
            gs[qb.id].pa--; gs[tgt.id].tgt--; st.tStats[off.id].fd++; st.tStats[dfn.id].pen++; st.tStats[dfn.id].penYds += piYds; enterRzCheck(newYl);
            st.yl = newYl; st.down = 1; st.toGo = Math.min(10, 100 - newYl); runClock(5, 8, true);
            addLog(`${pfx} -> PENALTY: Pass Interference (+${piYds}y, 1st!)`); setAnim("penalty", yl, newYl, "pen", `PASS INT (+${piYds}y)`); return st;
          }
          const intP = 0.065 + (dbCov - qb.attrs.awr) * 0.002 + (["deep_post","flea_flicker","hail_mary"].includes(offPlay) ? 0.04 : 0) + (["cover_2","cover_3"].includes(defPlay) ? 0.02 : 0);
          runClock(4, 7, true);
          if (Math.random() < clamp(intP, 0.02, 0.20)) {
            gs[qb.id].pi++; st.tStats[off.id].to++; const db = pick(dfnMap.DB || dfnAll); gs[db.id].di++;
            const spot = yl + Math.max(1, air); setAnim("pass", yl, Math.min(99, spot), "int", "INTERCEPTED!", role, sname(db.name));
            st.poss = 1 - poss; st.yl = spot >= 100 ? 20 : Math.max(1, 100 - spot); st.down = 1; st.toGo = 10; st.inRz = false;
            addLog(`${pfx} -> INTERCEPTED by ${sname(db.name)}!`);
          } else {
            const db = pick(dfnMap.DB || dfnAll); gs[db.id].pd++; st.down++;
            addLog(`${pfx} -> Incomplete to ${sname(tgt.name)} (PD: ${sname(db.name)})`);
            setAnim("pass", yl, Math.min(99, yl + Math.max(2, air)), "inc", "INCOMPLETE", role, sname(tgt.name));
          }
        }
      }
    } else {
      let runner, mb = 4.2, std = 2.3;
      if (offPlay === "qb_sneak") { runner = pickPos(offMap, offAll, "QB", 0); mb = 2.1; std = 1.2; }
      else {
        const rb1 = pickPos(offMap, offAll, "RB", 0), rb2 = pickPos(offMap, offAll, "RB", 1);
        runner = Math.random() < ((fat[rb1.id] || 0) > 35 ? 0.55 : 0.78) ? rb1 : rb2;
        mb = offPlay === "inside_run" ? 4.3 : 4.6; std = offPlay === "inside_run" ? 2.3 : 4.3;
      }
      fat[runner.id] = Math.min(100, (fat[runner.id] || 0) + 9);
      const olR = avgAttr(offMap.OL || [], "rbk"), dlR = avgAttr([...(dfnMap.DL||[]), ...(dfnMap.LB||[])], "rdf");
      let mean = mb + ocSch.runBonus - dcSch.runDef + (olR - dlR) * 0.07 + Math.max(-4, runner.attrs.elu - 78 - fat[runner.id] * 0.15) * 0.05;
      if (defPlay === "goal_line") mean -= (offPlay === "outside_toss" ? 0.8 : 1.8);
      else if (defPlay === "stuff_run") mean -= 1.5; else if (defPlay === "cover_2" || defPlay === "cover_3") mean += 1.4;
      else if (defPlay === "qb_spy" && offPlay !== "inside_run") mean -= 1.3; else if (defPlay === "zone_blitz") mean += (offPlay === "outside_toss" ? 1.5 : -1.2);

      let yds = Math.round(randn(mean, std));
      if (offPlay !== "qb_sneak" && Math.random() < (offPlay === "outside_toss" ? 0.075 : 0.03) && runner.attrs.spd > 82) yds += rInt(12, 30);
      yds = clamp(yds, -5, 100 - yl);

      if (Math.random() < (offPlay === "qb_sneak" ? 0.004 : 0.011)) {
        gs[runner.id].ra++; gs[runner.id].fl++; st.tStats[off.id].to++; runClock(12, 20);
        setAnim("run", yl, Math.max(1, yl + yds), "fum", "FUMBLE! TURNOVER", "RB", sname(runner.name));
        st.poss = 1 - poss; st.yl = clamp(100 - (yl + Math.max(0, yds)), 1, 99); st.down = 1; st.toGo = 10; st.inRz = false;
        addLog(`${pfx} -> ${sname(runner.name)} FUMBLES! Turnover!`);
      } else {
        const newYl = yl + yds; gs[runner.id].ra++; gs[runner.id].ry += yds; gs[runner.id].lry = Math.max(gs[runner.id].lry, yds);
        st.tStats[off.id].ry += yds; st.tStats[dfn.id].rya += yds;
        if (newYl <= 0) {
          addPts(1 - poss, 2); runClock(6, 9, true); addLog(`${pfx} -> ${sname(runner.name)} tackled in endzone! SAFETY!`);
          setAnim("run", yl, 1, "safety", "SAFETY! (+2 DEF)", "RB", sname(runner.name));
          st.poss = 1 - poss; st.yl = 35; st.down = 1; st.toGo = 10; st.inRz = false;
        } else if (newYl >= 100) {
          gs[runner.id].rt++; addPts(poss, 6); st.tStats[off.id].fd++;
          if (st.inRz) st.tStats[off.id].rzTd++;
          st.yl = 98; st.patPending = true; runClock(5, 9, true);
          addLog(`${pfx} -> ${sname(runner.name)} ${yds}y RUSHING TD!`);
          setAnim("run", yl, 100, "td", `TOUCHDOWN! +${yds}y`, "RB", sname(runner.name));
        } else {
          const tkl = assignTackle(yds < 0); checkInj(runner); enterRzCheck(newYl); runClock(28, 40);
          st.yl = newYl; const fd = yds >= toGo; if (fd) st.tStats[off.id].fd++;
          st.down = fd ? 1 : down + 1; st.toGo = fd ? Math.min(10, 100 - newYl) : toGo - yds;
          addLog(`${pfx} -> ${sname(runner.name)} rush ${yds}y (tkl: ${sname(tkl.name)})`);
          setAnim("run", yl, newYl, fd ? "fd" : "run", `${yds >= 0 ? "+" : ""}${yds} YDS${fd ? " • 1ST DOWN!" : ""}`, "RB", sname(runner.name));
        }
      }
    }

    if (!st.patPending && !st.onsidePending && st.down > 4) {
      st.poss = 1 - st.poss; st.yl = clamp(100 - st.yl, 1, 99); st.down = 1; st.toGo = 10; st.inRz = false;
      addLog(` -> TURNOVER ON DOWNS! ${teams[st.poss].abbr} ball`);
    }
    if (st.clock <= 0 && !st.patPending && !st.onsidePending) {
      if (st.quarter === 2) {
        addLog(`*** HALFTIME: ${away.abbr} ${st.scores[0]} - ${home.abbr} ${st.scores[1]} ***`);
        kickoff(1 - st.firstRecv); st.timeouts = [3, 3]; st.quarter = 3; st.clock = 900;
      } else if (st.quarter === 1 || st.quarter === 3) { st.quarter++; st.clock = 900; addLog(`--- End of Q${st.quarter - 1} ---`); }
      else if (st.quarter === 4) {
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
    const gid = db.nextGid++, box = {};
    let starPass = null, starRush = null;
    Object.entries(lg.gstats).forEach(([pidStr, s]) => {
      const p = getPlayer(Number(pidStr)); if (!p) return;
      if (!p.seasons[lg.season]) p.seasons[lg.season] = emptyStats();
      p.career.gp++; p.seasons[lg.season].gp++;
      STAT_KEYS.forEach(k => { p.career[k] += s[k]; p.seasons[lg.season][k] += s[k]; });
      MAX_KEYS.forEach(k => { p.career[k] = Math.max(p.career[k]||0, s[k]||0); p.seasons[lg.season][k] = Math.max(p.seasons[lg.season][k]||0, s[k]||0); });
      if (STAT_KEYS.some(k => s[k] > 0)) box[pidStr] = s;
      if (s.py >= 375 || s.pt >= 4) starPass = `${p.name} (${s.py}y, ${s.pt} TD)`;
      if (s.ry >= 150) starRush = `${p.name} (${s.ry}y, ${s.rt} TD)`;
      if (!db.records.pass || s.py > db.records.pass.yds) db.records.pass = { pid: p.id, yds: s.py, td: s.pt, season: lg.season };
      if (!db.records.rush || s.ry > db.records.rush.yds) db.records.rush = { pid: p.id, yds: s.ry, td: s.rt, season: lg.season };
      if (!db.records.rec  || s.cy > db.records.rec.yds)  db.records.rec  = { pid: p.id, yds: s.cy, td: s.ct, season: lg.season };
    });
    if (starPass && (lg.isPlayoff || lg.awayId === db.userTeamId || lg.homeId === db.userTeamId || Math.random() < 0.35)) addNews(`Air Show: ${starPass}!`);
    if (starRush && (lg.isPlayoff || lg.awayId === db.userTeamId || lg.homeId === db.userTeamId || Math.random() < 0.35)) addNews(`Ground Dominance: ${starRush}!`);

    if (!lg.isPlayoff) {
      [lg.awayId, lg.homeId].forEach((tid, idx) => {
        const t = getTeam(tid); if (!t.teamStats[lg.season]) t.teamStats[lg.season] = emptyTeamStats();
        const ts = t.teamStats[lg.season], gs = lg.tStats[tid];
        Object.keys(gs).forEach(k => ts[k] = (ts[k] || 0) + gs[k]);
        ts.pf += lg.scores[idx]; ts.pa += lg.scores[1 - idx];
      });
    }
    lg.injuries.forEach(({ pid, wks }) => { const p = getPlayer(pid); if (p) p.injWks = Math.max(p.injWks, wks); });
    const keepBox = lg.isPlayoff || lg.awayId === db.userTeamId || lg.homeId === db.userTeamId;
    db.games.push({ id: gid, season: lg.season, week: lg.week, isPlayoff: lg.isPlayoff, round: lg.round, homeId: lg.homeId, awayId: lg.awayId, homeScore: lg.scores[1], awayScore: lg.scores[0], qScores: lg.qScores, tStats: lg.tStats, box: keepBox ? box : null });
    const sc = db.schedule.find(x => x.id === lg.schedId); if (sc) { sc.played = true; sc.gameId = gid; }
    return gid;
  }

  function getStandings(season, conf = null) {
    const map = {};
    db.teams.filter(t => !conf || t.conf === conf).forEach(t => map[t.id] = { tid: t.id, abbr: t.abbr, city: t.city, name: t.name, conf: t.conf, div: t.div, w:0, l:0, t:0, pf:0, pa:0 });
    db.games.filter(g => g.season === season && !g.isPlayoff).forEach(g => {
      if (map[g.homeId]) { map[g.homeId].pf += g.homeScore; map[g.homeId].pa += g.awayScore; }
      if (map[g.awayId]) { map[g.awayId].pf += g.awayScore; map[g.awayId].pa += g.homeScore; }
      if (g.homeScore > g.awayScore) { if (map[g.homeId]) map[g.homeId].w++; if (map[g.awayId]) map[g.awayId].l++; }
      else if (g.awayScore > g.homeScore) { if (map[g.awayId]) map[g.awayId].w++; if (map[g.homeId]) map[g.homeId].l++; }
      else { if (map[g.homeId]) map[g.homeId].t++; if (map[g.awayId]) map[g.awayId].t++; }
    });
    return Object.values(map).sort((x, y) => {
      const wx = (x.w + 0.5 * x.t) / Math.max(1, x.w + x.l + x.t), wy = (y.w + 0.5 * y.t) / Math.max(1, y.w + y.l + y.t);
      return (wy - wx) || ((y.pf - y.pa) - (x.pf - x.pa)) || (y.pf - x.pf);
    });
  }

  function getPowerRankings() {
    const list = getStandings(db.season).map(s => {
      const roster = getPlayers(s.tid), ovrAvg = roster.length ? roster.reduce((a,p) => a + calcOvr(p), 0) / roster.length : 72;
      return { ...s, score: (s.w * 12) - (s.l * 6) + ((s.pf - s.pa) * 0.35) + (ovrAvg * 0.45) };
    }).sort((a, b) => b.score - a.score);
    return list.map((x, idx) => { const rank = idx + 1; return { ...x, rank, delta: (db.powerPrev[x.tid] || rank) - rank }; });
  }

  function getConferenceSeeds(season, conf) {
    const all = getStandings(season, conf), divs = [...new Set(all.map(x => x.div))];
    const winners = divs.map(d => all.find(x => x.div === d)).sort((x,y) => (((y.w+0.5*y.t)/Math.max(1,y.w+y.l+y.t))-((x.w+0.5*x.t)/Math.max(1,x.w+x.l+x.t))) || ((y.pf-y.pa)-(x.pf-x.pa)));
    const wIds = new Set(winners.map(x => x.tid));
    return [...winners, ...all.filter(x => !wIds.has(x.tid)).slice(0, 2)];
  }

  function crownAwardsAndPrepResign() {
    const yr = db.season, cg = db.games.find(g => g.season === yr && g.week === 20 && g.isPlayoff);
    const champId = cg.homeScore > cg.awayScore ? cg.homeId : cg.awayId, runnerId = champId === cg.homeId ? cg.awayId : cg.homeId;
    db.games.filter(g => g.season === yr && g.week === 19 && g.isPlayoff).forEach(cf => getTeam(cf.homeScore > cf.awayScore ? cf.homeId : cf.awayId).history.confTitles++);
    const champT = getTeam(champId); champT.history.titles++;
    addNews(`${champT.city} ${champT.name} win the ${yr} Gridiron Bowl (${cg.awayScore}-${cg.homeScore})!`);

    getStandings(yr).forEach((row, i) => {
      const t = getTeam(row.tid); t.history.w += row.w; t.history.l += row.l; t.history.t += row.t;
      const fin = row.tid === champId ? "CHAMP" : (row.tid === runnerId ? "Bowl" : (i < 8 ? "Playoffs" : "-"));
      t.history.seasons.unshift({ season: yr, w: row.w, l: row.l, t: row.t, pf: row.pf, pa: row.pa, finish: fin });
    });

    const offScore = (s) => s.py + s.pt * 25 - s.pi * 30 + s.ry * 1.5 + s.rt * 30 + s.cy * 1.5 + s.ct * 30;
    const defScore = (s) => s.sk * 8 + s.tfl * 3 + s.di * 12 + s.pd * 2 + s.tk * 0.8;
    const topBy = (fn, scFn) => { let b = null, bv = -1; db.players.forEach(p => { const s = p.seasons[yr]; if (!s || !fn(p, s)) return; const v = scFn(s); if (v > bv) { bv = v; b = p; } }); return b || db.players[0]; };
    const mvp = topBy((p,s) => s.gp > 0, offScore), opoy = topBy((p,s) => p.id !== mvp.id && ["QB","RB","WR","TE"].includes(p.pos), offScore);
    const dpoy = topBy((p,s) => ["DL","LB","DB"].includes(p.pos), defScore), roy = topBy((p,s) => p.draftYr === yr, s => offScore(s) + defScore(s));
    const cotyTeam = getTeam(getStandings(yr)[0].tid);

    mvp.awards.push(`${yr} MVP`); opoy.awards.push(`${yr} OPOY`); dpoy.awards.push(`${yr} DPOY`); roy.awards.push(`${yr} ROY`);
    const allLeague = [];
    [["QB",1,offScore],["RB",2,offScore],["WR",3,offScore],["TE",1,offScore],["DL",3,defScore],["LB",2,defScore],["DB",3,defScore],["K",1,s=>s.fgm*3+s.xpm]].forEach(([pos, cnt, fn]) => {
      db.players.filter(p => p.pos === pos && p.seasons[yr]).sort((a,b) => fn(b.seasons[yr]) - fn(a.seasons[yr])).slice(0, cnt)
        .forEach(p => { p.awards.push(`${yr} All-League`); allLeague.push(p.id); });
    });
    db.seasons.unshift({ season: yr, champId, runnerId, score: `${cg.awayScore}-${cg.homeScore}`, mvpId: mvp.id, opoyId: opoy.id, dpoyId: dpoy.id, royId: roy.id, coty: `${cotyTeam.coaches.hc.name} (${cotyTeam.abbr})`, allLeague });

    db.expiring = [];
    db.players.forEach(p => {
      p.injWks = 0; p.ovrDelta = 0;
      if (p.retired) return;
      const oldOvr = calcOvr(p); p.age++; p.yearsLeft--;
      const [lo, hi] = p.age <= 24 ? [Math.floor((p.pot - 70) / 15), 4] : (p.age <= 29 ? [-1, 2] : [-4, 0]);
      Object.keys(p.attrs).forEach(k => p.attrs[k] = clamp(p.attrs[k] + rInt(Math.min(0, lo), hi), 40, 99));
      p.ovrDelta = calcOvr(p) - oldOvr;
      const retires = p.age >= 36 || (p.age >= 32 && Math.random() < 0.35) || (p.teamId === null && p.age >= 30);
      if (retires) {
        p.retired = true; p.teamId = null;
        const c = p.career, mvps = db.seasons.filter(s => s.mvpId === p.id).length;
        if (c.py >= 22000 || c.pt >= 160 || c.ry >= 6500 || c.rt >= 55 || c.cy >= 6500 || c.ct >= 50 || c.sk >= 55 || c.di >= 22 || c.tk >= 450 || mvps >= 2 || p.awards.length >= 4) p.hof = true;
        logTx(yr, 20, "RETIRED", p.id, `Age ${p.age}${p.hof ? " [HOF!]" : ""}`);
      } else if (p.yearsLeft <= 0 && p.teamId !== null) {
        const askSal = calcSalary(calcOvr(p), p.pos), askYrs = p.age >= 31 ? rInt(1, 2) : rInt(2, 4);
        if (p.teamId === db.userTeamId) db.expiring.push({ pid: p.id, askSal, askYrs });
        else if (calcOvr(p) >= 72 && Math.random() < 0.75) { p.salary = askSal; p.yearsLeft = askYrs; }
        else { p.teamId = null; logTx(yr, 20, "FA", p.id, "Contract expired"); }
      }
    });
    db.phase = "RESIGN";
  }

  function advanceWeekIfReady() {
    if (db.phase === "RESIGN" || db.phase === "DRAFT") return;
    getPowerRankings().forEach(x => db.powerPrev[x.tid] = x.rank);
    db.schedule.filter(s => s.season === db.season && s.week === db.week && !s.played).forEach(m => {
      const lg = initLiveGame(m); while (!lg.finished) stepPlay(lg); finalizeGame(lg);
    });
    db.players.forEach(p => { if (p.injWks > 0) p.injWks--; });

    if (db.phase === "REG_SEASON") {
      if (db.week < 17) db.week++;
      else {
        const ac = getConferenceSeeds(db.season, "AC"), nc = getConferenceSeeds(db.season, "NC");
        [[ac[0].tid, ac[3].tid, "AC SEMI"], [ac[1].tid, ac[2].tid, "AC SEMI"], [nc[0].tid, nc[3].tid, "NC SEMI"], [nc[1].tid, nc[2].tid, "NC SEMI"]]
          .forEach(([h, a, rd]) => db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 18, homeId: h, awayId: a, isPlayoff: true, round: rd, played: false, gameId: null }));
        addNews(`${db.season} Playoffs Set! ${ac[0].abbr} (AC #1) & ${nc[0].abbr} (NC #1) claim top seeds.`);
        db.week = 18; db.phase = "PLAYOFFS";
      }
    } else if (db.phase === "PLAYOFFS") {
      if (db.week === 18) {
        const acG = db.games.filter(g => g.season === db.season && g.week === 18 && g.round === "AC SEMI");
        const ncG = db.games.filter(g => g.season === db.season && g.week === 18 && g.round === "NC SEMI");
        const win = (g) => g.homeScore > g.awayScore ? g.homeId : g.awayId;
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 19, homeId: win(acG[0]), awayId: win(acG[1]), isPlayoff: true, round: "AC FINAL", played: false, gameId: null });
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 19, homeId: win(ncG[0]), awayId: win(ncG[1]), isPlayoff: true, round: "NC FINAL", played: false, gameId: null });
        db.week = 19;
      } else if (db.week === 19) {
        const acF = db.games.find(g => g.season === db.season && g.week === 19 && g.round === "AC FINAL");
        const ncF = db.games.find(g => g.season === db.season && g.week === 19 && g.round === "NC FINAL");
        db.schedule.push({ id: db.schedule.length + 1, season: db.season, week: 20, homeId: acF.homeScore>acF.awayScore?acF.homeId:acF.awayId, awayId: ncF.homeScore>ncF.awayScore?ncF.homeId:ncF.awayId, isPlayoff: true, round: "GRIDIRON BOWL", played: false, gameId: null });
        db.week = 20;
      } else crownAwardsAndPrepResign();
    }
    save();
  }

  return {
    get db() { return db; }, CAP, MAX_ROSTER, MIN_POS, TEMPLATE,
    rInt, pick, clamp, round1, sname, fmtYl, fmtClk, emptyTeamStats,
    calcOvr, calcSalary, potGrade, tradeValue, pickValue, passerRating,
    makePlayer, makeCoach, logTx, addNews, save, load, resetLeague, exportSave, importSave, createLeague,
    ensurePicksForYear, genSchedule, getTeam, getPlayers, getPlayer,
    getStandings, getPowerRankings, getConferenceSeeds, calcWinProb,
    startLiveGame() {
      const m = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === db.userTeamId || s.awayId === db.userTeamId));
      if (m && !db.liveGame) { db.liveGame = initLiveGame(m); save(); }
      return db.liveGame;
    },
    playLive(action, code) {
      const lg = db.liveGame; if (!lg) return null;
      const uidx = lg.awayId === db.userTeamId ? 0 : 1;
      if (action === "play") (lg.poss === uidx || lg.onsidePending) ? stepPlay(lg, code, null) : stepPlay(lg, null, code);
      else if (action === "sim_def") { let g = 0; while (!lg.finished && lg.poss !== uidx && !lg.onsidePending && g++ < 40) stepPlay(lg); }
      else if (action === "sim_drive") { const sp = lg.poss; let g = 0; while (!lg.finished && lg.poss === sp && !lg.onsidePending && g++ < 30) stepPlay(lg); }
      else if (action === "sim_rest") { while (!lg.finished) stepPlay(lg); }
      if (lg.finished) { const gid = finalizeGame(lg); db.liveGame = null; advanceWeekIfReady(); return { finished: true, gid, lg }; }
      save(); return { finished: false, lg };
    },
    callTimeout() {
      const lg = db.liveGame; if (!lg) return;
      const uidx = lg.awayId === db.userTeamId ? 0 : 1;
      if (lg.timeouts[uidx] > 0 && !lg.toCalled) {
        lg.timeouts[uidx]--; lg.toCalled = true;
        lg.log.unshift(`TIMEOUT called by ${getTeam(db.userTeamId).abbr} (${lg.timeouts[uidx]} left)`); save();
      }
    },
    toggleHurry() { if (db.liveGame) { db.liveGame.hurryUp = !db.liveGame.hurryUp; save(); } },
    simWeek() {
      if (db.liveGame) { while (!db.liveGame.finished) stepPlay(db.liveGame); finalizeGame(db.liveGame); db.liveGame = null; }
      advanceWeekIfReady();
    },
    simSeason() {
      while (db.phase !== "RESIGN" && db.phase !== "DRAFT") {
        if (db.liveGame) { while (!db.liveGame.finished) stepPlay(db.liveGame); finalizeGame(db.liveGame); db.liveGame = null; }
        advanceWeekIfReady();
      }
    }
  };
})();

// === END OF engine.js ===