"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const DELIVERABLES = [
  {
    num: "01",
    title: "Live Location",
    description: "Share your location with your safety network.",
    side: "left" as const,
  },
  {
    num: "02",
    title: "Audio",
    description: "Record audio evidence during an emergency.",
    side: "right" as const,
  },
  {
    num: "03",
    title: "Video",
    description: "Capture video evidence securely.",
    side: "left" as const,
  },
  {
    num: "04",
    title: "Guardians",
    description: "Stay connected with trusted contacts.",
    side: "right" as const,
  },
  {
    num: "05",
    title: "Volunteers",
    description: "Connect with verified nearby volunteers.",
    side: "left" as const,
  },
];

const SAFETY_TOOLS = [
  {
    num: "01",
    title: "Live Location",
    description: "Share your location with your safety network.",
  },
  {
    num: "02",
    title: "Audio",
    description: "Record audio evidence during an emergency.",
  },
  {
    num: "03",
    title: "Video",
    description: "Capture video evidence securely.",
  },
  {
    num: "04",
    title: "Guardians",
    description: "Stay connected with trusted contacts.",
  },
  {
    num: "05",
    title: "Volunteers",
    description: "Connect with verified nearby volunteers.",
  },
  {
    num: "06",
    title: "Protection",
    description: "Built around rapid emergency response.",
  },
];

const STORIES = [
  {
    id: "walk",
    label: "01 · Walk with Confidence",
    title: "Protected on every journey.",
    description:
      "Move freely through your day knowing SafeHer keeps your live location ready to share with your safety network.",
    image: "/photos/cartoon-walk.jpg",
    alt: "Illustrated young woman walking calmly along a warm lantern-lit path inside a protective rose-amber halo",
    highlights: ["Live Location Sharing", "Audio & Video Evidence"],
  },
  {
    id: "network",
    label: "02 · Instant Safety Network",
    title: "Guardians & volunteers, one tap away.",
    description:
      "When you trigger SOS, SafeHer connects you immediately with trusted family guardians and verified nearby volunteers.",
    image: "/photos/cartoon-network.jpg",
    alt: "Illustrated young woman holding a glowing phone connecting via warm signal waves to her guardians and a nearby volunteer with a lantern",
    highlights: ["Trusted Guardians", "Verified Volunteers"],
  },
];

const STEPS = [
  {
    number: "01",
    title: "Create your account",
    description: "Choose your role and create your SafeHer profile.",
  },
  {
    number: "02",
    title: "Build your network",
    description: "Connect guardians and trusted people.",
  },
  {
    number: "03",
    title: "Trigger SOS",
    description: "Send an emergency alert with your location.",
  },
  {
    number: "04",
    title: "Get help",
    description: "Your safety network can respond immediately.",
  },
];

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export default function CinematicLanding() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [progress, setProgress] = useState(0);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [staticMode, setStaticMode] = useState(false);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [heroTilt, setHeroTilt] = useState({ rx: 0, ry: 0 });
  const [storyTilt, setStoryTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMode = () => {
      const isReduced = mq.matches;
      const isShort = window.innerHeight < 600;
      setReducedMotion(isReduced);
      setStaticMode(isReduced || isShort);
    };

    updateMode();
    mq.addEventListener("change", updateMode);
    window.addEventListener("resize", updateMode);
    return () => {
      mq.removeEventListener("change", updateMode);
      window.removeEventListener("resize", updateMode);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const y = window.scrollY;
        setHeaderScrolled(y > 24);

        const el = trackRef.current;
        if (!el || staticMode) {
          setProgress(0);
          return;
        }
        const rect = el.getBoundingClientRect();
        const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
        setProgress(clamp01(-rect.top / scrollable));
      });
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [staticMode]);

  useEffect(() => {
    if (reducedMotion || staticMode) {
      setMouse({ x: 0, y: 0 });
      return;
    }

    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      setMouse({ x: nx, y: ny });
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [reducedMotion, staticMode]);

  // Camera progress choreography (reversible forward & backward)
  // 0.00 -> 0.42: camera gently pushes into the warm lit studio scene
  // 0.42 -> 0.58: scene settles to reveal the 5 SafeHer deliverables
  // 0.58 -> 1.00: deliverables reveal sequentially
  const zoomIn = smoothstep(0.02, 0.40, progress);
  const pullBack = smoothstep(0.42, 0.60, progress);
  const cameraScale = staticMode ? 1 : 1 + zoomIn * 0.14 - pullBack * 0.14;

  // Giant SAFEHER typography drifts smoothly upward and fades before nav
  const titleFade = staticMode ? 1 : 1 - smoothstep(0.10, 0.34, progress);
  const titleShiftY = staticMode ? 0 : -progress * 48;

  // Description fades smoothly as camera pushes in; primary CTA remains clickable
  const descFade = staticMode ? 1 : 1 - smoothstep(0.08, 0.30, progress);

  // Foreground bokeh slides out of frame during zoom
  const bokehFade = staticMode ? 1 : 1 - smoothstep(0.06, 0.34, progress);
  const bokehSpread = staticMode ? 0 : smoothstep(0.0, 0.36, progress) * 140;

  // Factual line appears during close-up, fades before reveal
  const zoomCaptionOpacity = staticMode
    ? 0
    : smoothstep(0.24, 0.36, progress) * (1 - smoothstep(0.44, 0.52, progress));

  // Mouse parallax offsets (foreground > typography > wall)
  const bgPx = mouse.x * -6;
  const bgPy = mouse.y * -4;
  const titlePx = mouse.x * 8;
  const titlePy = mouse.y * 5;
  const bokehPx = mouse.x * 20;
  const bokehPy = mouse.y * 14;

  const scrollHintOpacity = staticMode ? 0 : 1 - smoothstep(0.02, 0.10, progress);

  return (
    <main className="cine-page">
      {/* Persistent minimal navigation sitting directly on the scene */}
      <header className={`cine-header ${headerScrolled ? "scrolled" : ""}`}>
        <div className="cine-header-inner">
          <Link href="/" className="cine-brand">
            <span className="cine-brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" suppressHydrationWarning>
                <path
                  d="M12 2.5L4.5 5.6V11.2C4.5 16.2 7.7 20.6 12 22C16.3 20.6 19.5 16.2 19.5 11.2V5.6L12 2.5Z"
                  fill="currentColor"
                  fillOpacity="0.16"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  suppressHydrationWarning
                />
              </svg>
            </span>
            <span className="cine-brand-text">
              Safe<span>Her</span>
            </span>
          </Link>

          <nav className="cine-nav-actions" aria-label="Primary navigation">
            <Link href="/login" className="cine-nav-login">
              Login
            </Link>
            <Link href="/register" className="cine-nav-register">
              Register
            </Link>
          </nav>
        </div>
      </header>

      {/* Pinned Cinematic Camera Sequence */}
      <div
        ref={trackRef}
        className={`cine-scroll-track ${staticMode ? "static-mode" : ""}`}
      >
        <section className="cine-stage" aria-label="SafeHer hero scene">
          {/* Seamless full-bleed warm charcoal wall backdrop (zero seams) */}
          <div
            className="cine-bg-extend"
            aria-hidden="true"
            style={{
              transform: `translate3d(${bgPx}px, ${bgPy}px, 0) scale(${cameraScale})`,
            }}
          />

          {/* Warm upper-left key light entrance */}
          <div className="cine-light-veil" aria-hidden="true" />

          {/* Faint editorial SAFEHER watermark on the upper plaster wall */}
          <div
            className="cine-watermark"
            aria-hidden="true"
            style={{
              opacity: titleFade * 0.055,
              transform: `translate3d(${bgPx * 0.8}px, ${titleShiftY * 0.6}px, 0)`,
            }}
          >
            SAFEHER
          </div>

          {/* Interactive Asymmetric Hero Grid (Right above the fold!) */}
          <div
            className="cine-hero-grid"
            style={{
              opacity: descFade,
              transform: `translate3d(0, ${(1 - descFade) * -18}px, 0)`,
            }}
          >
            {/* Left: Editorial Copy & Interactive Scene Toggle */}
            <div className="cine-hero-copy">
              <div className="cine-hero-pill">
                <span className="cine-hero-pill-dot" aria-hidden="true" />
                PERSONAL SAFETY
              </div>

              <h1 className="cine-hero-headline">
                Safety when
                <br />
                <span>you need it.</span>
              </h1>

              <p className="cine-hero-sub">
                SafeHer connects you with trusted guardians and verified
                volunteers during emergencies.
              </p>

              <div className="cine-cta-row">
                <Link href="/register" className="cine-btn-primary">
                  Get started →
                </Link>
              </div>
            </div>

            {/* Right: Luminous Interactive Cartoon Showcase (Walk Safe) */}
            <div
              className="cine-hero-art-wrap"
              onMouseMove={(e) => {
                if (reducedMotion) return;
                const r = e.currentTarget.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width - 0.5;
                const py = (e.clientY - r.top) / r.height - 0.5;
                setHeroTilt({ rx: -py * 8, ry: px * 8 });
              }}
              onMouseLeave={() => setHeroTilt({ rx: 0, ry: 0 })}
            >
              <span className="cine-art-halo ring-a" aria-hidden="true" />
              <span className="cine-art-halo ring-b" aria-hidden="true" />

              <div
                className="cine-hero-art-frame"
                style={{
                  transform: `perspective(1100px) rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg)`,
                }}
              >
                <img
                  src="/photos/cartoon-walk.jpg"
                  alt="Smiling young woman walking calmly along a warm lantern-lit evening path inside a protective halo"
                  className="cine-hero-art-img active"
                />
                <div className="cine-hero-art-sheen" aria-hidden="true" />
              </div>

              {/* Subtle floating glass pills around the rim */}
              <div
                className="cine-float-badge badge-top"
                style={{ transform: `translate3d(${titlePx * 1.1}px, ${titlePy * 1.1}px, 0)` }}
              >
                <span className="cine-badge-dot" aria-hidden="true" />
                Live Location
              </div>
              <div
                className="cine-float-badge badge-bottom"
                style={{ transform: `translate3d(${-titlePx * 0.9}px, ${-titlePy * 0.9}px, 0)` }}
              >
                <span className="cine-badge-dot" aria-hidden="true" />
                Guardians &amp; Volunteers
              </div>
            </div>
          </div>

          {/* Foreground blurred warm bokeh depth layer */}
          <div
            className="cine-bokeh-layer"
            aria-hidden="true"
            style={{
              opacity: bokehFade,
              transform: `translate3d(${bokehPx}px, ${bokehPy}px, 0)`,
            }}
          >
            <span
              className="cine-bokeh b1"
              style={{ transform: `translate3d(${-bokehSpread}px, ${-bokehSpread * 0.4}px, 0)` }}
            />
            <span
              className="cine-bokeh b2"
              style={{ transform: `translate3d(${bokehSpread}px, ${bokehSpread * 0.35}px, 0)` }}
            />
            <span
              className="cine-bokeh b3"
              style={{ transform: `translate3d(${-bokehSpread * 0.7}px, ${bokehSpread * 0.25}px, 0)` }}
            />
          </div>

          {/* Factual line revealed during camera close-up */}
          {!staticMode && (
            <div
              className="cine-zoom-caption"
              style={{
                opacity: zoomCaptionOpacity,
                transform: `translate3d(-50%, ${(1 - zoomCaptionOpacity) * 14}px, 0)`,
              }}
            >
              <p>Built around rapid emergency response.</p>
            </div>
          )}

          {/* Phase 7 (Service Adaptation): 5 Genuine SafeHer Deliverables */}
          <div className="cine-parts-overlay" aria-label="SafeHer safety capabilities">
            <div className="cine-parts-stack">
              {DELIVERABLES.map((item, idx) => {
                const start = 0.56 + idx * 0.075;
                const end = start + 0.10;
                const itemProgress = staticMode ? 1 : smoothstep(start, end, progress);
                const liftY = staticMode ? 0 : (1 - itemProgress) * 34;

                return (
                  <div
                    key={item.num}
                    className={`cine-part-row ${item.side}`}
                    style={{
                      opacity: itemProgress,
                      transform: `translate3d(0, ${liftY}px, 0)`,
                    }}
                  >
                    <div className="cine-part-card">
                      <div className="cine-part-index">{item.num}</div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                    <div className="cine-part-connector" aria-hidden="true">
                      <span className="cine-part-dot" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Edge vignette for seamless dark blending */}
          <div className="cine-vignette" aria-hidden="true" />

          {/* Subtle scroll affordance */}
          <div
            className="cine-scroll-hint"
            aria-hidden="true"
            style={{ opacity: scrollHintOpacity }}
          >
            <span>Scroll</span>
            <span className="cine-scroll-line" />
          </div>
        </section>
      </div>

      {/* Seamless continuation into interactive stories & existing website sections */}
      <div className="cine-body">
        <div className="cine-container">
          {/* Interactive Cartoon Storytelling Showcase */}
          <section className="cine-section cine-story-section" aria-labelledby="story-heading">
            <div className="cine-section-head">
              <div className="cine-eyebrow">WHY SAFEHER EXISTS</div>
              <h2 id="story-heading">Built around real safety moments.</h2>
            </div>

            <div className="cine-story-grid">
              <div
                className="cine-story-stage"
                onMouseMove={(e) => {
                  if (reducedMotion) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const px = (e.clientX - r.left) / r.width - 0.5;
                  const py = (e.clientY - r.top) / r.height - 0.5;
                  setStoryTilt({ rx: -py * 7, ry: px * 7 });
                }}
                onMouseLeave={() => setStoryTilt({ rx: 0, ry: 0 })}
                style={{
                  transform: `perspective(1100px) rotateX(${storyTilt.rx}deg) rotateY(${storyTilt.ry}deg)`,
                }}
              >
                <img
                  src="/photos/cartoon-network.jpg"
                  alt="Illustrated young woman holding a glowing phone connecting via warm signal waves to her guardians and a nearby volunteer with a lantern"
                  className="cine-story-img active"
                />
                <div className="cine-story-vignette" aria-hidden="true" />
              </div>

              <div className="cine-story-controls">
                {STORIES.map((story) => (
                  <div key={story.id} className="cine-story-tab active">
                    <div className="cine-story-tab-label">{story.label}</div>
                    <h3>{story.title}</h3>
                    <p>{story.description}</p>
                    <div className="cine-story-chips">
                      {story.highlights.map((chip) => (
                        <span key={chip} className="cine-story-chip">
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="cine-section" aria-labelledby="safety-tools-heading">
            <div className="cine-section-head">
              <div className="cine-eyebrow">BUILT FOR CARE</div>
              <h2 id="safety-tools-heading">Safety tools</h2>
            </div>

            <div className="cine-tools-grid">
              {SAFETY_TOOLS.map((tool) => (
                <Link key={tool.num} href="/login" className="cine-tool-card">
                  <div className="cine-tool-num">{tool.num}</div>
                  <h3>{tool.title}</h3>
                  <p>{tool.description}</p>
                  <div className="cine-tool-arrow">→</div>
                </Link>
              ))}
            </div>
          </section>

          <section className="cine-section" aria-labelledby="how-it-works-heading">
            <div className="cine-steps-panel">
              <div className="cine-eyebrow">HOW IT WORKS</div>
              <h2 id="how-it-works-heading">Help is only a few steps away.</h2>

              <div className="cine-steps-grid">
                {STEPS.map((step) => (
                  <div key={step.number} className="cine-step">
                    <div className="cine-step-num">{step.number}</div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="cine-section" aria-labelledby="cta-heading">
            <div className="cine-final-cta">
              <h2 id="cta-heading">Build your safety network.</h2>
              <p>Create your SafeHer account today.</p>
              <Link href="/register" className="cine-btn-primary">
                Create account →
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
