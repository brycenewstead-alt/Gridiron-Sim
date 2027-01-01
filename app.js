// Gridiron GM Pro - Mobile UI & 60fps 2D Canvas Field
const App = (() => {
  let tab = "home";
  let postGame = null;
  let justPlayed = false;
  let faPos = "ALL";
  let trTid = null, trMy = null, trTh = null;
  let leaderScope = "season";
  let rafId = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
  const plink = (pid, txt) => `<a class="plink" onclick="App.player(${pid})">${esc(txt)}</a>`;

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function setChrome(activeTab) {
    tab = activeTab;
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === activeTab));
    const db = Engine.db;
    const badge = $("top-badge");
    if (!db) { badge.textContent = "Setup"; badge.style.background = "#2b3854"; return; }
    const ut = Engine.getTeam(db.userTeamId);
    badge.textContent = `${ut.abbr} • ${db.season} Wk ${db.week}`;
    badge.style.background = ut.col;
  }

  function nav(t) {
    cancelAnimationFrame(rafId);
    postGame = null;
    if (!Engine.db) return renderSetup();
    setChrome(t);
    window.scrollTo(0, 0);
    ({ home: renderHome, game: renderGame, roster: renderRoster, standings: renderStandings, history: renderHistory })[t]();
  }

  // ============================================================================
  // 60FPS 2D ANIMATED FOOTBALL FIELD RENDERER
  // ============================================================================
  const Field = {
    draw(lg, animate) {
      cancelAnimationFrame(rafId);
      const canvas = $("fieldCanvas");
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 340, h = canvas.clientHeight || 185;
      canvas.width = w * dpr; canvas.height = h * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);

      const anim = lg.lastAnim;
      if (animate && anim) {
        const start = performance.now(), dur = 580;
        const loop = (now) => {
          if (!$("fieldCanvas")) return;
          const p = Math.min(1, (now - start) / dur);
          const ease = 1 - Math.pow(1 - p, 3);
          this.frame(ctx, w, h, lg, anim, ease);
          if (p < 1) rafId = requestAnimationFrame(loop);
          else {
            setTimeout(() => { if ($("fieldCanvas")) this.presnap(ctx, w, h, lg, anim); }, 480);
          }
        };
        rafId = requestAnimationFrame(loop);
      } else {
        this.presnap(ctx, w, h, lg, anim);
      }
    },

    yx: (yd, w, ez) => ez + (Math.max(-5, Math.min(105, yd)) / 100) * (w - 2 * ez),

    base(ctx, w, h, ez, offT, defT, losYl, fdYl, weather) {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) {
        const x1 = this.yx(i * 10, w, ez), x2 = this.yx((i + 1) * 10, w, ez);
        ctx.fillStyle = i % 2 === 0 ? "#14532d" : "#166534";
        ctx.fillRect(x1, 0, x2 - x1 + 0.5, h);
      }
      // Endzones
      ctx.fillStyle = offT.col; ctx.fillRect(0, 0, ez, h);
      ctx.fillStyle = defT.col; ctx.fillRect(w - ez, 0, ez, h);
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, ez - 1, h - 2); ctx.strokeRect(w - ez, 1, ez - 1, h - 2);

      ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      offT.abbr.split("").forEach((ch, idx) => ctx.fillText(ch, ez / 2, h / 2 + (idx - 1) * 12));
      defT.abbr.split("").forEach((ch, idx) => ctx.fillText(ch, w - ez / 2, h / 2 + (idx - 1) * 12));

      // Yard lines & hashes
      for (let yd = 5; yd < 100; yd += 5) {
        const x = this.yx(yd, w, ez), ten = yd % 10 === 0;
        ctx.strokeStyle = ten ? "rgba(220,252,231,0.55)" : "rgba(134,239,172,0.28)";
        ctx.lineWidth = yd === 50 ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        if (ten) {
          const num = String(yd <= 50 ? yd : 100 - yd);
          ctx.fillStyle = "rgba(220,252,231,0.8)"; ctx.font = "bold 9px sans-serif";
          ctx.fillText(num, x, 10); ctx.fillText(num, x, h - 10);
        }
      }
      ctx.strokeStyle = "rgba(187,247,208,0.4)"; ctx.lineWidth = 1;
      for (let yd = 2; yd < 100; yd += 2) {
        if (yd % 5 === 0) continue;
        const x = this.yx(yd, w, ez);
        ctx.beginPath(); ctx.moveTo(x, h * 0.37); ctx.lineTo(x, h * 0.40);
        ctx.moveTo(x, h * 0.60); ctx.lineTo(x, h * 0.63); ctx.stroke();
      }
      if (fdYl !== null) {
        const fx = this.yx(Math.min(100, fdYl), w, ez);
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, h); ctx.stroke();
      }
      const lx = this.yx(losYl, w, ez);
      ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, h); ctx.stroke();

      if (weather === "Rain") {
        ctx.strokeStyle = "rgba(147,197,253,0.45)"; ctx.lineWidth = 1;
        for (let i = 0; i < 20; i++) {
          const rx = Math.random() * w, ry = Math.random() * h;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 10); ctx.stroke();
        }
      } else if (weather === "Snow") {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        for (let i = 0; i < 26; i++) {
          ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 1.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    },

    formation(yl) {
      return {
        off: [[yl-0.8,0.50],[yl-0.8,0.44],[yl-0.8,0.56],[yl-0.8,0.38],[yl-0.8,0.62],[yl-1.2,0.68],[yl-3.8,0.50],[yl-6.2,0.50],[yl-1.0,0.14],[yl-1.0,0.86],[yl-2.0,0.27]],
        dfn: [[yl+1.0,0.42],[yl+1.0,0.48],[yl+1.0,0.54],[yl+1.0,0.60],[yl+4.2,0.38],[yl+4.2,0.50],[yl+4.2,0.64],[yl+3.5,0.14],[yl+3.5,0.86],[yl+11.5,0.32],[yl+11.5,0.68]]
      };
    },

    dot(ctx, x, y, fill, stroke, r = 4.5) {
      ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    },

    ball(ctx, x, y) {
      ctx.fillStyle = "#92400e"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(x, y, 6.5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 2.5, y); ctx.lineTo(x + 2.5, y); ctx.stroke();
    },

    banner(ctx, w, anim) {
      if (!anim || !anim.banner) return;
      const o = anim.outcome;
      const bg = (o === "td" || o === "good") ? "#16a34a" : (["int","fum","sack","safety","miss"].includes(o) ? "#dc2626" : (o === "fd" ? "#2563eb" : (o === "pen" ? "#ca8a04" : "#0f172a")));
      const bw = Math.min(w - 30, 210), x = (w - bw) / 2;
      ctx.fillStyle = bg; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(x, 6, bw, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(anim.banner, w / 2, 17);
    },

    presnap(ctx, w, h, lg, anim) {
      const ez = Math.max(24, Math.floor(w * 0.075));
      const offT = Engine.getTeam(lg.poss === 0 ? lg.awayId : lg.homeId);
      const defT = Engine.getTeam(lg.poss === 0 ? lg.homeId : lg.awayId);
      this.base(ctx, w, h, ez, offT, defT, lg.yl, lg.yl + lg.toGo, lg.weather);
      const f = this.formation(lg.yl);
      const defCol = defT.sec === offT.col ? "#f8fafc" : defT.sec;
      f.off.forEach(([yd, yp]) => this.dot(ctx, this.yx(yd, w, ez), yp * h, offT.col, "#fff"));
      f.dfn.forEach(([yd, yp]) => this.dot(ctx, this.yx(yd, w, ez), yp * h, defCol, "#090e1a"));
      this.ball(ctx, this.yx(lg.yl - 0.5, w, ez), h * 0.5);
      if (anim) this.banner(ctx, w, anim);
    },

    frame(ctx, w, h, lg, anim, t) {
      const ez = Math.max(24, Math.floor(w * 0.075));
      const offT = Engine.getTeam(anim.poss === 0 ? lg.awayId : lg.homeId);
      const defT = Engine.getTeam(anim.poss === 0 ? lg.homeId : lg.awayId);
      const sYl = anim.startYl, eYl = anim.endYl, pt = anim.type;
      this.base(ctx, w, h, ez, offT, defT, sYl, null, lg.weather);
      const f = this.formation(sYl);
      const defCol = defT.sec === offT.col ? "#f8fafc" : defT.sec;
      const ty = { WR1:0.18, WR2:0.82, WR3:0.30, TE:0.65, RB:0.72 }[anim.role] || 0.25;

      f.off.forEach(([yd, yp], i) => {
        let nyd = yd, nyp = yp;
        if (i < 5) nyd = yd + t * (pt === "run" ? 1.2 : -0.8);
        else if (i === 6) {
          nyd = yd - Math.min(1, t * 2) * (pt === "pass" || pt === "sack" ? 3.2 : 0.5);
          if (anim.offPlay === "pa_bootleg") nyp = yp + t * 0.18;
        } else if (i === 7) {
          if (pt === "run") { nyd = sYl + (eYl - sYl) * t; nyp = 0.50 + (anim.offPlay === "outside_toss" ? 0.28 : 0.04) * t; }
          else if (anim.offPlay === "screen_pass") { nyd = sYl + (eYl - sYl) * t; nyp = 0.50 + (ty - 0.50) * t; }
        } else if (i >= 8) {
          nyd = yd + Math.max(4, eYl - sYl) * t;
          if (i === 8) nyp += 0.08 * t; else if (i === 9) nyp -= 0.08 * t;
        }
        this.dot(ctx, this.yx(nyd, w, ez), nyp * h, offT.col, "#fff");
      });

      f.dfn.forEach(([yd, yp], i) => {
        let nyd = yd, nyp = yp;
        if (pt === "sack" && i === 0) { nyd = sYl + (eYl - sYl) * t; nyp = 0.50; }
        else if (pt === "pass" || pt === "run") { nyd = yd + (eYl - yd) * 0.65 * t; nyp = yp + ((pt === "pass" ? ty : 0.50) - yp) * 0.45 * t; }
        this.dot(ctx, this.yx(nyd, w, ez), nyp * h, defCol, "#090e1a");
      });

      if (pt === "pass") {
        const qx = this.yx(sYl - 5.5, w, ez), tx = this.yx(eYl, w, ez);
        const arc = -26 * (4 * t * (1 - t));
        this.ball(ctx, qx + (tx - qx) * t, (0.50 * h) + ((ty - 0.50) * h * t) + arc);
      } else if (pt === "kick") {
        this.ball(ctx, this.yx(sYl + (eYl - sYl) * t, w, ez), 0.50 * h - 38 * (4 * t * (1 - t)));
      } else if (pt === "run") {
        const nyd = sYl + (eYl - sYl) * t, nyp = 0.50 + (anim.offPlay === "outside_toss" ? 0.28 : 0.04) * t;
        this.ball(ctx, this.yx(nyd, w, ez), nyp * h);
      } else if (pt === "sack") {
        this.ball(ctx, this.yx(sYl - 4 + (eYl - (sYl - 4)) * t, w, ez), 0.50 * h);
      } else {
        this.ball(ctx, this.yx(eYl, w, ez), 0.50 * h);
      }
      if (t >= 0.99) this.banner(ctx, w, anim);
    }
  };

  // ============================================================================
  // SCREENS
  // ============================================================================
  function renderSetup() {
    setChrome("home");
    const btns = Engine.FRANCHISES.map(f => `
      <button class="btn" style="background:${f.col};margin-bottom:7px;align-items:flex-start;text-align:left;" onclick="App.pickTeam(${f.id})">
        <span>${f.city} ${f.name} (${f.abbr})</span>
        <small style="opacity:0.85;font-weight:500;">Style: ${f.style}</small>
      </button>`).join("");
    $("app").innerHTML = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Choose Your Franchise (2027)</div>${btns}</div>`;
  }

  function renderHome() {
    const db = Engine.db, ut = Engine.getTeam(db.userTeamId);
    const stand = Engine.getStandings(db.season), rec = stand.find(x => x.tid === ut.id), rank = stand.indexOf(rec) + 1;
    const inj = Engine.getPlayers(ut.id).filter(p => p.injWks > 0);
    const injHtml = inj.length ? `<div style="margin-top:8px;font-size:11px;color:#f87171;font-weight:700;">Injury Report: ${inj.map(p => `${Engine.sname(p.name)} (${p.pos} ${p.injWks}w)`).join(", ")}</div>` : "";

    let actionCard = "";
    if (db.phase === "OFFSEASON") {
      const se = db.seasons[0], ch = Engine.getTeam(se.champId), mvp = Engine.getPlayer(se.mvpId);
      actionCard = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${db.season} Season Complete</div>
        <p style="margin-bottom:4px;">Champion: <b style="color:#fbbf24;">${ch.city} ${ch.name}</b></p>
        <p style="margin-bottom:12px;">Season MVP: ${plink(mvp.id, mvp.name)}</p>
        <button class="btn btn-green" onclick="App.offseason()">Run Aging, Retirements & Rookie Draft</button></div>`;
    } else {
      const wkLbl = db.phase === "REG_SEASON" ? `Week ${db.week}` : (db.week === 15 ? "Semifinals" : "Championship Bowl");
      const nm = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === ut.id || s.awayId === ut.id));
      let playBtn = `<p style="color:var(--muted);margin-bottom:10px;">Your team missed the playoffs.</p>`;
      if (db.liveGame) playBtn = `<button class="btn btn-green" style="margin-bottom:8px;" onclick="App.nav('game')">Resume Live Game (Call Plays)</button>`;
      else if (nm) {
        const aw = Engine.getTeam(nm.awayId), hm = Engine.getTeam(nm.homeId);
        playBtn = `<div style="margin-bottom:10px;font-size:15px;font-weight:700;">Next: ${aw.abbr} (${aw.name}) @ ${hm.abbr} (${hm.name})</div>
          <button class="btn btn-green" style="margin-bottom:8px;" onclick="App.startGame()">Play Live Game (Call Plays)</button>`;
      }
      actionCard = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${db.season} &bull; ${wkLbl}</div>${playBtn}
        <div class="grid2"><button class="btn btn-primary" onclick="App.simWeek()">Sim Week</button><button class="btn btn-amber" onclick="App.simSeason()">Sim Rest of Yr</button></div></div>`;
    }

    $("app").innerHTML = `
      <div class="card" style="border-top:3px solid ${ut.col};">
        <div class="card-title" style="margin-bottom:8px;">${ut.city} ${ut.name}</div>
        <div class="grid3">
          <div class="stat-box"><div class="stat-val">${rec.w}-${rec.l}${rec.t?'-'+rec.t:''}</div><div class="stat-lbl">RECORD</div></div>
          <div class="stat-box"><div class="stat-val">#${rank}</div><div class="stat-lbl">RANK</div></div>
          <div class="stat-box"><div class="stat-val">${rec.pf-rec.pa >= 0 ? '+' : ''}${rec.pf-rec.pa}</div><div class="stat-lbl">DIFF</div></div>
        </div>${injHtml}
      </div>
      ${actionCard}
      <div class="card"><div class="card-title" style="margin-bottom:8px;">Front Office</div>
        <div class="grid2">
          <button class="btn btn-slate" onclick="App.nav('roster')">Depth Chart</button>
          <button class="btn btn-slate" onclick="App.fa('ALL')">Free Agency</button>
          <button class="btn btn-slate" onclick="App.trade()">Trade Machine</button>
          <button class="btn btn-slate" onclick="App.leaders('season')">Stat Leaders</button>
        </div>
      </div>
      <div style="text-align:center;margin-top:16px;"><button class="btn btn-xs btn-slate" onclick="App.reset()">Reset Franchise</button></div>`;
  }

  function renderGame() {
    const db = Engine.db, lg = postGame ? postGame.lg : db.liveGame, postGid = postGame ? postGame.gid : null;
    if (!lg) {
      const m = db.schedule.find(s => s.season === db.season && s.week === db.week && !s.played && (s.homeId === db.userTeamId || s.awayId === db.userTeamId));
      $("app").innerHTML = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Game Day</div>
        ${m ? `<button class="btn btn-green" onclick="App.startGame()">Kickoff Live Game</button>` : `<p style="color:var(--muted);">No live game scheduled for your team this week.</p>`}</div>`;
      return;
    }

    const aw = Engine.getTeam(lg.awayId), hm = Engine.getTeam(lg.homeId);
    const uidx = lg.awayId === db.userTeamId ? 0 : 1, onOff = lg.poss === uidx;
    const qStr = lg.quarter <= 4 ? `Q${lg.quarter}` : `OT${lg.quarter - 4}`;
    const toA = "●".repeat(lg.timeouts[0]) + "○".repeat(3 - lg.timeouts[0]);
    const toH = "●".repeat(lg.timeouts[1]) + "○".repeat(3 - lg.timeouts[1]);
    const sit = lg.patPending ? "PAT / 2-PT" : `${lg.down} & ${lg.toGo} @ ${Engine.fmtYl(lg.yl)}`;

    let controls = "";
    if (postGid) {
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">Final Whistle</div>
        <button class="btn btn-green" onclick="App.boxscore(${postGid})">View Final Box Score</button></div>`;
    } else if (lg.patPending) {
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${onOff ? "Extra Point / 2-Pt Decision" : "Defend Point After"}</div>
        <div class="grid2">${onOff ? `
          <button class="btn btn-primary play-btn" onclick="App.callPlay('play','xp')"><span class="play-name">Kick XP (+1)</span><span class="play-desc">~94% Safe Kick</span></button>
          <button class="btn btn-amber play-btn" onclick="App.callPlay('play','two_pt')"><span class="play-name">Go For 2 (+2)</span><span class="play-desc">~48% Power Run</span></button>` : `
          <button class="btn btn-red play-btn" onclick="App.callPlay('play','goal_line')"><span class="play-name">Goal Line D</span><span class="play-desc">Stop 2-Pt Run</span></button>
          <button class="btn btn-slate play-btn" onclick="App.callPlay('play','balanced')"><span class="play-name">Base Cover</span><span class="play-desc">Standard Look</span></button>`}
        </div></div>`;
    } else {
      const offPlays = [
        ["Inside Run","Safe • Burns Clock","inside_run","btn-green"], ["Outside Toss","Speed • Big Play/Risk","outside_toss","btn-green"],
        ["QB Sneak","Short Yd / Goal Line","qb_sneak","btn-green"], ["HB Screen","Destroys Blitz","screen_pass","btn-primary"],
        ["Quick Slant","Fast • Beats Blitz","quick_slant","btn-primary"], ["Med Crossers","8-16y • Beats Cover 2","med_cross","btn-primary"],
        ["PA Bootleg","10-21y • Beats Box","pa_bootleg","btn-amber"], ["Deep Post","18-36y • Beats Man","deep_post","btn-amber"],
        ["Hail Mary","Desperation Bomb","hail_mary","btn-red"], ["Field Goal","Kick 3 Points","fg","btn-slate"]
      ];
      const defPlays = [
        ["Goal Line","Stops Sneak/Run","goal_line","btn-red"], ["Stuff Run","8-Man Box","stuff_run","btn-red"],
        ["Base Nickel","Balanced Coverage","balanced","btn-slate"], ["Cover 2","Stops Short/Screen","cover_2","btn-primary"],
        ["Cover 3","Stops Deep Passes","cover_3","btn-primary"], ["Man Press","Tight on Slants","man_press","btn-primary"],
        ["QB Spy","Stops Boot/Screen","qb_spy","btn-amber"], ["Zone Blitz","High Sack / Big Risk","zone_blitz","btn-amber"]
      ];
      const pBtns = (onOff ? offPlays : defPlays).map(([n,d,c,cls]) =>
        `<button class="btn ${cls} play-btn" onclick="App.callPlay('play','${c}')"><span class="play-name">${n}</span><span class="play-desc">${d}</span></button>`
      ).join("");
      const utilRow = onOff
        ? `<div class="grid2" style="margin-top:8px;"><button class="btn btn-slate btn-sm" style="width:100%" onclick="App.callPlay('play','punt')">Punt Ball</button><button class="btn btn-slate btn-sm" style="width:100%" onclick="App.callPlay('sim_drive')">Sim Drive</button></div>`
        : `<button class="btn btn-slate btn-sm" style="width:100%;margin-top:8px;" onclick="App.callPlay('sim_def')">Sim Defense (Get Ball Back)</button>`;
      const toLeft = lg.timeouts[uidx];
      controls = `<div class="card"><div class="card-title" style="margin-bottom:8px;">${onOff ? "Offensive Playbook" : "Defensive Playbook"}</div>
        <div class="grid2">${pBtns}</div>${utilRow}
        <div class="grid3" style="margin-top:8px;">
          <button class="btn btn-xs ${toLeft>0?'btn-amber':'btn-slate'}" style="width:100%;padding:7px" onclick="App.timeout()">Timeout (${toLeft})</button>
          <button class="btn btn-xs ${lg.hurryUp?'btn-primary':'btn-slate'}" style="width:100%;padding:7px" onclick="App.hurry()">Hurry: ${lg.hurryUp?'ON':'OFF'}</button>
          <button class="btn btn-xs btn-slate" style="width:100%;padding:7px" onclick="App.liveStats()">Live Stats</button>
        </div></div>`;
    }

    const logHtml = lg.log.map(m => {
      const cls = (m.includes("TD") || m.includes("2-PT CONVERSION GOOD")) ? "log-td" : (["INTERCEPTED","FUMBLES","TURNOVER","SAFETY","INJURY"].some(x => m.includes(x)) ? "log-to" : (["FG GOOD","TWO-MINUTE","PENALTY"].some(x => m.includes(x)) ? "log-fg" : ""));
      return `<div class="log-line ${cls}">${esc(m)}</div>`;
    }).join("");

    $("app").innerHTML = `
      <div class="scorebug">
        <div class="sb-row">
          <div class="sb-team">${lg.poss===0?'<span style="color:#fbbf24">&#9654;</span>':''}${aw.abbr} ${lg.scores[0]}</div>
          <div class="sb-mid">${qStr} &bull; ${Engine.fmtClk(lg.clock)}<br><small>${lg.weather}</small></div>
          <div class="sb-team">${lg.scores[1]} ${hm.abbr}${lg.poss===1?'<span style="color:#fbbf24">&#9664;</span>':''}</div>
        </div>
        <div class="sb-sub"><span class="to-dots">${toA}</span><span>${lg.poss===0?aw.abbr:hm.abbr} &bull; ${sit}</span><span class="to-dots">${toH}</span></div>
        <canvas id="fieldCanvas"></canvas>
      </div>
      ${controls}
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Play-by-Play</div>
        <div class="log-box">${logHtml}</div>
        ${!postGid ? `<button class="btn btn-slate btn-sm" style="width:100%;margin-top:8px;" onclick="App.callPlay('sim_rest')">Sim Rest of Game</button>` : ""}
      </div>`;

    const doAnim = justPlayed; justPlayed = false;
    Field.draw(lg, doAnim);
  }

  function renderLiveStats() {
    const lg = Engine.db.liveGame;
    if (!lg) return nav("game");
    let html = `<div class="card"><button class="btn btn-green" onclick="App.nav('game')">Back to Play Calling</button></div>`;
    [lg.awayId, lg.homeId].forEach(tid => {
      const t = Engine.getTeam(tid), ps = Engine.getPlayers(tid);
      let lines = "";
      ps.forEach(p => {
        const s = lg.gstats[p.id]; if (!s) return;
        if (s.pa > 0) lines += `<div><b>QB ${esc(Engine.sname(p.name))}</b>: ${s.pc}/${s.pa} ${s.py}y ${s.pt}T ${s.pi}I</div>`;
        if (s.ra > 0) lines += `<div><b>${p.pos} ${esc(Engine.sname(p.name))}</b>: ${s.ra}c ${s.ry}y ${s.rt}TD</div>`;
        if (s.tgt > 0) lines += `<div><b>${p.pos} ${esc(Engine.sname(p.name))}</b>: ${s.rec}/${s.tgt}r ${s.cy}y ${s.ct}TD</div>`;
      });
      html += `<div class="card"><div class="card-title" style="margin-bottom:6px;">${t.abbr} Live Stats</div><div style="font-size:12px;line-height:1.6;">${lines || "No stats yet."}</div></div>`;
    });
    $("app").innerHTML = html;
  }

  function renderRoster() {
    const db = Engine.db, ut = Engine.getTeam(db.userTeamId), ps = Engine.getPlayers(ut.id);
    const cnt = {}; ps.forEach(p => cnt[p.pos] = (cnt[p.pos] || 0) + 1);
    const rows = ps.map(p => {
      const role = p.depth > 1 ? `<button class="btn btn-xs btn-primary" onclick="App.promote(${p.id})">#1</button>` : `<span class="badge badge-str">STR</span>`;
      const cut = cnt[p.pos] > Engine.MIN_POS[p.pos] ? `<button class="btn btn-xs btn-red" onclick="App.cut(${p.id})">Cut</button>` : "";
      const inj = p.injWks > 0 ? ` <span class="badge badge-inj">INJ ${p.injWks}w</span>` : "";
      return `<tr><td><b>${p.pos}</b></td><td>${plink(p.id, Engine.sname(p.name))} <small style="color:var(--muted)">(${p.age})</small>${inj}</td><td class="num"><b>${Engine.calcOvr(p)}</b></td><td class="num">${role} ${cut}</td></tr>`;
    }).join("");
    $("app").innerHTML = `<div class="card">
      <div class="card-hdr"><span class="card-title">${ut.abbr} Roster (${ps.length}/${Engine.MAX_ROSTER})</span>
        <div style="display:flex;gap:6px;"><button class="btn btn-xs btn-green" onclick="App.fa('ALL')">+ FA</button><button class="btn btn-xs btn-amber" onclick="App.trade()">Trade</button></div>
      </div>
      <table class="tbl"><tr><th>POS</th><th>PLAYER</th><th class="num">OVR</th><th class="num">ROLE</th></tr>${rows}</table></div>`;
  }

  function renderFA(posF = "ALL") {
    faPos = posF; setChrome("roster");
    const db = Engine.db, rcnt = Engine.getPlayers(db.userTeamId).length;
    const fas = db.players.filter(p => p.teamId === null && !p.retired && (posF === "ALL" || p.pos === posF)).sort((a,b) => Engine.calcOvr(b) - Engine.calcOvr(a));
    const flt = ["ALL","QB","RB","WR","TE","OL","DL","LB","DB","K"].map(x => `<button class="btn btn-xs ${posF===x?'btn-primary':'btn-slate'}" onclick="App.fa('${x}')">${x}</button>`).join("");
    const rows = fas.slice(0, 25).map(p => `<tr><td><b>${p.pos}</b></td><td>${plink(p.id, p.name)} (${p.age})</td><td class="num"><b>${Engine.calcOvr(p)}</b></td><td class="num">${rcnt < Engine.MAX_ROSTER ? `<button class="btn btn-xs btn-green" onclick="App.sign(${p.id})">Sign</button>` : ""}</td></tr>`).join("");
    $("app").innerHTML = `<div class="card"><div class="card-hdr"><span class="card-title">Free Agency (${rcnt}/${Engine.MAX_ROSTER})</span><button class="btn btn-xs btn-slate" onclick="App.nav('roster')">Back</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">${flt}</div>
      <table class="tbl"><tr><th>POS</th><th>PLAYER</th><th class="num">OVR</th><th></th></tr>${rows}</table></div>`;
  }

  function renderTrade() {
    setChrome("roster");
    const db = Engine.db, others = db.teams.filter(t => t.id !== db.userTeamId);
    if (!trTid || trTid === db.userTeamId) trTid = others[0].id;
    const tBtns = others.map(t => `<button class="btn btn-xs ${trTid===t.id?'btn-primary':'btn-slate'}" onclick="App.trTeam(${t.id})">${t.abbr}</button>`).join("");
    const mp = trMy ? Engine.getPlayer(trMy) : null, tp = trTh ? Engine.getPlayer(trTh) : null;
    const myRows = Engine.getPlayers(db.userTeamId).map(p => `<tr><td><b>${p.pos}</b></td><td>${plink(p.id, Engine.sname(p.name))} (${Engine.calcOvr(p)} | V:${Engine.tradeValue(p)})</td><td class="num"><button class="btn btn-xs ${trMy===p.id?'btn-green':'btn-slate'}" onclick="App.trPickMy(${p.id})">${trMy===p.id?'PICKED':'Pick'}</button></td></tr>`).join("");
    const thRows = Engine.getPlayers(trTid).map(p => `<tr><td><b>${p.pos}</b></td><td>${plink(p.id, Engine.sname(p.name))} (${Engine.calcOvr(p)} | V:${Engine.tradeValue(p)})</td><td class="num"><button class="btn btn-xs ${trTh===p.id?'btn-primary':'btn-slate'}" onclick="App.trPickTh(${p.id})">${trTh===p.id?'PICKED':'Pick'}</button></td></tr>`).join("");

    $("app").innerHTML = `
      <div class="card"><div class="card-hdr"><span class="card-title">1. Trade Partner</span><button class="btn btn-xs btn-slate" onclick="App.nav('roster')">Back</button></div>
        <div class="grid4">${tBtns}</div></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">2. Offer</div>
        <div style="font-size:12px;margin-bottom:8px;"><b>Send:</b> ${mp ? `${mp.pos} ${mp.name} (Val ${Engine.tradeValue(mp)})` : "Pick player below"}<br><b>Get:</b> ${tp ? `${tp.pos} ${tp.name} (Val ${Engine.tradeValue(tp)})` : "Pick partner player"}</div>
        ${(mp && tp) ? `<button class="btn btn-amber" onclick="App.execTrade()">Propose Trade</button>` : ""}</div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Your Players</div><table class="tbl">${myRows}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">${Engine.getTeam(trTid).abbr} Players</div><table class="tbl">${thRows}</table></div>`;
  }

  function renderStandings() {
    const db = Engine.db, stand = Engine.getStandings(db.season);
    const srows = stand.map((t, i) => `<tr style="${t.tid===db.userTeamId?'background:rgba(56,189,248,0.12);font-weight:800':''}"><td>${i<4?'*':''}${t.abbr}</td><td class="num">${t.w}</td><td class="num">${t.l}</td><td class="num">${t.t}</td><td class="num">${t.pf}</td><td class="num">${t.pa}</td><td class="num">${t.pf-t.pa>=0?'+':''}${t.pf-t.pa}</td></tr>`).join("");
    const rec = db.games.filter(g => g.season === db.season).slice(-12).reverse().map(g => {
      const a = Engine.getTeam(g.awayId).abbr, h = Engine.getTeam(g.homeId).abbr;
      return `<tr><td>Wk ${g.week}${g.isPlayoff?'P':''}</td><td>${a} ${g.awayScore} @ ${h} ${g.homeScore}</td><td class="num">${g.box ? `<button class="btn btn-xs btn-slate" onclick="App.boxscore(${g.id})">Box</button>` : ""}</td></tr>`;
    }).join("");
    $("app").innerHTML = `
      <div class="card"><div class="card-hdr"><span class="card-title">${db.season} Standings (* Playoffs)</span><button class="btn btn-xs btn-primary" onclick="App.leaders('season')">Leaders</button></div>
        <table class="tbl"><tr><th>TM</th><th class="num">W</th><th class="num">L</th><th class="num">T</th><th class="num">PF</th><th class="num">PA</th><th class="num">DIFF</th></tr>${srows}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Recent Games</div><table class="tbl">${rec || "<tr><td>No games played yet.</td></tr>"}</table></div>`;
  }

  function renderBoxScore(gid) {
    setChrome("standings");
    const g = Engine.db.games.find(x => x.id === gid);
    if (!g || !g.box) return renderStandings();
    const aw = Engine.getTeam(g.awayId), hm = Engine.getTeam(g.homeId);
    let cards = "";
    [[aw.id, aw.abbr], [hm.id, hm.abbr]].forEach(([tid, abbr]) => {
      const entries = Object.entries(g.box).map(([pid, s]) => ({ p: Engine.getPlayer(Number(pid)), s })).filter(x => x.p && x.p.teamId === tid || (x.p && x.s && Object.values(x.s).some(v => v > 0)));
      // Filter box entries accurately by checking game roster membership or team match:
      const teamSet = new Set(Engine.getPlayers(tid).map(x => x.id));
      const tEnt = Object.entries(g.box).map(([pid, s]) => ({ p: Engine.getPlayer(Number(pid)), s })).filter(x => x.p && (x.p.teamId === tid || teamSet.has(x.p.id)));
      const pass = tEnt.filter(x => x.s.pa > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td class="num">${s.pc}/${s.pa}</td><td class="num">${s.py}</td><td class="num">${s.pt}/${s.pi}</td><td class="num">${Engine.passerRating(s).toFixed(1)}</td></tr>`).join("");
      const rush = tEnt.filter(x => x.s.ra > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td class="num">${s.ra}</td><td class="num">${s.ry}</td><td class="num">${s.rt}</td></tr>`).join("");
      const rec = tEnt.filter(x => x.s.tgt > 0).map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td class="num">${s.rec}/${s.tgt}</td><td class="num">${s.cy}</td><td class="num">${s.ct}</td></tr>`).join("");
      const def = tEnt.filter(x => x.s.tk > 0 || x.s.di > 0 || x.s.pd > 0).sort((a,b) => (b.s.sk - a.s.sk) || (b.s.di - a.s.di) || (b.s.tk - a.s.tk)).slice(0,5)
        .map(({p,s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}</td><td class="num">${s.tk}</td><td class="num">${s.tfl}</td><td class="num">${s.sk}</td><td class="num">${s.di}/${s.pd}</td></tr>`).join("");
      cards += `<div class="card"><div class="card-title" style="margin-bottom:6px;">${abbr} Box Score</div>
        <table class="tbl"><tr><th>PASS</th><th class="num">C/A</th><th class="num">YDS</th><th class="num">TD/I</th><th class="num">RTG</th></tr>${pass}</table><br>
        <table class="tbl"><tr><th>RUSH</th><th class="num">ATT</th><th class="num">YDS</th><th class="num">TD</th></tr>${rush}</table><br>
        <table class="tbl"><tr><th>REC</th><th class="num">R/T</th><th class="num">YDS</th><th class="num">TD</th></tr>${rec}</table><br>
        <table class="tbl"><tr><th>DEF</th><th class="num">TK</th><th class="num">TFL</th><th class="num">SK</th><th class="num">INT/PD</th></tr>${def}</table></div>`;
    });
    $("app").innerHTML = `<div class="scorebug"><div class="sb-row"><div class="sb-team">${aw.abbr} ${g.awayScore}</div><div class="sb-mid">FINAL<br>${g.season} Wk ${g.week}</div><div class="sb-team">${g.homeScore} ${hm.abbr}</div></div></div>${cards}`;
  }

  function renderLeaders(scope = "season") {
    leaderScope = scope; setChrome("standings");
    const db = Engine.db, statOf = (p) => scope === "season" ? p.seasons[db.season] : p.career;
    const topList = (title, filterFn, sortKey, fmtFn) => {
      const list = db.players.map(p => ({ p, s: statOf(p) })).filter(x => x.s && filterFn(x.p, x.s)).sort((a,b) => b.s[sortKey] - a.s[sortKey]).slice(0, 6);
      const rows = list.map(({p, s}) => `<tr><td>${plink(p.id, Engine.sname(p.name))}${p.retired?' <small>(R)</small>':''}</td><td class="num">${fmtFn(s)}</td></tr>`).join("");
      return `<div class="card"><div class="card-title" style="margin-bottom:6px;">${title}</div><table class="tbl">${rows || "<tr><td>No stats yet.</td></tr>"}</table></div>`;
    };
    $("app").innerHTML = `
      <div class="grid2" style="margin-bottom:10px;">
        <button class="btn ${scope==='season'?'btn-primary':'btn-slate'}" onclick="App.leaders('season')">${db.season} Season</button>
        <button class="btn ${scope==='career'?'btn-primary':'btn-slate'}" onclick="App.leaders('career')">All-Time Career</button>
      </div>
      ${topList("Passing Yards", (p,s) => p.pos==="QB" && s.pa>0, "py", s => `${s.py}y ${s.pt}TD ${s.pi}I`)}
      ${topList("Rushing Yards", (p,s) => p.pos==="RB" && s.ra>0, "ry", s => `${s.ry}y ${s.rt}TD (${s.ra}c)`)}
      ${topList("Receiving Yards", (p,s) => s.tgt>0, "cy", s => `${s.cy}y ${s.ct}TD (${s.rec}r)`)}
      ${topList("Sacks & TFL", (p,s) => s.sk>0, "sk", s => `${s.sk}sk ${s.tfl}tfl ${s.tk}tk`)}`;
  }

  function renderHistory() {
    const db = Engine.db;
    const chRows = db.seasons.map(se => {
      const t = Engine.getTeam(se.champId), mvp = Engine.getPlayer(se.mvpId);
      return `<tr><td><b>${se.season}</b></td><td>${t.abbr} ${t.name}</td><td>${plink(mvp.id, Engine.sname(mvp.name))}</td></tr>`;
    }).join("");
    const hofRows = db.players.filter(p => p.hof).sort((a,b) => b.draftYr - a.draftYr).map(p =>
      `<tr><td><span class="badge badge-hof">HOF</span> <b>${p.pos}</b></td><td>${plink(p.id, p.name)}</td><td class="num">${p.draftYr}</td></tr>`).join("");
    const rec = db.records;
    const recHtml = [
      rec.pass ? `<div><b>Pass:</b> ${plink(rec.pass.pid, Engine.getPlayer(rec.pass.pid).name)} (${rec.pass.yds}y, ${rec.pass.td}TD, ${rec.pass.season})</div>` : "",
      rec.rush ? `<div><b>Rush:</b> ${plink(rec.rush.pid, Engine.getPlayer(rec.rush.pid).name)} (${rec.rush.yds}y, ${rec.rush.td}TD, ${rec.rush.season})</div>` : "",
      rec.rec  ? `<div><b>Rec:</b> ${plink(rec.rec.pid, Engine.getPlayer(rec.rec.pid).name)} (${rec.rec.yds}y, ${rec.rec.td}TD, ${rec.rec.season})</div>` : ""
    ].join("") || "No games played yet.";
    const txRows = db.transactions.slice(0, 12).map(tx => {
      const p = Engine.getPlayer(tx.pid);
      return `<tr><td>${tx.season} <b>${tx.type}</b></td><td>${p ? plink(p.id, Engine.sname(p.name)) : ""}<br><small style="color:var(--muted)">${esc(tx.details)}</small></td></tr>`;
    }).join("");

    $("app").innerHTML = `
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Champions &amp; MVPs</div><table class="tbl"><tr><th>YR</th><th>CHAMPION</th><th>MVP</th></tr>${chRows || "<tr><td colspan='3'>No completed seasons yet.</td></tr>"}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Hall of Fame</div><table class="tbl">${hofRows || "<tr><td>No inductees yet.</td></tr>"}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Single-Game Records</div><div style="font-size:12px;line-height:1.7;">${recHtml}</div></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Recent Transactions</div><table class="tbl">${txRows}</table></div>`;
  }

  function renderPlayer(pid) {
    setChrome("roster");
    const p = Engine.getPlayer(pid);
    if (!p) return nav("home");
    const tm = p.teamId ? Engine.getTeam(p.teamId).abbr : (p.hof ? "HALL OF FAME" : (p.retired ? "RETIRED" : "FREE AGENT"));
    const mvps = Engine.db.seasons.filter(s => s.mvpId === p.id).map(s => s.season);
    const meta = `${p.pos} &bull; ${tm} &bull; Age ${p.age} &bull; Draft ${p.draftYr}` + (mvps.length ? ` &bull; MVP: ${mvps.join(",")}` : "") + (p.injWks > 0 ? ` &bull; <span style="color:#f87171">INJ ${p.injWks}w</span>` : "");

    const sEntries = Object.entries(p.seasons).sort((a,b) => Number(a[0]) - Number(b[0]));
    const sRows = sEntries.map(([yr, s]) => {
      if (p.pos === "QB") return `<tr><td>${yr}</td><td class="num">${s.gp}</td><td class="num">${s.py}</td><td class="num">${s.pt}</td><td class="num">${s.pi}</td></tr>`;
      if (["RB","WR","TE"].includes(p.pos)) return `<tr><td>${yr}</td><td class="num">${s.gp}</td><td class="num">${s.ry}</td><td class="num">${s.rec}</td><td class="num">${s.ry+s.cy}</td><td class="num">${s.rt+s.ct}</td></tr>`;
      return `<tr><td>${yr}</td><td class="num">${s.gp}</td><td class="num">${s.tk}</td><td class="num">${s.tfl}</td><td class="num">${s.sk}</td><td class="num">${s.di}/${s.pd}</td></tr>`;
    }).join("");
    const sHdr = p.pos === "QB" ? "<tr><th>YR</th><th class='num'>GP</th><th class='num'>YDS</th><th class='num'>TD</th><th class='num'>INT</th></tr>"
      : (["RB","WR","TE"].includes(p.pos) ? "<tr><th>YR</th><th class='num'>GP</th><th class='num'>RUSH</th><th class='num'>REC</th><th class='num'>YDS</th><th class='num'>TD</th></tr>"
      : "<tr><th>YR</th><th class='num'>GP</th><th class='num'>TK</th><th class='num'>TFL</th><th class='num'>SK</th><th class='num'>I/PD</th></tr>");

    const attrs = [["Speed","spd"],["Awareness","awr"],["Throw Pow","thp"],["Throw Acc","tha"],["Elusive","elu"],["Route Run","rte"],["Catching","cat"],["Run Blk","rbk"],["Pass Blk","pbk"],["Pass Rush","prs"],["Run Def","rdf"],["Tackling","tkl"],["Coverage","cov"]];
    const bars = attrs.map(([lbl, k]) => {
      const v = p.attrs[k], col = v >= 85 ? "#22c55e" : (v >= 70 ? "#3b82f6" : "#64748b");
      return `<div class="bar-row"><div class="bar-lbl"><span>${lbl}</span><b>${v}</b></div><div class="bar-wrap"><div class="bar-fill" style="width:${v}%;background:${col}"></div></div></div>`;
    }).join("");

    $("app").innerHTML = `
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;">
        <div><div style="font-size:18px;font-weight:800;">${esc(p.name)}</div><div style="font-size:12px;color:var(--muted);">${meta}</div></div>
        <div style="font-size:24px;font-weight:900;color:var(--accent);">${Engine.calcOvr(p)}</div>
      </div></div>
      <div class="card"><div class="card-title" style="margin-bottom:6px;">Career Stats</div><table class="tbl">${sHdr}${sRows || "<tr><td colspan='5'>No stats yet.</td></tr>"}</table></div>
      <div class="card"><div class="card-title" style="margin-bottom:8px;">Ratings</div><div class="grid2">${bars}</div></div>`;
  }

  return {
    init() { Engine.load(); Engine.db ? nav("home") : renderSetup(); },
    nav,
    pickTeam(id) { Engine.createLeague(id); nav("home"); },
    startGame() { Engine.startLiveGame(); nav("game"); },
    callPlay(act, code) {
      if (act === "play") justPlayed = true;
      const res = Engine.playLive(act, code);
      if (!res) return;
      if (res.finished) {
        if (act === "sim_rest") renderBoxScore(res.gid);
        else { postGame = res; renderGame(); }
      } else renderGame();
    },
    timeout() { Engine.callTimeout(); renderGame(); },
    hurry() { Engine.toggleHurry(); renderGame(); },
    liveStats: renderLiveStats,
    simWeek() { Engine.simWeek(); nav("home"); toast("Week simulated!"); },
    simSeason() { Engine.simSeason(); nav("standings"); toast("Season complete!"); },
    offseason() { const msg = Engine.runOffseason(); nav("home"); toast(msg); },
    promote(pid) { Engine.promotePlayer(pid); renderRoster(); toast("Starter updated!"); },
    cut(pid) { if (Engine.cutPlayer(pid)) { renderRoster(); toast("Player released."); } },
    fa: renderFA,
    sign(pid) { if (Engine.signFA(pid)) { renderRoster(); toast("Signed Free Agent!"); } },
    trade: renderTrade,
    trTeam(tid) { trTid = tid; trTh = null; renderTrade(); },
    trPickMy(pid) { trMy = pid; renderTrade(); },
    trPickTh(pid) { trTh = pid; renderTrade(); },
    execTrade() { toast(Engine.proposeTrade(trMy, trTh) ? "Trade Accepted!" : "Trade Rejected!"); if (trMy && trTh) trMy = trTh = null; renderTrade(); },
    boxscore: renderBoxScore,
    leaders: renderLeaders,
    player: renderPlayer,
    reset() { if (confirm("Start a brand new franchise? Current history will be wiped.")) { Engine.resetLeague(); renderSetup(); } }
  };
})();

window.addEventListener("DOMContentLoaded", () => App.init());

// === END OF app.js ===