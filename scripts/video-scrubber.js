/**
 * Smooth Scroll-Driven Video Scrubber
 * Interpolates scroll progress into frame-accurate video seeking
 * without choking the browser's media decoder.
 */
export class VideoScrubber {
  constructor(videoEl, options = {}) {
    this.video = videoEl;
    this.onUpdate = options.onUpdate || (() => {});
    this.onReady = options.onReady || (() => {});

    this.duration = 0;
    this.targetProgress = 0;
    this.currentProgress = 0;
    this.isCinemaMode = false;
    this.isReady = false;
    this.rafId = null;

    this._init();
  }

  _init() {
    const handleMeta = () => {
      if (this.video.duration && Number.isFinite(this.video.duration)) {
        this.duration = this.video.duration;
        this.startOffset = Math.min(1.4, this.duration * 0.04);
        if (!this.isReady) {
          this.isReady = true;
          this.video.pause();
          // Force initial frame decode & paint past any fade-from-black
          if (this.video.currentTime < this.startOffset) {
            this.video.currentTime = this.startOffset;
          }
          this.onReady(this.duration);
        }
      }
    };

    if (this.video.readyState >= 2) {
      handleMeta();
    } else {
      this.video.addEventListener('loadeddata', handleMeta, { once: true });
      this.video.addEventListener('loadedmetadata', handleMeta, { once: true });
    }

    // Fallback: ensure video buffers early
    this.video.load();
    this._tick();
  }

  setProgress(progress) {
    this.targetProgress = Math.max(0, Math.min(1, progress));
  }

  toggleCinemaMode() {
    this.isCinemaMode = !this.isCinemaMode;
    if (this.isCinemaMode) {
      this.video.loop = true;
      this.video.play().catch(() => {});
    } else {
      this.video.pause();
      this.video.loop = false;
    }
    return this.isCinemaMode;
  }

  _tick = () => {
    this.rafId = requestAnimationFrame(this._tick);

    if (!this.isReady || !this.duration) return;

    if (this.isCinemaMode) {
      const p = this.video.currentTime / this.duration;
      this.currentProgress = p;
      this.onUpdate(p, this.video.currentTime, this.duration);
      return;
    }

    // Smooth exponential damping toward target scroll progress
    const diff = this.targetProgress - this.currentProgress;
    if (Math.abs(diff) > 0.0001) {
      this.currentProgress += diff * 0.14;
    } else {
      this.currentProgress = this.targetProgress;
    }

    const start = this.startOffset || 0;
    const end = Math.max(start + 0.1, this.duration - 0.04);
    const desiredTime = start + this.currentProgress * (end - start);

    if (!this.video.seeking && Math.abs(this.video.currentTime - desiredTime) > 0.018) {
      this.video.currentTime = desiredTime;
    }

    this.onUpdate(this.currentProgress, desiredTime, this.duration);
  };

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
