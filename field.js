// Gridiron GM Pro V4 - 60fps 2D Canvas Field, Goalposts, FG Line, Route Previews & Actor Labels
const Field = (() => {
  let rafId = null;
  const yx = (yd, w, ez) => ez + (Math.max(-5, Math.min(105, yd)) / 100) * (w - 2 * ez);

  function base(ctx, w, h, ez, offT, defT, losYl, fdYl, weather) {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const x1 = yx(i * 10, w, ez), x2 = yx((i + 1) * 10, w, ez);
      ctx.fillStyle = i % 2 === 0 ? "#14532d" : "#166534";
      ctx.fillRect(x1, 0, x2 - x1 + 0.5, h);
    }
    ctx.fillStyle = offT.col; ctx.fillRect(0, 0, ez, h);
    ctx.fillStyle = defT.col; ctx.fillRect(w - ez, 0, ez, h);
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, ez - 1, h - 2); ctx.strokeRect(w - ez, 1, ez - 1, h - 2);

    // Goalposts in both endzones
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.2;
    [3, w - 3].forEach(gx => { ctx.beginPath(); ctx.moveTo(gx, h * 0.36); ctx.lineTo(gx, h * 0.64); ctx.stroke(); });

    ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    offT.abbr.split("").forEach((ch, idx) => ctx.fillText(ch, ez / 2, h / 2 + (idx - 1) * 12));
    defT.abbr.split("").forEach((ch, idx) => ctx.fillText(ch, w - ez / 2, h / 2 + (idx - 1) * 12));

    for (let yd = 5; yd < 100; yd += 5) {
      const x = yx(yd, w, ez), ten = yd % 10 === 0;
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
      const x = yx(yd, w, ez);
      ctx.beginPath(); ctx.moveTo(x, h * 0.37); ctx.lineTo(x, h * 0.40);
      ctx.moveTo(x, h * 0.60); ctx.lineTo(x, h * 0.63); ctx.stroke();
    }

    // Field Goal Range Line (~OPP 37 / yard 63)
    const fgx = yx(63, w, ez);
    ctx.save(); ctx.strokeStyle = "rgba(74, 222, 128, 0.55)"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(fgx, 0); ctx.lineTo(fgx, h); ctx.stroke(); ctx.restore();
    ctx.fillStyle = "rgba(74,222,128,0.85)"; ctx.font = "bold 7px sans-serif"; ctx.fillText("FG", fgx, h - 20);

    if (fdYl !== null) {
      const fx = yx(Math.min(100, fdYl), w, ez);
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, h); ctx.stroke();
    }
    const lx = yx(losYl, w, ez);
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, h); ctx.stroke();

    if (weather === "Rain") {
      ctx.strokeStyle = "rgba(147,197,253,0.45)"; ctx.lineWidth = 1;
      for (let i = 0; i < 20; i++) { const rx = Math.random() * w, ry = Math.random() * h; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 10); ctx.stroke(); }
    } else if (weather === "Snow") {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 1.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function formation(yl) {
    return {
      off: [[yl-0.8,0.50],[yl-0.8,0.44],[yl-0.8,0.56],[yl-0.8,0.38],[yl-0.8,0.62],[yl-1.2,0.68],[yl-3.8,0.50],[yl-6.2,0.50],[yl-1.0,0.14],[yl-1.0,0.86],[yl-2.0,0.27]],
      dfn: [[yl+1.0,0.42],[yl+1.0,0.48],[yl+1.0,0.54],[yl+1.0,0.60],[yl+4.2,0.38],[yl+4.2,0.50],[yl+4.2,0.64],[yl+3.5,0.14],[yl+3.5,0.86],[yl+11.5,0.32],[yl+11.5,0.68]]
    };
  }

  function drawRouteHints(ctx, w, h, ez, yl, playCode) {
    const paths = {
      inside_run:   [[[yl-6,0.50],[yl+6,0.50]]],
      outside_toss: [[[yl-6,0.50],[yl-4,0.75],[yl+10,0.82]]],
      qb_sneak:     [[[yl-3.5,0.50],[yl+2.5,0.50]]],
      qb_kneel:     [[[yl-3.5,0.50],[yl-1,0.50]]],
      screen_pass:  [[[yl-6,0.50],[yl-2,0.76],[yl+8,0.80]], [[yl-1,0.14],[yl+8,0.14]]],
      quick_slant:  [[[yl-1,0.14],[yl+4,0.14],[yl+10,0.36]], [[yl-1,0.86],[yl+4,0.86],[yl+10,0.64]]],
      med_cross:    [[[yl-1,0.14],[yl+9,0.14],[yl+18,0.68]], [[yl-1,0.86],[yl+7,0.86],[yl+16,0.32]]],
      pa_bootleg:   [[[yl-3.8,0.50],[yl-5,0.68],[yl+1,0.74]], [[yl-1.2,0.68],[yl+12,0.40],[yl+22,0.22]]],
      deep_post:    [[[yl-1,0.14],[yl+14,0.14],[yl+32,0.42]], [[yl-1,0.86],[yl+28,0.86]]],
      flea_flicker: [[[yl-6,0.50],[yl-3.8,0.50]], [[yl-1,0.14],[yl+18,0.14],[yl+38,0.38]], [[yl-1,0.86],[yl+34,0.82]]],
      hail_mary:    [[[yl-1,0.14],[yl+40,0.22]], [[yl-1,0.86],[yl+40,0.78]], [[yl-2,0.27],[yl+38,0.50]]],
      fake_punt:    [[[yl-6,0.50],[yl+12,0.25]]]
    };
    const list = paths[playCode]; if (!list) return;
    ctx.save(); ctx.strokeStyle = "rgba(250, 204, 21, 0.88)"; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    list.forEach(pts => {
      ctx.beginPath();
      pts.forEach(([yd, yp], i) => { const x = yx(yd, w, ez), y = yp * h; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    });
    ctx.restore();
  }

  const dot = (ctx, x, y, fill, stroke, r = 4.5) => {
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };

  const ball = (ctx, x, y) => {
    ctx.fillStyle = "#92400e"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(x, y, 6.5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 2.5, y); ctx.lineTo(x + 2.5, y); ctx.stroke();
  };

  function actorTag(ctx, x, y, name) {
    if (!name) return;
    ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center";
    const tw = ctx.measureText(name).width + 8, lx = Math.max(tw / 2 + 4, Math.min(ctx.canvas.clientWidth - tw / 2 - 4, x));
    const ly = y > 35 ? y - 13 : y + 14;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 7, tw, 13, 4); ctx.fill();
    ctx.fillStyle = "#facc15"; ctx.fillText(name, lx, ly);
  }

  function banner(ctx, w, anim) {
    if (!anim || !anim.banner) return;
    const o = anim.outcome;
    const bg = (o === "td" || o === "good") ? "#16a34a" : (["int","fum","sack","safety","miss"].includes(o) ? "#dc2626" : (o === "fd" ? "#2563eb" : (o === "pen" ? "#ca8a04" : "#0f172a")));
    const bw = Math.min(w - 30, 210), x = (w - bw) / 2;
    ctx.fillStyle = bg; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x, 6, bw, 22, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(anim.banner, w / 2, 17);
  }

  function presnap(ctx, w, h, lg, anim, previewCode) {
    const ez = Math.max(24, Math.floor(w * 0.075));
    const offT = Engine.getTeam(lg.poss === 0 ? lg.awayId : lg.homeId), defT = Engine.getTeam(lg.poss === 0 ? lg.homeId : lg.awayId);
    base(ctx, w, h, ez, offT, defT, lg.yl, lg.yl + lg.toGo, lg.weather);
    if (previewCode) drawRouteHints(ctx, w, h, ez, lg.yl, previewCode);
    const f = formation(lg.yl), defCol = defT.sec === offT.col ? "#f8fafc" : defT.sec;
    f.off.forEach(([yd, yp]) => dot(ctx, yx(yd, w, ez), yp * h, offT.col, "#fff"));
    f.dfn.forEach(([yd, yp]) => dot(ctx, yx(yd, w, ez), yp * h, defCol, "#090e1a"));
    ball(ctx, yx(lg.yl - 0.5, w, ez), h * 0.5);
    if (anim && !previewCode) banner(ctx, w, anim);
  }

  function frame(ctx, w, h, lg, anim, t) {
    const ez = Math.max(24, Math.floor(w * 0.075));
    const offT = Engine.getTeam(anim.poss === 0 ? lg.awayId : lg.homeId), defT = Engine.getTeam(anim.poss === 0 ? lg.homeId : lg.awayId);
    const sYl = anim.startYl, eYl = anim.endYl, pt = anim.type;
    base(ctx, w, h, ez, offT, defT, sYl, null, lg.weather);
    drawRouteHints(ctx, w, h, ez, sYl, anim.offPlay);
    const f = formation(sYl), defCol = defT.sec === offT.col ? "#f8fafc" : defT.sec;
    const ty = { WR1:0.18, WR2:0.82, WR3:0.30, TE:0.65, RB:0.72, QB:0.50 }[anim.role] || 0.25;

    f.off.forEach(([yd, yp], i) => {
      let nyd = yd, nyp = yp;
      if (i < 5) nyd = yd + t * (pt === "run" ? 1.2 : -0.8);
      else if (i === 6) { nyd = yd - Math.min(1, t * 2) * (pt === "pass" || pt === "sack" ? 3.2 : 0.5); if (anim.offPlay === "pa_bootleg") nyp = yp + t * 0.18; }
      else if (i === 7) {
        if (pt === "run" && anim.offPlay !== "qb_sneak" && anim.offPlay !== "qb_kneel") { nyd = sYl + (eYl - sYl) * t; nyp = 0.50 + (anim.offPlay === "outside_toss" ? 0.28 : 0.04) * t; }
        else if (anim.offPlay === "screen_pass") { nyd = sYl + (eYl - sYl) * t; nyp = 0.50 + (ty - 0.50) * t; }
      } else if (i >= 8) { nyd = yd + Math.max(4, eYl - sYl) * t; if (i === 8) nyp += 0.08 * t; else if (i === 9) nyp -= 0.08 * t; }
      dot(ctx, yx(nyd, w, ez), nyp * h, offT.col, "#fff");
    });

    f.dfn.forEach(([yd, yp], i) => {
      let nyd = yd, nyp = yp;
      if (pt === "sack" && i === 0) { nyd = sYl + (eYl - sYl) * t; nyp = 0.50; }
      else if (pt === "pass" || pt === "run") { nyd = yd + (eYl - yd) * 0.65 * t; nyp = yp + ((pt === "pass" ? ty : 0.50) - yp) * 0.45 * t; }
      dot(ctx, yx(nyd, w, ez), nyp * h, defCol, "#090e1a");
    });

    let bx, by;
    if (pt === "pass") {
      const qx = yx(sYl - 5.5, w, ez), tx = yx(eYl, w, ez);
      bx = qx + (tx - qx) * t; by = (0.50 * h) + ((ty - 0.50) * h * t) - 26 * (4 * t * (1 - t));
    } else if (pt === "kick") {
      bx = yx(sYl + (eYl - sYl) * t, w, ez); by = 0.50 * h - 38 * (4 * t * (1 - t));
    } else if (pt === "run") {
      bx = yx(sYl + (eYl - sYl) * t, w, ez);
      by = (0.50 + (anim.offPlay === "outside_toss" ? 0.28 : (anim.offPlay === "qb_sneak" || anim.offPlay === "qb_kneel" ? 0 : 0.04)) * t) * h;
    } else if (pt === "sack") {
      bx = yx(sYl - 4 + (eYl - (sYl - 4)) * t, w, ez); by = 0.50 * h;
    } else { bx = yx(eYl, w, ez); by = 0.50 * h; }

    ball(ctx, bx, by);
    if (anim.actor && t > 0.2) actorTag(ctx, bx, by, anim.actor);
    if (t >= 0.99) banner(ctx, w, anim);
  }

  return {
    cancel() { cancelAnimationFrame(rafId); },
    draw(lg, animate, previewCode = null) {
      cancelAnimationFrame(rafId);
      const canvas = document.getElementById("fieldCanvas"); if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 340, h = canvas.clientHeight || 190;
      canvas.width = w * dpr; canvas.height = h * dpr;
      const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
      const anim = lg.lastAnim;
      if (animate && anim) {
        const start = performance.now(), dur = 580;
        const loop = (now) => {
          if (!document.getElementById("fieldCanvas")) return;
          const p = Math.min(1, (now - start) / dur);
          frame(ctx, w, h, lg, anim, 1 - Math.pow(1 - p, 3));
          if (p < 1) rafId = requestAnimationFrame(loop);
          else setTimeout(() => { if (document.getElementById("fieldCanvas")) presnap(ctx, w, h, lg, anim, null); }, 480);
        };
        rafId = requestAnimationFrame(loop);
      } else presnap(ctx, w, h, lg, anim, previewCode);
    }
  };
})();

// === END OF field.js ===