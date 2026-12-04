/**
 * Scroll-scrubbed image sequence drawn to a <canvas>.
 *
 * Seeking an MP4 on every scroll tick stutters because the decoder has to
 * rebuild each frame from the previous keyframe. Pre-decoded image frames can
 * be painted instantly, so scrubbing stays locked to the scroll position.
 *
 * Frames load coarse-to-fine (every 16th, then 8th, 4th, 2nd, all) so the
 * whole timeline is scrubbable almost immediately and sharpens as it loads.
 */
export class FrameSequence {
  constructor(canvas, { count, src, onProgress = () => {}, onFirstPass = () => {} }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.count = count;
    this.src = src;
    this.onProgress = onProgress;
    this.onFirstPass = onFirstPass;

    this.images = new Array(count);
    this.loaded = new Uint8Array(count);
    this.loadedCount = 0;

    this.target = 0;      // 0..1 requested
    this.current = 0;     // 0..1 smoothed
    this.drawnIndex = -1;
    this.needsDraw = true;

    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize, { passive: true });
    this._resize();
    this._load();
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.imageSmoothingQuality = 'high';
    this.needsDraw = true;
    this.drawnIndex = -1;
  }

  _order() {
    const order = [];
    const seen = new Uint8Array(this.count);
    for (const step of [16, 8, 4, 2, 1]) {
      for (let i = 0; i < this.count; i += step) {
        if (!seen[i]) { seen[i] = 1; order.push(i); }
      }
    }
    if (!seen[this.count - 1]) order.push(this.count - 1);
    return order;
  }

  _load() {
    const order = this._order();
    const firstPassSize = Math.ceil(this.count / 16) + 1;
    let cursor = 0;
    let firstPassDone = false;
    const PARALLEL = 6;

    const next = () => {
      if (cursor >= order.length) return;
      const idx = order[cursor++];
      const img = new Image();
      img.decoding = 'async';
      img.src = this.src(idx);
      const done = () => {
        this.images[idx] = img;
        this.loaded[idx] = 1;
        this.loadedCount++;
        this.needsDraw = true;
        this.onProgress(this.loadedCount / this.count);
        if (!firstPassDone && this.loadedCount >= firstPassSize) {
          firstPassDone = true;
          this.onFirstPass();
        }
        next();
      };
      // decode() avoids a jank spike the first time the frame is painted
      img.decode ? img.decode().then(done, () => { this.loadedCount++; next(); }) : (img.onload = done);
    };
    for (let i = 0; i < PARALLEL; i++) next();
  }

  set(progress) {
    this.target = Math.max(0, Math.min(1, progress));
  }

  /** Returns smoothed progress. Call once per animation frame. */
  update(lerp = 0.2) {
    const d = this.target - this.current;
    this.current = Math.abs(d) < 0.00005 ? this.target : this.current + d * lerp;

    const want = Math.round(this.current * (this.count - 1));
    const idx = this._nearestLoaded(want);
    if (idx !== -1 && (idx !== this.drawnIndex || this.needsDraw)) {
      this._draw(idx);
    }
    return this.current;
  }

  _nearestLoaded(i) {
    if (this.loaded[i]) return i;
    for (let r = 1; r < this.count; r++) {
      if (i - r >= 0 && this.loaded[i - r]) return i - r;
      if (i + r < this.count && this.loaded[i + r]) return i + r;
    }
    return -1;
  }

  _draw(idx) {
    const img = this.images[idx];
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    this.ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    this.drawnIndex = idx;
    this.needsDraw = false;
  }
}
