import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import SimulationDashboard from './SimulationDashboard.jsx'
import { projectStory, projectTeam } from './projectContent.js'
import productAsset from '../assets/Smart_Pill_Guardian_V3_Product.png'
import labelledAsset from '../assets/Smart_Pill_Guardian_V3_Labelled.png'
import modelAsset from '../assets/Smart_Pill_Guardian_V3.glb?url'
import {
  Activity, ArrowRight, ArrowUpRight, Bell, CalendarClock, Check, CircleAlert,
  Clock3, Expand, FileClock, FileSpreadsheet, HeartPulse, Info, Layers3, Menu,
  RotateCcw, ShieldCheck, Wifi, X,
} from 'lucide-react'
import './styles.css'

const assets = {
  product: productAsset,
  labelled: labelledAsset,
  model: modelAsset,
}

function supportsWebGL() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
  if (!context) return false
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return true
}

const navigation = [
  { to: '/', label: 'Overview', end: true },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/prototype', label: 'Prototype & benefits' },
]

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Smart Pill Guardian home">
      <span className="brand-mark" aria-hidden="true"><HeartPulse size={21} strokeWidth={2.25} /></span>
      <span className="brand-name">smart pill<span>guardian</span></span>
      <span className="brand-version">V3</span>
    </Link>
  )
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [menuOpen])
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <button className="mobile-menu" id="mobile-navigation-button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-controls="primary-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`primary-nav ${menuOpen ? 'nav-open' : ''}`} id="primary-navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMenuOpen(false)}>
              {item.label}
            </NavLink>
          ))}
          <Link className="nav-cta" to="/prototype" onClick={() => setMenuOpen(false)}>Explore the prototype <ArrowUpRight size={15} /></Link>
        </nav>
      </div>
    </header>
  )
}

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const frame = window.requestAnimationFrame(() => {
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        })
      })
      return () => window.cancelAnimationFrame(frame)
    }
    window.scrollTo({ top: 0, left: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    return undefined
  }, [pathname, hash])
  return null
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Brand />
        <p>Designed for clearer routines. Built as an educational IoT concept.</p>
        <a href="#/how-it-works" className="footer-link">Explore the system <ArrowRight size={15} /></a>
      </div>
      <div className="footer-note">Smart Pill Guardian V3 is a university prototype concept, not a medical device.</div>
    </footer>
  )
}

function SafetyNote({ compact = false }) {
  return (
    <aside className={`safety-note ${compact ? 'safety-compact' : ''}`} aria-label="Important prototype limitation">
      <span className="safety-icon"><Info size={17} /></span>
      <p><strong>Educational prototype only.</strong> The proposed sensors observe bay access and weight changes; they cannot identify medicine, confirm a dose, or verify that anything was swallowed.</p>
    </aside>
  )
}

function PageIntro({ eyebrow, title, description }) {
  return (
    <div className="page-intro">
      <div>
        <div className="eyebrow"><span className="eyebrow-dot" />{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  )
}

function Overview() {
  const audiences = ['Older adults', 'People with daily medication routines', 'Families and caregivers', 'Doctors and care teams']
  return (
    <>
      <main>
        <section className="hero section-shell">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" />University IoT project · V3</div>
            <h1>Smart Pill<br /><span>Guardian V3</span></h1>
            <p className="hero-description">A four-bay medication-reminder concept designed to make scheduled events easier to see and review.</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/prototype#simulator">Try the simulator <ArrowRight size={17} /></Link>
              <Link className="text-link" to="/how-it-works">See how it works <ArrowUpRight size={16} /></Link>
            </div>
            <div className="hero-proof">
              <span className="proof-icon"><ShieldCheck size={18} /></span>
              <span>Concept only · No real medication data<br /><b>No confirmation of ingestion.</b></span>
            </div>
          </div>
          <div className="hero-visual">
            <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
            <div className="image-frame">
              <img src={assets.product} alt="Concept render of the Smart Pill Guardian with four labelled bays, a display and a silence button" />
              <div className="hero-image-caption"><span className="caption-dot" />Concept enclosure · V3</div>
            </div>
            <div className="floating-card floating-bays">
              <span className="mini-icon"><FileClock size={17} /></span>
              <span><b>Event history</b><small>Observed · check · queued</small></span>
            </div>
            <div className="floating-card floating-clock">
              <span className="mini-icon mint"><ShieldCheck size={17} /></span>
              <span><b>Open by design</b><small>No powered locks</small></span>
            </div>
            <span className="hero-asterisk" aria-hidden="true">✳</span>
          </div>
        </section>

        <section className="section-shell problem-section">
          <div className="section-heading">
            <div className="eyebrow">The problem we are exploring</div>
            <h2>Forgotten or repeated doses<br /><span>can make routines harder.</span></h2>
          </div>
          <div className="problem-copy">
            <p>Busy days, changing routines and uncertainty about whether a compartment was already opened may contribute to a forgotten or repeated medication event. This project explores clearer reminders and observable event history—it does not decide what anyone should take.</p>
            <div className="eyebrow audience-label">Designed with these people in mind</div>
            <div className="audience-chips">{audiences.map((audience) => <span key={audience}>{audience}</span>)}</div>
          </div>
        </section>

        <section className="solution-section section-shell">
          <div className="section-heading">
            <div className="eyebrow">Proposed solution</div>
            <h2>Four labelled bays.<br /><span>One careful reminder flow.</span></h2>
          </div>
          <p>Each event is assigned to a dedicated bay with a lid sensor and an independently supported tray. A local schedule and display show the assigned bay. After closure, a stable weight reading may indicate a change; uncertain results stay “Check dose.” The person checks the original, labelled pack.</p>
          <Link className="inline-link" to="/how-it-works">See the components and system flow <ArrowRight size={16} /></Link>
        </section>

        <section className="feature-grid section-shell" aria-label="Concept design choices">
          <article className="feature-card">
            <div className="feature-icon"><Layers3 size={21} /></div><span className="card-kicker">SEPARATE SENSING</span>
            <h3>Four independent bays</h3><p>Each event has a dedicated lid sensor and tray support. A warning can name the bay that was opened.</p>
          </article>
          <article className="feature-card">
            <div className="feature-icon"><Clock3 size={21} /></div><span className="card-kicker">LOCAL REMINDERS</span>
            <h3>Reminders that start here</h3><p>A proposed real-time clock and local schedule keep reminders primary; the network is for secondary alerts.</p>
          </article>
          <article className="feature-card">
            <div className="feature-icon"><CircleAlert size={21} /></div><span className="card-kicker">VISIBLE UNCERTAINTY</span>
            <h3>Uncertainty stays visible</h3><p>Unexpected or ambiguous measurements lead to “Check dose,” not an automatic success state.</p>
          </article>
        </section>

        <section className="section-shell follow-up-section" aria-labelledby="follow-up-title">
          <div className="section-heading">
            <div className="eyebrow">Intended follow-up</div>
            <h2 id="follow-up-title">Warnings support a conversation.<br /><span>They do not decide what to take.</span></h2>
          </div>
          <div className="follow-up-grid">
            <article><h3>Possible repeat-event warning</h3><p>If the same bay is accessed again after an event was observed, proposed software could flag repeat access and a possible double-dose risk. It cannot confirm that any dose was taken.</p></article>
            <article><h3>Family follow-up</h3><p>A proposed caregiver alert could flag a missed reminder or uncertain event so a family member can check in. It gives no dosage advice and sends no real alert in this concept.</p></article>
            <article><h3>Authorized doctor review</h3><p>With the person's authorization and suitable privacy safeguards, a future system could let a doctor review event records. No doctor account or record-sharing integration exists here.</p></article>
          </div>
        </section>

        <section className="image-story section-shell">
          <div className="image-story-copy">
            <div className="eyebrow">Our story · team draft</div>
            <h2>A project shaped<br /><span>by the people behind it.</span></h2>
            <p>{projectStory}</p>
            <Link className="button button-outline" to="/prototype">Review prototype limits <ArrowRight size={17} /></Link>
          </div>
          <div className="story-image-wrap"><img src={assets.labelled} alt="Exploded concept diagram showing one independent tray and sensing electronics" /><span className="image-tag">V3 · system concept</span></div>
        </section>

        <section className="section-shell project-details">
          <div className="section-heading">
            <div className="eyebrow">Project details · source editable</div>
            <h2>Our Story & team</h2>
            <p>Update the placeholder content in the project's source data before publishing. No actual team details have been added.</p>
          </div>
          <p className="story-source-copy">{projectStory}</p>
          <div className="team-grid">
            {projectTeam.map((member, index) => (
              <article className="team-card" key={index}>
                <h3>Team member {index + 1}</h3>
                <dl>
                  <div><dt>Name</dt><dd>{member.name}</dd></div>
                  <div><dt>Student ID</dt><dd>{member.studentId}</dd></div>
                  <div><dt>Responsibility</dt><dd>{member.responsibility}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        </section>

        <SafetyNote />
      </main>
      <Footer />
    </>
  )
}

const systemFlow = [
  { title: 'Reminder', text: 'Local schedule + RTC', icon: CalendarClock },
  { title: 'Bay access', text: 'Assigned lid opens', icon: Layers3 },
  { title: 'Lid closes', text: 'Reed sensor confirms', icon: Check },
  { title: 'Stable reading', text: 'Load cell + HX711', icon: Activity },
  { title: 'Status', text: 'Due / observed / check', icon: CircleAlert },
  { title: 'Notification', text: 'Optional Telegram', icon: Bell },
  { title: 'History', text: 'Local log → Sheets', icon: FileSpreadsheet },
]

const components = [
  ['ESP32 development board', '1', 'Local logic, schedule handling, Wi-Fi and event queue', 'Proposed'],
  ['Load cells', '4', 'One independent tray support per compartment', 'Proposed'],
  ['HX711 amplifier modules', '4', 'Read each load cell; requires calibration and stability checks', 'Proposed'],
  ['Reed switches + magnets', '4 sets', 'Detect the open/closed state of each bay lid', 'Proposed'],
  ['LED status indicators', '4', 'Bay-specific light cue; text and sound remain available too', 'Proposed'],
  ['Buzzer', '1', 'Local audible reminder; silence does not confirm an event', 'Proposed'],
  ['Alarm Silence button', '1', 'Silences the buzzer only; does not change event status', 'Proposed'],
  ['DS3231 real-time clock', '1', 'Local schedule time through network interruption; RTC does not power the device', 'Proposed'],
  ['Large text display', '1', 'Show assigned bay, scheduled time and clear status messages', 'Example'],
  ['USB power adapter + cable', '1 set', 'Regulated USB supply; validate voltage, current and connector before assembly', 'Proposed'],
  ['GPIO expander', '1 (if needed)', 'Expand input/output capacity for four independent channels', 'Optional'],
  ['Enclosure + removable trays', '1 + 4', 'Concept structure; dimensions, clearances and pack fit need testing', 'Concept'],
]

function DiagramViewer() {
  const dialogRef = useRef(null)
  return (
    <div className="diagram-viewer">
      <img src={assets.labelled} alt="Exploded cutaway labelled with independent tray A, load cell B, HX711 C, ESP32, DS3231 RTC, GPIO expander, buzzer and reed sensor D" />
      <button className="diagram-expand" type="button" onClick={() => dialogRef.current?.showModal()} aria-haspopup="dialog">
        <Expand size={16} /> View labelled diagram full screen
      </button>
      <dialog className="diagram-dialog" ref={dialogRef} aria-label="Full-screen labelled engineering diagram" onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          dialogRef.current?.close()
        }
      }}>
        <div className="diagram-dialog-head">
          <strong>Smart Pill Guardian V3 · labelled concept diagram</strong>
          <form method="dialog"><button className="icon-button" aria-label="Close diagram"><X size={20} /></button></form>
        </div>
        <img src={assets.labelled} alt="Full-size engineering concept image with callouts for tray, load cell, HX711, ESP32, RTC, GPIO expander, buzzer and reed sensor" />
        <p>Illustrative concept only. Component positions and connections require engineering validation.</p>
      </dialog>
    </div>
  )
}

function HowItWorks() {
  const [autoRotate, setAutoRotate] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [modelState, setModelState] = useState('loading')
  const [modelAttempt, setModelAttempt] = useState(0)
  const viewerRef = useRef(null)
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stopRotationWhenReduced = (event) => {
      if (event.matches) setAutoRotate(false)
    }
    preference.addEventListener('change', stopRotationWhenReduced)
    return () => preference.removeEventListener('change', stopRotationWhenReduced)
  }, [])
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return undefined
    if (!supportsWebGL()) {
      setModelState('unsupported')
      return undefined
    }
    let active = true
    const handleLoad = () => { if (active) setModelState('loaded') }
    const handleError = (event) => {
      if (!active) return
      console.error('Unable to load the Smart Pill Guardian 3D model.', event.detail || event)
      setModelState('error')
    }
    setModelState('loading')
    viewer.addEventListener('load', handleLoad)
    viewer.addEventListener('error', handleError)
    import('@google/model-viewer').then(() => {
      if (active && viewer.loaded) setModelState('loaded')
    }).catch((error) => {
      console.error('Unable to load the interactive 3D viewer.', error)
      if (active) setModelState('error')
    })
    return () => {
      active = false
      viewer.removeEventListener('load', handleLoad)
      viewer.removeEventListener('error', handleError)
    }
  }, [modelAttempt])
  return (
    <>
      <main>
        <div className="section-shell page-top">
          <PageIntro eyebrow="Hardware and system flow" title={<>How It Works</>} description="A proposed local reminder flow uses four independent bays. Network services are secondary integrations; the website itself sends no alerts and connects to no hardware." />
        </div>

        <section className="model-section section-shell">
          <div className="model-copy">
            <div className="eyebrow">Interactive concept model</div>
            <h2>Explore the<br /><span>V3 enclosure.</span></h2>
            <p>Drag, zoom or use keyboard controls to inspect the supplied model. White surfaces and embossed labels are lit for visibility. This is not fabrication-ready CAD.</p>
            <button className="button button-outline model-toggle" onClick={() => setAutoRotate(!autoRotate)} aria-pressed={autoRotate}>
              <RotateCcw size={16} /> Auto rotate {autoRotate ? 'on' : 'off'}
            </button>
            <p className="model-hint"><Info size={14} /> 3D controls work with a mouse, touch, or keyboard. Reduced-motion preference disables auto-rotate by default.</p>
          </div>
          <div className={`model-stage ${modelState === 'error' ? 'model-failed' : ''} ${modelState === 'unsupported' ? 'model-unsupported' : ''}`} aria-busy={modelState === 'loading'}>
            <div className="model-label"><span className="caption-dot" /> INTERACTIVE 3D · V3</div>
            {modelState === 'loading' && <p className="model-loading" role="status">Loading the 3D model…</p>}
            {(modelState === 'error' || modelState === 'unsupported') && (
              <div className="model-error" role={modelState === 'error' ? 'alert' : 'status'}>
                <img src={assets.product} alt="Fallback product concept render of Smart Pill Guardian V3" />
                <p>{modelState === 'unsupported'
                  ? 'This browser or device does not support WebGL. The static concept render is shown instead.'
                  : 'The interactive model could not load. The concept render is shown instead.'}</p>
                {modelState === 'error' && <button className="button button-outline" onClick={() => setModelAttempt((attempt) => attempt + 1)}>Try loading again</button>}
                <a className="inline-link" href={assets.model} download>Download the GLB model</a>
              </div>
            )}
            <model-viewer
              key={modelAttempt}
              ref={viewerRef}
              src={assets.model}
              alt="Interactive 3D model of the Smart Pill Guardian V3 concept enclosure"
              camera-controls
              touch-action="pan-y"
              interaction-prompt="auto"
              shadow-intensity="1"
              shadow-softness="0.75"
              ambient-intensity="1"
              exposure="0.82"
              environment-image="neutral"
              tone-mapping="commerce"
              camera-orbit="34deg 68deg 4.2m"
              field-of-view="38deg"
              auto-rotate={autoRotate ? '' : undefined}
              auto-rotate-delay="1200"
              rotation-per-second="16deg"
              loading="eager"
              reveal="auto"
              ar
            >
              <div slot="poster" className="model-poster"><img src={assets.product} alt="" /><span>Loading concept preview…</span></div>
              <button slot="ar-button" className="model-ar">View in your space</button>
            </model-viewer>
            <div className="model-footnote"><span><span className="footnote-line" /> Drag to orbit</span><span>Scroll to zoom</span></div>
          </div>
        </section>

        <section className="workflow-section">
          <div className="section-shell">
            <div className="center-heading"><div className="eyebrow">System flow</div><h2>Observe, review,<br /><span>then record.</span></h2><p>Each step stays visible. Uncertain readings never become confirmed medication events.</p></div>
            <ol className="system-flow">
              {systemFlow.map(({ title, text, icon: Icon }, index) => (
                <li className="flow-node" key={title}>
                  <span className="flow-icon"><Icon size={21} /></span>
                  <h3>{title}</h3><p>{text}</p>
                  {index < systemFlow.length - 1 && <ArrowRight className="flow-arrow" size={18} aria-hidden="true" />}
                </li>
              ))}
            </ol>
            <div className="flow-safety"><Info size={17} /><p>A full-pack mass change is still only a sensor observation. It cannot identify contents or verify swallowing. An authorised person checks the labelled dummy/original pack.</p></div>
          </div>
        </section>

        <section className="integration-section section-shell">
          <div className="section-heading">
            <div className="eyebrow">Proposed connectivity</div>
            <h2>Local first.<br /><span>Network as a backup.</span></h2>
            <p>These are planned integrations described for the concept. This website does not make network requests or transmit any data.</p>
          </div>
          <div className="integration-cards">
            <article><span className="integration-icon"><Wifi size={20} /></span><h3>Wi-Fi</h3><p>Proposed for secondary sync only. Local schedule and RTC remain primary; records queue with unique IDs while offline.</p><span className="integration-tag">Proposed · not connected</span></article>
            <article><span className="integration-icon"><Bell size={20} /></span><h3>Telegram</h3><p>A future caregiver notification channel could relay a “Not detected” or fault event. Delivery and acknowledgement are separate.</p><span className="integration-tag">Simulated in demo</span></article>
            <article><span className="integration-icon"><FileSpreadsheet size={20} /></span><h3>Google Sheets</h3><p>A future append-only event history could sync idempotently after reconnect. No API key, account or real sheet is used here.</p><span className="integration-tag">Local sample rows only</span></article>
            </div>
        </section>

        <section className="section-shell diagram-section">
          <div className="section-heading">
            <div className="eyebrow">Under the lid</div><h2>Independent sensing.<br /><span>One connected system.</span></h2>
            <p>Concept placements are shown in the supplied labelled illustration. Select the image to view it full screen and inspect its callouts.</p>
          </div>
          <DiagramViewer />
          <p className="caption-text"><Info size={14} /> Concept illustration: pin mapping, component sizes, voltage and placements require engineering validation.</p>
        </section>

        <section className="component-section">
          <div className="section-shell">
            <div className="table-heading"><div><div className="eyebrow">Proposed hardware</div><h2>What the concept needs.</h2><p>Indicative parts from the design review. Nothing is represented as assembled or tested.</p></div><span className="table-count">{components.length} component groups</span></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">Component</th><th scope="col">Quantity</th><th scope="col">Purpose</th><th scope="col">Readiness</th></tr></thead>
                <tbody>{components.map(([name, qty, role, status]) => <tr key={name}><th scope="row">{name}</th><td>{qty}</td><td>{role}</td><td><span className="component-tag">{status}</span></td></tr>)}</tbody>
              </table>
            </div>
            <p className="table-footnote"><Info size={14} /> Confirm adapter output, wiring, fit and calibration against manufacturer data before any build.</p>
          </div>
        </section>

        <div className="section-shell"><SafetyNote /></div>
      </main>
      <Footer />
    </>
  )
}

function Prototype() {
  return (
    <>
      <main>
        <div className="section-shell page-top">
          <PageIntro eyebrow="Prototype outputs and boundaries" title={<>Prototype & Benefits</>} description="Review the supplied product concept, possible system outputs and limits. These are educational design proposals, not validated medical-device results." />
        </div>
        <section className="section-shell prototype-hero">
          <img src={assets.product} alt="Smart Pill Guardian V3 concept render with four independent compartments" />
          <div className="prototype-caption"><span className="caption-dot" /> PRODUCT CONCEPT · NOT FABRICATION-READY</div>
        </section>

        <section className="section-shell benefits-section">
          <div className="section-heading"><div className="eyebrow">Potential benefits</div><h2>Clear cues and clearer records.<br /><span>Not a clinical promise.</span></h2></div>
          <div className="benefit-grid">
            <article><h3>Visible reminder outputs</h3><p>A large text display identifies the assigned bay. Light and sound add cues; colour is never the only signal.</p></article>
            <article><h3>Structured event history</h3><p>Bay, scheduled time, observed time, status and sync state are proposed log fields for later human review.</p></article>
            <article><h3>Offline-aware design</h3><p>Local time and queued records are intended to continue through network interruption. Alerts remain secondary.</p></article>
          </div>
          <p className="benefit-caveat"><Info size={15} /> These are intended design benefits, not tested outcomes or evidence of improved adherence.</p>
        </section>

        <section className="section-shell output-section">
          <div className="section-heading"><div className="eyebrow">System outputs</div><h2>What the concept could show.</h2></div>
          <div className="output-grid">
            <article><span><CalendarClock size={20} /></span><h3>Display</h3><p>Assigned bay, scheduled time, current status or “Unavailable.”</p></article>
            <article><span><Activity size={20} /></span><h3>Bay indicators</h3><p>Independent light cues alongside high-contrast letters and text.</p></article>
            <article><span><Bell size={20} /></span><h3>Sound + silence</h3><p>Buzzer reminder with a physical silence button. Silence never confirms removal.</p></article>
            <article><span><FileClock size={20} /></span><h3>Event record</h3><p>Unique record ID, bay, date/time, observed status and simulated sync state.</p></article>
          </div>
        </section>

        <section className="section-shell prototype-diagram">
          <div className="section-heading"><div className="eyebrow">Labelled engineering concept</div><h2>Inspect the sensing layout.</h2><p>Open the image full screen to read its component labels. The illustration is not a wiring diagram or manufacturing drawing.</p></div>
          <DiagramViewer />
        </section>

        <section className="section-shell limitation-section">
          <div className="limitation-icon"><ShieldCheck size={23} /></div>
          <div><div className="eyebrow">Limitations & safety</div><h2>Reminder, not a dispenser.<br /><span>Observation, not confirmation.</span></h2><p>The concept has no powered locks or dispensing motors. It cannot identify package contents, prescribe a dose, confirm medicine administration or detect swallowing. Weight alone cannot identify tablets. Do not rely on the prototype for care decisions; ask a pharmacist or clinician when uncertain.</p>
            <Link className="inline-link" to="/how-it-works">View the 3D model and hardware details <ArrowRight size={16} /></Link>
          </div>
        </section>

        <div className="section-shell"><SimulationDashboard /></div>
        <div className="section-shell"><SafetyNote /></div>
      </main>
      <Footer />
    </>
  )
}

function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <Header />
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/prototype" element={<Prototype />} />
        <Route path="*" element={<Overview />} />
      </Routes>
    </HashRouter>
  )
}

createRoot(document.getElementById('root')).render(<App />)
