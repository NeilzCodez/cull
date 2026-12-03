// Fight mini-game on a <canvas>. Press and hold anywhere on the canvas to reel.
// Pointer events work the same for a mouse and a finger on the iPad.
//
// Rules (first pass, all tunable):
//   Holding: you gain line, but tension climbs. Surges spike it.
//   Letting go: tension falls, but the fish takes line.
//   Tension at 100 = the line snaps. Distance at max = the fish spools you.
//   Distance at 0 = landed. Fish tire faster while you keep pressure on.

export function startFight(canvas, { fish, fight, onEnd, onTick }) {
  const ctx = canvas.getContext("2d");
  const state = {
    tension: 20,
    distance: 60,
    maxDistance: 100,
    stamina: 1,
    holding: false,
    surge: 0,
    over: false,
    paused: false,
    t: 0,
  };

  const down = (e) => { e.preventDefault(); if (state.paused) return; state.holding = true; canvas.setPointerCapture?.(e.pointerId); };
  const up = (e) => { e.preventDefault(); state.holding = false; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", up);

  let last = performance.now();
  let raf = requestAnimationFrame(loop);

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.paused) state.t += dt;
    if (!state.over && !state.paused) update(dt);
    draw();
    if (!state.over) raf = requestAnimationFrame(loop);
  }

  function update(dt) {
    const s = state;
    const pull = fight.pull * (0.4 + 0.6 * s.stamina);

    // Random surges: sharper and more often for bursty fish, fewer as the fish tires.
    if (s.surge <= 0 && Math.random() < fight.burst * s.stamina * dt * 1.2) s.surge = 0.6 + Math.random() * 0.8;
    const surging = s.surge > 0;
    if (surging) s.surge -= dt;

    if (s.holding) {
      s.tension += (10 + 28 * pull + (surging ? 55 : 0)) * (fight.tension || 1) * dt;
      s.distance -= (16 - 7 * pull) * dt;
      s.stamina -= (0.06 + 0.12 * (s.tension / 100)) * (1.15 - fight.stamina) * dt * 2;
    } else {
      s.tension -= 40 * dt;
      s.distance += (3 + 9 * pull + (surging ? 14 : 0)) * (0.3 + 0.7 * s.stamina) * dt; // tired fish take less line
      s.stamina += 0.015 * dt;
    }

    s.tension = Math.max(0, s.tension);
    onTick?.(s, dt);
    s.stamina = Math.min(1, Math.max(0, s.stamina));

    if (s.tension >= 100) return finish("snapped");
    if (s.distance >= s.maxDistance) return finish("spooled");
    if (s.distance <= 0) return finish("landed");
  }

  function finish(result) {
    state.over = true;
    cleanup();
    draw();
    onEnd?.(result);
  }

  function cleanup() {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("pointerleave", up);
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = state;

    // Water with sonar rings
    ctx.fillStyle = "#06222b";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.12)";
    const cx = w / 2, cy = h * 0.9;
    for (let r = 60; r < Math.max(w, h) * 1.2; r += 60) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + ((s.t * 30) % 60), Math.PI, 2 * Math.PI);
      ctx.stroke();
    }

    // Fish position: further away = higher up the screen, wobbling side to side
    const fy = cy - (s.distance / s.maxDistance) * (h * 0.75);
    const wob = Math.sin(s.t * (s.surge > 0 ? 14 : 4)) * (s.surge > 0 ? 40 : 18) * (0.4 + s.stamina);
    const fx = cx + wob;

    // Line, colored by tension
    const hot = s.tension > 75;
    ctx.strokeStyle = hot ? "#f87171" : s.tension > 50 ? "#fbbf24" : "#e2e8f0";
    ctx.lineWidth = hot ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + wob * 0.3, (cy + fy) / 2 + (s.tension < 15 ? 30 : 0), fx, fy);
    ctx.stroke();

    // Fish blip
    ctx.fillStyle = s.surge > 0 ? "#fbbf24" : "#5eead4";
    ctx.beginPath();
    ctx.ellipse(fx, fy, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tension meter on the left, red zone at the top
    const mx = 16, my = 16, mw = 18, mh = h - 32;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = "rgba(248,113,113,0.25)";
    ctx.fillRect(mx, my, mw, mh * 0.25);
    ctx.fillStyle = hot ? "#f87171" : "#5eead4";
    const th = (Math.min(100, s.tension) / 100) * mh;
    ctx.fillRect(mx, my + mh - th, mw, th);

    // Labels
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 13px Inter, system-ui, sans-serif";
    ctx.fillText("TENSION", mx + mw + 8, my + 12);
    ctx.textAlign = "right";
    ctx.fillText(`${fish.name}`, w - 16, 28);
    ctx.fillText(`Line out: ${Math.max(0, Math.round(s.distance))} ft`, w - 16, 48);
    ctx.fillText(`Fish energy: ${Math.round(s.stamina * 100)}%`, w - 16, 68);
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    if (!s.over) ctx.fillText(s.paused ? "Paused" : s.holding ? "Reeling..." : "Press and hold to reel", w / 2, h - 16);
    ctx.textAlign = "left";
  }

  return {
    pause() { state.paused = true; state.holding = false; },
    resume() { state.paused = false; last = performance.now(); },
    stop() {
      state.over = true;
      cancelAnimationFrame(raf);
      cleanup();
    },
  };
}
