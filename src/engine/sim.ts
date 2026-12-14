import { RNG } from './rng';
import type { Slot } from './roster';
import { BoostBook, EFFECT, type ActiveBoost } from './boosts';

/** Terrain arcade 5v5 (mètres). x = longueur, z = largeur. L'équipe 0 attaque vers +x. */
export const F = { hl: 17, hw: 10.5, ghw: 2.6, gh: 2.1, R: 0.11, spot: 5.5, boxD: 5, boxHW: 6 };
export const DT = 1 / 60;
export const MATCH_SECONDS = 90;
export type Phase = 'kickoff' | 'play' | 'goal' | 'penalties' | 'end';
export const ROLE_NAMES = ['GB', 'DEF', 'MG', 'MD', 'ATT'];
const BASE: [number, number][] = [[-15.6, 0], [-8.5, 0], [-3.5, -5.5], [-3.5, 5.5], [2, 0]];

export interface Player {
  i: number; team: 0 | 1; role: number; name: string; userId?: string; bot: boolean;
  x: number; z: number; vx: number; vz: number; dir: number; run: number;
  sprintT: number; sprintCd: number; tackleCd: number; noPick: number; protect: number;
  kickT: number; decideT: number; holdT: number; recvT: number; wantShot: number; wantPass: number;
  react: number; dive: number; celebrate: number; sad: number;
}
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; lastTouch: number; shot: { team: number; pid: number } | null; spin: number }

export type MatchEvents = {
  kickoff: { team: number }; whistle: { kind: 'start' | 'end' | 'restart' };
  shot: { pid: number; team: number; dist: number }; save: { pid: number; shooter: number; catch: boolean };
  goal: { team: number; pid: number; own: boolean; score: [number, number] }; miss: { pid: number }; post: { pid: number };
  pass: { from: number; to: number }; tackle: { pid: number; victim: number }; dribble: { pid: number }; intercept: { pid: number };
  cmd: { userId: string; cmd: 'shot' | 'pass' | 'sprint'; ok: boolean; pid: number };
  penalties: Record<string, never>; penalty: { team: number; pid: number; scored: boolean; tally: [number, number] };
  end: { score: [number, number]; pens?: [number, number]; winner: 0 | 1 | -1 };
  boostEnd: { boost: ActiveBoost };
};
type Emit = <K extends keyof MatchEvents>(t: K, d: MatchEvents[K]) => void;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
const angLerp = (a: number, b: number, t: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

interface Pen { kicks: [boolean[], boolean[]]; turn: 0 | 1; n: number; stage: 'setup' | 'run' | 'done'; t: number; result: 'goal' | 'miss' | null; gkSide: number; firstTeam: 0 | 1 }

export class Match {
  p: Player[] = [];
  ball: Ball = { x: 0, y: F.R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: -1, shot: null, spin: 0 };
  score: [number, number] = [0, 0];
  time = 0; phase: Phase = 'kickoff'; phaseT = 0; tick = 0;
  kickTeam: 0 | 1 = 0; pen: Pen | null = null; result: MatchEvents['end'] | null = null;
  lastGoal: MatchEvents['goal'] | null = null;
  /** 04A-BIS : bonus des cadeaux (aucun effet tant qu'aucun bonus n'est actif : le moteur reste identique). */
  boosts = new BoostBook();
  private stillT = 0; private lastDribble = 0;

  constructor(lineups: [Slot[], Slot[]], public rng = new RNG(), private emit: Emit = () => {}, public knockout = true, public duration = MATCH_SECONDS) {
    for (let t = 0 as 0 | 1; t < 2; t = (t + 1) as 0 | 1)
      lineups[t].forEach((s, role) => this.p.push({
        i: this.p.length, team: t, role, name: s.name, userId: s.userId, bot: s.bot, x: 0, z: 0, vx: 0, vz: 0, dir: t ? -Math.PI / 2 : Math.PI / 2, run: 0,
        sprintT: 0, sprintCd: 0, tackleCd: 0, noPick: 0, protect: 0, kickT: 0, decideT: 0, holdT: 0, recvT: 0, wantShot: 0, wantPass: 0, react: 0, dive: 0, celebrate: 0, sad: 0,
      }));
    this.kickTeam = rng.next() < 0.5 ? 0 : 1;
    this.resetKickoff(true);
  }

  sgn(team: number) { return team === 0 ? 1 : -1; }
  /** Temps de jeu effectif écoulé (s), utilisé par les bonus (les pauses ne consomment pas leur durée). */
  playClock = 0;
  private tickBoosts(dt: number) { this.playClock += dt; for (const b of this.boosts.tick(dt)) this.emit('boostEnd', { boost: b }); }
  playerOf(userId: string) { return this.p.find((q) => q.userId === userId); }

  /** Commande spectateur : respecte le contexte du match. */
  request(userId: string, cmd: 'shot' | 'pass' | 'sprint'): boolean {
    const q = this.playerOf(userId);
    if (!q || this.phase !== 'play') return false;
    let ok = true;
    if (cmd === 'sprint') { ok = q.sprintCd <= 0; if (ok) { q.sprintT = 3; q.sprintCd = 9; } }
    else if (cmd === 'shot') { if (q.role === 0) ok = false; else q.wantShot = 3; }
    else q.wantPass = 3;
    this.emit('cmd', { userId, cmd, ok, pid: q.i });
    return ok;
  }

  private resetKickoff(first = false) {
    const b = this.ball;
    Object.assign(b, { x: 0, y: F.R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, shot: null });
    for (const q of this.p) {
      const s = this.sgn(q.team); const [bx, bz] = BASE[q.role];
      q.x = (q.role === 4 ? (q.team === this.kickTeam ? -0.5 : -3.2) : Math.min(bx, -1.5)) * s; q.z = bz;
      if (!first) { q.x += (this.rng.next() - 0.5) * 2; q.z += (this.rng.next() - 0.5) * 2; }
      q.vx = q.vz = 0; q.dir = s > 0 ? Math.PI / 2 : -Math.PI / 2; q.celebrate = q.sad = q.dive = 0; q.wantPass = q.wantShot = 0;
    }
    this.phase = 'kickoff'; this.phaseT = 0;
  }

  step() {
    const dt = DT; this.tick++; this.phaseT += dt;
    for (const q of this.p) {
      q.sprintT = Math.max(0, q.sprintT - dt); q.sprintCd = Math.max(0, q.sprintCd - dt); q.tackleCd -= dt; q.noPick -= dt; q.protect -= dt;
      q.kickT = Math.max(0, q.kickT - dt); q.recvT -= dt; q.wantShot -= dt; q.wantPass -= dt;
      q.run += hyp(q.vx, q.vz) * dt * 2.2;
    }
    switch (this.phase) {
      case 'kickoff': {
        for (const q of this.p) this.moveTo(q, q.x, q.z, 3, dt);
        this.integrate(dt);
        if (this.phaseT > 1.2) {
          const k = this.p.find((q) => q.team === this.kickTeam && q.role === 4)!;
          this.take(k); this.phase = 'play'; this.phaseT = 0; k.protect = 1; k.decideT = 0.4;
          this.emit('whistle', { kind: this.time === 0 ? 'start' : 'restart' }); this.emit('kickoff', { team: this.kickTeam });
        }
        break;
      }
      case 'play': {
        this.time += dt; this.tickBoosts(dt);
        this.ai(dt);
        this.integrate(dt);
        this.contacts();
        const r = this.physics(dt);
        if (r === 'goal') this.onGoal();
        this.watchdog(dt);
        if (this.time >= this.duration && this.phase === 'play') this.finish();
        break;
      }
      case 'goal': this.celebrate(dt); this.integrate(dt); this.physics(dt); if (this.phaseT > 5.5) { this.resetKickoff(); } break;
      case 'penalties': this.tickBoosts(dt); this.penStep(dt); break;
      case 'end': for (const q of this.p) this.moveTo(q, q.x, q.z, 0, dt); this.integrate(dt); break;
    }
  }

  // ---------------- IA ----------------
  private ai(dt: number) {
    const b = this.ball; const own = b.owner >= 0 ? this.p[b.owner] : null;
    const px = b.x + b.vx * 0.25, pz = b.z + b.vz * 0.25;
    const chasers: Player[][] = [[], []];
    for (const t of [0, 1]) {
      if (own && own.team === t) continue;
      chasers[t] = this.p.filter((q) => q.team === t && q.role !== 0).sort((a, c) => hyp(a.x - px, a.z - pz) - hyp(c.x - px, c.z - pz)).slice(0, 2);
    }
    const order = this.tick % 2 ? this.p : [...this.p].reverse(); // ordre alterné : équité stricte entre équipes
    for (const q of order) {
      if (q.role === 0) { this.gk(q, dt); continue; }
      if (own === q) { this.ownerAI(q, dt); continue; }
      const s = this.sgn(q.team); const attacking = !!own && own.team === q.team;
      let tx: number, tz: number, spd = 5.6;
      if (!own && (q.recvT > 0 || chasers[q.team][0] === q)) { tx = px; tz = pz; spd = 6.6; }
      else if (own && !attacking && chasers[q.team][0] === q) { tx = own.x - s * 0.5; tz = own.z; spd = 6.4; }
      else if (own && !attacking && chasers[q.team][1] === q) { const gx = -s * F.hl; tx = own.x + (gx - own.x) * 0.35; tz = own.z * 0.6; spd = 6; }
      else {
        const [bx, bz] = BASE[q.role]; const ballA = b.x * s;
        let ax = bx + ballA * 0.5 + (attacking ? 4.5 : own ? -1 : 1.5);
        if (q.role === 1) ax = Math.min(ax, ballA - 2, 4); if (q.role === 4 && attacking) ax = Math.max(ax, ballA + 3);
        ax = clamp(ax, -F.hl + 2.5, F.hl - 2.5);
        let az = bz + b.z * 0.35 + Math.sin(this.time * 0.6 + q.i * 1.7) * 1.4;
        tx = ax * s; tz = az;
        if (attacking) { // se démarquer : s'écarter du défenseur le plus proche
          const opp = this.nearestOpp(q, tx, tz);
          if (opp && opp.d < 3) { const k = (3 - opp.d) * 0.9; tx += ((tx - opp.p.x) / (opp.d || 1)) * k; tz += ((tz - opp.p.z) / (opp.d || 1)) * k * 1.4; }
        }
        tz = clamp(tz, -F.hw + 1, F.hw - 1);
      }
      this.moveTo(q, tx, tz, spd, dt);
    }
  }

  private nearestOpp(q: Player, x = q.x, z = q.z) {
    let best: { p: Player; d: number } | null = null;
    for (const o of this.p) if (o.team !== q.team) { const d = hyp(o.x - x, o.z - z); if (!best || d < best.d) best = { p: o, d }; }
    return best;
  }

  private ownerAI(q: Player, dt: number) {
    const s = this.sgn(q.team), gx = s * F.hl; q.holdT += dt; q.decideT -= dt;
    const dGoal = hyp(gx - q.x, q.z); const press = this.nearestOpp(q)!.d;
    if (q.wantShot > 0 && q.x * s > 0 && dGoal < 18) { q.wantShot = 0; return this.shoot(q); }
    if (q.wantPass > 0) { const t = this.bestPass(q); if (t) { q.wantPass = 0; return this.pass(q, t.p); } }
    if (q.decideT <= 0) {
      q.decideT = 0.18 + this.rng.next() * 0.15;
      const ang = Math.abs(q.z) / Math.max(1, Math.abs(gx - q.x));
      let shootP = dGoal < 5 ? 0.85 : dGoal < 12 ? 0.15 + ((12 - dGoal) / 12) * 0.45 : 0;
      if (ang > 1.4) shootP *= 0.3;
      if (this.rng.next() < shootP) return this.shoot(q);
      const t = this.bestPass(q);
      if (t && ((press < 2 && this.rng.next() < 0.55) || (t.score > 3.2 && this.rng.next() < 0.3) || q.holdT > 3.5)) return this.pass(q, t.p);
    }
    // dribble vers le but en contournant les adversaires devant
    let dx = gx - q.x, dz = -q.z * 0.4; const dl = hyp(dx, dz) || 1; dx /= dl; dz /= dl;
    let ax = 0, az = 0;
    for (const o of this.p) {
      if (o.team === q.team) continue;
      const rx = o.x - q.x, rz = o.z - q.z, d = hyp(rx, rz);
      if (d < 3.5 && rx * dx + rz * dz > 0) { // adversaire devant : on le contourne par le côté opposé
        const side = rx * -dz + rz * dx > 0 ? 1 : -1; const k = ((3.5 - d) / 3.5) * 1.6;
        ax -= -dz * side * k; az -= dx * side * k;
      }
    }
    dx += ax; dz += az;
    if (press < 1.4 && q.protect <= 0 && this.rng.next() < 0.03 && this.time - this.lastDribble > 2) { // feinte
      this.lastDribble = this.time; q.protect = 0.6; const side = this.rng.next() < 0.5 ? -1 : 1; q.vz += side * 5; this.emit('dribble', { pid: q.i });
    }
    const nl = hyp(dx, dz) || 1;
    this.moveTo(q, q.x + (dx / nl) * 3, clamp(q.z + (dz / nl) * 3, -F.hw + 0.8, F.hw - 0.8), 5.3, dt);
  }

  private bestPass(q: Player) {
    const s = this.sgn(q.team); let best: { p: Player; score: number } | null = null;
    for (const m of this.p) {
      if (m.team !== q.team || m === q || (m.role === 0 && q.x * s > -6)) continue;
      const tx = m.x + m.vx * 0.4, tz = m.z + m.vz * 0.4; const d = hyp(tx - q.x, tz - q.z);
      if (d < 2.5 || d > 22) continue;
      let open = 9;
      for (const o of this.p) {
        if (o.team === q.team) continue;
        const ux = (tx - q.x) / d, uz = (tz - q.z) / d; const along = clamp((o.x - q.x) * ux + (o.z - q.z) * uz, 0, d);
        open = Math.min(open, hyp(q.x + ux * along - o.x, q.z + uz * along - o.z));
      }
      if (open < 0.9) continue;
      const score = (tx - q.x) * s * 0.35 + Math.min(open, 4) * 0.8 - d * 0.08 + (m.role === 4 ? 0.5 : 0) + this.rng.next() * 0.6;
      if (!best || score > best.score) best = { p: m, score };
    }
    return best;
  }

  private kick(q: Player, tx: number, tz: number, speed: number, vy: number) {
    const b = this.ball; const dx = tx - b.x, dz = tz - b.z, d = hyp(dx, dz) || 1;
    b.vx = (dx / d) * speed; b.vz = (dz / d) * speed; b.vy = vy; b.owner = -1; b.lastTouch = q.i; b.spin = speed;
    q.noPick = 0.3; q.kickT = 0.3; q.dir = Math.atan2(dx, dz); q.holdT = 0;
  }

  private shoot(q: Player, goalX = this.sgn(q.team) * F.hl, pen = false) {
    const b = this.ball; const d = hyp(goalX - b.x, b.z); const press = pen ? 9 : this.nearestOpp(q)!.d;
    const aimZ = (this.rng.next() < 0.5 ? -1 : 1) * F.ghw * (0.3 + this.rng.next() * 0.6);
    let err = (pen ? 0.45 : 0.3 + d * 0.06) + (press < 1.2 ? 0.6 : 0);
    const sb = this.boosts.mods[q.team].shoot; if (sb) err *= 1 - sb * EFFECT.shootErr; // SHOOT BOOST : tir plus précis
    const tz = aimZ + this.rng.gauss() * err;
    let speed = pen ? this.rng.range(17, 22) : this.rng.range(16, 23);
    if (sb) speed *= 1 + sb * EFFECT.shootPower; // SHOOT BOOST : frappe plus puissante
    const t = d / (speed * 0.9); const h = clamp(this.rng.next() * 1.7 + this.rng.gauss() * err * 0.5, 0, 3);
    this.kick(q, goalX, tz, speed, (h - F.R) / t + 4.9 * t);
    b.shot = { team: q.team, pid: q.i };
    for (const g of this.p) if (g.role === 0 && g.team !== q.team) {
      g.react = 0.1 + this.rng.next() * 0.2; g.dive = 0;
      const kb = this.boosts.mods[g.team].keeper; if (kb) g.react *= 1 - kb * EFFECT.keeperReact; // KEEPER BOOST : réaction plus rapide
    }
    if (!pen) this.emit('shot', { pid: q.i, team: q.team, dist: d });
  }

  private pass(q: Player, m: Player) {
    const tx = m.x + m.vx * 0.5, tz = m.z + m.vz * 0.5; const d = hyp(tx - q.x, tz - q.z);
    const lob = d > 13 || (this.nearestOpp(q)!.d < 1.2 && this.rng.next() < 0.3);
    this.kick(q, tx, tz, lob ? Math.min(14, 6 + d * 0.45) : Math.min(19, 7 + d * 0.9), lob ? 4.2 : 0);
    m.recvT = 1.6; this.emit('pass', { from: q.i, to: m.i });
  }

  private take(q: Player) {
    const b = this.ball; const prev = b.lastTouch >= 0 ? this.p[b.lastTouch] : null;
    if (prev && prev.team !== q.team && b.owner < 0 && hyp(b.vx, b.vz) > 7 && !b.shot) this.emit('intercept', { pid: q.i });
    b.owner = q.i; b.lastTouch = q.i; b.shot = null; q.holdT = 0; q.protect = 0.35; q.decideT = 0.15 + this.rng.next() * 0.2; q.recvT = 0;
  }

  private gk(q: Player, dt: number) {
    const s = this.sgn(q.team), gx = -s * F.hl; const b = this.ball;
    if (b.owner === q.i) {
      this.moveTo(q, gx + s * 1.5, clamp(q.z, -2, 2), 2, dt);
      if (q.holdT > 1) { const t = this.bestPass(q) ?? { p: this.p.find((m) => m.team === q.team && m.role === 1)! }; this.pass(q, t.p); }
      q.holdT += dt; return;
    }
    let tx = gx + s * 1.3, tz = clamp(b.z * 0.3, -F.ghw + 0.5, F.ghw - 0.5), spd = 5.5;
    const incoming = b.owner < 0 && b.vx * -s > 4 && b.shot && b.shot.team !== q.team;
    if (incoming) {
      q.react -= dt;
      const t = (gx - b.x) / b.vx;
      if (t > 0 && t < 2) {
        const pz = b.z + b.vz * t;
        tz = clamp(pz, -F.ghw - 0.6, F.ghw + 0.6); tx = gx + s * 0.6;
        spd = q.react > 0 ? 0 : t < 0.5 ? 8.5 : 6.5;
        if (q.react <= 0 && t < 0.5 && Math.abs(pz - q.z) > 0.7) q.dive = Math.sign(pz - q.z);
      }
    } else if (b.owner < 0 && Math.abs(b.x - gx) < F.boxD && Math.abs(b.z) < F.boxHW) {
      const ours = this.p.filter((m) => m.team === q.team).sort((a, c) => hyp(a.x - b.x, a.z - b.z) - hyp(c.x - b.x, c.z - b.z))[0];
      if (ours === q) { tx = b.x; tz = b.z; spd = 6.5; }
    } else q.dive = 0;
    this.moveTo(q, clamp(tx, -F.hl - 0.2, F.hl + 0.2), tz, spd, dt, q.dive !== 0 ? 60 : 30);
    this.gkSave(q);
  }

  private gkSave(q: Player): boolean {
    const b = this.ball;
    if (b.owner >= 0 || !b.shot || b.shot.team === q.team || q.noPick > 0) return false;
    let reach = q.dive ? 1.15 : 0.8, sweetR = 0.6;
    const kb = this.boosts.mods[q.team].keeper; if (kb) { reach *= 1 + kb * EFFECT.keeperReach; sweetR *= 1 + kb * EFFECT.keeperReach; } // KEEPER BOOST : portée
    if (hyp(b.x - q.x, b.z - q.z) < reach && b.y < 2.3) {
      const sp = hyp(b.vx, b.vz); const shooter = b.shot.pid;
      const sweet = hyp(b.x - q.x, b.z - q.z) < sweetR;
      if (sweet && (sp < 17 || this.rng.next() < 0.5)) { this.take(q); this.emit('save', { pid: q.i, shooter, catch: true }); }
      else {
        const s = this.sgn(q.team);
        b.vx = s * this.rng.range(3, 7); b.vz = (this.rng.next() - 0.5) * 12; b.vy = this.rng.range(1, 4); b.lastTouch = q.i; b.shot = null; q.noPick = 0.6;
        this.emit('save', { pid: q.i, shooter, catch: false });
      }
      return true;
    }
    return false;
  }

  private moveTo(q: Player, tx: number, tz: number, spd: number, dt: number, acc = 24) {
    const mult = q.sprintT > 0 ? 1.35 : 1; spd *= mult;
    const vb = this.boosts.mods[q.team].speed; if (vb) spd *= 1 + vb * EFFECT.speed; // SPEED BOOST
    const dx = tx - q.x, dz = tz - q.z, d = hyp(dx, dz);
    const want = d < 0.05 ? 0 : Math.min(spd, d * 2.5);
    const dvx = (d ? (dx / d) * want : 0) - q.vx, dvz = (d ? (dz / d) * want : 0) - q.vz; const dv = hyp(dvx, dvz); const m = Math.min(1, (acc * dt) / (dv || 1));
    q.vx += dvx * m; q.vz += dvz * m;
    if (hyp(q.vx, q.vz) > 0.4) q.dir = angLerp(q.dir, Math.atan2(q.vx, q.vz), Math.min(1, 10 * dt));
    else if (this.ball.owner !== q.i) q.dir = angLerp(q.dir, Math.atan2(this.ball.x - q.x, this.ball.z - q.z), Math.min(1, 5 * dt));
  }

  /** Intégration après décision de tous les joueurs : aucune équipe ne « voit » le futur de l'autre. */
  private integrate(dt: number) {
    for (const q of this.p) { q.x = clamp(q.x + q.vx * dt, -F.hl - 0.3, F.hl + 0.3); q.z = clamp(q.z + q.vz * dt, -F.hw + 0.3, F.hw - 0.3); }
    this.separate();
  }

  private separate() {
    const P = this.p;
    for (let a = 0; a < P.length; a++) for (let c = a + 1; c < P.length; c++) {
      const dx = P[c].x - P[a].x, dz = P[c].z - P[a].z, d = hyp(dx, dz);
      if (d < 0.75 && d > 1e-4) { const k = (0.75 - d) / 2 / d; P[a].x -= dx * k; P[a].z -= dz * k; P[c].x += dx * k; P[c].z += dz * k; }
    }
  }

  private contacts() {
    const b = this.ball;
    if (b.owner >= 0) {
      const o = this.p[b.owner];
      for (const q of this.p) {
        if (q.team === o.team || q.tackleCd > 0 || o.protect > 0 || hyp(q.x - o.x, q.z - o.z) > 1.05) continue;
        q.tackleCd = 0.45;
        let pT = o.sprintT > 0 ? 0.22 : 0.32;
        const ab = this.boosts.mods[o.team].attack, db = this.boosts.mods[q.team].defense;
        if (ab) pT *= 1 - ab * EFFECT.attackTackle; // ATTACK BOOST : le porteur résiste mieux aux tacles
        if (db) pT *= 1 + db * EFFECT.defenseTackle; // DEFENSE BOOST : tacles plus efficaces
        if (this.rng.next() < pT) {
          o.noPick = 0.6; this.emit('tackle', { pid: q.i, victim: o.i });
          if (this.rng.next() < 0.6) this.take(q);
          else { b.owner = -1; b.lastTouch = q.i; b.vx = (b.x - q.x) * 6 + (this.rng.next() - 0.5) * 3; b.vz = (b.z - q.z) * 6 + (this.rng.next() - 0.5) * 3; }
          return;
        }
      }
      return;
    }
    if (b.y > 1.1) return;
    const sp = hyp(b.vx, b.vz); let best: Player | null = null, bd = 9;
    for (const q of this.p) {
      if (q.noPick > 0) continue; const d = hyp(q.x - b.x, q.z - b.z);
      let r = q.role === 0 ? 0.9 : 0.65;
      const ib = this.boosts.mods[q.team].defense; // DEFENSE BOOST : interceptions (ballon venant de l'adversaire)
      if (ib && q.role !== 0 && b.lastTouch >= 0 && this.p[b.lastTouch].team !== q.team) r *= 1 + ib * EFFECT.defenseReach;
      if (d < r && d < bd) { best = q; bd = d; }
    }
    if (!best) return;
    if (best.role === 0 && b.shot) return; // géré par gkSave
    if (sp > 15 && this.rng.next() < 0.6) { if (b.shot && best.team !== b.shot.team) { b.vx *= -0.3; b.vz = (this.rng.next() - 0.5) * 8; b.lastTouch = best.i; b.shot = null; best.noPick = 0.3; } return; }
    this.take(best);
  }

  // ---------------- Physique ----------------
  private physics(dt: number): 'goal' | 'wall' | null {
    const b = this.ball;
    if (b.owner >= 0) {
      const o = this.p[b.owner];
      b.x = o.x + Math.sin(o.dir) * 0.55; b.z = o.z + Math.cos(o.dir) * 0.55; b.y = F.R; b.vx = o.vx; b.vz = o.vz; b.vy = 0;
      b.spin = hyp(o.vx, o.vz); return null;
    }
    const px = b.x;
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < F.R) { b.y = F.R; b.vy = b.vy < -1.2 ? -b.vy * 0.5 : 0; }
    const ground = b.y <= F.R + 0.01; const damp = Math.exp(-(ground ? 1.0 : 0.12) * dt);
    b.vx *= damp; b.vz *= damp; b.spin *= damp;
    if (Math.abs(b.z) > F.hw - F.R) { b.z = Math.sign(b.z) * (F.hw - F.R); b.vz = -b.vz * 0.7; }
    if (b.shot && hyp(b.vx, b.vz) < 4) b.shot = null;
    const side = Math.sign(b.x);
    if (Math.abs(px) <= F.hl && Math.abs(b.x) > F.hl) {
      if (Math.abs(b.z) < F.ghw && b.y < F.gh) { b.vx *= 0.25; b.vz *= 0.4; return 'goal'; }
      const nearPost = Math.abs(Math.abs(b.z) - F.ghw) < 0.35 || (Math.abs(b.z) < F.ghw && b.y < F.gh + 0.3);
      if (b.shot && this.phase === 'play') this.emit(nearPost ? 'post' : 'miss', { pid: b.shot.pid });
      b.x = side * F.hl; b.vx = -b.vx * 0.55; b.shot = null; return 'wall';
    }
    if (Math.abs(b.x) > F.hl) { // dans le filet
      if (Math.abs(b.x) > F.hl + 1.1) { b.x = side * (F.hl + 1.1); b.vx = 0; }
      if (Math.abs(b.z) > F.ghw - 0.1) { b.z = Math.sign(b.z) * (F.ghw - 0.1); b.vz = 0; }
      if (b.y > F.gh - 0.1) { b.y = F.gh - 0.1; b.vy = 0; }
    }
    return null;
  }

  private onGoal() {
    const b = this.ball; const team = b.x > 0 ? 0 : 1; this.score[team]++;
    const scorer = this.p[b.lastTouch]; const own = !scorer || scorer.team !== team;
    this.lastGoal = { team, pid: own ? -1 : scorer.i, own, score: [...this.score] as [number, number] };
    this.emit('goal', this.lastGoal);
    this.phase = 'goal'; this.phaseT = 0; this.kickTeam = team === 0 ? 1 : 0; b.shot = null;
    for (const q of this.p) { q.celebrate = q.team === team ? 1 : 0; q.sad = q.team === team ? 0 : 1; }
  }

  private celebrate(dt: number) {
    const g = this.lastGoal!; const s = this.sgn(g.team);
    const star = g.pid >= 0 ? this.p[g.pid] : this.p.find((q) => q.team === g.team && q.role === 4)!;
    const cx = s * (F.hl - 2), cz = (star.z >= 0 ? 1 : -1) * (F.hw - 1.5);
    for (const q of this.p) {
      if (q === star) this.moveTo(q, cx, cz, 6.5, dt);
      else if (q.team === g.team && q.role !== 0) this.moveTo(q, star.x - s * 1.2 + (q.i % 3 - 1), star.z - Math.sign(cz) * (q.i % 2 + 0.5), 6, dt);
      else this.moveTo(q, q.x * 0.995, q.z * 0.995, 1.2, dt);
    }
  }

  private watchdog(dt: number) {
    const b = this.ball;
    this.stillT = b.owner < 0 && hyp(b.vx, b.vz) < 0.3 ? this.stillT + dt : 0;
    if (this.stillT > 6) { this.stillT = 0; Object.assign(b, { x: 0, z: 0, y: 2, vx: 0, vz: 0, vy: 2, shot: null }); }
  }

  private finish() {
    if (this.knockout && this.score[0] === this.score[1]) return this.startPens();
    this.end();
  }
  private end() {
    const pens = this.pen ? ([this.pen.kicks[0].filter(Boolean).length, this.pen.kicks[1].filter(Boolean).length] as [number, number]) : undefined;
    const winner = (this.score[0] !== this.score[1] ? (this.score[0] > this.score[1] ? 0 : 1) : pens ? (pens[0] > pens[1] ? 0 : 1) : -1) as 0 | 1 | -1;
    this.result = { score: [...this.score] as [number, number], pens, winner };
    this.phase = 'end'; this.phaseT = 0; this.ball.owner = -1;
    for (const q of this.p) { q.celebrate = q.team === winner ? 1 : 0; q.sad = q.team === winner ? 0 : 1; }
    this.emit('whistle', { kind: 'end' }); this.emit('end', this.result);
  }

  // ---------------- Tirs au but (résolus par la physique) ----------------
  private startPens() {
    const first = (this.rng.next() < 0.5 ? 0 : 1) as 0 | 1;
    this.pen = { kicks: [[], []], turn: first, n: 0, stage: 'setup', t: 0, result: null, gkSide: 0, firstTeam: first };
    this.phase = 'penalties'; this.phaseT = 0; this.emit('whistle', { kind: 'end' }); this.emit('penalties', {});
  }
  private penShooter() { const pen = this.pen!; const k = Math.floor(pen.n / 2); return this.p.filter((q) => q.team === pen.turn && q.role !== 0)[(3 - (k % 4))]; }
  private penStep(dt: number) {
    const pen = this.pen!; pen.t += dt; const b = this.ball; const gx = F.hl;
    const shooter = this.penShooter(); const gk = this.p.find((q) => q.team !== pen.turn && q.role === 0)!;
    this.integrate(dt);
    if (pen.stage === 'setup') {
      for (const q of this.p) if (q !== shooter && q !== gk) this.moveTo(q, 2 + (q.i % 5) * 0.2, -4 + (q.i % 5) * 2 + (q.team ? 0.9 : 0), 5, dt);
      if (pen.t < 0.05) { Object.assign(b, { x: gx - F.spot, y: F.R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, shot: null }); shooter.x = gx - F.spot - 1.6; shooter.z = 0.3; gk.x = gx - 0.25; gk.z = 0; gk.dive = 0; gk.vx = gk.vz = shooter.vx = shooter.vz = 0; }
      this.moveTo(gk, gx - 0.25, 0, 2, dt);
      shooter.dir = Math.PI / 2; gk.dir = -Math.PI / 2;
      if (pen.t > 1.4) this.moveTo(shooter, b.x - 0.3, b.z, 4, dt);
      if (pen.t > 1.8) {
        this.shoot(shooter, gx, true);
        const r = this.rng.next(); pen.gkSide = r < 0.38 ? -1.7 : r < 0.76 ? 1.7 : 0; gk.react = 0.12;
        const kb = this.boosts.mods[gk.team].keeper; if (kb) gk.react *= 1 - kb * EFFECT.keeperReact;
        pen.stage = 'run'; pen.t = 0; pen.result = null;
      }
      return;
    }
    if (pen.stage === 'run') {
      gk.react -= dt;
      if (gk.react <= 0) { if (pen.gkSide) gk.dive = Math.sign(pen.gkSide); this.moveTo(gk, gx - 0.4, pen.gkSide, 8.5, dt, 60); }
      if (!pen.result) {
        if (this.gkSave(gk)) pen.result = 'miss';
        const r = this.physics(dt);
        if (r === 'goal') pen.result = 'goal'; else if (r === 'wall' || (pen.t > 1.5 && hyp(b.vx, b.vz) < 2)) pen.result = 'miss';
      } else this.physics(dt);
      if (pen.result && pen.t > 2.2) {
        pen.kicks[pen.turn].push(pen.result === 'goal');
        const tally: [number, number] = [pen.kicks[0].filter(Boolean).length, pen.kicks[1].filter(Boolean).length];
        this.emit('penalty', { team: pen.turn, pid: shooter.i, scored: pen.result === 'goal', tally });
        pen.n++; pen.turn = pen.turn === 0 ? 1 : 0; pen.stage = 'setup'; pen.t = 0;
        if (this.pensDecided()) this.end();
      }
    }
  }
  pensDecided(): boolean {
    const [a, c] = this.pen!.kicks; const ga = a.filter(Boolean).length, gc = c.filter(Boolean).length;
    if (a.length <= 5 && c.length <= 5) { if (ga + (5 - a.length) < gc || gc + (5 - c.length) < ga) return true; return a.length === 5 && c.length === 5 && ga !== gc; }
    return a.length === c.length && ga !== gc;
  }
}
