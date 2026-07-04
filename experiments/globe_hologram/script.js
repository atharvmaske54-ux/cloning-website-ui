/* ═══════════════════════════════════════════════════════════════
   GLOBE HOLOGRAM — Single Canvas Master Engine

   Architecture:
   ─ ONE fixed <canvas> behind all sections (z-index:0)
   ─ MASTER RAF LOOP decides what to draw at all times:
       · Hero / pre-scroll   → frame 0  (dark, pre-burst)
       · Scroll section      → frame scrubber (0 → 239)
       · Orbit section       → loops frames 5–14 (star pulsing)
       · Outro               → canvas hidden behind solid bg
   ─ OrbitalSystem runs its own RAF for the 3D item positions
═══════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────
   CONFIG
────────────────────────────────────────────────────────────── */
const FRAME_COUNT  = 240;
const FRAME_DIR    = 'ezgif-6b556af8526c6c94-jpg/';
const FRAME_PREFIX = 'ezgif-frame-';
const FRAME_EXT    = '.jpg';

/* Static frame shown in orbit section */
const ORBIT_FRAME_START = 0;   // frame 1 — the raw cyan sunburst point

/* ──────────────────────────────────────────────────────────────
   DOM REFS
────────────────────────────────────────────────────────────── */
const canvas        = document.getElementById('globe-canvas');
const ctx           = canvas.getContext('2d');
const scrollSection = document.getElementById('scroll-section');
const progressFill  = document.getElementById('progress-fill');
const frameCounter  = document.getElementById('frame-counter');
const cards         = document.querySelectorAll('.card');

/* ──────────────────────────────────────────────────────────────
   FRAME STORE
────────────────────────────────────────────────────────────── */
const images = new Array(FRAME_COUNT);
let loaded   = 0;

/* ──────────────────────────────────────────────────────────────
   LOADING OVERLAY
────────────────────────────────────────────────────────────── */
const overlay = document.createElement('div');
overlay.id = 'loading-overlay';
overlay.innerHTML = `
  <div class="loading-globe"></div>
  <div class="loading-text">Initialising hologram…</div>
  <div class="loading-bar-wrap">
    <div class="loading-bar-fill" id="loading-bar"></div>
  </div>
`;
document.body.appendChild(overlay);
const loadingBar = document.getElementById('loading-bar');

/* ──────────────────────────────────────────────────────────────
   CANVAS RESIZE
────────────────────────────────────────────────────────────── */
function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* Initial black fill */
ctx.fillStyle = '#010d15';
ctx.fillRect(0, 0, canvas.width, canvas.height);

/* ──────────────────────────────────────────────────────────────
   DRAW FRAME (cover-fit)
────────────────────────────────────────────────────────────── */
let currentFrameIdx = -1;

function drawFrame(idx) {
  const img = images[idx];
  if (!img || !img.complete) return;

  const cw = canvas.width,  ch = canvas.height;
  const iw = img.naturalWidth  || img.width  || 1;
  const ih = img.naturalHeight || img.height || 1;
  const s  = Math.max(cw / iw, ch / ih);

  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, (cw - iw * s) / 2, (ch - ih * s) / 2, iw * s, ih * s);
  currentFrameIdx = idx;
}

/* ──────────────────────────────────────────────────────────────
   SCROLL PROGRESS HELPERS
────────────────────────────────────────────────────────────── */
function getScrubProgress() {
  if (!scrollSection) return -1;
  const rect   = scrollSection.getBoundingClientRect();
  const total  = scrollSection.offsetHeight - window.innerHeight;
  return -rect.top / total;          /* un-clamped: <0 before, >1 after */
}

function getOrbitProgress() {
  const sec = document.getElementById('orbit-scroll-section');
  if (!sec) return -1;
  const rect  = sec.getBoundingClientRect();
  const total = sec.offsetHeight - window.innerHeight;
  return -rect.top / total;          /* un-clamped */
}

/* ──────────────────────────────────────────────────────────────
   CARD FADE
────────────────────────────────────────────────────────────── */
const FADE_WIN = 0.055;

function updateCards(sp) {
  cards.forEach(card => {
    const s = parseFloat(card.dataset.start);
    const e = parseFloat(card.dataset.end);
    let opacity = 0, ty = 22;
    if (sp >= s && sp <= e) {
      const a = Math.min((sp - s) / FADE_WIN, (e - sp) / FADE_WIN, 1);
      opacity = a; ty = (1 - a) * 22;
    }
    card.style.opacity   = opacity;
    card.style.transform = `translateY(calc(-50% + ${ty}px))`;
  });
}

/* ──────────────────────────────────────────────────────────────
   MASTER RENDER LOOP
   Runs at ~60 fps. Decides which frame to draw based on scroll.
────────────────────────────────────────────────────────────── */
let orbitElapsed  = 0;
let lastTimestamp = null;
let masterRaf     = null;

function masterLoop(ts) {
  const dt = lastTimestamp ? Math.min((ts - lastTimestamp) / 1000, 0.1) : 0;
  lastTimestamp = ts;

  const sp = getScrubProgress();    /* scroll-section progress   */
  const op = getOrbitProgress();    /* orbit-section progress    */

  let targetIdx;

  if (sp >= 0 && sp <= 1) {
    /* ── SCROLL SECTION: scrub frames 0–239 ── */
    targetIdx = Math.min(Math.floor(sp * FRAME_COUNT), FRAME_COUNT - 1);

    /* Update progress bar + frame counter */
    progressFill.style.width = `${sp * 100}%`;
    frameCounter.textContent = `FRAME ${String(targetIdx + 1).padStart(3,'0')} / ${FRAME_COUNT}`;
    updateCards(sp);

  } else if (op >= -0.02) {
    /* ── ORBIT SECTION: static star, frame 5 ── */
    targetIdx = ORBIT_FRAME_START;

  } else {
    /* ── HERO or pre-scroll: show first frame ── */
    targetIdx = 0;
  }

  /* Only redraw when frame actually changes */
  if (targetIdx !== currentFrameIdx) {
    drawFrame(targetIdx);
  }

  masterRaf = requestAnimationFrame(masterLoop);
}

/* ──────────────────────────────────────────────────────────────
   PRELOAD FRAMES
────────────────────────────────────────────────────────────── */
function padNum(n) { return String(n).padStart(3, '0'); }

function preloadFrames() {
  const keyStep  = 10;
  const order    = [];

  /* Priority 1: key frames (every 10th) for quick start */
  for (let i = 1; i <= FRAME_COUNT; i += keyStep) order.push(i);
  /* Priority 2: all remaining frames */
  for (let i = 1; i <= FRAME_COUNT; i++) { if (i % keyStep !== 1) order.push(i); }

  const keyTotal = Math.ceil(FRAME_COUNT / keyStep);

  order.forEach(n => {
    const img = new Image();
    const idx = n - 1;

    const checkLoaded = () => {
      loadingBar.style.width = `${(loaded / FRAME_COUNT) * 100}%`;
      if (loaded >= keyTotal && !overlay.classList.contains('hidden')) {
        overlay.classList.add('hidden');
        drawFrame(0);
        if (!masterRaf) masterRaf = requestAnimationFrame(masterLoop);
      }
      if (loaded === FRAME_COUNT) {
        currentFrameIdx = -1;
      }
    };

    img.onload = () => {
      images[idx] = img;
      loaded++;
      checkLoaded();
    };

    img.onerror = () => { 
      images[idx] = null; 
      loaded++; 
      checkLoaded();
    };
    img.src = `${FRAME_DIR}${FRAME_PREFIX}${padNum(n)}${FRAME_EXT}`;
    images[idx] = img;
  });
}

preloadFrames();

/* ══════════════════════════════════════════════════════════════
   INTRO VIDEO HANDLING
══════════════════════════════════════════════════════════════ */
(function initVideoIntro() {
  const videoIntro = document.getElementById('video-intro');
  const introVid = document.getElementById('intro-vid');
  
  if (videoIntro && introVid) {
    let hidden = false;
    
    const hideVideo = () => {
      if (hidden) return;
      hidden = true;
      videoIntro.style.opacity = '0';
      setTimeout(() => {
        videoIntro.style.display = 'none';
      }, 1000);
    };

    // Hide when video ends normally
    introVid.addEventListener('ended', hideVideo);
    
    // Allow user to click to skip
    videoIntro.addEventListener('click', hideVideo);
    
    // Fallback: forcefully hide after 6 seconds if it gets stuck
    setTimeout(hideVideo, 6000);
  }
})();

/* ══════════════════════════════════════════════════════════════
   HERO PARTICLES
══════════════════════════════════════════════════════════════ */
(function initParticles() {
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const pc   = document.createElement('canvas');
  pc.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1;';
  hero.appendChild(pc);
  const pCtx = pc.getContext('2d');
  const resize = () => { pc.width = hero.offsetWidth; pc.height = hero.offsetHeight; };
  resize();
  window.addEventListener('resize', resize);
  const pts = Array.from({ length: 65 }, () => ({
    x: Math.random(), y: Math.random(),
    r: Math.random() * 1.5 + 0.3,
    dx: (Math.random() - 0.5) * 0.00022,
    dy: (Math.random() - 0.5) * 0.00022,
    o: Math.random() * 0.5 + 0.1,
  }));
  function tick() {
    pCtx.clearRect(0, 0, pc.width, pc.height);
    pts.forEach(p => {
      p.x = (p.x + p.dx + 1) % 1;
      p.y = (p.y + p.dy + 1) % 1;
      pCtx.beginPath();
      pCtx.arc(p.x * pc.width, p.y * pc.height, p.r, 0, Math.PI * 2);
      pCtx.fillStyle = `rgba(0,229,255,${p.o})`;
      pCtx.fill();
    });
    requestAnimationFrame(tick);
  }
  tick();
})();


/* ══════════════════════════════════════════════════════════════
   OUTRO ENTRANCE
══════════════════════════════════════════════════════════════ */
(function outroObserver() {
  const outro = document.querySelector('.outro-inner');
  if (!outro) return;
  outro.style.opacity = '0';
  new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting)
        e.target.style.animation = 'heroReveal 1s cubic-bezier(0.16,1,0.3,1) both';
    });
  }, { threshold: 0.2 }).observe(outro);
})();


/* ══════════════════════════════════════════════════════════════
   3D ORBITAL SYSTEM
══════════════════════════════════════════════════════════════ */

/* ── Service definitions ── */
const SERVICES = [
  {
    short: 'Web Design & Dev',
    title: 'Website Design & Development',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2"/>
      <path d="M8 21h8M12 17v4"/>
      <path d="M7 8l-2 2 2 2M17 8l2 2-2 2M13 7l-2 4"/>
    </svg>`,
    desc: 'We create visually stunning, high-performing, and user-friendly websites that help businesses build strong digital presence and convert visitors into customers.',
  },
  {
    short: 'Mobile Apps',
    title: 'High Performance Mobile Apps',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <rect x="7" y="2" width="10" height="20" rx="2"/>
      <path d="M11 18h2M10 6h4"/>
    </svg>`,
    desc: 'We build fast, secure, and scalable mobile applications as per client customization that deliver smooth performance and exceptional user experiences across all devices.',
  },
  {
    short: 'DevOps & CI/CD',
    title: 'DevOps Automation & Deployment',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3a9 9 0 0 1 9 9"/>
      <path d="M12 21a9 9 0 0 1-9-9"/>
      <path d="M3 12a9 9 0 0 1 9-9"/>
      <polyline points="16 3 12 3 12 7"/>
      <polyline points="8 21 12 21 12 17"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>`,
    desc: 'We streamline your development and operations with automated pipelines, faster deployments, and reliable infrastructure to deliver software quickly and securely.',
  },
  {
    short: 'Maintenance & Support',
    title: 'Reliable Maintenance & Support',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      <path d="M9 12l2 2 4-4"/>
    </svg>`,
    desc: 'We provide dependable maintenance and support services which improves performance and ensures your software systems operate smoothly and efficiently at all times.',
  },
  {
    short: 'Digital Marketing',
    title: 'Digital Marketing Services',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
    </svg>`,
    desc: 'We help businesses grow online by increasing visibility, driving targeted traffic, and converting visitors into loyal customers through data-driven digital strategies.',
  },
  {
    short: 'Tech Training',
    title: 'Industry Oriented Technical Training',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
      <path d="M6 12v5c3 3 9 3 12 0v-5"/>
    </svg>`,
    desc: 'We provide hands-on, industry-focused tech training by industry professionals to equip professionals with the latest skills and tools demanded by the IT sector.',
  },
];

/* ──────────────────────────────────────────────────────────────
   OrbitalSystem
────────────────────────────────────────────────────────────── */
class OrbitalSystem {
  constructor(stage, services) {
    this.stage    = stage;
    this.services = services;

    /* Physics */
    this.tiltDeg   = 15;       // flatter orbit plane — feels like ring around a star
    this.fov       = 980;
    this.autoSpeed = 18;   /* °/second for auto-rotation */

    /* State */
    this.angle          = 0;
    this._autoBaseAngle = 0;
    this._autoStartTime = null;
    this.paused         = false;
    this.activeIdx      = null;
    this.raf            = null;
    this.items          = [];

    this._measure();
    this._buildItems();
    this._buildRingCanvas();
    this._bindResize();
    this.start();
  }

  _measure() {
    this.stageW = this.stage.offsetWidth;
    this.stageH = this.stage.offsetHeight;
    this.cx     = this.stageW / 2;
    this.cy     = this.stageH / 2;
    this.radius = Math.min(Math.max(Math.min(this.stageW, this.stageH) * 0.38, 180), 340);
  }

  _buildItems() {
    this.services.forEach((svc, i) => {
      const el = document.createElement('div');
      el.className = 'orbit-item';
      el.id        = `orbit-node-${i}`;
      el.innerHTML = `
        <div class="orb-pill">
          <div class="orb-icon-wrap">${svc.icon}</div>
          <span class="orb-name">${svc.short}</span>
        </div>
        <div class="orb-desc">
          <div class="orb-desc-header">
            <div class="orb-desc-icon">${svc.icon}</div>
            <div class="orb-desc-title">${svc.title}</div>
          </div>
          <div class="orb-desc-divider"></div>
          <p class="orb-desc-body">${svc.desc}</p>
        </div>
      `;

      el.addEventListener('mouseenter', () => {
        this.paused         = true;
        this.activeIdx      = i;
        this._autoBaseAngle = this.angle;
        this._autoStartTime = null;
        el.classList.add('active');
      });

      el.addEventListener('mouseleave', () => {
        this.paused         = false;
        this.activeIdx      = null;
        this._autoBaseAngle = this.angle;
        this._autoStartTime = null;
        el.classList.remove('active');
      });

      this.stage.appendChild(el);
      this.items.push({ el, baseAngle: (i / this.services.length) * 360 });
    });
  }

  _buildRingCanvas() {
    this.ringCvs = document.getElementById('orbit-ring-cvs');
    if (!this.ringCvs) return;
    this._resizeRingCanvas();
    this._drawRing();
  }

  _resizeRingCanvas() {
    if (!this.ringCvs) return;
    this.ringCvs.width  = this.stageW;
    this.ringCvs.height = this.stageH;
  }

  _drawRing() {
    if (!this.ringCvs) return;
    const rc   = this.ringCvs.getContext('2d');
    const tRad = this.tiltDeg * Math.PI / 180;
    const rx   = this.radius;
    const ry   = this.radius * Math.sin(tRad);

    rc.clearRect(0, 0, this.stageW, this.stageH);

    /* Three nested ellipses for a neon glow ring */
    [[2.5, 0.06], [1.2, 0.18], [0.5, 0.35]].forEach(([lw, alpha]) => {
      rc.save();
      rc.shadowBlur  = 14;
      rc.shadowColor = `rgba(0,229,255,${alpha * 0.7})`;
      rc.beginPath();
      rc.ellipse(this.cx, this.cy, rx, ry, 0, 0, Math.PI * 2);
      rc.strokeStyle = `rgba(0,229,255,${alpha})`;
      rc.lineWidth   = lw;
      rc.stroke();
      rc.restore();
    });

    /* Inner dashed track */
    rc.save();
    rc.setLineDash([4, 9]);
    rc.beginPath();
    rc.ellipse(this.cx, this.cy, rx * 0.65, ry * 0.65, 0, 0, Math.PI * 2);
    rc.strokeStyle = 'rgba(0,229,255,0.07)';
    rc.lineWidth   = 1;
    rc.stroke();
    rc.restore();
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      this._measure();
      this._resizeRingCanvas();
      this._drawRing();
    });
  }

  /* 3D projection — circle tilted by tiltDeg from horizontal */
  _project(angleDeg) {
    const θ    = angleDeg * Math.PI / 180;
    const tilt = this.tiltDeg * Math.PI / 180;
    const sinθ = Math.sin(θ);

    const x3d = Math.cos(θ) * this.radius;
    const z3d = sinθ * Math.cos(tilt) * this.radius;
    const y3d = -sinθ * Math.sin(tilt) * this.radius;

    const scale = this.fov / (this.fov - z3d);
    return {
      x:     x3d * scale,
      y:     y3d * scale,
      scale,
      normZ: (sinθ * Math.cos(tilt) + 1) / 2,   /* 0=back, 1=front */
    };
  }

  /* Orbit scroll progress (un-clamped) */
  _getOrbitScrollProgress() {
    const sec = document.getElementById('orbit-scroll-section');
    if (!sec) return -1;
    const rect  = sec.getBoundingClientRect();
    const total = sec.offsetHeight - window.innerHeight;
    return total > 0 ? -rect.top / total : 0;
  }

  _renderItems() {
    this.items.forEach((item, i) => {
      const proj = this._project(item.baseAngle + this.angle);
      const sx   = this.cx + proj.x;
      const sy   = this.cy + proj.y;

      item.el.style.transform =
        `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px) translate(-50%,-50%) scale(${proj.scale.toFixed(4)})`;

      item.el.style.opacity =
        (i === this.activeIdx ? 1 : 0.28 + 0.72 * proj.normZ).toFixed(3);

      item.el.style.zIndex = i === this.activeIdx ? 500 : Math.round(proj.normZ * 100);

      /* Description card side: left half → card right; right half → card left */
      proj.x < 0
        ? item.el.classList.add('card-right')
        : item.el.classList.remove('card-right');
    });
  }

  update() {
    if (!this.paused) {
      const sp = this._getOrbitScrollProgress();

      if (sp >= 0 && sp <= 1) {
        /* SCROLL-DRIVEN: map [0,1] → [0°,360°] */
        this.angle          = sp * 360;
        this._autoBaseAngle = this.angle;
        this._autoStartTime = null;
      } else {
        /* AUTO-ROTATE (before section AND after fully scrolled) */
        if (!this._autoStartTime) this._autoStartTime = performance.now();
        const secs = (performance.now() - this._autoStartTime) / 1000;
        this.angle = this._autoBaseAngle + secs * this.autoSpeed;
      }
    } else {
      /* Paused on hover — snapshot for seamless resume */
      this._autoBaseAngle = this.angle;
      this._autoStartTime = null;
    }

    this._renderItems();
    this.raf = requestAnimationFrame(() => this.update());
  }

  start() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.update();
  }
}

/* ── Init orbit ── */
(function initOrbit() {
  const stage = document.getElementById('orbit-stage');
  if (!stage) return;
  requestAnimationFrame(() => { window._orbit = new OrbitalSystem(stage, SERVICES); });
})();
