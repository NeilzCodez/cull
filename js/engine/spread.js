// The rod spread: catfish mode's live "set it, watch it, react" scene.
// Several rods sit in holders, each with its own bait. The clock runs fast while you watch.
// A rod taps (rod bell), then loads up: set the hook in that window. Too early pulls the bait away,
// too late and he drops it. Some taps are bait thieves that never load.
//
// main.js owns the day (clock, livewell, rules, the fight). This module owns the rods and the scene,
// and reports back through callbacks.

export const SPREAD = {
  SPEED: 1.2,        // game minutes per real second while watching (a full day is about 7.5 real minutes)
  SLOW_SPEED: 0.6,   // slow pace, for players who want more time to think
  FF_SPEED: 6,       // fast forward
  TENSE_SPEED: 0.5,  // the clock slows while a rod is tapping or loading
  BITE_SCALE: 0.45,  // overall bite rate
  WASH_SCALE: 0.15,  // how fast bait washes off while it sits
  LOAD_WINDOW: { J: 1.1, circle: 1.8 }, // seconds to react once a rod loads
};

const SMALL_BAIT = ["livers", "hotdogs", "chicken", "doctored", "crawlers", "shrimp", "stink"];

export function createSpread({ canvas, rodCount, hooks }) {
  // hooks: biteChance(cardId) -> chance per wait, cardOf(id), circle() -> bool,
  //        minute() called for each whole game minute (return false to stop),
  //        changed() when rod states change, fishOn(rod), event(text), sound
  const rods = [];
  for (let i = 0; i < rodCount; i++) rods.push(newRod(i));
  let running = false, pace = "normal", choosing = false, raf = 0, last = 0, carry = 0, target = 0;

  function newRod(i) {
    return { i, bait: null, phase: "empty", t: 0, bend: 0, jitter: 0, nextTap: 0, thief: false, msg: "" };
  }

  function hook() { return hooks.circle() ? "circle" : "J"; }

  const api = {
    rods,
    get ff() { return pace === "fast"; },
    get pace() { return pace; },
    get choosing() { return choosing; },
    get target() { return target; },
    setTarget(i) { target = i; hooks.changed(); },
    setPace(p) { pace = p; hooks.changed(); },
    // While you're picking a bait for a rod, the clock holds.
    setChoosing(on) { choosing = on; hooks.changed(); },
    setRodCount(n) { while (rods.length < n) rods.push(newRod(rods.length)); },
    toggleFF() { pace = pace === "fast" ? "normal" : "fast"; hooks.changed(); return pace === "fast"; },
    tense() { return rods.some((r) => r.phase === "taps" || r.phase === "load"); },
    anyBaited() { return rods.some((r) => r.bait); },

    // Put a bait on a rod. Returns the bait it replaced (so main can give it back), or null.
    bait(i, id) {
      const r = rods[i];
      const old = r.phase === "idle" ? r.bait : null;
      Object.assign(r, newRod(i), { bait: id, phase: "idle" });
      return old;
    },
    // Reel everything in (moving spots or heading in). Returns baits still on rods, unused.
    clear() {
      const back = rods.filter((r) => r.phase === "idle" && r.bait).map((r) => r.bait);
      for (let i = 0; i < rods.length; i++) Object.assign(rods[i], newRod(i));
      return back;
    },
    empty(r, why) {
      Object.assign(r, newRod(r.i), { msg: why ? `Empty: ${why}.` : "" });
    },

    // The player taps a rod.
    tap(i) {
      const r = rods[i];
      if (r.phase === "taps") {
        hooks.sound.miss();
        hooks.event(`Rod ${i + 1}: too early. You pulled the bait away from him.`, "early");
        if (Math.random() < 0.3) api.empty(r, "the bait came off");
        else { r.phase = "cooldown"; r.t = 1.2; r.msg = "Too early!"; }
        hooks.changed();
        return;
      }
      if (r.phase === "load") {
        const c = hooks.cardOf(r.bait);
        const hookup = Math.min(0.97, (c.hookup || 0.85) + (hook() === "circle" ? 0.1 : 0));
        if (Math.random() > hookup) {
          hooks.sound.miss();
          hooks.event(`Rod ${i + 1}: the rod loaded, but he wasn't hooked.`, "missed");
          api.empty(r, "he took the bait");
          hooks.changed();
          return;
        }
        r.phase = "fight";
        hooks.changed();
        hooks.fishOn(r);
      }
    },

    start() {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      for (const r of rods) if (r.phase === "taps" || r.phase === "load") { r.phase = "idle"; r.bend = 0; }
    },
    get running() { return running; },
    draw,
  };

  function tick(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (running) raf = requestAnimationFrame(tick);
  }

  function update(dt) {
    if (!api.anyBaited() || choosing) return; // nothing in the water, or you're picking a bait: the clock waits
    const tense = api.tense();
    if (tense && pace === "fast") { pace = "normal"; hooks.changed(); }
    const speed = tense ? SPREAD.TENSE_SPEED : pace === "fast" ? SPREAD.FF_SPEED : pace === "slow" ? SPREAD.SLOW_SPEED : SPREAD.SPEED;
    const mins = dt * speed;
    carry += mins;
    while (carry >= 1) {
      carry -= 1;
      if (hooks.minute() === false) { api.stop(); return; }
      if (!running) return;
    }

    let changed = false;
    for (const r of rods) {
      r.bend *= Math.pow(0.02, dt);
      r.jitter *= Math.pow(0.05, dt);
      const c = r.bait ? hooks.cardOf(r.bait) : null;

      if (r.phase === "idle") {
        if (Math.random() < ((c.washOff || 0) / c.minutes) * SPREAD.WASH_SCALE * mins) {
          api.empty(r, "the bait washed off");
          hooks.event(`Rod ${r.i + 1}: reeled in to check it. The bait's gone.`, "washed");
          changed = true;
          continue;
        }
        const p = Math.min(0.95, hooks.biteChance(r.bait));
        const hazard = (-Math.log(1 - p) / c.minutes) * SPREAD.BITE_SCALE;
        if (Math.random() < hazard * mins) {
          r.phase = "taps";
          r.t = 1.5 + Math.random() * 3;
          r.nextTap = 0.2;
          r.thief = Math.random() < (SMALL_BAIT.includes(r.bait) ? 0.3 : c.live ? 0.08 : 0.15);
          r.msg = "";
          changed = true;
        }
      } else if (r.phase === "taps") {
        r.t -= dt;
        r.nextTap -= dt;
        if (r.nextTap <= 0) {
          r.bend = 0.18 + Math.random() * 0.14;
          r.jitter = 1;
          r.nextTap = 0.35 + Math.random() * 0.75;
          hooks.sound.bell(r.i);
        }
        if (r.t <= 0) {
          if (r.thief) {
            if (Math.random() < 0.6) { api.empty(r, "bait thieves cleaned the hook"); hooks.event(`Rod ${r.i + 1}: the taps stopped. Bait thieves.`, "thief"); }
            else { r.phase = "idle"; r.msg = "Taps stopped. A little one."; hooks.event(`Rod ${r.i + 1}: the taps stopped.`, "thief"); }
          } else {
            r.phase = "load";
            r.t = SPREAD.LOAD_WINDOW[hook()];
            hooks.sound.load();
          }
          changed = true;
        }
      } else if (r.phase === "load") {
        r.bend = 0.85 + Math.sin(performance.now() / 60) * 0.05;
        r.t -= dt;
        if (r.t <= 0) {
          hooks.sound.miss();
          hooks.event(`Rod ${r.i + 1}: too late. He dropped it.`, "late");
          if (Math.random() < 0.5) api.empty(r, "he dropped it and took the bait");
          else { r.phase = "idle"; r.msg = "Too late."; }
          changed = true;
        }
      } else if (r.phase === "cooldown") {
        r.t -= dt;
        if (r.t <= 0) { r.phase = "idle"; r.msg = ""; changed = true; }
      }
    }
    if (changed) hooks.changed();
  }

  // ---------- Drawing ----------
  function draw() {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = performance.now() / 1000;
    const day = hooks.daylight(); // 0 = dawn, 1 = full day

    const horizon = h * 0.42;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, `rgb(${Math.round(20 + 40 * day)}, ${Math.round(32 + 70 * day)}, ${Math.round(58 + 90 * day)})`);
    sky.addColorStop(1, `rgb(${Math.round(70 + 60 * day)}, ${Math.round(60 + 70 * day)}, ${Math.round(70 + 60 * day)})`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);
    ctx.fillStyle = "#06222b";
    ctx.fillRect(0, horizon, w, h);
    ctx.fillStyle = "#0b2b22";
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let x = 0; x <= w; x += 20) ctx.lineTo(x, horizon - 10 - 8 * Math.sin(x / 70) - 5 * Math.sin(x / 23));
    ctx.lineTo(w, horizon);
    ctx.fill();
    ctx.strokeStyle = "rgba(94, 234, 212, 0.08)";
    for (let k = 0; k < 6; k++) {
      const y = h * 0.48 + k * h * 0.08;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 10) ctx.lineTo(x, y + Math.sin(x / 40 + t * 0.8 + k) * 2);
      ctx.stroke();
    }

    const n = rods.length;
    for (const r of rods) {
      const bx = w * ((r.i + 0.6) / (n + 0.2)), by = h + 4;
      const tipX = bx - w * 0.06, tipY0 = h * 0.3;
      const jit = Math.sin(t * 40) * 3 * r.jitter;
      const tipY = tipY0 + r.bend * h * 0.22 + jit;
      const midX = bx - w * 0.02, midY = (by + tipY0) / 2 + r.bend * h * 0.05;
      const loaded = r.phase === "load";
      if (r.bait) {
        ctx.strokeStyle = loaded ? "rgba(248, 113, 113, 0.9)" : "rgba(226, 232, 240, 0.5)";
        ctx.lineWidth = loaded ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(tipX + jit, tipY);
        ctx.quadraticCurveTo(tipX - w * 0.05, (tipY + h * 0.55) / 2 + (loaded ? 0 : 18), tipX - w * 0.08, h * 0.55);
        ctx.stroke();
      }
      ctx.strokeStyle = r.phase === "empty" ? "#475569" : loaded ? "#fbbf24" : r.phase === "taps" ? "#fde68a" : "#cbd5e1";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(midX, midY, tipX + jit, tipY);
      ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx - 10, h - 26, 20, 26);
      ctx.fillStyle = loaded ? "#fbbf24" : "#94a3b8";
      ctx.font = "600 13px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${r.i + 1}`, bx, h - 32);
    }
    ctx.textAlign = "left";
  }

  return api;
}
