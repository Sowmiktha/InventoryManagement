"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import "./login.css";

// CSS Module `styles` map was resolving empty; use plain global class names.
const styles = new Proxy({} as Record<string, string>, { get: (_t, key) => String(key) });

/* ----------------------------------------------------------------------------
   StockPilot - Advanced Login
   Premium, accessible, motion-rich sign-in. Keeps the app's real auth flow
   (POST /api/auth/login -> refresh -> router.replace("/")). Only the
   presentation + interactions are enhanced.
---------------------------------------------------------------------------- */

type Theme = "light" | "dark";

interface Slide {
  src: string;
  title: string;
  text: string;
  badge: string;
}

const SLIDES: Slide[] = [
  { src: "/images/login/hero-warehouse.svg", title: "Real-time inventory", text: "Live stock levels across every warehouse, shelf and SKU.", badge: "Live" },
  { src: "/images/login/barcode-scan.svg", title: "Scan anything, instantly", text: "Barcode & QR scanning to receive, move and count stock.", badge: "Scanner" },
  { src: "/images/login/analytics-dashboard.svg", title: "Insights that move you", text: "Sales, reorder points and forecasts in one dashboard.", badge: "Analytics" },
  { src: "/images/login/logistics-shipping.svg", title: "Ship with confidence", text: "Track picking, packing, routes and deliveries end to end.", badge: "Logistics" },
];

const TAGLINES = [
  "Track inventory in real time.",
  "Scan barcodes instantly.",
  "Prevent stockouts before they happen.",
  "Empower every warehouse.",
];

const STATS: { value: number; suffix: string; label: string; decimals?: number }[] = [
  { value: 12, suffix: "k+", label: "Active teams" },
  { value: 99.98, suffix: "%", label: "Uptime", decimals: 2 },
  { value: 4.9, suffix: "*", label: "Rating", decimals: 1 },
];

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53.7) % 100,
  size: 3 + ((i * 7) % 5),
  duration: 11 + ((i * 3) % 9),
  delay: (i * 1.3) % 12,
  drift: (i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 8),
}));

const THEME_KEY = "stockpilot-theme";
const THEME_EVENT = "stockpilot-theme-change";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* --------------------------------- icons ---------------------------------- */
function MailIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden><rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" /><path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}
function LockIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.8" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>);
}
function EyeIcon({ off }: { off: boolean }) {
  return off ? (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden><path d="m4 4 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M9.5 9.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-1.2M6.2 6.4C4.6 7.7 3.4 9.6 3 12c1 4 4.6 7 9 7 1.8 0 3.4-.5 4.8-1.3M9.9 5.2A9.4 9.4 0 0 1 12 5c4.4 0 8 3 9 7-.4 1.5-1.2 2.9-2.2 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ) : (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M3 12c1-4 4.6-7 9-7s8 3 9 7c-1 4-4.6 7-9 7s-8-3-9-7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" /></svg>
  );
}
function CapsIcon() { return (<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M12 5 4 14h5v5h6v-5h5L12 5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>); }
function CheckIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden><path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>); }
function AlertIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" /><path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>); }
function ArrowIcon() { return (<svg className={styles.ctaArrow} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>); }
function ChevronIcon({ dir }: { dir: "left" | "right" }) { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden style={{ transform: dir === "left" ? "rotate(180deg)" : undefined }}><path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>); }
function SunIcon() { return (<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>); }
function MoonIcon() { return (<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>); }
function BrandMark() { return (<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M12 2 3 6.5v11L12 22l9-4.5v-11L12 2Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M3 6.5 12 11l9-4.5M12 11v11" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><circle cx="12" cy="11" r="1.6" fill="currentColor" /></svg>); }

/* ------------------------------- hooks ------------------------------------ */
function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useCountUp(target: number, decimals = 0, duration = 1600) {
  const [value, setValue] = useState(0);
  const raf = useRef<number | null>(null);
  const reduce = prefersReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [target, duration, reduce]);
  return (reduce ? target : value).toFixed(decimals);
}

function useTypewriter(words: string[], typeMs = 95, delMs = 45, holdMs = 1500) {
  const [text, setText] = useState("");
  const [wordIndex, setWordIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const reduce = prefersReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const current = words[wordIndex % words.length];
    let timeout: ReturnType<typeof setTimeout> | undefined;
    if (!deleting && text.length < current.length) timeout = setTimeout(() => setText(current.slice(0, text.length + 1)), typeMs);
    else if (!deleting && text.length === current.length) timeout = setTimeout(() => setDeleting(true), holdMs);
    else if (deleting && text.length > 0) timeout = setTimeout(() => setText(current.slice(0, text.length - 1)), delMs);
    else if (deleting && text.length === 0) timeout = setTimeout(() => { setDeleting(false); setWordIndex((i) => i + 1); }, 0);
    return () => clearTimeout(timeout);
  }, [text, deleting, wordIndex, words, typeMs, delMs, holdMs, reduce]);
  return reduce ? words[0] : text;
}

/* --------------------------- password scoring ----------------------------- */
function scorePassword(p: string) {
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p)) score++;
  return Math.min(score, 4);
}
const STRENGTH_LABELS = ["Too weak", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLORS = ["var(--text-faint)", "var(--danger)", "var(--warn)", "oklch(70% 0.15 120)", "var(--success)"];

function StatChip({ value, suffix, label, decimals }: (typeof STATS)[number]) {
  const display = useCountUp(value, decimals ?? 0);
  return (<span className={styles.statChip}><span className={styles.statNum}>{display}{suffix}</span><span>{label}</span></span>);
}

/* --------------------------------- page ----------------------------------- */
export default function LoginPage() {
  const router = useRouter();
  const { user, loading, refresh } = useAuth();

  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const imgCardRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<Theme>("light");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [caps, setCaps] = useState(false);
  const [remember, setRemember] = useState(true);

  const [emailError, setEmailError] = useState("");
  const [passError, setPassError] = useState("");
  const [formError, setFormError] = useState("");
  const [emailShake, setEmailShake] = useState(false);
  const [passShake, setPassShake] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; size: number }[]>([]);

  const tagline = useTypewriter(TAGLINES);

  /* redirect if already signed in */
  useEffect(() => { if (!loading && user) router.replace("/"); }, [loading, user, router]);

  /* theme init + sync */
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const current: Theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const savedEmail = localStorage.getItem("stockpilot-remember-email");
    const raf = requestAnimationFrame(() => {
      setReduceMotion(reduce);
      setTheme(current);
      if (savedEmail) { setEmail(savedEmail); setRemember(true); }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const applyTheme = useCallback((t: Theme) => {
    setTheme(t);
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  /* carousel */
  useEffect(() => {
    if (paused || reduceMotion || SLIDES.length < 2) return;
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 4600);
    return () => clearInterval(id);
  }, [paused, reduceMotion]);

  /* cursor spotlight */
  const onRootMove = useCallback((e: ReactMouseEvent) => {
    const el = rootRef.current; if (!el) return;
    el.style.setProperty("--spot-x", `${e.clientX}px`);
    el.style.setProperty("--spot-y", `${e.clientY}px`);
  }, []);

  /* hero parallax */
  const onHeroMove = useCallback((e: ReactMouseEvent<HTMLElement>) => {
    const el = heroRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  }, []);
  const onHeroLeave = useCallback(() => { const el = heroRef.current; if (!el) return; el.style.setProperty("--px", "0"); el.style.setProperty("--py", "0"); }, []);

  /* 3D tilt + spotlight */
  const onCardMove = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    const el = imgCardRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const max = 12;
    el.style.setProperty("--ry", `${(px - 0.5) * max * 2}deg`);
    el.style.setProperty("--rx", `${(0.5 - py) * max * 2}deg`);
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    el.style.setProperty("--glow", "1");
  }, []);
  const onCardLeave = useCallback(() => {
    const el = imgCardRef.current; if (!el) return;
    el.style.setProperty("--ry", "0deg"); el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--mx", "50%"); el.style.setProperty("--my", "50%"); el.style.setProperty("--glow", "0");
  }, []);

  /* magnetic CTA */
  const onCtaMove = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget; const r = btn.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2; const y = e.clientY - r.top - r.height / 2;
    btn.style.transform = `translate(${x * 0.16}px, ${y * 0.3}px)`;
  }, []);
  const onCtaLeave = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => { e.currentTarget.style.transform = ""; }, []);

  /* ripple */
  const onCtaClick = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const id = Date.now() + Math.random();
    setRipples((rs) => [...rs, { id, x: e.clientX - r.left - size / 2, y: e.clientY - r.top - size / 2, size }]);
    setTimeout(() => setRipples((rs) => rs.filter((x) => x.id !== id)), 650);
  }, []);

  /* caps lock */
  const checkCaps = (e: ReactKeyboardEvent<HTMLInputElement>) => { setCaps(e.getModifierState("CapsLock")); };

  const strength = useMemo(() => scorePassword(password), [password]);
  const reqs = useMemo(() => ({
    length: password.length >= 8,
    case: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  }), [password]);

  const triggerShake = (setShake: (v: boolean) => void) => { setShake(true); setTimeout(() => setShake(false), 500); };

  /* real auth flow (preserved from original) */
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");

    let ok = true;
    const trimmed = email.trim();
    if (!trimmed) { setEmailError("Email address is required."); triggerShake(setEmailShake); ok = false; }
    else if (!EMAIL_RE.test(trimmed)) { setEmailError("Please enter a valid email address."); triggerShake(setEmailShake); ok = false; }
    else setEmailError("");

    if (!password) { setPassError("Password is required."); triggerShake(setPassShake); ok = false; }
    else setPassError("");

    if (!ok) return;

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign in");

      try {
        if (remember) localStorage.setItem("stockpilot-remember-email", trimmed);
        else localStorage.removeItem("stockpilot-remember-email");
      } catch { /* ignore */ }

      await refresh();
      router.replace("/");
    } catch (loginError) {
      setFormError(loginError instanceof Error ? loginError.message : "Could not sign in");
      triggerShake(setPassShake);
    } finally {
      setSubmitting(false);
    }
  }

  const activeSlide = SLIDES[slide % SLIDES.length];

  return (
    <div ref={rootRef} className={styles.root} data-theme={theme} onMouseMove={onRootMove} suppressHydrationWarning>
      <div className={styles.mesh} aria-hidden />
      <div className={styles.gridBg} aria-hidden />
      <div className={styles.spotlight} aria-hidden />
      <div className={styles.particles} aria-hidden>
        {PARTICLES.map((p, i) => (
          <span key={i} className={styles.particle} style={{ left: `${p.left}%`, "--s": `${p.size}px`, "--d": `${p.duration}s`, "--delay": `${p.delay}s`, "--drift": `${p.drift}px` } as CSSProperties} />
        ))}
      </div>

      <header className={styles.topbar}>
        <Link className={styles.brand} href="/" aria-label="StockPilot home">
          <span className={styles.brandMark}><BrandMark /></span>
          <span className={styles.brandName}>StockPilot</span>
        </Link>
        <button className={styles.iconBtn} onClick={() => applyTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>

      <main className={styles.shell}>
        {/* form */}
        <section className={styles.formPanel} aria-labelledby="login-title">
          <span className={styles.eyebrow}><span className={styles.eyebrowDot} aria-hidden />Secure sign in</span>
          <h1 id="login-title" className={styles.title}>Welcome back to <span className={styles.titleAccent}>StockPilot</span></h1>
          <p className={styles.subtitle}>Use your staff, supervisor or admin account to manage inventory, scan barcodes and track your supply chain.</p>

          {formError && (<p className={styles.formError} role="alert"><AlertIcon />{formError}</p>)}

          <form onSubmit={submit} noValidate>
            <div className={styles.field} data-error={!!emailError} data-shake={emailShake}>
              <span className={styles.fieldIcon}><MailIcon /></span>
              <input id="email" className={styles.input} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder=" " value={email} onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(""); }} aria-invalid={!!emailError} aria-describedby={emailError ? "email-error" : undefined} autoFocus />
              <label className={styles.label} htmlFor="email">Work email</label>
              <p className={styles.fieldError} id="email-error" role="alert">{emailError}</p>
            </div>

            <div className={styles.field} data-error={!!passError} data-shake={passShake}>
              <span className={styles.fieldIcon}><LockIcon /></span>
              <input id="password" className={styles.input} type={showPass ? "text" : "password"} autoComplete="current-password" placeholder=" " value={password} onChange={(e) => { setPassword(e.target.value); if (passError) setPassError(""); }} onKeyDown={checkCaps} onKeyUp={checkCaps} onBlur={() => setCaps(false)} aria-invalid={!!passError} aria-describedby={passError ? "pass-error" : "pass-hint"} />
              <label className={styles.label} htmlFor="password">Password</label>
              {caps && (<span className={styles.capsBadge} role="status"><CapsIcon /> Caps Lock</span>)}
              <button type="button" className={styles.revealBtn} onClick={() => setShowPass((s) => !s)} aria-label={showPass ? "Hide password" : "Show password"} aria-pressed={showPass}><EyeIcon off={showPass} /></button>
              <p className={styles.fieldError} id="pass-error" role="alert">{passError}</p>

              <div className={styles.strength} id="pass-hint">
                <div className={styles.strengthTrack} aria-hidden><div className={styles.strengthFill} style={{ "--progress": `${(strength / 4) * 100}%`, "--strength-color": STRENGTH_COLORS[strength] } as CSSProperties} /></div>
                <div className={styles.strengthMeta}><span>Password strength</span><span className={styles.strengthLabel} style={{ "--strength-color": STRENGTH_COLORS[strength] } as CSSProperties}>{password ? STRENGTH_LABELS[strength] : "-"}</span></div>
                <ul className={styles.reqList} aria-label="Password requirements">
                  <li className={styles.reqItem} data-ok={reqs.length}>8+ characters</li>
                  <li className={styles.reqItem} data-ok={reqs.case}>Upper &amp; lowercase</li>
                  <li className={styles.reqItem} data-ok={reqs.number}>A number</li>
                  <li className={styles.reqItem} data-ok={reqs.symbol}>A symbol</li>
                </ul>
              </div>
            </div>

            <div className={styles.metaRow}>
              <label className={styles.checkbox}>
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span className={styles.checkboxBox} aria-hidden />
                Remember me
              </label>
              <Link href="/forgot-password">Forgot password?</Link>
            </div>

            <button type="submit" className={styles.cta} data-loading={submitting} disabled={submitting} onMouseMove={onCtaMove} onMouseLeave={onCtaLeave} onClick={onCtaClick} aria-busy={submitting}>
              {submitting ? (<span className={styles.ctaLabel}><span className={styles.spinner} aria-hidden />Signing in...</span>) : (<span className={styles.ctaLabel}>Sign in<ArrowIcon /></span>)}
              {ripples.map((r) => (<span key={r.id} className={styles.ripple} style={{ left: r.x, top: r.y, width: r.size, height: r.size }} aria-hidden />))}
            </button>

            <p className={styles.formNote}>Protected with enterprise-grade encryption.</p>
          </form>

          <p className={styles.footer}><Link href="/">Back to dashboard</Link></p>
        </section>

        {/* hero / interactive images */}
        <section ref={heroRef} className={`${styles.hero} ${styles.borderGlow}`} onMouseMove={onHeroMove} onMouseLeave={onHeroLeave} aria-label="StockPilot highlights">
          <div className={styles.heroGlow} aria-hidden />
          <div className={`${styles.heroLayer} ${styles.heroLayerBack}`} aria-hidden />
          <div className={`${styles.floatShape} ${styles.heroLayerFront}`} style={{ width: 90, height: 90, top: "12%", left: "8%", "--rot": "12deg" } as CSSProperties} aria-hidden />
          <div className={`${styles.floatShape} ${styles.heroLayerFront}`} style={{ width: 64, height: 64, bottom: "18%", right: "10%", "--rot": "-10deg", animationDelay: "1.4s" } as CSSProperties} aria-hidden />

          <div className={styles.heroTagline}>
            <span className={styles.depthBadge} style={{ position: "relative", marginBottom: 12, top: "auto", left: "auto" }}><span className={styles.liveDot} aria-hidden />StockPilot Intelligence</span>
            <h2 className={styles.heroTitle}>
              <span aria-hidden><span className={styles.heroType}>{tagline}</span><span className={styles.caret} /></span>
              <span className={styles.srOnly}>Track inventory in real time.</span>
            </h2>
            <div className={styles.statsRow}>{STATS.map((s) => (<StatChip key={s.label} {...s} />))}</div>
          </div>

          <div className={styles.imgCardWrap}>
            <div ref={imgCardRef} className={styles.imgCard} style={{ "--slide": slide } as CSSProperties} onMouseMove={onCardMove} onMouseLeave={onCardLeave} onMouseEnter={() => setPaused(true)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
              <div className={styles.imgCardInner}>
                <div className={styles.slideTrack}>
                  {SLIDES.map((s) => (
                      <div className={styles.slide} key={s.src}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.slideImg} src={s.src} alt={s.title} draggable={false} loading="eager" />
                      </div>
                    ))}
                </div>
                <span className={styles.depthBadge}><span className={styles.liveDot} aria-hidden />{activeSlide.badge}</span>
                <div className={styles.controls} onMouseLeave={() => setPaused(false)}>
                  <button type="button" className={styles.navBtn} onClick={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)} aria-label="Previous image"><ChevronIcon dir="left" /></button>
                  <div className={styles.dots} role="tablist" aria-label="Choose image">
                    {SLIDES.map((s, i) => (<button key={s.src} type="button" role="tab" aria-selected={i === slide} aria-label={`Show ${s.title}`} className={`${styles.dot} ${i === slide ? styles.dotActive : ""}`} onClick={() => setSlide(i)} />))}
                  </div>
                  <button type="button" className={styles.navBtn} onClick={() => setSlide((s) => (s + 1) % SLIDES.length)} aria-label="Next image"><ChevronIcon dir="right" /></button>
                </div>
                <div className={styles.caption} aria-live="polite"><span className={styles.captionTitle}>{activeSlide.title}</span><span className={styles.captionText}>{activeSlide.text}</span></div>
              </div>
            </div>
          </div>

          <div className={styles.featureChip} style={{ top: "44%", right: 18 } as CSSProperties}><span className={styles.featureIcon}><CheckIcon /></span>Real-time sync</div>
          <div className={styles.featureChip} style={{ top: "60%", left: 18, animationDelay: "1.2s" } as CSSProperties}><span className={styles.featureIcon}><CheckIcon /></span>Barcode ready</div>
        </section>
      </main>
    </div>
  );
}
