// <horumon-map> 本体。画面とカードを受け持ち、3Dは画面に入ってから別ファイルで読み込む。
const BASE = new URL('./', import.meta.url);

const CSS = `
:host{all:initial;display:block;position:relative;height:600px;min-height:420px;overflow:hidden;container-type:inline-size;contain:content}
:host([hidden]){display:none}
:host([hide-places]) .places{display:none}
*{box-sizing:border-box;margin:0;padding:0}
.root{height:100%;display:grid;grid-template:"places" auto "stage" minmax(0,1fr) "list" auto/minmax(0,1fr);background:var(--background);color:var(--text);font:500 16px/1.5 var(--font);-webkit-text-size-adjust:100%}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
button:focus-visible,.stage:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}
.places{grid-area:places;display:flex;gap:6px;padding:10px 10px 6px}
.places button{flex:1 1 0;min-width:0;min-height:46px;border-radius:12px;background:var(--panel);font-weight:700;font-size:17px;transition:background .2s,color .2s}
.places button[aria-pressed=true]{background:var(--accent);color:var(--accentText)}
.places button:disabled{background:none;box-shadow:inset 0 0 0 1px var(--line);color:var(--mutedText);opacity:.55;cursor:default}
.stage{grid-area:stage;position:relative;overflow:hidden;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.stage:active{cursor:grabbing}
.stage canvas,.stage img{position:absolute;inset:0;width:100%;height:100%;display:block}
.stage img{object-fit:contain;transition:opacity .4s;pointer-events:none}
.stage canvas{opacity:0;transition:opacity .4s}
.live canvas{opacity:1}.live .stage img{opacity:0}
.tools{position:absolute;right:10px;top:4px;display:none;flex-direction:column;gap:6px}
.live .tools{display:flex}
.tools button{width:44px;height:44px;border-radius:50%;background:color-mix(in srgb,var(--panel) 85%,transparent);font-size:14px;font-weight:700}
.tools svg{width:18px;height:18px;display:block;margin:auto;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;fill:none}
.tag{position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;pointer-events:none;will-change:transform}
.tag.on{visibility:visible}
.tag span{display:block;transform:translate(-50%,-50%);font-size:13px;line-height:1.3;color:var(--mutedText);text-shadow:0 0 4px var(--background),0 0 4px var(--background),0 0 8px var(--background)}
.tag.part span{pointer-events:auto;cursor:pointer;padding:5px 11px;border-radius:99px;background:var(--text);color:var(--background);font-weight:700;font-size:14px;text-shadow:none}
.tag.part.sel span{background:var(--accent);color:var(--accentText)}
.lead{position:absolute;left:0;top:0;height:1.5px;transform-origin:0 50%;background:var(--mutedText);opacity:.75;visibility:hidden;pointer-events:none}
.lead.on{visibility:visible}
.hint{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:14px;color:var(--mutedText);pointer-events:none}
.card{grid-area:stage;align-self:end;margin:0 10px 6px;padding:14px 16px 15px;border-radius:18px;background:var(--panel);position:relative;z-index:1;animation:up .28s cubic-bezier(.2,.8,.3,1)}
.card[hidden]{display:none}
@keyframes up{from{transform:translateY(24px);opacity:0}}
.card h3{display:flex;align-items:center;gap:10px;font-size:25px;line-height:1.25;font-weight:700;padding-right:44px}
.rare{flex:none;font-size:13px;line-height:1;font-weight:700;padding:5px 8px;border-radius:6px;background:var(--rare);color:var(--rareText)}
.card dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 14px;margin-top:9px}
.card dt{color:var(--mutedText);font-size:14px;line-height:1.6}
.card dd{font-weight:700;font-size:16px}
.x{position:absolute;right:6px;top:6px;width:44px;height:44px}
.x svg{width:18px;height:18px;display:block;margin:auto;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
.list{grid-area:list;list-style:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:8px 10px 10px}
.list button{width:100%;min-height:46px;padding:5px 2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;position:relative;border-radius:12px;box-shadow:inset 0 0 0 1px var(--line);font-size:14px;line-height:1.3;font-weight:700;transition:background .2s}
.list button[aria-pressed=true]{background:var(--panel);box-shadow:inset 0 0 0 2px var(--accent)}
.list button span{white-space:nowrap}.list i{flex:none;width:26px;height:6px;border-radius:3px;background:var(--c)}
.list .rare{position:absolute;right:-2px;top:-7px;font-size:11px;padding:3px 5px}
@container (max-width:350px){.list{gap:4px;padding-inline:6px}.list button{font-size:13px}}
@container (max-width:679.9px){.root:has(.card:not([hidden])) .stage img{height:calc(100% - 150px)}}
@container (min-width:680px){
 .root{grid-template:"stage places" auto "stage list" auto "stage card" minmax(0,1fr)/minmax(0,1fr) 300px}
 .places{padding:14px 14px 6px}.list{grid-template-columns:repeat(2,minmax(0,1fr));padding:8px 14px}
 .card{grid-area:card;align-self:start;margin:8px 14px}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const icon = d => `<svg viewBox="0 0 18 18" aria-hidden="true"><path d="${d}"/></svg>`;
const has3D = () => { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; g.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; } };

class HorumonMap extends HTMLElement {
  static observedAttributes = ['height'];
  attributeChangedCallback(_, __, v) { this.style.height = v ? (/^\d+$/.test(v) ? v + 'px' : v) : ''; }

  connectedCallback() {
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); this._ready = this._build(); }
    this._io = new IntersectionObserver(([e]) => {
      this._visible = e.isIntersecting;
      if (this._visible) this._ready.then(() => this._load3D());
      this._view?.setVisible(this._visible);
    });
    this._io.observe(this);
  }
  disconnectedCallback() {
    this._io?.disconnect();
    // 同じページ内での移動では作り直さない
    queueMicrotask(() => { if (!this.isConnected) this._drop3D(); });
  }

  async _build() {
    const get = async (attr, file) => {
      const r = await fetch(new URL(this.getAttribute(attr) || file, this.hasAttribute(attr) ? document.baseURI : BASE));
      if (!r.ok) throw new Error(`horumon-map: ${r.url} を読み込めません (${r.status})`);
      return r.json();
    };
    const [data, theme] = await Promise.all([get('data', 'data.json'), get('theme', 'theme.json')]);
    this.data = data; this.theme = theme; this._sel = null; this._place = null;
    const style = el('style'); style.textContent = CSS;
    const root = this._root = el('div', 'root');
    root.style.setProperty('--font', theme.font);
    for (const [k, v] of Object.entries(theme.colors)) root.style.setProperty('--' + k, v);

    const nav = el('div', 'places'); nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', '場所');
    this._pb = data.places.map(p => {
      const b = el('button', '', p.label); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.disabled = !data.parts.some(q => q.place === p.id);
      b.onclick = () => this.showPlace(p.id); nav.append(b); return [p.id, b];
    });

    const stage = this._stage = el('div', 'stage'); stage.tabIndex = 0;
    stage.setAttribute('role', 'group'); stage.setAttribute('aria-label', '牛の部位の立体図。矢印キーで回転できます');
    this._img = el('img'); this._img.alt = ''; stage.append(this._img);
    this._hint = el('div', 'hint', data.hint); stage.append(this._hint);
    const tools = el('div', 'tools');
    for (const [label, html, fn] of [
      ['全体を見る', '全体', () => this.showAll()],
      ['拡大', icon('M9 3v12M3 9h12'), () => this._view?.zoom(.75)],
      ['縮小', icon('M3 9h12'), () => this._view?.zoom(1.33)]]) {
      const b = el('button'); b.type = 'button'; b.innerHTML = html; b.setAttribute('aria-label', label); b.onclick = fn; tools.append(b);
    }
    stage.append(tools);

    this._card = el('div', 'card'); this._card.hidden = true; this._card.setAttribute('aria-live', 'polite');
    const list = el('ul', 'list');
    this._lb = data.parts.map(p => {
      const li = el('li'), b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.style.setProperty('--c', theme.parts[p.id] || theme.colors.accent);
      b.append(el('i'), el('span', '', p.name)); if (p.badge) b.append(el('span', 'rare', p.badge));
      b.onclick = () => this.select(p.id); li.append(b); list.append(li); return [p.id, b];
    });
    root.append(nav, stage, this._card, list);
    this.shadowRoot.append(style, root);
    this._picture();
  }

  async _load3D() {
    if (this._view || this._loading || this.getAttribute('mode') === 'image') return;
    if (!has3D()) return this._noView();
    this._loading = true;
    try {
      const { createView } = await import(new URL('horumon-map-3d.js', BASE));
      if (!this.isConnected) return;
      this._view = createView({
        stage: this._stage, before: this._stage.querySelector('.tools'), data: this.data, theme: this.theme,
        covered: () => { const c = this._card, a = this._stage.getBoundingClientRect(), b = c.getBoundingClientRect(); return c.hidden || b.left >= a.right - 1 ? 0 : Math.max(0, a.bottom - b.top); },
        onPick: id => id ? this.select(id) : null,
        onLost: () => { this._drop3D(); this._noView(); },
      });
      this._sync(true); this._view.setVisible(this._visible); this._root.classList.add('live');
    } catch (e) { console.warn(e); this._noView(); }
    finally { this._loading = false; }
  }
  _noView() { this.setAttribute('mode', 'image'); this._picture(); }
  _drop3D() { this._view?.dispose(); this._view = null; this._root?.classList.remove('live'); }
  // 3Dが使えないときの静止画(選んだ場所・部位に合わせて差し替え)
  _picture() { if (!this._view) this._img.src = new URL(`fallback/${this._sel || this._place || 'all'}.webp`, BASE); }

  /* 外から呼べる操作 */
  showAll() { this._sel = this._place = null; this._sync(); }
  showPlace(id) { this._sel = null; this._place = id; this._sync(); }
  select(id) { const p = this.data.parts.find(q => q.id === id); if (!p) return; this._sel = id; this._place = p.place; this._sync(); }

  _sync(jump) {
    for (const [id, b] of this._pb) b.setAttribute('aria-pressed', id === this._place);
    for (const [id, b] of this._lb) b.setAttribute('aria-pressed', id === this._sel);
    const p = this.data.parts.find(q => q.id === this._sel), c = this._card, L = this.data.cardLabels;
    this._hint.hidden = !!p; this._hint.style.display = p ? 'none' : '';
    c.hidden = !p; c.replaceChildren();
    if (p) {
      const h = el('h3', '', p.name); if (p.badge) h.append(el('span', 'rare', p.badge));
      const dl = el('dl');
      dl.append(el('dt', '', L.description), el('dd', '', p.description));
      // hide-places 属性があるときは、「場所」の行を出さない
      if (!this.hasAttribute('hide-places')) dl.append(el('dt', '', L.place), el('dd', '', this.data.places.find(q => q.id === p.place)?.label));
      const x = el('button', 'x'); x.type = 'button'; x.setAttribute('aria-label', '閉じる'); x.innerHTML = icon('M4 4l10 10M14 4L4 14');
      x.onclick = () => this.showPlace(p.place);
      c.append(h, dl, x);
    }
    this._view?.show(this._place, this._sel, jump); this._picture();
    // 選んだ部位が変わったら、ページへ知らせる(選択が外れたときの id は null)
    if ((this._told ?? null) !== this._sel) { this._told = this._sel; this.dispatchEvent(new CustomEvent('part-select', { detail: { id: this._sel } })); }
  }
}
if (!customElements.get('horumon-map')) customElements.define('horumon-map', HorumonMap);