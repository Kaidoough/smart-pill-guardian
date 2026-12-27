import React, { useReducer, useState } from 'react'
import {
  Activity, ArrowDown, ArrowUpRight, Bell, CalendarClock, Check, ChevronDown,
  CircleAlert, Clock3, FileClock, FileSpreadsheet, FlaskConical, Info, Pill,
  Power, RotateCcw, TriangleAlert, Wifi,
} from 'lucide-react'
import {
  BAY_KEYS, createInitialSimulationState, formatSimulationDateTime,
  formatSimulationTimestamp, getCurrentDueBay, getNextReminder, reduceSimulation,
} from './simulator.js'

function scheduleLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

function SimpleDemo({ state, dispatchAction, currentDueBay, nextReminder, timestamp }) {
  const observedBay = BAY_KEYS.map((key) => state.bays[key]).find((bay) => bay.status === 'Removal detected')
  const scheduledBay = currentDueBay || nextReminder
  const targetBay = scheduledBay || state.bays[state.selectedBay]
  const target = targetBay ? state.bays[targetBay.key] : null
  const eventReady = Boolean(currentDueBay && ['Due', 'Not detected'].includes(target?.status)
    && target.baselineVerified && !target.reconciliationRequired && target.packPresent === true
    && !target.pendingChange && !target.sensorFault && state.powerOn && state.clockValid
    && !state.refillBay)
  const canStartEvent = eventReady && target.status === 'Due' && !state.openBay
  const canMissReminder = Boolean(currentDueBay?.status === 'Due' && state.powerOn && state.clockValid
    && !state.openBay && !state.refillBay)
  const canRepeat = Boolean(observedBay && state.powerOn && !state.openBay && !currentDueBay)
    || canStartEvent
  const statusBay = currentDueBay || state.bays[state.selectedBay]
  const statusText = !state.powerOn ? 'Power interrupted'
    : !state.clockValid ? 'Clock invalid · unavailable'
      : statusBay.sensorFault ? `Sensor fault · ${statusBay.sensorFault}`
        : state.openBay === statusBay.key ? (statusBay.openDurationNoted ? 'Lid left open' : 'Lid open')
          : statusBay.pendingChange ? 'Awaiting stable measurement'
            : statusBay.status
  const targetStatusText = !state.powerOn ? 'Power interrupted'
    : !state.clockValid ? 'Clock invalid · unavailable'
      : target?.sensorFault ? `Sensor fault · ${target.sensorFault}`
        : state.openBay === target?.key ? (target.openDurationNoted ? 'Lid left open' : 'Lid open')
          : target?.pendingChange ? 'Awaiting stable measurement'
            : target?.status
  const activeStep = target && target.status === 'Removal detected' ? 4
    : state.openBay === target?.key ? (target.pendingChange ? 2 : 1)
      : target?.pendingChange ? 3 : 0

  const recordRemoval = (bayKey) => {
    dispatchAction('OPEN_BAY', { bay: bayKey })
    dispatchAction('SET_WEIGHT_CHANGE', { change: 'full-removal' })
    dispatchAction('CLOSE_BAY')
    dispatchAction('MEASURE_STABLE', { bay: bayKey })
  }

  const runMissedReminder = () => {
    const minutes = Math.max(1, currentDueBay.dueAt + 30 - state.elapsedMinutes)
    dispatchAction('ADVANCE_TIME', { minutes })
  }

  const runDoubleDoseWarning = () => {
    if (observedBay && (!currentDueBay || observedBay.key === currentDueBay.key)) {
      dispatchAction('OPEN_BAY', { bay: observedBay.key })
      dispatchAction('CLOSE_BAY')
      return
    }
    recordRemoval(currentDueBay.key)
    dispatchAction('OPEN_BAY', { bay: currentDueBay.key })
    dispatchAction('CLOSE_BAY')
  }

  return (
    <div className="simple-demo">
      <section className="simple-compartments" aria-labelledby="simple-bays-title">
        <div className="simple-section-heading">
          <div><span className="eyebrow">Four independent sample events</span><h3 id="simple-bays-title">Choose a compartment to view</h3></div>
          <p>Teal outline marks the currently due event. A selected bay does not change the assigned event.</p>
        </div>
        <div className="simple-bay-grid" role="group" aria-label="Four simulated medication compartments">
          {BAY_KEYS.map((bayKey) => {
            const bay = state.bays[bayKey]
            const isDue = currentDueBay?.key === bayKey
            const isNext = !currentDueBay && nextReminder?.key === bayKey
            return (
              <button
                type="button"
                key={bayKey}
                className={`simple-bay-card ${isDue ? 'simple-bay-due' : ''} ${isNext ? 'simple-bay-next' : ''} ${state.selectedBay === bayKey ? 'simple-bay-selected' : ''}`}
                aria-pressed={state.selectedBay === bayKey}
                onClick={() => dispatchAction('SELECT_BAY', { bay: bayKey })}
              >
                <span className="simple-bay-top"><span className="simple-bay-letter">Bay {bayKey}</span><span className={`simple-bay-status ${bay.status === 'Removal detected' ? 'simple-status-success' : ['Check dose', 'Not detected', 'Unavailable'].includes(bay.status) ? 'simple-status-review' : ''}`}>{bay.status}</span></span>
                {(isDue || isNext) && <span className="simple-bay-schedule">{isDue ? 'SCHEDULED NOW' : 'NEXT SCHEDULED'} · {scheduleLabel(bay.scheduleMinute)}</span>}
                <strong>{bay.label}</strong>
                <span className="simple-bay-quantity"><Pill size={16} /> {bay.quantity} · dummy pack</span>
                <span className="simple-bay-select-hint">{state.selectedBay === bayKey ? 'Viewing this event' : 'View this event'}</span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="simple-demo-grid">
        <section className="simple-instructions" aria-labelledby="simple-instructions-title">
          <div className="simple-section-heading">
            <div><span className="eyebrow">Four easy steps</span><h3 id="simple-instructions-title">{target ? `Try Bay ${target.key}` : 'No event is assigned'}</h3></div>
            {target && <span className={`current-status-tag ${['Check dose', 'Not detected', 'Unavailable'].includes(targetStatusText) ? 'tag-warning' : ''}`}>{targetStatusText}</span>}
          </div>
          {currentDueBay && <p className="simple-current-due">Currently due: Bay {currentDueBay.key} · {currentDueBay.label}. Opening another bay will not change this assignment.</p>}
          {!currentDueBay && <p className="simple-current-due">{nextReminder ? `Next event: Bay ${nextReminder.key} at ${scheduleLabel(nextReminder.scheduleMinute)}. Wait for its simulated reminder before recording a removal.` : 'There is no due event. Reset the simulation to start a new sample run.'}</p>}

          <ol className="simple-steps">
            {[
              'Open the scheduled compartment lid.',
              'Remove the dummy pack (or leave it in place).',
              'Close the lid.',
              'Check the stable weight reading.',
            ].map((step, index) => <li key={step} className={activeStep === index ? 'simple-step-active' : activeStep > index ? 'simple-step-done' : ''} aria-current={activeStep === index ? 'step' : undefined}>
              <span>{index + 1}</span>{step}
            </li>)}
          </ol>

          <div className="simple-action-controls" aria-label="Simple simulated compartment controls">
            <button type="button" className="simple-action-primary" disabled={!state.openBay && !canStartEvent} onClick={() => state.openBay ? dispatchAction('CLOSE_BAY') : dispatchAction('OPEN_BAY', { bay: target?.key })}>
              {state.openBay ? `Close Bay ${state.openBay} lid` : `Open Bay ${target?.key || ''} lid`}
            </button>
            <button type="button" disabled={state.openBay !== target?.key || !state.powerOn || !state.clockValid || Boolean(target?.sensorFault) || Boolean(target?.pendingChange) || !eventReady} onClick={() => dispatchAction('SET_WEIGHT_CHANGE', { change: 'full-removal' })}>
              <Pill size={17} /> Remove dummy pack
            </button>
            <button type="button" disabled={state.openBay !== null || !target?.pendingChange || !state.powerOn || !state.clockValid || Boolean(target?.sensorFault)} onClick={() => dispatchAction('MEASURE_STABLE', { bay: target?.key })}>
              <Activity size={17} /> Check stable weight
            </button>
          </div>
          <p className="simple-notice" role="status" aria-live="polite">{state.notice}</p>
        </section>

        <aside className="simple-side-panels">
          <section className="simple-status-panel" aria-labelledby="simple-status-title">
            <div className="panel-title"><div><span className="eyebrow">Current simulated status</span><h3 id="simple-status-title">{statusBay ? `Bay ${statusBay.key} · ${statusBay.label}` : 'No assigned event'}</h3></div><Clock3 size={19} /></div>
            <p className="simple-status-value">{statusText}</p>
            <p className="panel-footnote">{timestamp.date} · {timestamp.time} simulated time. A weight change is only an observation; it cannot confirm medicine identity or swallowing.</p>
          </section>
          <section className="simple-status-panel" aria-labelledby="simple-alerts-title">
            <div className="panel-title"><div><span className="eyebrow">Not sent · demo only</span><h3 id="simple-alerts-title">Caregiver notifications</h3></div><Bell size={19} /></div>
            {state.notifications.length ? <ul className="notification-list">
              {[...state.notifications].reverse().slice(0, 3).map((notification) => <li key={notification.id}>
                <span className="notification-dot" /><div><strong>{notification.message}</strong><small>{notification.date} {notification.time} · {notification.syncStatus}</small></div>
              </li>)}
            </ul> : <p className="empty-panel">No simulated caregiver alerts yet. Try a missed reminder or possible repeat-access warning below.</p>}
            <p className="panel-footnote">These sample alerts stay on this page. Telegram is not connected and no caregiver is contacted.</p>
          </section>
        </aside>
      </div>

      <section className="simple-quick-demos" aria-labelledby="simple-quick-title">
        <div><span className="eyebrow">Quick demonstrations</span><h3 id="simple-quick-title">See three common scenarios</h3><p>Each button uses the current sample event. Reset the simulation to replay a completed scenario.</p></div>
        <div className="simple-quick-buttons">
          <button type="button" disabled={!canStartEvent} onClick={() => recordRemoval(currentDueBay.key)}><Check size={17} /><span><strong>Normal removal</strong><small>Open, remove dummy pack, close and measure</small></span></button>
          <button type="button" disabled={!canMissReminder} onClick={runMissedReminder}><Clock3 size={17} /><span><strong>Missed reminder</strong><small>Advance to the simulated 30-minute deadline</small></span></button>
          <button type="button" disabled={!canRepeat} onClick={runDoubleDoseWarning}><CircleAlert size={17} /><span><strong>Possible double-dose warning</strong><small>Show repeat access after an observed event</small></span></button>
        </div>
      </section>
    </div>
  )
}

export default function SimulationDashboard() {
  const [state, dispatch] = useReducer(reduceSimulation, undefined, createInitialSimulationState)
  const [faultChoice, setFaultChoice] = useState('disconnected')
  const [mode, setMode] = useState('simple')
  const [guideOpen, setGuideOpen] = useState(false)
  const selected = state.bays[state.selectedBay]
  const nextReminder = getNextReminder(state)
  const currentDueBay = getCurrentDueBay(state)
  const actionBayKey = currentDueBay?.key || selected.key
  const pendingMeasurementBay = BAY_KEYS.find((key) => key !== state.openBay && state.bays[key].pendingChange)
  const demoBay = state.bays.B
  const timestamp = formatSimulationTimestamp(state.elapsedMinutes)
  const queuedCount = state.queuedIds.length
  const guidedComplete = demoBay.status === 'Removal detected'
  const guidedBlocked = !guidedComplete && (
    demoBay.status === 'Unavailable' || demoBay.sensorFault || !demoBay.baselineVerified
    || (demoBay.pendingChange && demoBay.pendingChange !== 'full-removal')
  )
  const guidedStep = guidedComplete ? 4
    : state.openBay && state.openBay !== 'B' ? 0
      : state.openBay === 'B' ? (demoBay.pendingChange ? 2 : 1)
        : demoBay.pendingChange ? 3 : 0
  const guideSteps = [
    'Open the assigned Bay B lid.',
    'Choose “Full pack removed” for the dummy pack.',
    'Close the Bay B lid.',
    'Run the stable measurement.',
  ]
  const guidedInstruction = guidedComplete
    ? 'Demo complete. This simulated observation is not proof of medication identity or ingestion.'
    : guidedBlocked
      ? 'Bay B is uncertain or unavailable. Reset the sample or reconcile its baseline before following this demo.'
      : state.openBay && state.openBay !== 'B'
        ? `Close Bay ${state.openBay} before continuing with the assigned Bay B event.`
        : guideSteps[guidedStep]
  const uiStatus = !state.powerOn ? 'Power interrupted'
    : !state.clockValid ? 'Clock invalid · unavailable'
      : selected.sensorFault ? `Sensor fault · ${selected.sensorFault}`
        : state.openBay === selected.key ? (selected.openDurationNoted ? 'Lid left open' : 'Lid open')
          : selected.pendingChange ? 'Awaiting stable measurement'
            : selected.status
  const dueBadge = (bay) => bay.status === 'Due' && bay.baselineVerified && state.powerOn && state.clockValid && !bay.sensorFault
  const dispatchAction = (type, extra = {}) => dispatch({ type, ...extra })
  const canEditSchedule = (bay) => state.powerOn && state.clockValid && !bay.sensorFault
    && bay.status !== 'Unavailable' && bay.baselineVerified && !bay.reconciliationRequired
    && !bay.pendingChange && state.openBay !== bay.key
    && !['Removal detected', 'Not detected', 'Check dose', 'Awaiting stable measurement'].includes(bay.status)

  return (
    <section className="simulator" id="simulator" aria-labelledby="sim-title">
      <div className="sim-head">
        <div>
          <span className="eyebrow">Interactive classroom simulator</span>
          <h2 id="sim-title">Four bays. <span>One careful record.</span></h2>
          <p>Use dummy schedules and sample labels to explore the event flow. No real medicine, patient details, alerts or spreadsheets are used.</p>
        </div>
        <div className="sim-head-actions">
          <span className="simulated-badge"><span /> SIMULATED DATA · NO HARDWARE</span>
          {mode === 'advanced' && <button className="guide-button" type="button" aria-expanded={guideOpen} aria-controls="simulator-guide" onClick={() => setGuideOpen((open) => !open)}>
            {guideOpen ? 'Hide guided demo' : 'New here? Start guided demo'}
          </button>}
          <button className="reset-button reset-prominent" onClick={() => dispatchAction('RESET')}><RotateCcw size={15} /> Reset simulation</button>
        </div>
      </div>

      <div className="simulation-mode-switch" role="group" aria-label="Choose simulator mode">
        <button type="button" className={mode === 'simple' ? 'mode-selected' : ''} aria-pressed={mode === 'simple'} onClick={() => { setMode('simple'); setGuideOpen(false) }}>Simple Demo <span>Start here</span></button>
        <button type="button" className={mode === 'advanced' ? 'mode-selected' : ''} aria-pressed={mode === 'advanced'} onClick={() => setMode('advanced')}>Advanced Testing <span>All controls and logs</span></button>
      </div>

      {mode === 'advanced' && guideOpen && <section className="sim-guide" id="simulator-guide" aria-labelledby="sim-guide-title">
        <div>
          <span className="eyebrow">First-time walkthrough</span>
          <h3 id="sim-guide-title">Try a complete Bay B event</h3>
          <p>Follow the highlighted step using the controls below. This changes sample data only.</p>
        </div>
        <ol>
          {guideSteps.map((step, index) => <li key={step} className={guidedStep === index ? 'guide-step-current' : guidedStep > index ? 'guide-step-done' : ''} aria-current={guidedStep === index ? 'step' : undefined}>
            <span>{index + 1}</span>{step}
          </li>)}
        </ol>
        <p className="guide-instruction" role="status" aria-live="polite">{guidedInstruction}</p>
      </section>}

      <div className="simulation-clock-row">
        <div className="simulation-time"><Clock3 size={18} /><div><span>SIMULATED CLOCK</span><strong>{timestamp.time}</strong><small>{timestamp.date} · fixed classroom sample date</small></div></div>
        <div className="next-reminder-card"><CalendarClock size={20} /><div><span>NEXT REMINDER</span>{nextReminder ? <><strong>{nextReminder.label} · Bay {nextReminder.key}</strong><small>{formatSimulationDateTime(nextReminder.dueAt)} · {nextReminder.status}</small></> : <><strong>No upcoming assigned event</strong><small>Verify a refill to create a new event.</small></>}</div></div>
        <div className="sim-health"><span className={`health-dot ${state.powerOn && state.clockValid ? 'health-ok' : ''}`} />{!state.powerOn ? 'Power off' : !state.clockValid ? 'Clock invalid' : selected.sensorFault ? 'Sensor unavailable' : state.online ? 'Online · simulated' : 'Offline · queued'}</div>
      </div>

      {mode === 'simple' ? <SimpleDemo
        state={state}
        dispatchAction={dispatchAction}
        currentDueBay={currentDueBay}
        nextReminder={nextReminder}
        timestamp={timestamp}
      /> : <div className="simulation-columns">
        <div className="simulation-left">
          <div className="dashboard-bays" role="group" aria-label="Four independently assigned simulated events">
            {BAY_KEYS.map((bayKey) => {
              const bay = state.bays[bayKey]
              const isSelected = state.selectedBay === bayKey
              return (
                <article className={`dashboard-bay ${isSelected ? 'dashboard-bay-selected' : ''}`} key={bayKey}>
                  <div className="dashboard-bay-top">
                    <span className="dashboard-bay-letter">Bay {bayKey}</span>
                    <span className={`event-status-chip ${bay.status === 'Removal detected' ? 'chip-observed' : ['Check dose', 'Not detected', 'Unavailable'].includes(bay.status) ? 'chip-review' : ''}`}>{bay.status}</span>
                  </div>
                  {dueBadge(bay) && <span className="due-flag">DUE</span>}
                  <strong className="sample-medicine">{bay.label}</strong>
                  <span className="sample-quantity"><Pill size={14} /> {bay.quantity} · dummy only</span>
                  <label className="schedule-label">Bay {bayKey} sample schedule
                    <input type="time" value={scheduleLabel(bay.scheduleMinute)} disabled={!canEditSchedule(bay)} onChange={(event) => dispatchAction('SET_SCHEDULE', { bay: bayKey, time: event.target.value })} />
                  </label>
                  <div className="bay-baseline"><span className={bay.baselineVerified ? 'baseline-ok' : 'baseline-review'} />{bay.baselineVerified ? 'Dummy baseline verified' : 'Baseline needs verification'}</div>
                  <button className="select-event-button" type="button" aria-label={`View pre-assigned event for Bay ${bayKey}`} aria-pressed={isSelected} onClick={() => dispatchAction('SELECT_BAY', { bay: bayKey })}>
                    {isSelected ? 'Selected event' : 'View this event'}
                  </button>
                </article>
              )
            })}
          </div>

          <div className="sim-console">
            <div className="console-heading">
              <div><span className="eyebrow">Selected pre-assigned event</span><h3>Bay {selected.key} · {selected.label}</h3></div>
              <span className={`current-status-tag ${selected.status === 'Removal detected' ? 'tag-observed' : ['Check dose', 'Not detected', 'Unavailable'].includes(uiStatus) ? 'tag-warning' : ''}`}>{uiStatus}</span>
            </div>
            {currentDueBay && <p className="current-due-note">Current due compartment: Bay {currentDueBay.key}. Viewing another bay does not change the assigned event.</p>}
            <div className="sim-screen">
              <div className="screen-topline"><span>SMART PILL GUARDIAN · SIMULATED</span><span>{timestamp.time}</span></div>
              <div className="screen-due">ASSIGNED EVENT · {scheduleLabel(selected.scheduleMinute)}</div>
              <div className="screen-assigned"><span>Bay {selected.key} · {selected.label}</span><strong>{selected.key}</strong></div>
              <div className="screen-state"><span className={`state-dot ${selected.status === 'Removal detected' ? 'status-success' : ['Check dose', 'Not detected', 'Unavailable'].includes(uiStatus) ? 'status-warning' : ''}`} />{uiStatus}{state.openBay ? ` · lid ${state.openBay} open` : ''}</div>
            </div>

            <div className="bay-lid-controls" role="group" aria-label="Simulated bay lid controls">
              {BAY_KEYS.map((bayKey) => <button key={bayKey} className={`${state.openBay === bayKey ? 'lid-open' : ''} ${bayKey === state.selectedBay ? 'lid-assigned' : ''} ${bayKey === currentDueBay?.key ? 'lid-due' : ''}`} aria-label={`${state.openBay === bayKey ? 'Close' : 'Open'} Bay ${bayKey}${dueBadge(state.bays[bayKey]) ? ', due' : ''}${bayKey === currentDueBay?.key ? ', current assigned event' : ''}`} onClick={() => dispatchAction(state.openBay === bayKey ? 'CLOSE_BAY' : 'OPEN_BAY', { bay: bayKey })}>
                <span>{bayKey}</span><small>{state.openBay === bayKey ? 'Close lid' : 'Open lid'}</small>{dueBadge(state.bays[bayKey]) && <b>DUE</b>}
              </button>)}
            </div>

            <div className="sim-action-group">
              <span className="action-label">DUMMY-PACK SCENARIO · LID MUST BE OPEN</span>
              <div className="action-buttons">
                <button disabled={!state.openBay || !state.powerOn || !state.clockValid || Boolean(state.openBay && state.bays[state.openBay].sensorFault) || Boolean(state.openBay && state.bays[state.openBay].pendingChange)} onClick={() => dispatchAction('SET_WEIGHT_CHANGE', { change: 'full-removal' })}><Check size={15} /> Full pack removed</button>
                <button disabled={!state.openBay || !state.powerOn || !state.clockValid || Boolean(state.openBay && state.bays[state.openBay].sensorFault) || Boolean(state.openBay && state.bays[state.openBay].pendingChange)} onClick={() => dispatchAction('SET_WEIGHT_CHANGE', { change: 'partial' })}><ArrowDown size={15} /> Partial / unexpected change</button>
                <button disabled={!state.openBay || !state.powerOn || !state.clockValid || Boolean(state.openBay && state.bays[state.openBay].sensorFault) || Boolean(state.openBay && state.bays[state.openBay].pendingChange)} onClick={() => dispatchAction('SET_WEIGHT_CHANGE', { change: 'returned' })}><ArrowUpRight size={15} /> Pack returned</button>
              </div>
              <div className="measurement-row">
                <button className="secondary-sim-button" disabled={state.openBay !== null || !pendingMeasurementBay || !state.powerOn || !state.clockValid || state.bays[pendingMeasurementBay]?.status === 'Unavailable' || Boolean(state.bays[pendingMeasurementBay]?.sensorFault)} onClick={() => dispatchAction('MEASURE_STABLE', { bay: pendingMeasurementBay })}><Activity size={15} /> Run stable measurement{pendingMeasurementBay ? ` · Bay ${pendingMeasurementBay}` : ''}</button>
                {pendingMeasurementBay && <span className="pending-reading">Bay {pendingMeasurementBay} change pending · no status decision yet</span>}
              </div>
            </div>

            <div className="scenario-control-grid">
              <button onClick={() => dispatchAction('MARK_ABSENT', { bay: actionBayKey })} disabled={state.openBay !== null}><CircleAlert size={15} /> Mark Bay {actionBayKey} pack absent</button>
              <button onClick={() => dispatchAction('LEAVE_LID_OPEN')} disabled={state.openBay === null}><TriangleAlert size={15} /> Leave lid open</button>
              <button onClick={() => dispatchAction('ADVANCE_TIME', { minutes: 30 })}><Clock3 size={15} /> Advance 30 min</button>
              <button onClick={() => dispatchAction('ADVANCE_TIME', { minutes: 240 })}><ChevronDown size={15} /> Advance 4 hours</button>
            </div>

            <div className="environment-controls" aria-label="Simulated device and network scenarios">
              <div className="scenario-row"><div><Wifi size={16} /><span>Network</span><b>{state.online ? 'Online' : `${queuedCount} queued`}</b></div><button onClick={() => dispatchAction('TOGGLE_NETWORK')}>{state.online ? 'Interrupt Wi-Fi' : 'Reconnect & sync'}</button></div>
              <div className="scenario-row"><div><Power size={16} /><span>Power</span><b>{state.powerOn ? 'Available' : 'Interrupted'}</b></div><button onClick={() => dispatchAction('TOGGLE_POWER')}>{state.powerOn ? 'Interrupt power' : 'Restore power'}</button></div>
              <div className="scenario-row"><div><Clock3 size={16} /><span>Clock</span><b>{state.clockValid ? 'Verified' : 'Invalid'}</b></div><button onClick={() => dispatchAction(state.clockValid ? 'INVALIDATE_CLOCK' : 'VERIFY_CLOCK')}>{state.clockValid ? 'Invalidate clock' : 'Verify clock'}</button></div>
              <div className="scenario-row fault-row">
                <label htmlFor="sensor-fault-select"><Activity size={16} /> Sensor fault</label>
                <select id="sensor-fault-select" value={faultChoice} onChange={(event) => setFaultChoice(event.target.value)}>
                  <option value="disconnected">Disconnected</option><option value="unstable">Unstable reading</option><option value="drift">Calibration drift</option>
                </select>
                <button onClick={() => dispatchAction(selected.sensorFault ? 'CLEAR_SENSOR_FAULT' : 'SET_SENSOR_FAULT', { bay: selected.key, fault: faultChoice })}>{selected.sensorFault ? 'Clear fault' : 'Inject fault'}</button>
              </div>
              <div className="scenario-row refill-row">
                <div><FlaskConical size={16} /><span>Refill</span><b>{state.refillBay ? `Verifying Bay ${state.refillBay}` : selected.baselineVerified ? 'Baseline verified' : 'Needs verification'}</b></div>
                {state.refillBay
                  ? <button onClick={() => dispatchAction('VERIFY_REFILL')}>Verify dummy refill & baseline</button>
                  : <button onClick={() => dispatchAction('BEGIN_REFILL', { bay: selected.key })}>Begin verified refill</button>}
              </div>
            </div>
            <div className="sim-alert" role="status" aria-live="polite"><Info size={18} /><span>{state.notice}</span></div>
          </div>
        </div>

        <aside className="simulation-right">
          <section className="simulation-panel">
            <div className="panel-title"><div><span className="eyebrow">Not sent · demo only</span><h3>Simulated caregiver alerts</h3></div><Bell size={18} /></div>
            {state.notifications.length ? <ul className="notification-list">
              {[...state.notifications].reverse().slice(0, 5).map((notification) => <li key={notification.id}>
                <span className="notification-dot" /><div><strong>{notification.message}</strong><small>{notification.date} {notification.time} · {notification.syncStatus}</small></div>
              </li>)}
            </ul> : <p className="empty-panel">No alert scenario yet. Events will appear here as simulated records.</p>}
            <p className="panel-footnote">Telegram is not connected. “Synced” means the local demo queue was processed; no person was contacted.</p>
          </section>

          <section className="simulation-panel sheets-panel">
            <div className="panel-title"><div><span className="eyebrow">Local sample rows only</span><h3>Simulated Google Sheets</h3></div><FileSpreadsheet size={19} /></div>
            <div className="mini-table-wrap"><table className="mini-table">
              <thead><tr><th>Time</th><th>Bay</th><th>Record</th><th>Sync</th></tr></thead>
              <tbody>{[...state.history].reverse().slice(0, 5).map((entry) => <tr key={entry.id}><td>{entry.time}</td><td>{entry.bay}</td><td>{entry.type}</td><td>{entry.syncStatus.startsWith('Synced') ? 'Synced' : 'Queued'}</td></tr>)}</tbody>
            </table></div>
            <p className="panel-footnote">Unique record IDs make simulated reconnects idempotent. No Google account, API key or sheet is used.</p>
          </section>

          <section className="simulation-panel history-panel">
            <div className="panel-title"><div><span className="eyebrow">Append-only demo history</span><h3>Event history <span className="record-count">{state.history.length}</span></h3></div><FileClock size={18} /></div>
            <div className="history-table-wrap" role="region" aria-label="Scrollable simulated event history" tabIndex="0">
              <table className="history-table">
                <thead><tr><th>Date & time</th><th>Unique record ID</th><th>Event</th><th>Bay</th><th>Sync</th></tr></thead>
                <tbody>{[...state.history].reverse().map((entry) => <tr key={entry.id}>
                  <td>{entry.date}<br /><strong>{entry.time}</strong></td><td><code>{entry.id}</code></td><td>{entry.message}<small>Scheduled event: {entry.eventId}</small></td><td>{entry.bay}</td><td><span className={`sync-label ${entry.syncStatus.startsWith('Synced') ? 'sync-done' : 'sync-pending'}`}>{entry.syncStatus}</span></td>
                </tr>)}</tbody>
              </table>
            </div>
            <p className="panel-footnote">History is held only in this page session and resets with “Reset simulation.” Sample data is not persisted or sent.</p>
          </section>
        </aside>
      </div>}
      <div className="sim-disclaimer"><Info size={17} /><p><strong>Simulation only.</strong> “Removal detected” describes a simulated stable weight change, not medicine identity, dosage, administration or swallowing. Do not enter real medication or patient information.</p></div>
    </section>
  )
}
