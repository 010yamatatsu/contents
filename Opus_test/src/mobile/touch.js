// 指での操作。左側: 触れた所に出る仮想スティック / 右側: なぞって視点 / ボタン: ジャンプ・走る
const DEAD = 0.12, LOOK = 0.0048; // スティックの遊び(半径比) 視点の速さ(rad / 画面の点)

export class Touch {
  constructor({ pad, stick, knob, jump, run }, player) {
    this.p = player; this.el = { pad, stick, knob, jump, run }; this.on = false; this.sens = 1; this.move = null; this.looks = new Map(); this.used = {}; this.onUse = null;
    const cap = (el, e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* 指がもう離れている */ } };
    pad.addEventListener('pointerdown', e => { if (!this.on) return; cap(pad, e); const x = e.clientX, y = e.clientY; if (x < innerWidth * 0.45 && !this.move) { this.move = { id: e.pointerId, ...this.home(x, y) }; this.place(this.move); stick.classList.add('live'); this.steer(x, y); } else this.look(e); });
    pad.addEventListener('pointermove', e => { if (this.move?.id === e.pointerId) { e.preventDefault(); this.steer(e.clientX, e.clientY); } else this.drag(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) { pad.addEventListener(t, e => this.end(e.pointerId)); jump.addEventListener(t, e => { this.end(e.pointerId); jump.classList.remove('live'); }); }
    // ジャンプのボタンは、押したままなぞると視点も動く
    jump.addEventListener('pointerdown', e => { if (!this.on) return; cap(jump, e); player.jumpQ = 0.14; jump.classList.add('live'); this.look(e); this.say('jump'); }); jump.addEventListener('pointermove', e => this.drag(e));
    run.addEventListener('pointerdown', e => { if (!this.on) return; cap(run, e); this.setRun(!player.stick.run); });
    // 拡大・長押しの選択・引っぱって再読み込み、を止める
    for (const t of ['touchstart', 'touchmove']) for (const el of [pad, jump, run]) el.addEventListener(t, e => e.preventDefault(), { passive: false }); for (const t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
    addEventListener('blur', () => this.release());
  }
  get R() { return Math.min(62, innerHeight * 0.17); }
  home(x, y) { const m = this.R + 6; return { x: Math.max(m, x), y: Math.min(innerHeight - m, Math.max(m, y)) }; }
  place(o) { this.el.stick.style.transform = `translate(${o.x}px,${o.y}px)`; }
  steer(x, y) {
    const m = this.move, R = this.R; let dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy);
    if (d > R * 1.25) { const k = 1 - R * 1.25 / d; m.x += dx * k; m.y += dy * k; this.place(m); dx = x - m.x; dy = y - m.y; d = R * 1.25; } // 指が大きく離れたら、台座がついて来る
    const n = Math.min(1, Math.max(0, d / R - DEAD) / (1 - DEAD)), k = d ? n / d : 0; this.p.stick.x = dx * k; this.p.stick.y = -dy * k; const v = Math.min(1, R / Math.max(d, 1)); this.el.knob.style.transform = `translate(${dx * v}px,${dy * v}px)`; if (n > 0.3) this.say('move');
  }
  look(e) { this.looks.set(e.pointerId, [e.clientX, e.clientY]); }
  drag(e) {
    const a = this.looks.get(e.pointerId); if (!a || !this.on) return; e.preventDefault(); const dx = e.clientX - a[0], dy = e.clientY - a[1], s = LOOK * this.sens; a[0] = e.clientX; a[1] = e.clientY;
    this.p.yaw -= dx * s; this.p.pitch = Math.max(-1.45, Math.min(1.45, this.p.pitch - dy * s)); if (Math.abs(dx) + Math.abs(dy) > 2) this.say('look');
  }
  end(id) { this.looks.delete(id); if (this.move?.id !== id) return; this.move = null; this.p.stick.x = this.p.stick.y = 0; this.el.knob.style.transform = ''; this.el.stick.classList.remove('live'); this.rest(); }
  rest() { const m = this.R + 30, l = parseFloat(getComputedStyle(this.el.pad).getPropertyValue('--sl')) || 0; this.place({ x: m + l, y: innerHeight - m }); } // 触れていないときの、うすい目印の場所
  setRun(v) { this.p.stick.run = v; this.el.run.classList.toggle('lit', v); this.el.run.setAttribute('aria-pressed', v); }
  release() { this.looks.clear(); if (this.move) this.end(this.move.id); }
  enable(v) { this.on = v; if (!v) this.release(); else this.rest(); }
  say(k) { if (!this.used[k]) { this.used[k] = true; this.onUse?.(k); } }
}
