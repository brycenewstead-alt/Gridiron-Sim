// Gridiron GM Pro V4 - Salary Cap, Extensions, Restructures, Live Draft, Trades & Team Leaders
const GM = (() => {
  const { rInt, pick, round1, calcOvr, calcSalary, tradeValue, pickValue, makePlayer, logTx, addNews, save, getTeam, getPlayers, getPlayer, getStandings, ensurePicksForYear, genSchedule, emptyTeamStats } = Engine;

  function teamPayroll(tid) {
    const sal = getPlayers(tid).reduce((s, p) => s + (p.salary || 0), 0);
    return round1(sal + (Engine.db.deadCap[tid] || 0));
  }

  function capSpace(tid) { return round1(Engine.CAP - teamPayroll(tid)); }

  function promotePlayer(pid) {
    const db = Engine.db, p = getPlayer(pid);
    if (!p || p.teamId !== db.userTeamId) return;
    getPlayers(db.userTeamId).filter(x => x.pos === p.pos).forEach(x => x.depth++);
    p.depth = 1; save();
  }

  function cutPlayer(pid) {
    const db = Engine.db, p = getPlayer(pid);
    if (!p || p.teamId !== db.userTeamId) return { ok:false, msg:"Invalid player." };
    if (getPlayers(db.userTeamId).filter(x => x.pos === p.pos).length <= Engine.MIN_POS[p.pos]) {
      return { ok:false, msg:`Need at least ${Engine.MIN_POS[p.pos]} ${p.pos}(s).` };
    }
    const dead = round1(p.salary * 0.25 * Math.max(0, p.yearsLeft - 1));
    db.deadCap[db.userTeamId] = round1((db.deadCap[db.userTeamId] || 0) + dead);
    p.teamId = null;
    logTx(db.season, db.week, "CUT", p.id, `Cut by ${getTeam(db.userTeamId).abbr} ($${dead}M dead)`);
    save();
    return { ok:true, msg:`Released ${p.name} ($${dead}M dead cap).` };
  }

  function signFA(pid) {
    const db = Engine.db, p = getPlayer(pid);
    if (!p || p.teamId !== null || p.retired) return { ok:false, msg:"Unavailable." };
    if (getPlayers(db.userTeamId).length >= Engine.MAX_ROSTER) return { ok:false, msg:"Roster full (28)." };
    if (p.salary > 1.5 && capSpace(db.userTeamId) < p.salary) return { ok:false, msg:"Not enough Cap Space!" };
    p.teamId = db.userTeamId; p.depth = 9; p.yearsLeft = rInt(1, 3);
    logTx(db.season, db.week, "SIGNED", p.id, `Signed by ${getTeam(db.userTeamId).abbr} ($${p.salary}M)`);
    save();
    return { ok:true, msg:`Signed ${p.name} ($${p.salary}M / ${p.yearsLeft}y)!` };
  }

  function extendPlayer(pid) {
    const db = Engine.db, p = getPlayer(pid);
    if (!p || p.teamId !== db.userTeamId) return { ok:false, msg:"Not on your team." };
    if (p.yearsLeft > 2) return { ok:false, msg:"Only players with 1-2 yrs left can extend." };
    const newSal = calcSalary(calcOvr(p), p.pos), newYrs = p.age >= 31 ? 2 : 3;
    if (capSpace(db.userTeamId) + p.salary - newSal < 0) return { ok:false, msg:"Not enough Cap Space!" };
    p.salary = newSal; p.yearsLeft = newYrs;
    logTx(db.season, db.week, "EXTEND", p.id, `Extended $${p.salary}M / ${p.yearsLeft}y`);
    if (calcOvr(p) >= 85) addNews(`${getTeam(db.userTeamId).abbr} signs ${p.name} to ${newYrs}y/$${round1(newSal*newYrs)}M extension!`);
    save();
    return { ok:true, msg:`Extended ${p.name}: $${newSal}M / ${newYrs}y!` };
  }

  function restructurePlayer(pid) {
    const db = Engine.db, p = getPlayer(pid);
    if (!p || p.teamId !== db.userTeamId) return { ok:false, msg:"Not on your team." };
    if (p.restructured) return { ok:false, msg:"Already restructured this season." };
    if (p.salary < 5.0 || p.yearsLeft < 2) return { ok:false, msg:"Needs $5M+ salary & 2+ yrs left." };
    const saved = round1(p.salary * 0.25);
    p.salary = round1(p.salary - saved); p.yearsLeft += 1; p.restructured = true;
    logTx(db.season, db.week, "RESTRUCT", p.id, `Saved $${saved}M cap (+1 yr)`);
    save();
    return { ok:true, msg:`Restructured ${p.name}: freed $${saved}M cap space!` };
  }

  function resignExpiring(pid) {
    const db = Engine.db, idx = db.expiring.findIndex(x => x.pid === pid);
    if (idx === -1) return { ok:false, msg:"Not found." };
    const item = db.expiring[idx], p = getPlayer(pid);
    if (capSpace(db.userTeamId) < item.askSal) return { ok:false, msg:"Not enough Cap Space!" };
    p.salary = item.askSal; p.yearsLeft = item.askYrs; db.expiring.splice(idx, 1);
    logTx(db.season, 20, "RESIGN", p.id, `Re-signed $${p.salary}M / ${p.yearsLeft}y`);
    save();
    return { ok:true, msg:`Re-signed ${p.name}!` };
  }

  function walkExpiring(pid) {
    const db = Engine.db, idx = db.expiring.findIndex(x => x.pid === pid);
    if (idx === -1) return;
    const p = getPlayer(pid); p.teamId = null; db.expiring.splice(idx, 1);
    logTx(db.season, 20, "FA", p.id, "Left in Free Agency"); save();
  }

  function proceedToDraft() {
    const db = Engine.db; if (db.phase !== "RESIGN") return;
    db.expiring.forEach(item => { const p = getPlayer(item.pid); if (p) { p.teamId = null; logTx(db.season, 20, "FA", p.id, "Left in Free Agency"); } });
    db.expiring = []; startDraft();
  }

  function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function startDraft() {
    const db = Engine.db, newYr = db.season + 1;
    ensurePicksForYear(db.season); ensurePicksForYear(newYr); ensurePicksForYear(newYr + 1); ensurePicksForYear(newYr + 2);
    const stand = getStandings(db.season).slice().reverse(), rankMap = {};
    stand.forEach((s, i) => rankMap[s.tid] = i);
    const order = db.picks.filter(pk => pk.year === db.season && !pk.used)
      .sort((a, b) => (a.round - b.round) || (rankMap[a.origId] - rankMap[b.origId])).map(pk => pk.id);

    const pool = [], posPool = ["QB","RB","RB","WR","WR","WR","TE","OL","OL","OL","DL","DL","DL","LB","LB","DB","DB","DB","K"];
    for (let i = 0; i < 68; i++) {
      const pos = i < 16 ? posPool[i] : pick(posPool);
      const tier = i < 16 ? rInt(74, 86) : (i < 38 ? rInt(67, 79) : rInt(58, 72));
      const spd = ["WR","RB","DB"].includes(pos) ? clampNum(tier + rInt(-5, 14), 60, 98) : clampNum(tier - rInt(5, 18), 45, 82);
      const pot = clampNum(tier + rInt(2, 18), 64, 98);
      const attrs = {
        spd, awr: clampNum(tier + rInt(-6, 6), 55, 92),
        thp: pos==="QB" ? clampNum(tier+rInt(-3,10), 65,97) : rInt(40,55), tha: pos==="QB" ? clampNum(tier+rInt(-4,8), 65,95) : rInt(40,55),
        elu: ["RB","WR"].includes(pos) ? clampNum(tier+rInt(-4,10),62,96) : rInt(45,68), rte: ["WR","TE"].includes(pos) ? clampNum(tier+rInt(-4,10),62,96) : rInt(45,65),
        cat: ["WR","TE","RB"].includes(pos) ? clampNum(tier+rInt(-4,10),62,96) : rInt(45,65), rbk: ["OL","TE"].includes(pos) ? clampNum(tier+rInt(-4,9),62,95) : rInt(40,60),
        pbk: pos==="OL" ? clampNum(tier+rInt(-4,9),62,95) : rInt(40,60), prs: ["DL","LB"].includes(pos) ? clampNum(tier+rInt(-4,10),62,96) : rInt(40,55),
        rdf: ["DL","LB"].includes(pos) ? clampNum(tier+rInt(-4,9),62,95) : rInt(45,68), tkl: ["LB","DB","DL"].includes(pos) ? clampNum(tier+rInt(-4,9),62,96) : rInt(40,55),
        cov: ["DB","LB"].includes(pos) ? clampNum(tier+rInt(-4,10),62,96) : rInt(40,55), kpw: pos==="K" ? rInt(78,96) : rInt(40,50), kac: pos==="K" ? rInt(76,95) : rInt(40,50)
      };
      const trueOvr = calcOvr({ pos, attrs });
      pool.push({
        tempId: i + 1, name: `${pick(GameData.FNAMES)} ${pick(GameData.LNAMES)}`, pos, age: rInt(21, 22),
        college: pick(GameData.COLLEGES), pot, trueOvr,
        scoutLow: Math.max(48, trueOvr - rInt(2, 5)), scoutHigh: Math.min(96, trueOvr + rInt(2, 5)),
        forty: Number((5.35 - (spd - 45) * 0.019 + (Math.random() * 0.06 - 0.03)).toFixed(2)), attrs
      });
    }
    pool.sort((a, b) => (b.scoutHigh + b.scoutLow) - (a.scoutHigh + a.scoutLow));
    db.draft = { year: newYr, pool, order, idx: 0 }; db.phase = "DRAFT"; save();
  }

  function executePick(prospectIdx) {
    const db = Engine.db, dr = db.draft; if (!dr || dr.idx >= dr.order.length) return;
    const pk = db.picks.find(x => x.id === dr.order[dr.idx]), pr = dr.pool.splice(prospectIdx, 1)[0];
    const sal = pk.round === 1 ? round1(8.2 - (dr.idx * 0.25)) : (pk.round === 2 ? round1(3.4 - ((dr.idx - 16) * 0.08)) : 1.3);
    const np = makePlayer(pk.ownerId, pr.pos, pr.age, dr.year, 9, `Rd ${pk.round} #${dr.idx + 1}`, Math.max(1.0, sal));
    np.name = pr.name; np.college = pr.college; np.pot = pr.pot; np.forty = pr.forty; np.attrs = pr.attrs; np.yearsLeft = 4;
    pk.used = true; pk.pid = np.id;
    const tm = getTeam(pk.ownerId);
    logTx(dr.year, 0, "DRAFTED", np.id, `Rd ${pk.round} #${dr.idx + 1} by ${tm.abbr}`);
    if (dr.idx === 0) addNews(`#1 Pick: ${tm.abbr} drafts ${np.pos} ${np.name} (${np.college})!`);
    dr.idx++;
    if (dr.idx >= dr.order.length) finishDraftAndStartSeason(); else save();
  }

  function cpuDraftStep() {
    const db = Engine.db, dr = db.draft; if (!dr || dr.idx >= dr.order.length) return;
    const pk = db.picks.find(x => x.id === dr.order[dr.idx]), roster = getPlayers(pk.ownerId), needs = [];
    Engine.TEMPLATE.forEach(([pos, req]) => { if (roster.filter(p => p.pos === pos).length < req) needs.push(pos); });
    let bestIdx = 0, bestScore = -1;
    dr.pool.forEach((pr, idx) => { const sc = pr.trueOvr + (pr.pot * 0.22) + (needs.includes(pr.pos) ? 14 : 0); if (sc > bestScore) { bestScore = sc; bestIdx = idx; } });
    executePick(bestIdx);
  }

  function simToUserPick() {
    const db = Engine.db;
    while (db.phase === "DRAFT" && db.draft && db.draft.idx < db.draft.order.length) {
      if (db.picks.find(x => x.id === db.draft.order[db.draft.idx]).ownerId === db.userTeamId) break;
      cpuDraftStep();
    }
    save();
  }

  function simEntireDraft() { while (Engine.db.phase === "DRAFT" && Engine.db.draft) cpuDraftStep(); }

  function finishDraftAndStartSeason() {
    const db = Engine.db, newYr = db.draft.year;
    db.players.forEach(p => p.restructured = false);
    db.teams.forEach(t => {
      db.deadCap[t.id] = 0; t.teamStats[newYr] = emptyTeamStats();
      const map = {}; getPlayers(t.id).forEach(p => (map[p.pos] = map[p.pos] || []).push(p));
      Engine.TEMPLATE.forEach(([pos, req]) => {
        const have = (map[pos] || []).length;
        for (let i = 0; i < Math.max(0, req - have); i++) {
          const np = makePlayer(t.id, pos, rInt(21, 22), newYr, have + i + 1, "UDFA", 0.9);
          np.yearsLeft = 2; logTx(newYr, 0, "UDFA", np.id, `Signed by ${t.abbr}`);
        }
      });
    });
    for (let i = 0; i < 8; i++) makePlayer(null, pick(Engine.TEMPLATE)[0], 21, newYr, 1, "UDFA", 1.0);
    db.games = db.games.filter(g => g.season >= newYr - 2 || g.isPlayoff);
    db.picks = db.picks.filter(pk => pk.year >= newYr);
    ensurePicksForYear(newYr); ensurePicksForYear(newYr + 1); ensurePicksForYear(newYr + 2);
    genSchedule(newYr);
    db.season = newYr; db.week = 1; db.phase = "REG_SEASON"; db.draft = null; db.liveGame = null;
    addNews(`${newYr} Regular Season kicks off!`);
    save();
  }

  function proposeTrade(myPids, myPickIds, thPids, thPickIds, partnerTid) {
    const db = Engine.db, uid = db.userTeamId;
    if ((!myPids.length && !myPickIds.length) || (!thPids.length && !thPickIds.length)) return { ok:false, msg:"Select assets on both sides." };
    const myPs = myPids.map(getPlayer).filter(Boolean), thPs = thPids.map(getPlayer).filter(Boolean);
    const myPks = myPickIds.map(id => db.picks.find(x => x.id === id)).filter(Boolean);
    const thPks = thPickIds.map(id => db.picks.find(x => x.id === id)).filter(Boolean);

    const myRos = getPlayers(uid), thRos = getPlayers(partnerTid);
    if (myRos.length - myPs.length + thPs.length > Engine.MAX_ROSTER) return { ok:false, msg:"Exceeds 28-man roster limit." };
    if (thRos.length - thPs.length + myPs.length > Engine.MAX_ROSTER) return { ok:false, msg:"Exceeds partner roster limit." };
    for (const pos of Object.keys(Engine.MIN_POS)) {
      const ma = myRos.filter(p => p.pos === pos && !myPids.includes(p.id)).length + thPs.filter(p => p.pos === pos).length;
      const ta = thRos.filter(p => p.pos === pos && !thPids.includes(p.id)).length + myPs.filter(p => p.pos === pos).length;
      if (ma < Engine.MIN_POS[pos] || ta < Engine.MIN_POS[pos]) return { ok:false, msg:`Breaks minimum ${pos} count!` };
    }
    const mySalOut = myPs.reduce((s, p) => s + p.salary, 0), thSalOut = thPs.reduce((s, p) => s + p.salary, 0);
    if (capSpace(uid) + mySalOut - thSalOut < 0) return { ok:false, msg:"Trade puts you over the $250M Cap!" };
    if (capSpace(partnerTid) + thSalOut - mySalOut < -5) return { ok:false, msg:"Partner cannot afford cap hit." };

    const myVal = myPs.reduce((s, p) => s + tradeValue(p), 0) + myPks.reduce((s, pk) => s + pickValue(pk), 0);
    const thVal = thPs.reduce((s, p) => s + tradeValue(p), 0) + thPks.reduce((s, pk) => s + pickValue(pk), 0);
    if (myVal < thVal * 0.92) return { ok:false, msg:`Offer too low (${myVal} vs ${thVal} needed).` };

    const t1 = getTeam(uid), t2 = getTeam(partnerTid);
    myPs.forEach(p => { p.teamId = partnerTid; p.depth = 9; logTx(db.season, db.week, "TRADED", p.id, `${t1.abbr} -> ${t2.abbr}`); });
    thPs.forEach(p => { p.teamId = uid; p.depth = 9; logTx(db.season, db.week, "TRADED", p.id, `${t2.abbr} -> ${t1.abbr}`); });
    myPks.forEach(pk => pk.ownerId = partnerTid); thPks.forEach(pk => pk.ownerId = uid);
    addNews(`TRADE: ${t1.abbr} & ${t2.abbr} swap ${myPs.length + myPks.length} for ${thPs.length + thPks.length} assets!`);
    save();
    return { ok:true, msg:`Trade Accepted with ${t2.abbr}!` };
  }

  function getTeamLeaders(tid) {
    const db = Engine.db, t = getTeam(tid);
    const affiliated = db.players.filter(p => p.teamId === tid || db.transactions.some(tx => tx.pid === p.id && tx.details.includes(t.abbr)));
    const topBy = (posFilter, key) => affiliated.filter(p => posFilter(p) && p.career[key] > 0).sort((a, b) => b.career[key] - a.career[key])[0] || null;
    return {
      pass: topBy(p => p.pos === "QB", "py"),
      rush: topBy(p => p.pos === "RB", "ry"),
      rec:  topBy(() => true, "cy"),
      sack: topBy(() => true, "sk")
    };
  }

  function hireCoach(role, schemeName) {
    const t = getTeam(Engine.db.userTeamId);
    t.coaches[role] = { name: `${pick(GameData.FNAMES)} ${pick(GameData.LNAMES)}`, scheme: schemeName, ovr: rInt(74, 92) };
    save();
  }

  function setGameplan(passBias, defBias) {
    const t = getTeam(Engine.db.userTeamId); t.gameplan = { passBias, defBias }; save();
  }

  return {
    teamPayroll, capSpace, promotePlayer, cutPlayer, signFA, extendPlayer, restructurePlayer,
    resignExpiring, walkExpiring, proceedToDraft, draftPick: executePick, simToUserPick, simEntireDraft,
    proposeTrade, getTeamLeaders, hireCoach, setGameplan
  };
})();

// === END OF gm.js ===