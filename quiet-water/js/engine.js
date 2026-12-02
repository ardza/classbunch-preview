/* The "quiet" brain. No DOM in here, so it can be tested on its own.
   Rules (mirroring how a Shy-Safari-style monitor behaves):
   - first term after 10-20 quiet seconds, then about one per "pace" minutes of quiet
   - a very short blip over the goal (~0.15 s) is ignored; a real crossing starts flee right away
   - when too loud: scene clouds over, nothing new arrives; mode 'flee' = terms run off
     (the first one immediately, then a few more every 5 s); mode 'pause' = terms hold still, nothing removed
   - scene clears within ~3 s of quiet again                                         */
(function () {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const HOLD_JUST_OVER = 0.15, HOLD_MUCH_LOUDER = 0.15; // ~150ms debounce; a real crossing flees right away
  const MUCH_LOUDER_BY = 22;                         // meter points over the goal that count as "much louder"
  const CALM_NEEDED = 1.5;                           // seconds under the goal before the scene starts to clear
  const CLEAR_SECONDS = 1.4;                         // cloud fade-out time (total ~2.9 s)
  const FLEE_FIRST = 0, FLEE_EVERY = 5, FLEE_DUR = 2.0; // first word leaves as soon as too-loud is declared

  class Engine {
    constructor() {
      this.state = { present: [], clock: 0, nextAt: rnd(10, 20), arrived: 0, first: true };
      this.tooLoud = false; this.loudScore = 0; this.calm = 0; this.cloud = 0;
      this.fleeClock = 0; this.fleeStage = 0;
      this.now = 0;            // simulated seconds since start (scaled by speed)
      this.animT = 0;          // scene animation clock (slows to a stop when it's loud)
      this.onArrive = null; this.onFlee = null; this.onLoud = null; this.onCalm = null;
    }
    get S() { return this.state; }
    resetScene() { this.state = { present: [], clock: 0, nextAt: rnd(10, 20), arrived: 0, first: true }; }
    resetLoud() { this.tooLoud = false; this.loudScore = 0; this.calm = 0; this.cloud = 0; this.fleeClock = 0; this.fleeStage = 0; }

    /* cfg: {goal, mode:'flee'|'pause', paceMin, chances:{common,uncommon,rare}, words:[...], collected:Set|fn, place:fn(word,present)} */
    tick(dt, level, cfg, paused) {
      this.now += dt;
      if (paused) { this.animT += dt; return; }
      const S = this.S, goal = cfg.goal;
      // ---- how loud, for how long ----
      if (level > goal) {
        const excess = level - goal;
        const need = HOLD_JUST_OVER + (HOLD_MUCH_LOUDER - HOLD_JUST_OVER) * clamp((excess - 2) / (MUCH_LOUDER_BY - 2), 0, 1);
        this.calm = 0;
        if (!this.tooLoud) {
          this.loudScore += dt / need;
          if (this.loudScore >= 1) { this.tooLoud = true; this.fleeClock = 0; this.fleeStage = 0; this.onLoud && this.onLoud(); }
        }
      } else {
        if (!this.tooLoud) this.loudScore = Math.max(0, this.loudScore - dt * 0.25);
        else { this.calm += dt; if (this.calm >= CALM_NEEDED) { this.tooLoud = false; this.loudScore = 0; this.calm = 0; this.onCalm && this.onCalm(); } }
      }
      // cloud amount eases in/out
      const target = this.tooLoud ? 1 : 0;
      if (this.cloud < target) this.cloud = Math.min(target, this.cloud + dt / 1.2);
      else if (this.cloud > target) this.cloud = Math.max(target, this.cloud - dt / CLEAR_SECONDS);
      // animation clock freezes while the scene is clouded
      this.animT += dt * (1 - 0.97 * this.cloud);

      // ---- running away: mark who leaves. Visual slide + removal happen in the render
      // loop (capped per frame) so a hitch or a throttled rAF cannot skip the animation.
      if (this.tooLoud && cfg.mode === 'flee') {
        this.fleeClock += dt;
        const mid = (typeof Scenes !== 'undefined' && Scenes.W) ? Scenes.W / 2 : 960;
        while (true) {
          const due = this.fleeStage === 0 ? FLEE_FIRST : FLEE_FIRST + this.fleeStage * FLEE_EVERY;
          if (this.fleeClock < due) break;
          const howMany = this.fleeStage === 0 ? 1 : (2 + Math.floor(Math.random() * 2));
          this.fleeStage++;
          const stay = S.present.filter(p => p.state !== 'fleeing');
          if (!stay.length) break;
          for (let k = 0; k < howMany && stay.length; k++) {
            const p = stay.splice(Math.floor(Math.random() * stay.length), 1)[0];
            p.state = 'fleeing'; p.ft = 0; p.dir = p.x < mid ? 1 : -1; this.onFlee && this.onFlee(p);
          }
        }
      }
      // ---- arrivals (only while the room is calm enough) ----
      if (!this.tooLoud) {
        S.clock += dt;
        if (S.clock >= S.nextAt) {
          const w = this.pick(cfg, S);
          if (w) {
            const pos = cfg.place(w, S.present);
            const p = { word: w, x: pos.x, y: pos.y, born: this.now, state: 'idle', phase: Math.random() * 6, ft: 0, dir: 1 };
            S.present.push(p); S.arrived++; S.first = false; this.onArrive && this.onArrive(p);
          }
          S.clock = 0; S.nextAt = cfg.paceMin * 60 * rnd(0.75, 1.25);
          if (!w) S.nextAt = Math.min(S.nextAt, 30);
        }
      }
    }
    pick(cfg, S) {
      const here = new Set(S.present.filter(p => p.state !== 'fleeing').map(p => p.word.id));
      const pool = cfg.words.filter(w => !here.has(w.id));
      if (!pool.length) return null;
      const ch = cfg.chances, tiers = ['common', 'uncommon', 'rare'];
      const have = tiers.filter(t => pool.some(w => w.rarity === t));
      let total = 0; for (const t of have) total += Math.max(0.0001, ch[t]);
      let r = Math.random() * total, tier = have[have.length - 1];
      for (const t of have) { r -= Math.max(0.0001, ch[t]); if (r <= 0) { tier = t; break; } }
      const cand = pool.filter(w => w.rarity === tier);
      const weights = cand.map(w => (cfg.seen && cfg.seen(w.id)) ? 1 : 2);   // lean towards words not met yet
      let s = weights.reduce((a, b) => a + b, 0), q = Math.random() * s;
      for (let i = 0; i < cand.length; i++) { q -= weights[i]; if (q <= 0) return cand[i]; }
      return cand[0];
    }
    /* bring out every word (Try it out) — packed so labels do not overlap */
    summon(cfg) {
      const S = this.S;
      const packed = (typeof Scenes !== 'undefined' && Scenes.placeAll) ? Scenes.placeAll(cfg.words, S.present) : null;
      if (packed) {
        for (const it of packed.placed) {
          const p = { word: it.word, x: it.x, y: it.y, born: this.now, state: 'idle', phase: Math.random() * 6, ft: 0, dir: 1 };
          S.present.push(p); S.arrived++; this.onArrive && this.onArrive(p, true);
        }
        // tighten already-present words too, so a mid-session summon stays tidy
        for (const it of packed.all) if (it.ref) { it.ref.x = it.x; it.ref.y = it.y; }
        return;
      }
      const here = new Set(S.present.filter(p => p.state !== 'fleeing').map(p => p.word.id));
      for (const w of cfg.words.filter(w => !here.has(w.id))) {
        const pos = cfg.place(w, S.present);
        const p = { word: w, x: pos.x, y: pos.y, born: this.now, state: 'idle', phase: Math.random() * 6, ft: 0, dir: 1 };
        S.present.push(p); S.arrived++; this.onArrive && this.onArrive(p, true);
      }
    }
  }
  window.Engine = Engine;
  window.EngineConst = { HOLD_JUST_OVER, HOLD_MUCH_LOUDER, CALM_NEEDED, CLEAR_SECONDS, FLEE_EVERY, FLEE_DUR, FLEE_FIRST };
})();
