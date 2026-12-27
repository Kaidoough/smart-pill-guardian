export const SIMULATION_START = Date.UTC(2026, 3, 15, 8, 0)
export const BAY_KEYS = ['A', 'B', 'C', 'D']

const START_MINUTE_OF_DAY = 8 * 60
const EVENT_PREFIX = 'SPG-20260415'
let nextSimulationNumber = 0

function pad(value) {
  return String(value).padStart(2, '0')
}

export function formatSimulationTimestamp(elapsedMinutes) {
  const date = new Date(SIMULATION_START + elapsedMinutes * 60_000)
  return {
    date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
    time: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
  }
}

export function formatSimulationDateTime(elapsedMinutes) {
  const { date, time } = formatSimulationTimestamp(elapsedMinutes)
  return `${date} ${time}`
}

function nextOccurrence(scheduleMinute, elapsedMinutes) {
  const currentMinute = (START_MINUTE_OF_DAY + elapsedMinutes) % 1440
  const minutesUntil = (scheduleMinute - currentMinute + 1440) % 1440
  return elapsedMinutes + (minutesUntil || 1440)
}

function createBay(key, scheduleMinute, sessionId, scheduledNow = false) {
  return {
    key,
    label: `Example medicine ${key} · dummy`,
    quantity: key === 'A' || key === 'C' ? '2 dummy units' : '1 dummy unit',
    scheduleMinute,
    dueAt: scheduledNow ? 0 : nextOccurrence(scheduleMinute, 0),
    status: scheduledNow ? 'Due' : 'Upcoming',
    eventNumber: 1,
    eventId: `${sessionId}-${key}-001`,
    packPresent: true,
    baselineVerified: true,
    pendingChange: null,
    sensorFault: null,
    reconciliationRequired: false,
    missedAlertId: null,
    priorRemovalObserved: false,
    openDurationNoted: false,
    unresolvedSince: null,
    unresolvedAlertId: null,
  }
}

function createLogId(sessionId, sequence) {
  return `${sessionId}-LOG-${String(sequence).padStart(6, '0')}`
}

function addRecord(state, details, elapsedMinutes = state.elapsedMinutes) {
  const bay = details.bay ? state.bays[details.bay] : null
  const timestamp = formatSimulationTimestamp(elapsedMinutes)
  const id = createLogId(state.sessionId, state.nextSequence)
  const syncStatus = state.online ? 'Synced · simulated' : 'Queued offline'
  const entry = {
    id,
    eventId: bay ? bay.eventId : id,
    bay: details.bay || '—',
    type: details.type,
    message: details.message,
    status: details.status || 'Recorded',
    severity: details.severity || 'info',
    date: timestamp.date,
    time: timestamp.time,
    syncStatus,
  }
  const notification = details.notify ? {
    id,
    eventId: entry.eventId,
    bay: entry.bay,
    message: details.message,
    date: entry.date,
    time: entry.time,
    syncStatus,
  } : null
  return {
    ...state,
    nextSequence: state.nextSequence + 1,
    history: [...state.history, entry],
    notifications: notification ? [...state.notifications, notification] : state.notifications,
    queuedIds: state.online ? state.queuedIds : [...state.queuedIds, id],
  }
}

function withNotice(state, notice) {
  return { ...state, notice }
}

function eventRecord(state, bayKey, type, message, options = {}, elapsedMinutes = state.elapsedMinutes) {
  return addRecord(state, {
    bay: bayKey,
    type,
    message,
    status: options.status,
    severity: options.severity,
    notify: options.notify,
  }, elapsedMinutes)
}

function unavailableForFault(bay) {
  return bay.sensorFault !== null
}

function recordStableMeasurement(state, bayKey) {
  const bay = state.bays[bayKey]
  if (!bay) return state
  if (!state.powerOn) return withNotice(state, 'Power is interrupted. No sensor measurement was recorded.')
  if (!state.clockValid) return withNotice(state, 'Clock is invalid. No sensor measurement was recorded.')
  if (state.openBay) return withNotice(state, 'Close the lid before taking a simulated stable reading.')
  if (!bay.pendingChange) return withNotice(state, 'No pending weight change. No removal is recorded.')
  if (bay.status === 'Unavailable') {
    return withNotice(state, 'This event is unavailable and requires explicit baseline reconciliation. No measurement was recorded.')
  }
  if (unavailableForFault(bay)) {
    return withNotice(state, 'Sensor fault is active. No sensor measurement was recorded.')
  }
  if (bay.pendingChange === 'returned') {
    const updatedBay = {
      ...bay,
      pendingChange: null,
      packPresent: true,
      status: 'Check dose',
      baselineVerified: false,
      reconciliationRequired: true,
      unresolvedSince: bay.unresolvedSince ?? state.elapsedMinutes,
    }
    const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
    const message = bay.priorRemovalObserved
      ? 'Pack returned after a previously observed removal; prior record retained and event not reset.'
      : 'Pack returned or mass increased; baseline needs explicit reconciliation.'
    return withNotice(eventRecord(updated, bayKey, 'pack-returned', message, {
      severity: 'warning',
      notify: true,
      status: 'Check dose · prior history retained',
    }), `${message} Verify the dummy pack and baseline before starting a new event.`)
  }
  if (!bay.baselineVerified || bay.reconciliationRequired) {
    const updated = {
      ...state,
      bays: { ...state.bays, [bayKey]: {
        ...bay,
        pendingChange: null,
        status: 'Check dose',
        unresolvedSince: bay.unresolvedSince ?? state.elapsedMinutes,
      } },
    }
    return withNotice(eventRecord(updated, bayKey, 'ambiguous-measurement', 'Measurement could not be reconciled against a verified baseline.', { severity: 'warning', notify: true }), 'Baseline or system state is uncertain · Check dose. A verified refill is required before a new event can be detected.')
  }

  const change = bay.pendingChange
  if (change === 'full-removal' && bay.packPresent && !bay.priorRemovalObserved) {
    const updatedBay = {
      ...bay,
      pendingChange: null,
      packPresent: false,
      status: 'Removal detected',
      priorRemovalObserved: true,
      baselineVerified: false,
      unresolvedSince: null,
      unresolvedAlertId: null,
    }
    const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
    const late = Boolean(bay.missedAlertId)
    const message = late
      ? 'Late removal observed after stable measurement; the earlier missed alert remains in history.'
      : 'Stable dummy-pack mass change recorded as removal detected; ingestion is not confirmed.'
    return withNotice(eventRecord(updated, bayKey, 'stable-measurement', message, {
      severity: late ? 'warning' : 'success',
      notify: late,
      status: 'Removal detected · simulated only',
    }), `${late ? 'Late removal observed; earlier missed alert retained' : 'Removal detected after stable measurement'}. This does not confirm ingestion.`)
  }

  const updatedBay = {
    ...bay,
    pendingChange: null,
    packPresent: change === 'partial' ? 'uncertain' : bay.packPresent,
    status: 'Check dose',
    baselineVerified: false,
    reconciliationRequired: true,
    unresolvedSince: bay.unresolvedSince ?? state.elapsedMinutes,
  }
  const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
  const message = 'Partial or unexpected weight change; outcome remains ambiguous.'
  return withNotice(eventRecord(updated, bayKey, 'ambiguous-measurement', message, {
    severity: 'warning',
    notify: true,
    status: 'Check dose',
  }), `${message} Verify the dummy pack and baseline before starting a new event.`)
}

export function createInitialSimulationState() {
  nextSimulationNumber += 1
  const sessionId = `${EVENT_PREFIX}-RUN-${String(nextSimulationNumber).padStart(4, '0')}`
  const bays = {
    A: createBay('A', 10 * 60, sessionId),
    B: createBay('B', 8 * 60, sessionId, true),
    C: createBay('C', 14 * 60, sessionId),
    D: createBay('D', 20 * 60, sessionId),
  }
  const state = {
    sessionId,
    elapsedMinutes: 0,
    online: true,
    powerOn: true,
    clockValid: true,
    powerOffAt: null,
    openBay: null,
    selectedBay: 'B',
    refillBay: null,
    nextSequence: 1,
    queuedIds: [],
    bays,
    history: [],
    notifications: [],
    notice: 'All labels, schedules, notifications and records are simulated dummy data.',
  }
  return eventRecord(state, 'B', 'reminder', 'Reminder due · Example medicine B · dummy pack', {
    status: 'Due',
    severity: 'info',
  })
}

export function getNextReminder(state) {
  return Object.values(state.bays)
    .filter((bay) => ['Due', 'Upcoming', 'Check dose', 'Not detected', 'Unavailable'].includes(bay.status))
    .sort((left, right) => left.dueAt - right.dueAt)[0] || null
}

export function getCurrentDueBay(state) {
  const activeStatuses = new Set(['Due', 'Awaiting stable measurement', 'Not detected', 'Check dose', 'Unavailable'])
  return Object.values(state.bays)
    .filter((bay) => bay.dueAt <= state.elapsedMinutes && activeStatuses.has(bay.status))
    .sort((left, right) => left.dueAt - right.dueAt || left.key.localeCompare(right.key))[0] || null
}

export function scheduleOffsetFromInput(time, elapsedMinutes) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  if (!match) return null
  const scheduleMinute = Number(match[1]) * 60 + Number(match[2])
  return {
    scheduleMinute,
    dueAt: nextOccurrence(scheduleMinute, elapsedMinutes),
  }
}

function updateDueEvents(state, oldElapsed, newElapsed) {
  if (!state.powerOn || !state.clockValid) return state
  let next = state
  for (const bayKey of BAY_KEYS) {
    let bay = next.bays[bayKey]
    if (bay.status === 'Upcoming' && bay.dueAt > oldElapsed && bay.dueAt <= newElapsed) {
      bay = { ...bay, status: 'Due' }
      next = { ...next, bays: { ...next.bays, [bayKey]: bay } }
      next = eventRecord(next, bayKey, 'reminder', `Reminder due · ${bay.label}`, { status: 'Due' }, bay.dueAt)
      bay = next.bays[bayKey]
    }
    if (['Due', 'Awaiting stable measurement'].includes(bay.status) && newElapsed >= bay.dueAt + 30 && !bay.missedAlertId) {
      const missedState = {
        ...next,
        bays: { ...next.bays, [bayKey]: { ...bay, status: 'Not detected' } },
      }
      next = eventRecord(missedState, bayKey, 'missed-reminder', `Not detected by the 30-minute classroom demo deadline · ${bay.label}`, {
        status: 'Not detected',
        severity: 'warning',
        notify: true,
      }, bay.dueAt + 30)
      const missedId = next.history[next.history.length - 1].id
      next = {
        ...next,
        bays: { ...next.bays, [bayKey]: { ...next.bays[bayKey], missedAlertId: missedId } },
      }
    }
    bay = next.bays[bayKey]
    if (bay.unresolvedSince !== null && !bay.unresolvedAlertId && newElapsed >= bay.unresolvedSince + 30) {
      const alerted = eventRecord(next, bayKey, 'unresolved-event-deadline', `Partial or uncertain event remains unresolved after 30 minutes · ${bay.label}`, {
        status: 'Unresolved · review required',
        severity: 'warning',
        notify: true,
      }, bay.unresolvedSince + 30)
      const unresolvedAlertId = alerted.history[alerted.history.length - 1].id
      next = {
        ...alerted,
        bays: { ...alerted.bays, [bayKey]: { ...alerted.bays[bayKey], unresolvedAlertId } },
      }
    }
  }
  return next
}

function markClockUnavailable(state) {
  if (!state.clockValid) return state
  const bays = Object.fromEntries(Object.entries(state.bays).map(([key, bay]) => [
    key,
    ['Due', 'Upcoming', 'Awaiting stable measurement'].includes(bay.status)
      ? {
          ...bay,
          status: 'Unavailable',
          baselineVerified: false,
          reconciliationRequired: true,
          unresolvedSince: bay.pendingChange ? bay.unresolvedSince ?? state.elapsedMinutes : bay.unresolvedSince,
        }
      : bay,
  ]))
  const updated = { ...state, clockValid: false, bays }
  return eventRecord(updated, state.selectedBay, 'clock-invalid', 'Clock invalid · automated schedule guidance suspended.', {
    status: 'Unavailable',
    severity: 'warning',
    notify: true,
  })
}

function restoreClock(state) {
  if (state.clockValid) return withNotice(state, 'Clock is already marked valid.')
  const updated = { ...state, clockValid: true }
  let restored = eventRecord(updated, state.selectedBay, 'clock-verified', 'Clock manually verified; unavailable events still require human reconciliation.', {
    status: 'Clock verified · review events',
  })
  restored = updateDueEvents(restored, state.elapsedMinutes, state.elapsedMinutes)
  return withNotice(restored, 'Clock verified. Previously unavailable events were not automatically reassigned or marked complete.')
}

function setPower(state, powerOn) {
  if (powerOn === state.powerOn) return state
  if (!powerOn) {
    const updated = { ...state, powerOn: false, powerOffAt: state.elapsedMinutes }
    return withNotice(eventRecord(updated, state.selectedBay, 'power-interruption', 'Simulated power interruption; reminders may be unavailable.', {
      status: 'Power off',
      severity: 'warning',
      notify: true,
    }), 'Power interrupted. No reminder or measurement is processed until power is restored.')
  }
  const outage = state.elapsedMinutes - (state.powerOffAt ?? state.elapsedMinutes)
  let bays = { ...state.bays }
  for (const [key, bay] of Object.entries(bays)) {
    if (['Upcoming', 'Due', 'Awaiting stable measurement'].includes(bay.status) && bay.dueAt <= state.elapsedMinutes) {
      bays[key] = {
        ...bay,
        status: 'Unavailable',
        baselineVerified: false,
        reconciliationRequired: true,
        unresolvedSince: bay.pendingChange ? bay.unresolvedSince ?? state.elapsedMinutes : bay.unresolvedSince,
      }
    }
  }
  const updated = { ...state, powerOn: true, powerOffAt: null, bays }
  let restored = eventRecord(updated, state.selectedBay, 'power-restored', `Power restored after ${outage} simulated minute${outage === 1 ? '' : 's'}; affected events require reconciliation.`, {
    status: 'Power restored · review events',
    severity: outage > 0 ? 'warning' : 'info',
    notify: outage > 0,
  })
  restored = updateDueEvents(restored, state.elapsedMinutes, state.elapsedMinutes)
  return withNotice(restored, 'Power restored. The interruption gap is in history; affected events remain unavailable for review.')
}

function changeNetwork(state, online) {
  if (online === state.online) return state
  if (!online) {
    const updated = { ...state, online: false }
    return withNotice(eventRecord(updated, state.selectedBay, 'network-failure', 'Network unavailable · local reminders continue; event records queue on this device.', {
      status: 'Offline',
      severity: 'warning',
      notify: true,
    }), 'Network interrupted. Local simulation continues and each new record queues with a unique ID.')
  }

  const queued = new Set(state.queuedIds)
  const history = state.history.map((entry) => queued.has(entry.id)
    ? { ...entry, syncStatus: 'Synced · simulated' }
    : entry)
  const notifications = state.notifications.map((entry) => queued.has(entry.id)
    ? { ...entry, syncStatus: 'Synced · simulated' }
    : entry)
  const syncedState = { ...state, online: true, queuedIds: [], history, notifications }
  const updated = eventRecord(syncedState, state.selectedBay, 'network-restored', `Network restored · ${queued.size} unique queued record${queued.size === 1 ? '' : 's'} synced once in this simulation.`, {
    status: `Synced ${queued.size} · simulated`,
    severity: 'success',
  })
  return withNotice(updated, `Network restored. ${queued.size} queued record${queued.size === 1 ? '' : 's'} synced once; no real alert or spreadsheet was contacted.`)
}

function startRefill(state, bayKey) {
  if (state.openBay) return withNotice(state, 'Close the bay before starting refill verification.')
  const updated = { ...state, refillBay: bayKey }
  return withNotice(eventRecord(updated, bayKey, 'refill-started', 'Dummy-pack refill mode started; existing event history is retained.', {
    status: 'Refill verification required',
  }), `Bay ${bayKey} is in refill mode. Verify the labelled dummy pack and tare before confirming a new event.`)
}

function verifyRefill(state) {
  const bayKey = state.refillBay
  if (!bayKey) return withNotice(state, 'Start refill mode for a bay first.')
  const bay = state.bays[bayKey]
  if (state.openBay || !state.powerOn || !state.clockValid || bay.sensorFault) {
    return withNotice(state, 'Refill cannot be verified while a lid is open, power/clock is unavailable, or a sensor fault remains.')
  }
  const eventNumber = bay.eventNumber + 1
  const eventId = `${state.sessionId}-${bayKey}-${String(eventNumber).padStart(3, '0')}`
  const dueAt = nextOccurrence(bay.scheduleMinute, state.elapsedMinutes)
  const replacement = {
    ...bay,
    eventNumber,
    eventId,
    dueAt,
    status: dueAt === state.elapsedMinutes ? 'Due' : 'Upcoming',
    packPresent: true,
    baselineVerified: true,
    pendingChange: null,
    reconciliationRequired: false,
    missedAlertId: null,
    priorRemovalObserved: false,
    openDurationNoted: false,
    unresolvedSince: null,
    unresolvedAlertId: null,
  }
  const updated = {
    ...state,
    bays: { ...state.bays, [bayKey]: replacement },
    refillBay: null,
    selectedBay: bayKey,
  }
  return withNotice(eventRecord(updated, bayKey, 'refill-verified', `Caregiver verified dummy pack and new baseline; new event ${eventId} created. Previous event records remain in history.`, {
    status: 'Refill verified · new event',
    severity: 'success',
  }), `Refill and baseline explicitly verified for Bay ${bayKey}. A new simulated event was created; earlier history was preserved.`)
}

export function reduceSimulation(state, action) {
  switch (action.type) {
    case 'SELECT_BAY': {
      if (!state.bays[action.bay]) return state
      return withNotice({ ...state, selectedBay: action.bay }, `Viewing Bay ${action.bay}'s pre-assigned simulated event. No event was reassigned.`)
    }
    case 'SET_SCHEDULE': {
      const bay = state.bays[action.bay]
      const scheduled = scheduleOffsetFromInput(action.time, state.elapsedMinutes)
      if (!bay || !scheduled) return withNotice(state, 'Enter a valid 24-hour time.')
      if (!state.powerOn || !state.clockValid || bay.sensorFault || bay.status === 'Unavailable'
        || !bay.baselineVerified || bay.reconciliationRequired || bay.pendingChange
        || ['Removal detected', 'Not detected', 'Check dose', 'Awaiting stable measurement'].includes(bay.status)) {
        return withNotice(state, 'Resolve the sensor fault or event and verify its baseline before configuring another schedule.')
      }
      const updatedBay = {
        ...bay,
        scheduleMinute: scheduled.scheduleMinute,
        dueAt: scheduled.dueAt,
        status: scheduled.dueAt <= state.elapsedMinutes ? 'Due' : 'Upcoming',
      }
      const next = { ...state, bays: { ...state.bays, [action.bay]: updatedBay } }
      let recorded = eventRecord(next, action.bay, 'schedule-updated', `Dummy schedule set to ${action.time}; no medicine or personal data was entered.`, {
        status: `Schedule ${action.time}`,
      })
      if (updatedBay.status === 'Due' && bay.status !== 'Due') {
        recorded = eventRecord(recorded, action.bay, 'reminder', `Reminder due · ${updatedBay.label}`, {
          status: 'Due',
          notify: true,
        })
      }
      return withNotice(recorded, `Bay ${action.bay} sample schedule set to ${action.time}.`)
    }
    case 'ADVANCE_TIME': {
      const amount = Math.max(1, Math.min(1440, Number(action.minutes) || 30))
      const oldElapsed = state.elapsedMinutes
      const newElapsed = oldElapsed + amount
      let updated = { ...state, elapsedMinutes: newElapsed }
      if (!state.powerOn) {
        return withNotice(updated, `Simulation clock advanced ${amount} minutes while power was interrupted. No reminder ran; restore power to review the gap.`)
      }
      if (!state.clockValid) {
        return withNotice(updated, `Simulation time advanced ${amount} minutes. Clock invalid · automated reminders remain suspended.`)
      }
      updated = updateDueEvents(updated, oldElapsed, newElapsed)
      return withNotice(updated, `Simulation time advanced ${amount} minutes to ${formatSimulationTimestamp(newElapsed).time}.`)
    }
    case 'OPEN_BAY': {
      const bay = state.bays[action.bay]
      if (!bay) return state
      if (!state.powerOn) return withNotice(state, 'Power is off. Physical access is not blocked, but the simulated device cannot register it.')
      if (state.openBay) return withNotice(state, `Close Bay ${state.openBay} before opening another lid.`)
      const updated = { ...state, openBay: action.bay }
      if (bay.status === 'Removal detected') {
        return withNotice(eventRecord(updated, action.bay, 'repeat-access', 'Repeat access after an already observed removal; no second event or dose is inferred.', {
          severity: 'warning',
          notify: true,
          status: 'Repeat access · prior event retained',
        }), `Repeat access to Bay ${action.bay}. Its prior record remains; no second removal is counted.`)
      }
      const expectedBay = getCurrentDueBay(state)
      const observedBay = expectedBay ? null : Object.values(state.bays)
        .filter((candidate) => candidate.status === 'Removal detected' && candidate.dueAt <= state.elapsedMinutes)
        .sort((left, right) => right.dueAt - left.dueAt || left.key.localeCompare(right.key))[0]
      const assignedBay = expectedBay || observedBay
      if (assignedBay && action.bay !== assignedBay.key) {
        const current = assignedBay.status === 'Removal detected'
          ? `Bay ${assignedBay.key} event was already observed`
          : assignedBay.status === 'Due'
            ? `Bay ${assignedBay.key} remains due`
          : assignedBay.status === 'Not detected'
            ? `Bay ${assignedBay.key} remains unresolved after its reminder`
            : `Bay ${assignedBay.key} is the current assigned event`
        return withNotice(eventRecord(updated, action.bay, 'wrong-bay-access', `Wrong bay access · Bay ${action.bay} opened while ${current}. No event was reassigned.`, {
          severity: 'warning',
          notify: true,
          status: 'Wrong bay · no scheduled event change',
        }), `Wrong-bay access recorded. ${current}; no new event was assigned.`)
      }
      return withNotice(eventRecord(updated, action.bay, 'lid-opened', `Bay ${action.bay} lid opened; assigned event status is ${bay.status}.`, {
        status: bay.status,
      }), `Bay ${action.bay} opened. The event status is ${bay.status}; no weight decision is made while the lid is open.`)
    }
    case 'LEAVE_LID_OPEN': {
      if (!state.openBay) return withNotice(state, 'Open a bay before recording a lid-left-open scenario.')
      const bay = state.bays[state.openBay]
      const updatedBay = { ...bay, openDurationNoted: true }
      const updated = { ...state, bays: { ...state.bays, [state.openBay]: updatedBay } }
      return withNotice(eventRecord(updated, state.openBay, 'lid-left-open', `Bay ${state.openBay} left open; stable measurement is deferred until closure.`, {
        status: 'Lid left open · no measurement',
        severity: 'warning',
        notify: true,
      }), `Bay ${state.openBay} left open. Close it before a stable measurement; no removal is inferred.`)
    }
    case 'CLOSE_BAY': {
      if (!state.openBay) return withNotice(state, 'No lid is open.')
      const bayKey = state.openBay
      const bay = state.bays[bayKey]
      const pending = bay.pendingChange
      const updatedBay = pending ? { ...bay, status: 'Awaiting stable measurement', openDurationNoted: false } : { ...bay, openDurationNoted: false }
      const updated = { ...state, openBay: null, bays: { ...state.bays, [bayKey]: updatedBay } }
      const recorded = eventRecord(updated, bayKey, 'lid-closed', pending
        ? `Bay ${bayKey} closed after a pending dummy weight change; waiting for stable measurement.`
        : `Bay ${bayKey} closed; no weight change was recorded.`, {
        status: pending ? 'Awaiting stable measurement' : bay.status,
      })
      return withNotice(recorded, pending
        ? `Bay ${bayKey} closed. Run the simulated stable measurement before any status decision.`
        : `Bay ${bayKey} closed. No removal detected; the event remains ${bay.status}.`)
    }
    case 'SET_WEIGHT_CHANGE': {
      if (!state.openBay) return withNotice(state, 'Open the assigned bay before recording a simulated weight change.')
      if (!state.powerOn) return withNotice(state, 'Power is interrupted. No sensor measurement was recorded.')
      if (!state.clockValid) return withNotice(state, 'Clock is invalid. No sensor measurement was recorded.')
      const bay = state.bays[state.openBay]
      if (bay.sensorFault) return withNotice(state, 'Sensor fault is active. The reading is unavailable and cannot be recorded as removal.')
      if (!['full-removal', 'partial', 'returned'].includes(action.change)) return state
      if (bay.pendingChange) return withNotice(state, 'A weight change is already pending. Close the lid and measure it before recording another change.')
      const expectedBay = getCurrentDueBay(state)
      if (expectedBay && state.openBay !== expectedBay.key) return withNotice(state, `Bay ${expectedBay.key} is the current assigned event. This bay's weight change is not recorded.`)
      if (bay.status === 'Upcoming') return withNotice(state, 'This event is not due yet. Access can be observed, but no scheduled removal is recorded.')
      if (bay.status === 'Unavailable') return withNotice(state, 'This event is unavailable. Verify the clock, power, sensor and baseline before reconciliation.')
      if (bay.status === 'Removal detected' && action.change !== 'returned') {
        return withNotice(state, 'This event was already observed. Record repeat access separately; no second removal is counted.')
      }
      const updatedBay = { ...bay, pendingChange: action.change }
      const updated = { ...state, bays: { ...state.bays, [state.openBay]: updatedBay } }
      const actionLabel = action.change === 'full-removal' ? 'Full dummy pack removed' : action.change === 'partial' ? 'Partial or unexpected dummy mass change' : 'Dummy pack returned / mass increased'
      return withNotice(eventRecord(updated, state.openBay, 'pending-weight-change', `${actionLabel}; measurement deferred until lid closure and stability check.`, {
        status: 'Pending · not yet measured',
      }), `${actionLabel} recorded as pending only. Close the lid, then run a stable reading.`)
    }
    case 'MEASURE_STABLE':
      return recordStableMeasurement(state, action.bay || state.selectedBay)
    case 'MARK_ABSENT': {
      if (state.openBay) return withNotice(state, 'Close the bay before recording an absent-pack check.')
      const bayKey = action.bay || state.selectedBay
      const bay = state.bays[bayKey]
      const updatedBay = {
        ...bay,
        packPresent: false,
        status: 'Check dose',
        baselineVerified: false,
        reconciliationRequired: true,
        unresolvedSince: bay.unresolvedSince ?? state.elapsedMinutes,
      }
      const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
      return withNotice(eventRecord(updated, bayKey, 'pack-absent', `Expected dummy pack absent in Bay ${bayKey}; reason unknown. No removal is inferred.`, {
        severity: 'warning',
        notify: true,
        status: 'Check dose',
      }), `Pack absent in Bay ${bayKey}. The reason is unknown; Check dose and reconcile explicitly.`)
    }
    case 'SET_SENSOR_FAULT': {
      const bayKey = action.bay || state.selectedBay
      const bay = state.bays[bayKey]
      const fault = action.fault || 'disconnected'
      const updatedBay = {
        ...bay,
        sensorFault: fault,
        status: 'Unavailable',
        unresolvedSince: bay.pendingChange ? bay.unresolvedSince ?? state.elapsedMinutes : bay.unresolvedSince,
      }
      const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
      return withNotice(eventRecord(updated, bayKey, 'sensor-fault', `Sensor fault simulated · ${fault}; removal detection disabled.`, {
        severity: 'warning',
        notify: true,
        status: `Unavailable · ${fault}`,
      }), `Sensor fault (${fault}) in Bay ${bayKey}. Measurements are unavailable; no removal can be recorded.`)
    }
    case 'CLEAR_SENSOR_FAULT': {
      const bayKey = action.bay || state.selectedBay
      const bay = state.bays[bayKey]
      if (!bay.sensorFault) return withNotice(state, `Bay ${bayKey} has no simulated sensor fault.`)
      const updatedBay = {
        ...bay,
        sensorFault: null,
        status: 'Check dose',
        baselineVerified: false,
        reconciliationRequired: true,
        unresolvedSince: bay.unresolvedSince ?? state.elapsedMinutes,
      }
      const updated = { ...state, bays: { ...state.bays, [bayKey]: updatedBay } }
      return withNotice(eventRecord(updated, bayKey, 'sensor-restored', 'Sensor fault cleared in simulation; baseline still requires explicit refill verification.', {
        status: 'Check dose · verify baseline',
      }), `Sensor fault cleared for Bay ${bayKey}. Verify a new baseline before a new event.`)
    }
    case 'INVALIDATE_CLOCK':
      return withNotice(markClockUnavailable(state), 'Clock invalid. Scheduled guidance is unavailable until manually verified; events will not be auto-assigned.')
    case 'VERIFY_CLOCK':
      return restoreClock(state)
    case 'TOGGLE_POWER':
      return setPower(state, !state.powerOn)
    case 'TOGGLE_NETWORK':
      return changeNetwork(state, !state.online)
    case 'BEGIN_REFILL':
      return startRefill(state, action.bay || state.selectedBay)
    case 'VERIFY_REFILL':
      return verifyRefill(state)
    case 'RESET':
      return createInitialSimulationState()
    default:
      return state
  }
}
