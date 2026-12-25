// スマホ版の画面: 読み込み・開始と一時停止・操作ボタン・縦向きの案内
const CSS = `
html,body{position:fixed;inset:0;width:100%;height:100%;overscroll-behavior:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}
#veil,#hud,#err{display:none}
#m{position:fixed;inset:0;--ink:#f2ece0;--l:max(20px,env(safe-area-inset-left));--r:max(20px,env(safe-area-inset-right));--b:max(14px,env(safe-area-inset-bottom));--t:max(12px,env(safe-area-inset-top));color:var(--ink);font-size:15px;line-height:1.6}
#m button{font:inherit;color:inherit;touch-action:none;-webkit-appearance:none;appearance:none;border-radius:0;margin:0}
#m [hidden]{display:none!important}
#m .pad{position:absolute;inset:0;touch-action:none;--sl:env(safe-area-inset-left)}
#m .stick{position:absolute;left:0;top:0;width:0;height:0;opacity:.34;transition:opacity .25s;pointer-events:none}
#m .stick::before{content:"";position:absolute;width:112px;height:112px;left:-57px;top:-57px;border:1px solid var(--ink);border-radius:50%;background:rgba(8,10,13,.20)}
#m .stick i{position:absolute;width:46px;height:46px;left:-23px;top:-23px;border-radius:50%;background:rgba(242,236,224,.60)}
#m .stick.live{opacity:.85}
#m .act{position:absolute;border:1px solid rgba(242,236,224,.60);border-radius:50%;background:rgba(8,10,13,.30);display:grid;place-items:center;padding:0;font-size:13px;letter-spacing:.04em;text-shadow:0 1px 3px rgba(0,0,0,.7)}
#m .jump{right:calc(var(--r) + 14px);bottom:calc(var(--b) + 16px);width:84px;height:84px}
#m .run{right:calc(var(--r) + 112px);bottom:calc(var(--b) + 10px);width:62px;height:62px}
#m .act.live,#m .act.lit{background:rgba(242,236,224,.88);color:#14161a;text-shadow:none}
#m .pause{position:absolute;right:var(--r);top:var(--t);width:46px;height:46px;border:0;background:none;padding:0;opacity:.85;transition:opacity .6s}
#m .pause::before,#m .pause::after{content:"";position:absolute;top:14px;width:4px;height:18px;background:var(--ink);box-shadow:0 0 3px rgba(0,0,0,.6)}
#m .pause::before{left:15px}#m .pause::after{right:15px}
#m.film .pause.dim{opacity:0}
#m .tip{position:absolute;bottom:calc(var(--b) + 150px);width:44%;text-align:center;font-size:15px;text-shadow:0 1px 5px #000,0 0 2px #000;transition:opacity .5s;pointer-events:none}
#m .tip.a{left:0}#m .tip.b{right:0}#m .tip.off{opacity:0}
#m .menu{position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,10,13,.86),rgba(8,10,13,.52) 60%,rgba(8,10,13,.34));transition:opacity .5s;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);column-gap:28px;align-items:end;padding:var(--t) var(--r) calc(var(--b) + 6px) calc(var(--l) + 10px);box-sizing:border-box;overflow:auto;touch-action:pan-y}
#m .menu.off,#m .turn.off{opacity:0;pointer-events:none;visibility:hidden;transition:opacity .5s,visibility 0s .5s}
#m h1{font-size:clamp(30px,11vh,54px);letter-spacing:.14em;margin:0 0 .3em;line-height:1.2}
#m .go{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
#m .go button{min-width:min(270px,100%);min-height:48px;padding:0 1.2em;text-align:left;font-size:17px;letter-spacing:.06em;border:1px solid rgba(242,236,224,.60);background:rgba(12,14,18,.45);touch-action:manipulation}
#m .go button:active,#m .set button[aria-pressed=true]{background:var(--ink);color:#14161a}
#m .set{display:grid;gap:9px;max-width:380px;width:100%;justify-self:end}
#m .set div{display:grid;grid-template-columns:5.6em 1fr;align-items:center}
#m .set span{font-size:14px}
#m .set p{margin:0;display:flex}
#m .set button{flex:1;min-height:40px;padding:0 .2em;font-size:14px;border:1px solid rgba(242,236,224,.42);border-left-width:0;background:rgba(12,14,18,.40);touch-action:manipulation}
#m .set button:first-child{border-left-width:1px}
#m .note{margin:2px 0 0;font-size:13px;line-height:1.6;grid-column:1/-1;text-align:right}
#m .load{max-width:min(420px,100%);width:100%}
#m .load b{display:block;font-weight:400;font-variant-numeric:tabular-nums}
#m .bar{height:3px;background:rgba(242,236,224,.22);margin-top:8px;overflow:hidden}#m .bar i{display:block;height:100%;width:100%;background:var(--ink);transform-origin:0 50%;transform:scaleX(0);transition:transform .2s linear}
#m .turn{position:absolute;inset:0;background:#0b0d10;display:grid;place-content:center;justify-items:center;text-align:center;gap:14px;padding:24px;box-sizing:border-box;font-size:17px}
#m .turn svg{width:104px;height:104px}#m .turn svg g{transform-origin:52px 52px;animation:trn 2.8s ease-in-out infinite}
@keyframes trn{0%,22%{transform:rotate(0)}55%,88%{transform:rotate(-90deg)}100%{transform:rotate(-90deg);opacity:0}}
@media (prefers-reduced-motion:reduce){#m .turn svg g{animation:none;transform:rotate(-90deg)}}
#m .turn p{margin:0;max-width:21em}#m .turn small{font-size:14px;display:block;margin-top:.4em}
#m .turn button{min-height:48px;padding:0 1.4em;border:1px solid rgba(242,236,224,.60);background:none;touch-action:manipulation}
#m .hud{position:absolute;left:calc(var(--l) + 4px);top:var(--t);font:11px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre;text-shadow:0 1px 2px #000;pointer-events:none}
#m .toast{position:absolute;left:50%;top:var(--t);transform:translateX(-50%);max-width:70%;padding:.5em 1.1em;background:rgba(8,10,13,.72);font-size:14px;transition:opacity .4s;pointer-events:none}#m .toast.off{opacity:0}
#m .fail{position:absolute;inset:0;background:#160d0b;padding:24px calc(var(--r) + 6px) 24px calc(var(--l) + 6px);box-sizing:border-box;overflow:auto;touch-action:pan-y;-webkit-user-select:text;user-select:text}
#m .fail pre{white-space:pre-wrap;font:13px/1.6 ui-monospace,Menlo,monospace;margin:0 0 16px}#m .fail button{min-height:48px;padding:0 1.4em;border:1px solid var(--ink);background:none}
@media (orientation:portrait){#m .menu{grid-template-columns:1fr;align-content:end;row-gap:18px}}
`;
const HTML = `
<div class="pad"></div>
<div class="play" hidden><div class="stick"><i></i></div><div class="tip a">この側に触れて歩く</div><div class="tip b">この側をなぞって見回す</div>
<button class="act run" type="button" aria-pressed="false">走る</button><button class="act jump" type="button">ジャンプ</button></div>
<button class="pause" type="button" aria-label="一時停止" hidden></button>
<div class="hud" hidden></div>
<div class="menu"><div><h1>大峡谷</h1>
<div class="load" role="status"><b>読み込み中</b><div class="bar"><i></i></div></div>
<div class="go" hidden><button class="walk" type="button">歩いて探索する</button><button class="film" type="button">眺める(約3分)</button></div></div>
<div class="set" hidden>
<div><span id="s1">画質</span><p role="group" aria-labelledby="s1" data-k="quality"><button data-v="auto">自動</button><button data-v="low">低</button><button data-v="medium">中</button><button data-v="high">高</button></p></div>
<div><span id="s2">視点の速さ</span><p role="group" aria-labelledby="s2" data-k="sens"><button data-v="0.65">遅い</button><button data-v="1">普通</button><button data-v="1.5">速い</button></p></div>
<div><span id="s3">音</span><p role="group" aria-labelledby="s3" data-k="sound"><button data-v="1">出す</button><button data-v="0">消す</button></p></div>
<div><span id="s4">計測表示</span><p role="group" aria-labelledby="s4" data-k="hud"><button data-v="1">出す</button><button data-v="0">隠す</button></p></div></div>
<p class="note"></p></div>
<div class="turn off"><svg viewBox="0 0 104 104" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><g><rect x="32" y="12" width="40" height="80" rx="7"/><path d="M47 84h10"/></g></svg><p>スマホを横向きにしてください<small class="how"></small></p><button class="full" type="button" hidden>全画面の横向きで開く</button><p class="pload"></p></div>
<div class="toast off" role="status"></div>`;

export class UI {
  constructor() {
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); const m = this.root = Object.assign(document.createElement('div'), { id: 'm', innerHTML: HTML }); document.body.append(m); const $ = this.$ = s => m.querySelector(s);
    this.can = !!document.documentElement.requestFullscreen; $('.how').textContent = this.can ? '画面の向きを固定している場合は、下のボタンでも横向きになります' : '向きが変わらないときは、コントロールセンターで「画面の向きのロック」を解除してください';
  }
  progress(k, text) { this.$('.bar i').style.transform = `scaleX(${Math.min(1, k)})`; this.$('.load b').textContent = text; this.$('.pload').textContent = text; }
  ready() { this.$('.load').hidden = true; this.$('.pload').textContent = ''; this.$('.go').hidden = this.$('.set').hidden = false; }
  note(t) { this.$('.note').textContent = t; }
  toast(t) { const e = this.$('.toast'); e.textContent = t; e.classList.remove('off'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.add('off'), 3200); }
  // 設定のボタン。選んだ値は端末に覚えておく
  bind(state, change) { for (const g of this.root.querySelectorAll('[data-k]')) { const k = g.dataset.k, show = () => { for (const b of g.children) b.setAttribute('aria-pressed', b.dataset.v === String(state[k])); }; for (const b of g.children) { b.type = 'button'; b.onclick = () => { state[k] = b.dataset.v; try { localStorage.setItem('m_' + k, b.dataset.v); } catch { /* 保存できない設定のブラウザ */ } show(); change(k, b.dataset.v); }; } show(); } }
  fail(text) { if (this.root.querySelector('.fail')) return; const f = Object.assign(document.createElement('div'), { className: 'fail', innerHTML: '<pre role="alert"></pre><button type="button">もう一度読み込む</button>' }); f.firstChild.textContent = text; f.lastChild.onclick = () => location.reload(); this.root.append(f); }
}
