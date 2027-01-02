// Gridiron GM Pro V4.1 - Aligned Pro Stats, Squad Trade Visibility & Full UI
const App = (() => {
  let postGame = null, justPlayed = false, previewMode = false, previewCode = null;
  let faPos = "ALL", draftPos = "ALL", leagueView = "standings", leaderScope = "season", histView = "champs";
  let trTid = null, trMyP = [], trMyPk = [], trThP = [], trThPk = [];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
  const plink = (pid, txt) => `<a class="plink" onclick="App.player(${pid})">${esc(txt)}</a>`;
  const tlink = (tid, txt) => `<a class="plink" onclick="App.team(${tid})">${esc(txt)}</a>`;
  const deltaHtml = (d) => d > 0 ? `<span class="up">▲${d}</span>` : (d < 0 ? `<span class="dn">▼${Math.abs(d)}</span>` : "");

  function toast(msg) {
    const el = $("toast"); el.textContent = msg; el.classList.remove("hidden");
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function setChrome(activeTab) {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === activeTab));
    const db = Engine.db, badge = $("top-badge");
    if (!db) { badge.textContent = "Setup"; badge.style.background = "#2b3854"; return; }
    const ut = Engine.getTeam(db.userTeamId);
    const lbl = db.phase === "RESIGN" ? "Re-Sign" : (db.phase === "DRAFT" ? "Draft" : `Wk ${db.week}`);
    badge.textContent = `${ut.abbr} • ${db.season} ${lbl}`;
    badge.style.background = ut.col;
  }

  function nav(t) {
    Field.cancel(); postGame = null; previewCode = null;
    if (!Engine.db) return renderSetup();
    setChrome(t); window.scrollTo(0, 0);
    ({ home: renderHome, game: renderGame, roster: renderRoster, standings: renderLeague, history: renderHistory })[t]();
  }

  // Shows your squad counts & starter OVR at every position during Trade, FA & Draft
  function squadStripHtml() {
    const ps = Engine.getPlayers(Engine.db.userTeamId);
    const pills = Engine.TEMPLATE.map(([pos, req]) => {
      const list = ps.filter(p => p.pos === pos);
      const best = list.length ? Math.max(...list.map(Engine.calcOvr)) : 0;
      const cls = list.length < req ? "sq-need" : (list.length <= Engine.MIN_POS[pos] ? "sq-min" : "");
      return `<span class="sq-pill ${cls}">${pos} ${list.length}/${req} (${best})</span>`;
    }).join("");
    return `<div style="font-size:10px;color:var(--muted);margin-bottom:4px;font-weight:700;">YOUR SQUAD (Count/Min &bull; Best OVR &bull; Amber = At Minimum):</div><div class="squad-strip">${pills}</div>`;
  }

  function vsStarterTag(pos, ovr) {
    const list = Engine.getPlayers(Engine.db.userTeamId).filter(p => p.pos === pos);
    const myBest = list.length ? Engine.calcOvr(list[0]) : 0;
    const diff = ovr - myBest;
    if (diff > 0) return `<span class="up">+${diff} vs STR</span>`;
    if (diff === 0) return `<span style="color:var(--muted);font-size:10px;">= STR</span>`;
    return `<span class="dn">${diff} vs STR</span>`;
  }

  function renderSetup() {
    setChrome("home");
    const renderConf = (conf, title) => `<div class="card"><div class="card-title" style="margin-bottom:8px;">${title}</div>` +
      GameData.FRANCHISES.filter(f => f.conf === conf).map(f => `
        <button class="btn" style="background:${f.col};margin-bottom:6px;flex-direction:row;justify-content:space-between;" onclick="App.pickTeam(${f.id})">
          <span style="display:flex;align-items:center;gap:8px;">${GameData.helmetSvg(f)} <span>${f.city} ${f.name} (${f.abbr})</span></span>
          <small style="opacity:0.85;font-weight:500;">${f.div} &bull; ${f.style}</small>
        </button>`).join("") + `</div>`;
    $("app").innerHTML = renderConf("AC", "American Conference (AC)") + renderConf("NC", "National Conference (NC)");
  }

  function renderHome() {
    const db = Engine.db, ut = Engine.getTeam(db.userTeamId);
    const stand = Engine.getStandings(db.season, ut.conf), rec = stand.find(x => x.tid === ut.id), rank = stand.indexOf(rec) + 1;
    const space = GM.capSpace(ut.id);
    const inj = Engine.getPlayers(ut.id).filter(p => p.injWks > 0);
    const injHtml = inj.length ? `<div style="margin-top:8px;font-size:11px;color:#f87171;font-weight:700;">Injuries: ${inj.map(p => `${Engine.sname(p.name)} (${p.pos} ${p.injWks}w)`).join(", ")}</div>` : "";

    let actionCard = "";
    if (db.phase === "RESIGN") {
      actionCard = `<div class="card"><div class="card-title" style="margin-bottom:6px;">${db.season} Offseason: Re-Signings</div>
        <p style="margin-bottom:10px;color:var(--muted);">Review season awards and decide on ${db.expiring.length} expiring contract(s) before the Draft.</p>
        <button class="btn btn-green" onclick="App.resignScreen()">Open Re-Signings &amp; Awards</button></div>`;
    } else if (db.phase === "DRAFT") {
      actionCard = `<div class="card"><div class="card-title" style="margin-bottom:6px;">${db.draft.year} Live Rookie Draft</div>
        <p style="margin-bottom:10px;color:var(--muted);">Pick #${db.draft.idx + 1} of ${db.draft.order.length} is on the clock!</p>
        <button class="btn btn-amber" onclick="App.draftScreen()">Enter Draft Room</button></div>`;
    } else {
      const wkLbl = db.phase === "REG_SEASON" ? `Week ${db.week}` : (db.week === 18 ? "Conf Semis" : (db.week === 19 ? "Conf Finals" : "GRIDIRON BOWL"));
      const nm = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === ut.id || s.awayId === ut.id));
      let playBtn = `<p style="color:var(--muted);margin-bottom:10px;">Your team is eliminated from playoffs.</p>`;
      if (db.liveGame) playBtn = `<button class="btn btn-green" style="margin-bottom:8px;" onclick="App.nav('game')">Resume Live Game</button>`;
      else if (nm) {
        const aw = Engine.getTeam(nm.awayId), hm = Engine.getTeam(nm.homeId);
        playBtn = `<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:10px;font-size:15px;font-weight:800;">
          ${GameData.helmetSvg(aw)} <span>${aw.abbr} @ ${hm.abbr}</span> ${GameData.helmetSvg(hm)}</div>
          <button class="btn btn-green" style="margin-bottom:8px;" onclick="App.startGame()">Play Live Game (Call Plays)</button>`;
      }
      actionCard = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${db.season} &bull; ${wkLbl}</div>${playBtn}
        <div class="grid2"><button class="btn btn-primary" onclick="App.simWeek()">Sim Week</button><button class="btn btn-amber" onclick="App.simSeason()">Sim Rest of Yr</button></div></div>`;
    }

    const newsHtml = (db.news || []).slice(0, 3).map(n => `<div class="news-item"><b style="color:var(--accent)">${n.season} W${n.week}:</b> ${esc(n.text)}</div>`).join("");

    $("app").innerHTML = `
      <div class="card" style="border-top:3px solid ${ut.col};">
        <div class="card-hdr"><span style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px;">${GameData.helmetSvg(ut)} ${ut.city} ${ut.name}</span>
          <button class="btn btn-xs btn-slate" onclick="App.team(${ut.id})">Team Info</button></div>
        <div class="grid3">
          <div class="stat-box"><div class="stat-val">${rec.w}-${rec.l}${rec.t?'-'+rec.t:''}</div><div class="stat-lbl">${ut.conf} #${rank}</div></div>
          <div class="stat-box"><div class="stat-val">${rec.pf-rec.pa>=0?'+':''}${rec.pf-rec.pa}</div><div class="stat-lbl">PT DIFF</div></div>
          <div class="stat-box"><div class="stat-val" style="color:${space<5?'#f87171':'#4ade80'}">$${space}M</div><div class="stat-lbl">CAP SPACE</div></div>
        </div>${injHtml}
      </div>
      ${actionCard}
      <div class="card"><div class="card-title" style="margin-bottom:8px;">Front Office &amp; League</div>
        <div class="grid2">
          <button class="btn btn-slate" onclick="App.nav('roster')">Depth Chart</button>
          <button class="btn btn-slate" onclick="App.fa('ALL')">Free Agency</button>
          <button class="btn btn-slate" onclick="App.trade()">Trade Machine</button>
          <button class="btn btn-slate" onclick="App.coaches()">Coaches &amp; Plan</button>
          <button class="btn btn-slate" onclick="App.leagueTab('schedule')">My Schedule</button>
          <button class="btn btn-slate" onclick="App.leagueTab('power')">Power Rankings</button>
        </div>
      </div>
      <div class="card"><div class="card-hdr"><span class="card-title">League Headlines</span><button class="btn btn-xs btn-slate" onclick="App.backup()">Backup Save</button></div>
        ${newsHtml || "<div class='news-item'>No headlines yet.</div>"}
      </div>`;
  }

  function renderGame() {
    const db = Engine.db, lg = postGame ? postGame.lg : db.liveGame, postGid = postGame ? postGame.gid : null;
    if (!lg) {
      const m = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === db.userTeamId || s.awayId === db.userTeamId));
      $("app").innerHTML = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Game Day</div>
        ${m ? `<button class="btn btn-green" onclick="App.startGame()">Kickoff Live Game</button>` : `<p style="color:var(--muted);">No active game for your team right now.</p>`}</div>`;
      return;
    }

    const aw = Engine.getTeam(lg.awayId), hm = Engine.getTeam(lg.homeId);
    const uidx = lg.awayId === db.userTeamId ? 0 : 1, onOff = lg.poss === uidx;
    const qStr = lg.quarter <= 4 ? `Q${lg.quarter}` : `OT${lg.quarter - 4}`;
    const toA = "●".repeat(lg.timeouts[0]) + "○".repeat(3 - lg.timeouts[0]), toH = "●".repeat(lg.timeouts[1]) + "○".repeat(3 - lg.timeouts[1]);
    const sit = lg.onsidePending ? "KICKOFF CHOICE" : (lg.patPending ? "PAT / 2-PT" : `${lg.down} & ${lg.toGo} @ ${Engine.fmtYl(lg.yl)}`);
    const hWin = Engine.calcWinProb(lg), aWin = 100 - hWin, qs = lg.qScores || [[0,0,0,0,0],[0,0,0,0,0]];
    const otCol = (qs[0][4] + qs[1][4] > 0 || lg.quarter >= 5);

    let controls = "";
    if (postGid) {
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Final Whistle</div>
        <button class="btn btn-green" onclick="App.boxscore(${postGid})">View Final Box Score</button></div>`;
    } else if (lg.onsidePending) {
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Late 4th Quarter Kickoff</div>
        <div class="grid2">
          <button class="btn btn-amber play-btn" onclick="App.callPlay('play','onside')"><div class="play-info"><span class="play-name">Onside Kick</span><span class="play-desc">~18% Keep Ball</span></div></button>
          <button class="btn btn-primary play-btn" onclick="App.callPlay('play','kickoff')"><div class="play-info"><span class="play-name">Kick Deep</span><span class="play-desc">Standard Kickoff</span></div></button>
        </div></div>`;
    } else if (lg.patPending) {
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${onOff ? "Extra Point / 2-Pt" : "Defend Point After"}</div>
        <div class="grid2">${onOff ? `
          <button class="btn btn-primary play-btn" onclick="App.callPlay('play','xp')"><div class="play-info"><span class="play-name">Kick XP (+1)</span><span class="play-desc">~94% Safe</span></div></button>
          <button class="btn btn-amber play-btn" onclick="App.callPlay('play','two_pt')"><div class="play-info"><span class="play-name">Go For 2 (+2)</span><span class="play-desc">~48% Run</span></div></button>` : `
          <button class="btn btn-red play-btn" onclick="App.callPlay('play','goal_line')"><div class="play-info"><span class="play-name">Goal Line D</span><span class="play-desc">Stuff 2-Pt</span></div></button>
          <button class="btn btn-slate play-btn" onclick="App.callPlay('play','balanced')"><div class="play-info"><span class="play-name">Base Cover</span><span class="play-desc">Balanced</span></div></button>`}
        </div></div>`;
    } else {
      const offPlays = [
        ["Inside Run","Safe • Clock","inside_run","btn-green"], ["Outside Toss","Speed / Risk","outside_toss","btn-green"],
        ["QB Sneak","Short Yd","qb_sneak","btn-green"], ["QB Kneel","Victory (-40s)","qb_kneel","btn-slate"],
        ["HB Screen","Beats Blitz","screen_pass","btn-primary"], ["Quick Slant","Fast Release","quick_slant","btn-primary"],
        ["Med Crossers","8-16 Yards","med_cross","btn-primary"], ["PA Bootleg","Beats Box","pa_bootleg","btn-amber"],
        ["Deep Post","18-36 Yards","deep_post","btn-amber"], ["Flea Flicker","Trick Bomb!","flea_flicker","btn-red"],
        ["Hail Mary","Desperation","hail_mary","btn-red"], ["Clock Spike","Stop Clock (-2s)","spike","btn-slate"]
      ];
      const defPlays = [
        ["Goal Line","Stop Sneak","goal_line","btn-red"], ["Stuff Run","8-Man Box","stuff_run","btn-red"],
        ["Base Nickel","Balanced","balanced","btn-slate"], ["Cover 2","Short/Flat","cover_2","btn-primary"],
        ["Cover 3","Deep Zones","cover_3","btn-primary"], ["Man Press","Tight Cov","man_press","btn-primary"],
        ["QB Spy","Boot/Screen","qb_spy","btn-amber"], ["Zone Blitz","Sack Risk!","zone_blitz","btn-amber"]
      ];
      const pBtns = (onOff ? offPlays : defPlays).map(([n,d,c,cls]) => `<button class="btn ${cls} play-btn" style="${previewCode===c?'outline:2px solid #facc15':''}" onclick="App.tapPlay('${c}')">
        <div class="play-info"><span class="play-name">${n}</span><span class="play-desc">${d}</span></div>${GameData.playIcon(c)}</button>`).join("");
      const snapBar = (previewMode && previewCode && onOff) ? `<button class="btn btn-green" style="margin-top:8px;" onclick="App.callPlay('play','${previewCode}')">SNAP PLAY: ${previewCode.replace("_"," ").toUpperCase()}</button>` : "";
      const stRow = onOff
        ? `<div class="grid4" style="margin-top:7px;"><button class="btn btn-slate btn-xs" style="width:100%;padding:6px" onclick="App.callPlay('play','fg')">FG (3pt)</button><button class="btn btn-slate btn-xs" style="width:100%;padding:6px" onclick="App.callPlay('play','punt')">Punt</button><button class="btn btn-amber btn-xs" style="width:100%;padding:6px" onclick="App.tapPlay('fake_punt')">Fake Punt</button><button class="btn btn-slate btn-xs" style="width:100%;padding:6px" onclick="App.callPlay('sim_drive')">Sim Drive</button></div>`
        : `<button class="btn btn-slate btn-sm" style="width:100%;margin-top:7px;" onclick="App.callPlay('sim_def')">Sim Defense</button>`;
      const toLeft = lg.timeouts[uidx];
      controls = `<div class="card"><div class="card-hdr"><span class="card-title">${onOff ? "Offensive Playbook" : "Defensive Playbook"}</span>
          ${onOff ? `<button class="btn btn-xs ${previewMode?'btn-amber':'btn-slate'}" onclick="App.togglePreview()">Routes: ${previewMode?'PREVIEW':'1-TAP'}</button>` : ""}</div>
        <div class="grid2">${pBtns}</div>${snapBar}${stRow}
        <div class="grid3" style="margin-top:7px;">
          <button class="btn btn-xs ${toLeft>0?'btn-amber':'btn-slate'}" style="width:100%;padding:7px" onclick="App.timeout()">Timeout (${toLeft})</button>
          <button class="btn btn-xs ${lg.hurryUp?'btn-primary':'btn-slate'}" style="width:100%;padding:7px" onclick="App.hurry()">Hurry: ${lg.hurryUp?'ON':'OFF'}</button>
          <button class="btn btn-xs btn-slate" style="width:100%;padding:7px" onclick="App.liveStats()">Live Stats</button>
        </div></div>`;
    }

    const logHtml = lg.log.map(m => {
      const cls = (m.includes("TD") || m.includes("2-PT CONVERSION GOOD") || m.includes("ONSIDE KICK RECOVERED")) ? "log-td" : (["INTERCEPTED","FUMBLES","TURNOVER","SAFETY","INJURY","STUFFED"].some(x => m.includes(x)) ? "log-to" : (["FG GOOD","TWO-MINUTE","PENALTY"].some(x => m.includes(x)) ? "log-fg" : ""));
      return `<div class="log-line ${cls}">${esc(m)}</div>`;
    }).join("");

    $("app").innerHTML = `
      <div class="scorebug">
        <div class="sb-row">
          <div class="sb-team">${GameData.helmetSvg(aw)} ${lg.poss===0?'<span style="color:#fbbf24">&#9654;</span>':''}${aw.abbr} ${lg.scores[0]}</div>
          <div class="sb-mid">${qStr} &bull; ${Engine.fmtClk(lg.clock)}<br><small>${lg.weather}</small></div>
          <div class="sb-team">${lg.scores[1]} ${hm.abbr}${lg.poss===1?'<span style="color:#fbbf24">&#9664;</span>':''} ${GameData.helmetSvg(hm)}</div>
        </div>
        <table class="q-strip">
          <tr><th>TEAM</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th>${otCol?'<th>OT</th>':''}<th>T</th></tr>
          <tr><td>${aw.abbr}</td><td>${qs[0][0]}</td><td>${qs[0][1]}</td><td>${qs[0][2]}</td><td>${qs[0][3]}</td>${otCol?`<td>${qs[0][4]}</td>`:''}<td><b>${lg.scores[0]}</b></td></tr>
          <tr><td>${hm.abbr}</td><td>${qs[1][0]}</td><td>${qs[1][1]}</td><td>${qs[1][2]}</td><td>${qs[1][3]}</td>${otCol?`<td>${qs[1][4]}</td>`:''}<td><b>${lg.scores[1]}</b></td></tr>
        </table>
        <div class="sb-sub"><span class="to-dots">${toA}</span><span>${lg.poss===0?aw.abbr:hm.abbr} &bull; ${sit}</span><span class="to-dots">${toH}</span></div>
        <div class="wp-wrap"><div class="wp-lbl"><span>${aw.abbr} ${aWin}%</span><span>WIN PROB</span><span>${hWin}% ${hm.abbr}</span></div>
          <div class="wp-bar"><div style="width:${aWin}%;background:${aw.col}"></div><div style="width:${hWin}%;background:${hm.col}"></div></div></div>
        <canvas id="fieldCanvas"></canvas>
      </div>
      ${controls}
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Play-by-Play</div>
        <div class="log-box">${logHtml}</div>
        ${!postGid ? `<button class="btn btn-slate btn-sm" style="width:100%;margin-top:7px;" onclick="App.callPlay('sim_rest')">Sim Rest of Game</button>` : ""}
      </div>`;

    const doAnim = justPlayed; justPlayed = false;
    Field.draw(lg, doAnim, previewCode);
  }

  function renderLiveStats() {
    const lg = Engine.db.liveGame; if (!lg) return nav("game");
    const aw = Engine.getTeam(lg.awayId), hm = Engine.getTeam(lg.homeId), tsA = lg.tStats[aw.id], tsH = lg.tStats[hm.id];
    let html = `<div class="card"><button class="btn btn-green" onclick="App.nav('game')">Back to Play Calling</button></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Team Comparison</div>
        <table class="tbl-stats">
          <tr><th>STAT</th><th>${aw.abbr}</th><th>${hm.abbr}</th></tr>
          <tr><td>Total Yds</td><td>${tsA.py+tsA.ry}</td><td>${tsH.py+tsH.ry}</td></tr>
          <tr><td>Pass / Rush</td><td>${tsA.py}/${tsA.ry}</td><td>${tsH.py}/${tsH.ry}</td></tr>
          <tr><td>1st Downs</td><td>${tsA.fd}</td><td>${tsH.fd}</td></tr>
          <tr><td>Turnovers</td><td>${tsA.to||0}</td><td>${tsH.to||0}</td></tr>
          <tr><td>Penalties</td><td>${tsA.pen||0}-${tsA.penYds||0}</td><td>${tsH.pen||0}-${tsH.penYds||0}</td></tr>
        </table>
      </div>`;
    [aw, hm].forEach(t => {
      let lines = "";
      Engine.getPlayers(t.id).forEach(p => {
        const s = lg.gstats[p.id]; if (!s) return;
        if (s.pa > 0) lines += `<div><b>QB ${esc(Engine.sname(p.name))}</b>: ${s.pc}/${s.pa} ${s.py}y ${s.pt}T ${s.pi}I</div>`;
        if (s.ra > 0) lines += `<div><b>${p.pos} ${esc(Engine.sname(p.name))}</b>: ${s.ra}c ${s.ry}y ${s.rt}TD</div>`;
        if (s.tgt > 0) lines += `<div><b>${p.pos} ${esc(Engine.sname(p.name))}</b>: ${s.rec}/${s.tgt}r ${s.cy}y ${s.ct}TD</div>`;
      });
      html += `<div class="card"><div class="card-title" style="margin-bottom:6px;">${t.abbr} Leaders</div><div style="font-size:12px;line-height:1.6;">${lines || "No stats yet."}</div></div>`;
    });
    $("app").innerHTML = html;
  }

  function renderRoster() {
    const db = Engine.db, ut = Engine.getTeam(db.userTeamId), ps = Engine.getPlayers(ut.id);
    const pay = GM.teamPayroll(ut.id), space = GM.capSpace(ut.id), pct = Math.min(100, (pay / Engine.CAP) * 100);
    const cnt = {}; ps.forEach(p => cnt[p.pos] = (cnt[p.pos] || 0) + 1);
    const mkSection = (title, posList) => {
      const rows = ps.filter(p => posList.includes(p.pos)).map(p => {
        const role = p.depth > 1 ? `<button class="btn btn-xs btn-primary" onclick="App.promote(${p.id})">#1</button>` : `<span class="badge badge-str">STR</span>`;
        const cut = cnt[p.pos] > Engine.MIN_POS[p.pos] ? `<button class="btn btn-xs btn-red" onclick="App.cut(${p.id})">Cut</button>` : "";
        const inj = p.injWks > 0 ? ` <span class="badge badge-inj">${p.injWks}w</span>` : "";
        return `<tr><td><b>${p.pos}</b> ${plink(p.id, Engine.sname(p.name))}${inj}<br><small style="color:var(--muted)">Age ${p.age} &bull; $${p.salary}M/${p.yearsLeft}y</small></td>
          <td><b>${Engine.calcOvr(p)}</b> ${deltaHtml(p.ovrDelta)}</td><td>${role} ${cut}</td></tr>`;
      }).join("");
      return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${title}</div>
        <table class="tbl-stats"><tr><th style="width:52%">PLAYER</th><th style="width:20%">OVR</th><th style="width:28%">ROLE</th></tr>${rows}</table></div>`;
    };
    $("app").innerHTML = `
      <div class="card"><div class="card-hdr"><span class="card-title">Salary Cap ($${pay}M / $${Engine.CAP}M)</span><b style="color:${space<5?'#f87171':'#4ade80'}">$${space}M Free</b></div>
        <div class="cap-bar"><div class="cap-fill" style="width:${pct}%;background:${space<5?'#dc2626':'#22c55e'}"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
          <span style="font-size:11px;color:var(--muted);">Dead Cap: $${db.deadCap[ut.id]||0}M &bull; ${ps.length}/${Engine.MAX_ROSTER}</span>
          <div style="display:flex;gap:5px;"><button class="btn btn-xs btn-green" onclick="App.fa('ALL')">+ FA</button><button class="btn btn-xs btn-amber" onclick="App.trade()">Trade</button><button class="btn btn-xs btn-slate" onclick="App.coaches()">Staff</button></div>
        </div></div>
      ${mkSection("Offense", ["QB","RB","WR","TE","OL"])}
      ${mkSection("Defense", ["DL","LB","DB"])}
      ${mkSection("Special Teams", ["K"])}`;
  }

  function renderFA(posF = "ALL") {
    faPos = posF; setChrome("roster");
    const db = Engine.db, rcnt = Engine.getPlayers(db.userTeamId).length, space = GM.capSpace(db.userTeamId);
    const fas = db.players.filter(p => p.teamId === null && !p.retired && (posF === "ALL" || p.pos === posF)).sort((a,b) => Engine.calcOvr(b) - Engine.calcOvr(a));
    const flt = ["ALL","QB","RB","WR","TE","OL","DL","LB","DB","K"].map(x => `<button class="btn btn-xs ${posF===x?'btn-primary':'btn-slate'}" onclick="App.fa('${x}')">${x}</button>`).join("");
    const rows = fas.slice(0, 28).map(p => {
      const ovr = Engine.calcOvr(p), [g, gc] = Engine.potGrade(p.pot);
      return `<tr><td><b>${p.pos}</b> ${plink(p.id, Engine.sname(p.name))} <span class="badge ${gc}">${g}</span><br><small style="color:var(--muted)">Age ${p.age} &bull; $${p.salary}M &bull; ${vsStarterTag(p.pos, ovr)}</small></td>
        <td><b>${ovr}</b></td><td>${rcnt < Engine.MAX_ROSTER ? `<button class="btn btn-xs btn-green" onclick="App.sign(${p.id})">Sign</button>` : ""}</td></tr>`;
    }).join("");
    $("app").innerHTML = `<div class="card">${squadStripHtml()}<div class="card-hdr"><span class="card-title">Free Agency (Cap: $${space}M)</span><button class="btn btn-xs btn-slate" onclick="App.nav('roster')">Back</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">${flt}</div>
      <table class="tbl-stats"><tr><th style="width:62%">PLAYER / VS YOUR STARTER</th><th style="width:16%">OVR</th><th style="width:22%"></th></tr>${rows}</table></div>`;
  }

  function renderTrade() {
    setChrome("roster");
    const db = Engine.db, uid = db.userTeamId, ut = Engine.getTeam(uid), others = db.teams.filter(t => t.id !== uid);
    if (!trTid || trTid === uid) trTid = others[0].id;
    const pt = Engine.getTeam(trTid);
    const tBtns = others.map(t => `<button class="btn btn-xs ${trTid===t.id?'btn-primary':'btn-slate'}" onclick="App.trTeam(${t.id})">${t.abbr}</button>`).join("");
    const myVal = trMyP.reduce((s,id)=>s+Engine.tradeValue(Engine.getPlayer(id)),0) + trMyPk.reduce((s,id)=>s+Engine.pickValue(db.picks.find(x=>x.id===id)),0);
    const thVal = trThP.reduce((s,id)=>s+Engine.tradeValue(Engine.getPlayer(id)),0) + trThPk.reduce((s,id)=>s+Engine.pickValue(db.picks.find(x=>x.id===id)),0);

    const myRoster = Engine.getPlayers(uid), myCnt = {};
    myRoster.forEach(p => myCnt[p.pos] = (myCnt[p.pos] || 0) + 1);

    const myRows = myRoster.map(p => {
      const picked = trMyP.includes(p.id), roleTag = p.depth === 1 ? `<span class="badge badge-str">STR</span>` : `<span class="badge badge-bkp">BKP</span>`;
      const minLock = myCnt[p.pos] <= Engine.MIN_POS[p.pos] ? ` <span style="color:#fbbf24;font-size:9px;">MIN</span>` : "";
      return `<tr><td><b>${p.pos}</b> ${roleTag} ${plink(p.id, Engine.sname(p.name))}${minLock}<br><small style="color:var(--muted)">OVR ${Engine.calcOvr(p)} &bull; $${p.salary}M &bull; Val ${Engine.tradeValue(p)}</small></td>
        <td><button class="btn btn-xs ${picked?'btn-green':'btn-slate'}" onclick="App.trMyP(${p.id})">${picked?'✓':'+'}</button></td></tr>`;
    }).join("") + db.picks.filter(pk => pk.ownerId === uid && !pk.used).map(pk => {
      const picked = trMyPk.includes(pk.id);
      return `<tr><td><b>PK</b> ${pk.year} Rd ${pk.round} (${Engine.getTeam(pk.origId).abbr}) &bull; Val ${Engine.pickValue(pk)}</td>
        <td><button class="btn btn-xs ${picked?'btn-amber':'btn-slate'}" onclick="App.trMyPk(${pk.id})">${picked?'✓':'+'}</button></td></tr>`;
    }).join("");

    const thRows = Engine.getPlayers(trTid).map(p => {
      const picked = trThP.includes(p.id), ovr = Engine.calcOvr(p);
      return `<tr><td><b>${p.pos}</b> ${plink(p.id, Engine.sname(p.name))} ${vsStarterTag(p.pos, ovr)}<br><small style="color:var(--muted)">OVR ${ovr} &bull; Age ${p.age} &bull; $${p.salary}M &bull; Val ${Engine.tradeValue(p)}</small></td>
        <td><button class="btn btn-xs ${picked?'btn-primary':'btn-slate'}" onclick="App.trThP(${p.id})">${picked?'✓':'+'}</button></td></tr>`;
    }).join("") + db.picks.filter(pk => pk.ownerId === trTid && !pk.used).map(pk => {
      const picked = trThPk.includes(pk.id);
      return `<tr><td><b>PK</b> ${pk.year} Rd ${pk.round} (${Engine.getTeam(pk.origId).abbr}) &bull; Val ${Engine.pickValue(pk)}</td>
        <td><button class="btn btn-xs ${picked?'btn-primary':'btn-slate'}" onclick="App.trThPk(${pk.id})">${picked?'✓':'+'}</button></td></tr>`;
    }).join("");

    $("app").innerHTML = `
      <div class="card">${squadStripHtml()}<div class="card-hdr"><span class="card-title">1. Partner (Your Cap: $${GM.capSpace(uid)}M)</span><button class="btn btn-xs btn-slate" onclick="App.nav('roster')">Back</button></div><div class="grid4">${tBtns}</div></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">2. Multi-Asset Offer</div>
        <div class="grid2" style="margin-bottom:8px;text-align:center;">
          <div class="stat-box"><div class="stat-val">${myVal}</div><div class="stat-lbl">${ut.abbr} SENDS (${trMyP.length}P, ${trMyPk.length}PK)</div></div>
          <div class="stat-box"><div class="stat-val">${thVal}</div><div class="stat-lbl">${pt.abbr} SENDS (${trThP.length}P, ${trThPk.length}PK)</div></div>
        </div><button class="btn btn-amber" onclick="App.execTrade()">Propose Trade</button></div>
      <div class="card" style="border-left:3px solid ${ut.col};"><div class="card-title" style="margin-bottom:6px;">YOUR SQUAD: ${ut.city} ${ut.name}</div><table class="tbl-stats">${myRows}</table></div>
      <div class="card" style="border-left:3px solid ${pt.col};"><div class="card-title" style="margin-bottom:6px;">PARTNER: ${pt.city} ${pt.name}</div><table class="tbl-stats">${thRows}</table></div>`;
  }

  function renderCoaches() {
    setChrome("roster");
    const t = Engine.getTeam(Engine.db.userTeamId), c = t.coaches, gp = t.gameplan;
    const offBtns = GameData.COACH_SCHEMES_OFF.map(s => `<button class="btn btn-xs ${c.oc.scheme===s.name?'btn-primary':'btn-slate'}" onclick="App.hire('oc','${s.name}')">${s.name}</button>`).join("");
    const defBtns = GameData.COACH_SCHEMES_DEF.map(s => `<button class="btn btn-xs ${c.dc.scheme===s.name?'btn-primary':'btn-slate'}" onclick="App.hire('dc','${s.name}')">${s.name}</button>`).join("");
    $("app").innerHTML = `
      <div class="card"><div class="card-hdr"><span class="card-title">Coaching Staff</span><button class="btn btn-xs btn-slate" onclick="App.nav('home')">Back</button></div>
        <div style="margin-bottom:8px;"><b>HC:</b> ${esc(c.hc.name)} (${c.hc.ovr} OVR &bull; ${c.hc.scheme})</div>
        <div style="margin-bottom:6px;"><b>OC:</b> ${esc(c.oc.name)} (${c.oc.ovr} OVR &bull; <span style="color:var(--accent)">${c.oc.scheme}</span>)</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;">${offBtns}</div>
        <div style="margin-bottom:6px;"><b>DC:</b> ${esc(c.dc.name)} (${c.dc.ovr} OVR &bull; <span style="color:var(--accent)">${c.dc.scheme}</span>)</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;">${defBtns}</div>
      </div>
      <div class="card"><div class="card-title" style="margin-bottom:8px;">Weekly Sim Gameplan</div>
        <div style="font-size:12px;margin-bottom:4px;">Offensive Focus:</div>
        <div class="grid3" style="margin-bottom:10px;">
          <button class="btn btn-xs ${gp.passBias===-1?'btn-green':'btn-slate'}" style="width:100%" onclick="App.setGp(-1,${gp.defBias})">Run Heavy</button>
          <button class="btn btn-xs ${gp.passBias===0?'btn-primary':'btn-slate'}" style="width:100%" onclick="App.setGp(0,${gp.defBias})">Balanced</button>
          <button class="btn btn-xs ${gp.passBias===1?'btn-amber':'btn-slate'}" style="width:100%" onclick="App.setGp(1,${gp.defBias})">Pass Heavy</button>
        </div>
        <div style="font-size:12px;margin-bottom:4px;">Defensive Focus:</div>
        <div class="grid3">
          <button class="btn btn-xs ${gp.defBias===-1?'btn-red':'btn-slate'}" style="width:100%" onclick="App.setGp(${gp.passBias},-1)">Stuff Run</button>
          <button class="btn btn-xs ${gp.defBias===0?'btn-primary':'btn-slate'}" style="width:100%" onclick="App.setGp(${gp.passBias},0)">Balanced</button>
          <button class="btn btn-xs ${gp.defBias===1?'btn-amber':'btn-slate'}" style="width:100%" onclick="App.setGp(${gp.passBias},1)">Stop Pass</button>
        </div>
      </div>`;
  }

  function renderResign() {
    setChrome("home");
    const db = Engine.db, se = db.seasons[0], ch = Engine.getTeam(se.champId);
    const mvp = Engine.getPlayer(se.mvpId), opoy = Engine.getPlayer(se.opoyId), dpoy = Engine.getPlayer(se.dpoyId), roy = Engine.getPlayer(se.royId);
    const expRows = db.expiring.map(item => {
      const p = Engine.getPlayer(item.pid);
      return `<tr><td><b>${p.pos}</b> ${plink(p.id, Engine.sname(p.name))} (${p.age})<br><small style="color:var(--muted)">Ask: $${item.askSal}M/${item.askYrs}y</small></td><td><b>${Engine.calcOvr(p)}</b> ${deltaHtml(p.ovrDelta)}</td>
        <td><button class="btn btn-xs btn-green" onclick="App.resign(${p.id})">Sign</button> <button class="btn btn-xs btn-red" onclick="App.walk(${p.id})">Walk</button></td></tr>`;
    }).join("");
    $("app").innerHTML = `
      <div class="card" style="border-top:3px solid #facc15;"><div class="card-title" style="margin-bottom:6px;">${se.season} Season Awards</div>
        <div style="font-size:12px;line-height:1.7;"><b>Gridiron Bowl:</b> ${ch.city} ${ch.name} (${se.score})<br>
          <b>MVP:</b> ${plink(mvp.id, mvp.name)} &bull; <b>OPOY:</b> ${plink(opoy.id, opoy.name)}<br>
          <b>DPOY:</b> ${plink(dpoy.id, dpoy.name)} &bull; <b>ROY:</b> ${plink(roy.id, roy.name)}<br><b>COTY:</b> ${esc(se.coty)}</div>
      </div>
      <div class="card">${squadStripHtml()}<div class="card-hdr"><span class="card-title">Expiring Contracts (Cap: $${GM.capSpace(db.userTeamId)}M)</span></div>
        <table class="tbl-stats">${expRows || "<tr><td>No expiring contracts!</td></tr>"}</table>
        <button class="btn btn-amber" style="margin-top:10px;" onclick="App.toDraft()">Proceed to ${db.season + 1} Rookie Draft</button>
      </div>`;
  }

  function renderDraft() {
    setChrome("home");
    const db = Engine.db, dr = db.draft; if (!dr) return nav("home");
    const pk = db.picks.find(x => x.id === dr.order[dr.idx]), onClock = Engine.getTeam(pk.ownerId), isUser = pk.ownerId === db.userTeamId;
    const flt = ["ALL","QB","RB","WR","TE","OL","DL","LB","DB","K"].map(x => `<button class="btn btn-xs ${draftPos===x?'btn-primary':'btn-slate'}" onclick="App.draftFilter('${x}')">${x}</button>`).join("");
    const rows = dr.pool.filter(p => draftPos === "ALL" || p.pos === draftPos).slice(0, 30).map(pr => {
      const [g, gc] = Engine.potGrade(pr.pot), est = Math.round((pr.scoutLow + pr.scoutHigh) / 2);
      return `<tr><td><b>${pr.pos}</b> <b>${esc(pr.name)}</b> <span class="badge ${gc}">${g}</span><br><small style="color:var(--muted)">${pr.college} &bull; ${pr.forty}s &bull; ${vsStarterTag(pr.pos, est)}</small></td>
        <td><b>${pr.scoutLow}-${pr.scoutHigh}</b></td><td>${isUser ? `<button class="btn btn-xs btn-green" onclick="App.draftPick(${pr.tempId})">Draft</button>` : ""}</td></tr>`;
    }).join("");
    $("app").innerHTML = `
      <div class="card" style="border-top:3px solid ${onClock.col};">
        <div class="card-hdr"><span class="card-title">${dr.year} Rookie Draft &bull; Rd ${pk.round} Pick #${dr.idx + 1}</span></div>
        <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;margin-bottom:10px;">${GameData.helmetSvg(onClock)} <span>${onClock.city} ${onClock.name} ${isUser ? "(ON THE CLOCK!)" : "On The Clock"}</span></div>
        <div class="grid2"><button class="btn btn-primary" onclick="App.simToPick()">Sim to My Pick</button><button class="btn btn-slate" onclick="App.simAllDraft()">Auto-Sim Draft</button></div>
      </div>
      <div class="card">${squadStripHtml()}<div class="card-title" style="margin-bottom:6px;">Draft Board (Scouted Ranges)</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">${flt}</div>
        <table class="tbl-stats"><tr><th style="width:60%">PROSPECT</th><th style="width:20%">SCOUT</th><th style="width:20%"></th></tr>${rows}</table>
      </div>`;
  }

  function renderLeague() {
    setChrome("standings");
    const pills = [["standings","Standings"],["schedule","Schedule"],["power","Power"],["bracket","Bracket"],["rankings","Rankings"],["leaders","Leaders"]]
      .map(([k,l]) => `<button class="tab-pill ${leagueView===k?'active':''}" onclick="App.leagueTab('${k}')">${l}</button>`).join("");
    let content = "";
    if (leagueView === "standings") content = buildStandings();
    else if (leagueView === "schedule") content = buildSchedule();
    else if (leagueView === "power") content = buildPower();
    else if (leagueView === "bracket") content = buildBracket();
    else if (leagueView === "rankings") content = buildRankings();
    else content = buildLeaders();
    $("app").innerHTML = `<div class="tabs-row">${pills}</div>${content}`;
  }

  function buildStandings() {
    const db = Engine.db;
    const renderConf = (conf, title) => {
      const seeds = new Set(Engine.getConferenceSeeds(db.season, conf).map(x => x.tid));
      const rows = Engine.getStandings(db.season, conf).map(t => `
        <tr style="${t.tid===db.userTeamId?'background:rgba(56,189,248,0.12);font-weight:800':''}">
          <td>${seeds.has(t.tid)?'*':''}${tlink(t.tid, t.abbr)} <small style="color:var(--muted)">${t.div.split(" ")[1]}</small></td>
          <td>${t.w}</td><td>${t.l}</td><td>${t.t}</td><td>${t.pf}</td><td>${t.pa}</td><td>${t.pf-t.pa>=0?'+':''}${t.pf-t.pa}</td>
        </tr>`).join("");
      return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${title} (* Playoffs)</div>
        <table class="tbl-stats"><tr><th style="width:28%">TM</th><th>W</th><th>L</th><th>T</th><th>PF</th><th>PA</th><th>DIFF</th></tr>${rows}</table></div>`;
    };
    const rec = db.games.filter(g => g.season === db.season).slice(-12).reverse().map(g => {
      const a = Engine.getTeam(g.awayId).abbr, h = Engine.getTeam(g.homeId).abbr;
      return `<tr><td>${g.isPlayoff?g.round:`Wk ${g.week}`}</td><td>${a} ${g.awayScore} @ ${h} ${g.homeScore}</td><td class="num">${g.box ? `<button class="btn btn-xs btn-slate" onclick="App.boxscore(${g.id})">Box</button>` : ""}</td></tr>`;
    }).join("");
    return renderConf("AC", "American Conference") + renderConf("NC", "National Conference") +
      `<div class="card"><div class="card-title" style="margin-bottom:6px;">Recent Games</div><table class="tbl">${rec || "<tr><td>No games yet.</td></tr>"}</table></div>`;
  }

  function buildSchedule() {
    const db = Engine.db, ut = Engine.getTeam(db.userTeamId);
    const list = db.schedule.filter(s => s.season === db.season && (s.homeId === ut.id || s.awayId === ut.id)).sort((a,b) => a.week - b.week);
    const rows = list.map(s => {
      const isHome = s.homeId === ut.id, opp = Engine.getTeam(isHome ? s.awayId : s.homeId);
      let res = `<span style="color:var(--muted)">Upcoming</span>`, boxBtn = "";
      if (s.played && s.gameId) {
        const g = db.games.find(x => x.id === s.gameId);
        if (g) {
          const myS = isHome ? g.homeScore : g.awayScore, opS = isHome ? g.awayScore : g.homeScore;
          const wl = myS > opS ? `<b style="color:#4ade80">W</b>` : (myS < opS ? `<b style="color:#f87171">L</b>` : "<b>T</b>");
          res = `${wl} ${myS}-${opS}`; if (g.box) boxBtn = `<button class="btn btn-xs btn-slate" onclick="App.boxscore(${g.id})">Box</button>`;
        }
      }
      return `<tr><td><b>${s.isPlayoff?s.round:`Wk ${s.week}`}</b></td><td>${isHome?"vs":"@"} ${tlink(opp.id, opp.abbr + " " + opp.name)}</td><td class="num">${res}</td><td class="num">${boxBtn}</td></tr>`;
    }).join("");
    return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${ut.abbr} ${db.season} Schedule</div><table class="tbl">${rows}</table></div>`;
  }

  function buildPower() {
    const rows = Engine.getPowerRankings().map(x => {
      const mv = x.delta > 0 ? `<span class="up">▲${x.delta}</span>` : (x.delta < 0 ? `<span class="dn">▼${Math.abs(x.delta)}</span>` : `<span style="color:var(--muted)">-</span>`);
      return `<tr style="${x.tid===Engine.db.userTeamId?'background:rgba(56,189,248,0.12);font-weight:800':''}">
        <td><b>#${x.rank}</b> ${mv}</td><td>${tlink(x.tid, x.city + " " + x.name)}</td><td class="num">${x.w}-${x.l}</td><td class="num">${x.pf-x.pa>=0?'+':''}${x.pf-x.pa}</td></tr>`;
    }).join("");
    return `<div class="card"><div class="card-title" style="margin-bottom:6px;">Weekly Power Rankings</div>
      <table class="tbl"><tr><th>RK</th><th>TEAM</th><th class="num">REC</th><th class="num">DIFF</th></tr>${rows}</table></div>`;
  }

  function buildBracket() {
    const db = Engine.db, yr = db.season;
    const renderRd = (wk, title) => {
      const games = db.games.filter(g => g.season === yr && g.week === wk && g.isPlayoff);
      const sched = db.schedule.filter(s => s.season === yr && s.week === wk && s.isPlayoff && !s.played);
      if (!games.length && !sched.length) return "";
      const cards = games.map(g => {
        const a = Engine.getTeam(g.awayId), h = Engine.getTeam(g.homeId), aw = g.awayScore > g.homeScore;
        return `<div class="bk-match"><div class="bk-row ${aw?'bk-win':''}"><span>${a.abbr} ${a.name}</span><span>${g.awayScore}</span></div>
          <div class="bk-row ${!aw?'bk-win':''}"><span>${h.abbr} ${h.name}</span><span>${g.homeScore}</span></div>
          <div style="text-align:right;margin-top:3px;"><button class="btn btn-xs btn-slate" onclick="App.boxscore(${g.id})">Box</button></div></div>`;
      }).join("") + sched.map(s => {
        const a = Engine.getTeam(s.awayId), h = Engine.getTeam(s.homeId);
        return `<div class="bk-match"><div class="bk-row"><span>${a.abbr} ${a.name}</span><span>-</span></div><div class="bk-row"><span>${h.abbr} ${h.name}</span><span>-</span></div></div>`;
      }).join("");
      return `<div class="card bk-round"><div class="card-title" style="margin-bottom:6px;">${title}</div>${cards}</div>`;
    };
    return renderRd(20, "Gridiron Bowl") + renderRd(19, "Conference Finals") + renderRd(18, "Conference Semifinals") ||
      `<div class="card"><div class="card-title">Playoff Picture</div><p style="color:var(--muted);margin-top:6px;">Playoffs begin after Week 17!</p></div>`;
  }

  function buildRankings() {
    const db = Engine.db, yr = db.season;
    const rows = db.teams.map(t => {
      const s = t.teamStats[yr] || Engine.emptyTeamStats(), tot = s.py + s.ry, alw = s.pya + s.rya;
      const rz = s.rzAtt ? Math.round((s.rzTd / s.rzAtt) * 100) : 0;
      return { t, pf: s.pf, pa: s.pa, tot, alw, rz };
    }).sort((a,b) => b.tot - a.tot).map((x, i) => `<tr><td>${i+1}. ${tlink(x.t.id, x.t.abbr)}</td><td>${x.tot}</td><td>${x.alw}</td><td>${x.pf}/${x.pa}</td><td>${x.rz}%</td></tr>`).join("");
    return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${yr} Team Offense &amp; Defense</div>
      <table class="tbl-stats"><tr><th>TEAM</th><th>OFF</th><th>DEF</th><th>PF/PA</th><th>RZ%</th></tr>${rows}</table></div>`;
  }

  function buildLeaders() {
    const db = Engine.db, statOf = (p) => leaderScope === "season" ? p.seasons[db.season] : p.career;
    const topList = (title, filterFn, sortKey, fmtFn) => {
      const list = db.players.map(p => ({ p, s: statOf(p) })).filter(x => x.s && filterFn(x.p, x.s)).sort((a,b) => b.s[sortKey] - a.s[sortKey]).slice(0, 8);
      const rows = list.map(({p, s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}${p.retired?' <small>(R)</small>':''}</td><td class="num">${fmtFn(s)}</td></tr>`).join("");
      return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${title}</div><table class="tbl">${rows || "<tr><td>No stats yet.</td></tr>"}</table></div>`;
    };
    return `<div class="grid2" style="margin-bottom:10px;">
        <button class="btn ${leaderScope==='season'?'btn-primary':'btn-slate'}" onclick="App.leaders('season')">${db.season} Season</button>
        <button class="btn ${leaderScope==='career'?'btn-primary':'btn-slate'}" onclick="App.leaders('career')">All-Time Career</button>
      </div>` +
      topList("Passing Yards", (p,s) => p.pos==="QB" && s.pa>0, "py", s => `${s.py}y ${s.pt}TD ${s.pi}I (${(s.py/s.pa).toFixed(1)} Y/A)`) +
      topList("Rushing Yards", (p,s) => p.pos==="RB" && s.ra>0, "ry", s => `${s.ry}y ${s.rt}TD (${(s.ry/s.ra).toFixed(1)} YPC)`) +
      topList("Receiving Yards", (p,s) => s.tgt>0, "cy", s => `${s.cy}y ${s.ct}TD (${s.rec} rec)`) +
      topList("Sacks & TFL", (p,s) => s.sk>0, "sk", s => `${s.sk}sk ${s.tfl}tfl ${s.tk}tk`);
  }

  function renderBoxScore(gid) {
    setChrome("standings");
    const g = Engine.db.games.find(x => x.id === gid); if (!g || !g.box) return nav("standings");
    const aw = Engine.getTeam(g.awayId), hm = Engine.getTeam(g.homeId), qs = g.qScores || [[0,0,0,0,0],[0,0,0,0,0]];
    const otCol = (qs[0][4] + qs[1][4] > 0);
    let teamCmp = "";
    if (g.tStats && g.tStats[aw.id] && g.tStats[hm.id]) {
      const a = g.tStats[aw.id], h = g.tStats[hm.id];
      const rzA = a.rzAtt ? `${a.rzTd}/${a.rzAtt}` : "0/0", rzH = h.rzAtt ? `${h.rzTd}/${h.rzAtt}` : "0/0";
      teamCmp = `<div class="card"><div class="card-title" style="margin-bottom:6px;">Team Stats</div>
        <table class="tbl-stats">
          <tr><th>TEAM STATS</th><th>${aw.abbr}</th><th>${hm.abbr}</th></tr>
          <tr><td>Total Yds</td><td>${a.py+a.ry}</td><td>${h.py+h.ry}</td></tr>
          <tr><td>Pass / Rush</td><td>${a.py}/${a.ry}</td><td>${h.py}/${h.ry}</td></tr>
          <tr><td>1st Downs</td><td>${a.fd}</td><td>${h.fd}</td></tr>
          <tr><td>Red Zone</td><td>${rzA}</td><td>${rzH}</td></tr>
          <tr><td>Turnovers</td><td>${a.to||0}</td><td>${h.to||0}</td></tr>
          <tr><td>Penalties</td><td>${a.pen||0}-${a.penYds||0}</td><td>${h.pen||0}-${h.penYds||0}</td></tr>
        </table></div>`;
    }

    let cards = "";
    [[aw.id, aw.abbr], [hm.id, hm.abbr]].forEach(([tid, abbr]) => {
      const tSet = new Set(Engine.getPlayers(tid).map(x => x.id));
      const tEnt = Object.entries(g.box).map(([pid, s]) => ({ p: Engine.getPlayer(Number(pid)), s })).filter(x => x.p && (x.p.teamId === tid || tSet.has(x.p.id)));
      const pass = tEnt.filter(x => x.s.pa > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td>${s.pc}/${s.pa}</td><td>${s.py}</td><td>${(s.py/s.pa).toFixed(1)}</td><td>${s.pt}/${s.pi}</td><td>${s.skt||0}</td><td>${Engine.passerRating(s).toFixed(0)}</td></tr>`).join("");
      const rush = tEnt.filter(x => x.s.ra > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td>${s.ra}</td><td>${s.ry}</td><td>${(s.ry/s.ra).toFixed(1)}</td><td>${s.rt}</td><td>${s.lry||0}</td></tr>`).join("");
      const rec = tEnt.filter(x => x.s.tgt > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td>${s.rec}/${s.tgt}</td><td>${s.cy}</td><td>${s.rec?(s.cy/s.rec).toFixed(1):'0.0'}</td><td>${s.ct}</td><td>${s.lcy||0}</td></tr>`).join("");
      const def = tEnt.filter(x => x.s.tk > 0 || x.s.di > 0 || x.s.pd > 0).sort((a,b) => (b.s.sk-a.s.sk)||(b.s.di-a.s.di)||(b.s.tk-a.s.tk)).slice(0,6)
        .map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td>${s.tk}</td><td>${s.tfl}</td><td>${s.sk}</td><td>${s.di}</td><td>${s.pd}</td></tr>`).join("");
      const kick = tEnt.filter(x => x.s.fga > 0 || x.s.xpa > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td>${s.fgm}/${s.fga}</td><td>${s.xpm}/${s.xpa}</td><td>${s.fgm*3+s.xpm}</td></tr>`).join("");

      cards += `<div class="card"><div class="card-title" style="margin-bottom:6px;">${abbr} Box Score</div>
        <table class="tbl-stats"><tr><th>PASSING</th><th>C/A</th><th>YDS</th><th>AVG</th><th>TD/I</th><th>SCK</th><th>RTG</th></tr>${pass || "<tr><td colspan='7'>-</td></tr>"}</table>
        <table class="tbl-stats"><tr><th>RUSHING</th><th>ATT</th><th>YDS</th><th>AVG</th><th>TD</th><th>LNG</th></tr>${rush || "<tr><td colspan='6'>-</td></tr>"}</table>
        <table class="tbl-stats"><tr><th>RECEIVING</th><th>R/T</th><th>YDS</th><th>AVG</th><th>TD</th><th>LNG</th></tr>${rec || "<tr><td colspan='6'>-</td></tr>"}</table>
        <table class="tbl-stats"><tr><th>DEFENSE</th><th>TK</th><th>TFL</th><th>SK</th><th>INT</th><th>PD</th></tr>${def || "<tr><td colspan='6'>-</td></tr>"}</table>
        ${kick ? `<table class="tbl-stats"><tr><th>KICKING</th><th>FG</th><th>XP</th><th>PTS</th></tr>${kick}</table>` : ""}
      </div>`;
    });

    $("app").innerHTML = `<div class="scorebug"><div class="sb-row"><div class="sb-team">${GameData.helmetSvg(aw)} ${aw.abbr} ${g.awayScore}</div><div class="sb-mid">FINAL<br>${g.season} ${g.isPlayoff?g.round:'Wk '+g.week}</div><div class="sb-team">${g.homeScore} ${hm.abbr} ${GameData.helmetSvg(hm)}</div></div>
      <table class="q-strip"><tr><th>TEAM</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th>${otCol?'<th>OT</th>':''}<th>T</th></tr>
        <tr><td>${aw.abbr}</td><td>${qs[0][0]}</td><td>${qs[0][1]}</td><td>${qs[0][2]}</td><td>${qs[0][3]}</td>${otCol?`<td>${qs[0][4]}</td>`:''}<td><b>${g.awayScore}</b></td></tr>
        <tr><td>${hm.abbr}</td><td>${qs[1][0]}</td><td>${qs[1][1]}</td><td>${qs[1][2]}</td><td>${qs[1][3]}</td>${otCol?`<td>${qs[1][4]}</td>`:''}<td><b>${g.homeScore}</b></td></tr></table></div>${teamCmp}${cards}`;
  }

  function renderTeamPage(tid) {
    setChrome("standings");
    const t = Engine.getTeam(tid), h = t.history, l = GM.getTeamLeaders(tid);
    const lHtml = [
      l.pass ? `<div><b>Pass:</b> ${plink(l.pass.id, l.pass.name)} (${l.pass.career.py}y, ${l.pass.career.pt} TD)</div>` : "",
      l.rush ? `<div><b>Rush:</b> ${plink(l.rush.id, l.rush.name)} (${l.rush.career.ry}y, ${l.rush.career.rt} TD)</div>` : "",
      l.rec  ? `<div><b>Rec:</b> ${plink(l.rec.id, l.rec.name)} (${l.rec.career.cy}y, ${l.rec.career.ct} TD)</div>` : "",
      l.sack ? `<div><b>Sacks:</b> ${plink(l.sack.id, l.sack.name)} (${l.sack.career.sk} sck)</div>` : ""
    ].join("") || "No franchise records yet.";
    const sRows = h.seasons.map(s => `<tr><td><b>${s.season}</b></td><td>${s.w}-${s.l}${s.t?'-'+s.t:''}</td><td>${s.pf}/${s.pa}</td><td>${s.finish==='CHAMP'?'<span class="badge badge-hof">CHAMP</span>':s.finish}</td></tr>`).join("");
    $("app").innerHTML = `
      <div class="card" style="border-top:3px solid ${t.col};">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">${GameData.helmetSvg(t)}<div><div style="font-size:17px;font-weight:800;">${t.city} ${t.name}</div><div style="font-size:12px;color:var(--muted);">${t.div} &bull; HC: ${esc(t.coaches.hc.name)}</div></div></div>
        <div class="grid3">
          <div class="stat-box"><div class="stat-val">${h.w}-${h.l}</div><div class="stat-lbl">ALL-TIME</div></div>
          <div class="stat-box"><div class="stat-val">${h.confTitles}</div><div class="stat-lbl">CONF TITLES</div></div>
          <div class="stat-box"><div class="stat-val" style="color:#facc15">${h.titles}</div><div class="stat-lbl">BOWL RINGS</div></div>
        </div>
      </div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Franchise All-Time Leaders</div><div style="font-size:12px;line-height:1.7;">${lHtml}</div></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Season-by-Season History</div>
        <table class="tbl-stats"><tr><th>YR</th><th>REC</th><th>PF/PA</th><th>FINISH</th></tr>${sRows || "<tr><td colspan='4'>No completed seasons yet.</td></tr>"}</table></div>`;
  }

  function renderHistory() {
    setChrome("history");
    const db = Engine.db;
    const pills = [["champs","Champions"],["allpro","All-League"],["hof","HOF & Records"],["tx","Transactions"]].map(([k,l]) =>
      `<button class="tab-pill ${histView===k?'active':''}" onclick="App.histTab('${k}')">${l}</button>`).join("");
    let content = "";
    if (histView === "champs") {
      const chRows = db.seasons.map(se => {
        const t = Engine.getTeam(se.champId), mvp = Engine.getPlayer(se.mvpId);
        return `<tr><td><b>${se.season}</b></td><td>${tlink(t.id, t.abbr + " " + t.name)} (${se.score})</td><td>${plink(mvp.id, Engine.sname(mvp.name))}</td></tr>`;
      }).join("");
      content = `<div class="card"><div class="card-title" style="margin-bottom:6px;">Gridiron Bowl Champions &amp; MVPs</div><table class="tbl"><tr><th>YR</th><th>CHAMPION</th><th>MVP</th></tr>${chRows || "<tr><td colspan='3'>No completed seasons yet.</td></tr>"}</table></div>`;
    } else if (histView === "allpro") {
      const se = db.seasons[0];
      const rows = se ? se.allLeague.map(pid => {
        const p = Engine.getPlayer(pid);
        return `<tr><td><b>${p.pos}</b></td><td>${plink(p.id, p.name)}</td><td class="num">${p.teamId ? Engine.getTeam(p.teamId).abbr : (p.retired?"RET":"FA")}</td></tr>`;
      }).join("") : "<tr><td colspan='3'>Complete a season to crown All-League 1st Team.</td></tr>";
      content = `<div class="card"><div class="card-title" style="margin-bottom:6px;">${se ? se.season + " " : ""}All-League 1st Team</div><table class="tbl">${rows}</table></div>`;
    } else if (histView === "hof") {
      const hofRows = db.players.filter(p => p.hof).sort((a,b) => b.draftYr - a.draftYr).map(p =>
        `<tr><td><span class="badge badge-hof">HOF</span> <b>${p.pos}</b></td><td>${plink(p.id, p.name)}</td><td class="num">${p.draftYr}</td></tr>`).join("");
      const rec = db.records;
      const recHtml = [
        rec.pass ? `<div><b>Pass:</b> ${plink(rec.pass.pid, Engine.getPlayer(rec.pass.pid).name)} (${rec.pass.yds}y, ${rec.pass.td}TD, ${rec.pass.season})</div>` : "",
        rec.rush ? `<div><b>Rush:</b> ${plink(rec.rush.pid, Engine.getPlayer(rec.rush.pid).name)} (${rec.rush.yds}y, ${rec.rush.td}TD, ${rec.rush.season})</div>` : "",
        rec.rec  ? `<div><b>Rec:</b> ${plink(rec.rec.pid, Engine.getPlayer(rec.rec.pid).name)} (${rec.rec.yds}y, ${rec.rec.td}TD, ${rec.rec.season})</div>` : ""
      ].join("") || "No games played yet.";
      content = `<div class="card"><div class="card-title" style="margin-bottom:6px;">Hall of Fame</div><table class="tbl">${hofRows || "<tr><td>No inductees yet.</td></tr>"}</table></div>
        <div class="card"><div class="card-title" style="margin-bottom:6px;">Single-Game Records</div><div style="font-size:12px;line-height:1.7;">${recHtml}</div></div>`;
    } else {
      const txRows = db.transactions.slice(0, 20).map(tx => {
        const p = Engine.getPlayer(tx.pid);
        return `<tr><td>${tx.season} <b>${tx.type}</b></td><td>${p ? plink(p.id, Engine.sname(p.name)) : ""}<br><small style="color:var(--muted)">${esc(tx.details)}</small></td></tr>`;
      }).join("");
      content = `<div class="card"><div class="card-title" style="margin-bottom:6px;">Transaction Log</div><table class="tbl">${txRows}</table></div>`;
    }
    $("app").innerHTML = `<div class="tabs-row">${pills}</div>${content}`;
  }

  function renderPlayer(pid) {
    setChrome("roster");
    const p = Engine.getPlayer(pid); if (!p) return nav("home");
    const tm = p.teamId ? Engine.getTeam(p.teamId).abbr : (p.hof ? "HALL OF FAME" : (p.retired ? "RETIRED" : "FREE AGENT"));
    const [pg, pc] = Engine.potGrade(p.pot);
    const meta = `${p.pos} &bull; ${tm} &bull; Age ${p.age} &bull; $${p.salary}M/${p.yearsLeft}y<br>${p.college} &bull; ${p.draftYr} (${p.draftInfo}) &bull; 40yd: ${p.forty}s`;
    const awHtml = p.awards.length ? `<div style="margin-top:6px;font-size:11px;color:#facc15;font-weight:700;">Awards: ${p.awards.join(" • ")}</div>` : "";
    const isMine = p.teamId === Engine.db.userTeamId && !p.retired;
    const gmBtns = isMine ? `<div class="grid2" style="margin-top:8px;">
      ${p.yearsLeft<=2 ? `<button class="btn btn-xs btn-green" style="width:100%" onclick="App.extend(${p.id})">Extend Contract</button>` : `<div></div>`}
      ${(!p.restructured && p.salary>=5 && p.yearsLeft>=2) ? `<button class="btn btn-xs btn-amber" style="width:100%" onclick="App.restructure(${p.id})">Restructure Cap</button>` : `<div></div>`}
    </div>` : "";

    const fmtSeasonRow = (lbl, s, isTot = false) => {
      const cls = isTot ? `class="tot-row"` : "";
      if (p.pos === "QB") {
        const cmp = s.pa ? Math.round((s.pc / s.pa) * 100) : 0;
        return `<tr ${cls}><td>${lbl}</td><td>${s.gp}</td><td>${cmp}%</td><td>${s.py}</td><td>${s.pt}/${s.pi}</td><td>${Engine.passerRating(s).toFixed(0)}</td></tr>`;
      }
      if (["RB","WR","TE"].includes(p.pos)) {
        const ypc = s.ra ? (s.ry / s.ra).toFixed(1) : "0.0";
        return `<tr ${cls}><td>${lbl}</td><td>${s.gp}</td><td>${s.ry} (${ypc})</td><td>${s.rec}</td><td>${s.cy}</td><td>${s.rt+s.ct}</td></tr>`;
      }
      return `<tr ${cls}><td>${lbl}</td><td>${s.gp}</td><td>${s.tk}</td><td>${s.tfl}</td><td>${s.sk}</td><td>${s.di}/${s.pd}</td></tr>`;
    };
    const sRows = Object.entries(p.seasons).sort((a,b) => Number(a[0]) - Number(b[0])).map(([yr, s]) => fmtSeasonRow(yr, s)).join("") + (p.career.gp > 0 ? fmtSeasonRow("CAREER", p.career, true) : "");
    const sHdr = p.pos === "QB" ? "<tr><th style='width:22%'>YR</th><th>GP</th><th>CMP</th><th>YDS</th><th>TD/I</th><th>RTG</th></tr>"
      : (["RB","WR","TE"].includes(p.pos) ? "<tr><th style='width:22%'>YR</th><th>GP</th><th>RUSH</th><th>REC</th><th>RYD</th><th>TD</th></tr>"
      : "<tr><th style='width:22%'>YR</th><th>GP</th><th>TK</th><th>TFL</th><th>SK</th><th>I/PD</th></tr>");

    const attrs = [["Speed","spd"],["Awareness","awr"],["Throw Pow","thp"],["Throw Acc","tha"],["Elusive","elu"],["Route Run","rte"],["Catching","cat"],["Run Blk","rbk"],["Pass Blk","pbk"],["Pass Rush","prs"],["Run Def","rdf"],["Tackling","tkl"],["Coverage","cov"]];
    const bars = attrs.map(([lbl, k]) => {
      const v = p.attrs[k], col = v >= 85 ? "#22c55e" : (v >= 70 ? "#3b82f6" : "#64748b");
      return `<div class="bar-row"><div class="bar-lbl"><span>${lbl}</span><b>${v}</b></div><div class="bar-wrap"><div class="bar-fill" style="width:${v}%;background:${col}"></div></div></div>`;
    }).join("");

    $("app").innerHTML = `
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;">
        <div><div style="font-size:18px;font-weight:800;">${esc(p.name)} <span class="badge ${pc}">Pot ${pg}</span></div><div style="font-size:11px;color:var(--muted);">${meta}</div></div>
        <div style="text-align:right;"><div style="font-size:24px;font-weight:900;color:var(--accent);">${Engine.calcOvr(p)}</div>${deltaHtml(p.ovrDelta)}</div>
      </div>${awHtml}${gmBtns}</div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Career Stats (Pro-Reference)</div><table class="tbl-stats">${sHdr}${sRows || "<tr><td colspan='6'>No stats yet.</td></tr>"}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:8px;">Ratings</div><div class="grid2">${bars}</div></div>`;
  }

  function renderBackup() {
    setChrome("home");
    $("app").innerHTML = `
      <div class="card"><div class="card-hdr"><span class="card-title">Backup / Restore Dynasty</span><button class="btn btn-xs btn-slate" onclick="App.nav('home')">Back</button></div>
        <p style="font-size:12px;color:var(--muted);margin-bottom:6px;">Copy your save text below to back up your league, or paste a backup and tap Restore:</p>
        <textarea id="saveText" class="save-box">${esc(Engine.exportSave())}</textarea>
        <div class="grid2"><button class="btn btn-primary" onclick="App.copySave()">Copy Save</button><button class="btn btn-amber" onclick="App.doImport()">Restore Save</button></div>
      </div>
      <div style="text-align:center;margin-top:10px;"><button class="btn btn-xs btn-red" onclick="App.reset()">Wipe &amp; Start Brand New League</button></div>`;
  }

  return {
    init() { Engine.load(); Engine.db ? nav("home") : renderSetup(); },
    nav, pickTeam(id) { Engine.createLeague(id); nav("home"); }, startGame() { Engine.startLiveGame(); nav("game"); },
    togglePreview() { previewMode = !previewMode; previewCode = null; renderGame(); },
    tapPlay(code) { const db = Engine.db, lg = db.liveGame, uidx = lg.awayId === db.userTeamId ? 0 : 1; if (previewMode && lg.poss === uidx) { previewCode = code; renderGame(); } else App.callPlay("play", code); },
    callPlay(act, code) { previewCode = null; if (act === "play") justPlayed = true; const res = Engine.playLive(act, code); if (!res) return; if (res.finished) { if (act === "sim_rest") renderBoxScore(res.gid); else { postGame = res; renderGame(); } } else renderGame(); },
    timeout() { Engine.callTimeout(); renderGame(); }, hurry() { Engine.toggleHurry(); renderGame(); }, liveStats: renderLiveStats,
    simWeek() { Engine.simWeek(); nav("home"); toast("Week simulated!"); },
    simSeason() { Engine.simSeason(); Engine.db.phase === "RESIGN" ? renderResign() : nav("standings"); toast("Season complete!"); },
    resignScreen: renderResign, resign(pid) { const r = GM.resignExpiring(pid); toast(r.msg); renderResign(); },
    walk(pid) { GM.walkExpiring(pid); toast("Released to FA."); renderResign(); }, toDraft() { GM.proceedToDraft(); renderDraft(); },
    draftScreen: renderDraft, draftFilter(p) { draftPos = p; renderDraft(); },
    draftPick(tid) { const idx = Engine.db.draft.pool.findIndex(x => x.tempId === tid); if (idx !== -1) { GM.draftPick(idx); Engine.db.phase === "DRAFT" ? renderDraft() : nav("home"); } },
    simToPick() { GM.simToUserPick(); Engine.db.phase === "DRAFT" ? renderDraft() : (toast("Draft Complete!"), nav("home")); },
    simAllDraft() { GM.simEntireDraft(); toast("Draft Complete!"); nav("home"); },
    promote(pid) { GM.promotePlayer(pid); renderRoster(); toast("Starter updated!"); },
    cut(pid) { const r = GM.cutPlayer(pid); toast(r.msg); renderRoster(); },
    fa: renderFA, sign(pid) { const r = GM.signFA(pid); toast(r.msg); if (r.ok) renderRoster(); else renderFA(faPos); },
    extend(pid) { const r = GM.extendPlayer(pid); toast(r.msg); renderPlayer(pid); },
    restructure(pid) { const r = GM.restructurePlayer(pid); toast(r.msg); renderPlayer(pid); },
    trade: renderTrade, trTeam(tid) { trTid = tid; trThP = []; trThPk = []; renderTrade(); },
    trMyP(id)  { trMyP  = trMyP.includes(id)  ? trMyP.filter(x=>x!==id)  : [...trMyP, id];  renderTrade(); },
    trMyPk(id) { trMyPk = trMyPk.includes(id) ? trMyPk.filter(x=>x!==id) : [...trMyPk, id]; renderTrade(); },
    trThP(id)  { trThP  = trThP.includes(id)  ? trThP.filter(x=>x!==id)  : [...trThP, id];  renderTrade(); },
    trThPk(id) { trThPk = trThPk.includes(id) ? trThPk.filter(x=>x!==id) : [...trThPk, id]; renderTrade(); },
    execTrade() { const r = GM.proposeTrade(trMyP, trMyPk, trThP, trThPk, trTid); toast(r.msg); if (r.ok) { trMyP=[]; trMyPk=[]; trThP=[]; trThPk=[]; } renderTrade(); },
    coaches: renderCoaches, hire(role, sch) { GM.hireCoach(role, sch); toast(`Hired ${sch} coordinator!`); renderCoaches(); },
    setGp(p, d) { GM.setGameplan(p, d); toast("Gameplan updated!"); renderCoaches(); },
    leagueTab(v) { leagueView = v; renderLeague(); }, leaders(sc) { leaderScope = sc; leagueView = "leaders"; renderLeague(); },
    boxscore: renderBoxScore, team: renderTeamPage, histTab(v) { histView = v; renderHistory(); }, player: renderPlayer, backup: renderBackup,
    copySave() { const el = $("saveText"); el.select(); navigator.clipboard ? navigator.clipboard.writeText(el.value).then(()=>toast("Save copied!")) : (document.execCommand("copy"), toast("Save copied!")); },
    doImport() { const ok = Engine.importSave($("saveText").value); toast(ok ? "Save restored!" : "Invalid save data!"); if (ok) nav("home"); },
    reset() { if (confirm("Wipe current league and start fresh?")) { Engine.resetLeague(); renderSetup(); } }
  };
})();

window.addEventListener("DOMContentLoaded", () => App.init());

// === END OF app.js ===