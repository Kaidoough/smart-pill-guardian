import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createInitialSimulationState,
  formatSimulationDateTime,
  reduceSimulation,
} from '../src/simulator.js'

function run(state, ...actions) {
  return actions.reduce((current, action) => reduceSimulation(current, action), state)
}

function correctRemoval(state = createInitialSimulationState()) {
  return run(state,
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
}

test('a correct-bay removal is not detected until closure and stable measurement', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' })
  assert.equal(state.bays.B.status, 'Due')
  assert.equal(state.bays.B.pendingChange, 'full-removal')

  state = run(state, { type: 'CLOSE_BAY' })
  assert.equal(state.bays.B.status, 'Awaiting stable measurement')

  state = run(state, { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.bays.B.status, 'Removal detected')
  assert.match(state.notice, /does not confirm ingestion/i)
})

test('closing without a weight change leaves the scheduled event due', () => {
  const state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'CLOSE_BAY' })
  assert.equal(state.bays.B.status, 'Due')
  assert.equal(state.bays.B.pendingChange, null)
  assert.equal(state.history.at(-1).type, 'lid-closed')
})

test('wrong-bay access never changes the assigned event status', () => {
  const state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'A' })
  assert.equal(state.bays.B.status, 'Due')
  assert.equal(state.bays.A.status, 'Upcoming')
  assert.match(state.notice, /Bay B remains due/)
  assert.equal(state.history.at(-1).type, 'wrong-bay-access')
})

test('wrong-bay notice reflects an event that was already observed', () => {
  const completed = correctRemoval()
  const state = run(completed, { type: 'OPEN_BAY', bay: 'A' })
  assert.match(state.notice, /Bay B event was already observed/)
  assert.equal(state.bays.B.status, 'Removal detected')
  assert.equal(state.bays.A.status, 'Upcoming')
})

test('partial change remains ambiguous until explicit verified refill creates a new event', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'partial' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  const oldEventId = state.bays.B.eventId
  assert.equal(state.bays.B.status, 'Check dose')
  assert.equal(state.bays.B.baselineVerified, false)

  state = run(state,
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.bays.B.status, 'Check dose')
  assert.equal(state.bays.B.eventId, oldEventId)

  state = run(state,
    { type: 'BEGIN_REFILL', bay: 'B' },
    { type: 'VERIFY_REFILL' })
  assert.notEqual(state.bays.B.eventId, oldEventId)
  assert.equal(state.bays.B.baselineVerified, true)
  assert.ok(state.history.some((entry) => entry.eventId === oldEventId && entry.type === 'ambiguous-measurement'))
})

test('returned pack is distinct from repeat access and does not reset a completed event', () => {
  let state = correctRemoval()
  const completedId = state.bays.B.eventId
  state = run(state,
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'returned' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.bays.B.status, 'Check dose')
  assert.equal(state.bays.B.eventId, completedId)
  assert.ok(state.history.some((entry) => entry.type === 'stable-measurement' && entry.eventId === completedId))
  assert.equal(state.history.at(-1).type, 'pack-returned')
})

test('repeat access records a warning without creating a second removal', () => {
  let state = correctRemoval()
  state = run(state, { type: 'OPEN_BAY', bay: 'B' })
  assert.equal(state.bays.B.status, 'Removal detected')
  assert.equal(state.history.at(-1).type, 'repeat-access')
  assert.match(state.notice, /no second removal/i)
})

test('missed deadline has the right timestamp and remains in history after late removal', () => {
  let state = run(createInitialSimulationState(), { type: 'ADVANCE_TIME', minutes: 30 })
  const missed = state.history.find((entry) => entry.type === 'missed-reminder')
  assert.equal(missed.time, '08:30')
  assert.equal(missed.date, '2026-04-15')
  const missedId = missed.id

  state = correctRemoval(state)
  assert.equal(state.bays.B.status, 'Removal detected')
  assert.equal(state.bays.B.missedAlertId, missedId)
  assert.ok(state.history.some((entry) => entry.id === missedId && entry.type === 'missed-reminder'))
})

test('ordinary records after advancing time use one timestamp increment, not a doubled one', () => {
  const state = run(createInitialSimulationState(),
    { type: 'ADVANCE_TIME', minutes: 30 },
    { type: 'OPEN_BAY', bay: 'B' })
  assert.equal(state.history.at(-1).time, '08:30')
  assert.equal(formatSimulationDateTime(30), '2026-04-15 08:30')
})

test('offline records queue by unique ID and reconnect synchronizes once without duplicates', () => {
  let state = run(createInitialSimulationState(),
    { type: 'TOGGLE_NETWORK' },
    { type: 'OPEN_BAY', bay: 'A' },
    { type: 'CLOSE_BAY' })
  const queuedIds = [...state.queuedIds]
  assert.ok(queuedIds.length >= 3)
  assert.equal(new Set(queuedIds).size, queuedIds.length)
  assert.ok(state.history.filter((entry) => queuedIds.includes(entry.id)).every((entry) => entry.syncStatus === 'Queued offline'))

  state = run(state, { type: 'TOGGLE_NETWORK' })
  assert.equal(state.queuedIds.length, 0)
  for (const id of queuedIds) {
    assert.equal(state.history.filter((entry) => entry.id === id).length, 1)
    assert.equal(state.history.find((entry) => entry.id === id).syncStatus, 'Synced · simulated')
  }
  state = run(state, { type: 'TOGGLE_NETWORK' }, { type: 'TOGGLE_NETWORK' })
  for (const id of queuedIds) assert.equal(state.history.filter((entry) => entry.id === id).length, 1)
})

test('sensor faults block removal and require explicit baseline verification after recovery', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' },
    { type: 'CLOSE_BAY' },
    { type: 'SET_SENSOR_FAULT', fault: 'disconnected', bay: 'B' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.bays.B.status, 'Unavailable')
  assert.ok(!state.history.some((entry) => entry.status === 'Removal detected · simulated only'))

  state = run(state,
    { type: 'CLEAR_SENSOR_FAULT', bay: 'B' },
    { type: 'BEGIN_REFILL', bay: 'B' },
    { type: 'VERIFY_REFILL' })
  assert.equal(state.bays.B.baselineVerified, true)
  assert.notEqual(state.bays.B.status, 'Removal detected')
})

test('lid-left-open, absent pack, invalid clock and power gap remain uncertain', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'LEAVE_LID_OPEN' },
    { type: 'ADVANCE_TIME', minutes: 30 })
  assert.equal(state.bays.B.status, 'Not detected')
  assert.equal(state.bays.B.pendingChange, null)
  state = run(state, { type: 'CLOSE_BAY' })
  assert.equal(state.bays.B.status, 'Not detected')

  state = run(createInitialSimulationState(), { type: 'MARK_ABSENT', bay: 'B' })
  assert.equal(state.bays.B.status, 'Check dose')
  assert.equal(state.bays.B.packPresent, false)

  state = run(createInitialSimulationState(),
    { type: 'INVALIDATE_CLOCK' },
    { type: 'ADVANCE_TIME', minutes: 60 })
  assert.equal(state.clockValid, false)
  assert.equal(state.bays.B.status, 'Unavailable')
  state = run(state, { type: 'VERIFY_CLOCK' })
  assert.equal(state.bays.B.status, 'Unavailable')

  state = run(createInitialSimulationState(),
    { type: 'TOGGLE_POWER' },
    { type: 'ADVANCE_TIME', minutes: 60 },
    { type: 'TOGGLE_POWER' })
  assert.equal(state.bays.B.status, 'Unavailable')
  assert.ok(state.history.some((entry) => entry.type === 'power-restored'))
})

test('schedule settings accept valid dummy times and reject invalid times', () => {
  const state = run(createInitialSimulationState(),
    { type: 'SET_SCHEDULE', bay: 'A', time: '10:30' })
  assert.equal(state.bays.A.scheduleMinute, 10 * 60 + 30)
  assert.equal(state.bays.A.dueAt, 150)
  const unchanged = run(state, { type: 'SET_SCHEDULE', bay: 'A', time: '25:90' })
  assert.equal(unchanged.bays.A.scheduleMinute, state.bays.A.scheduleMinute)
  assert.match(unchanged.notice, /valid 24-hour time/)
})

test('a schedule set for the current minute moves to its next future occurrence', () => {
  const state = run(createInitialSimulationState(),
    { type: 'SET_SCHEDULE', bay: 'A', time: '08:00' })
  assert.equal(state.bays.A.status, 'Upcoming')
  assert.equal(state.bays.A.dueAt, 1440)
  assert.equal(state.selectedBay, 'B')
  assert.ok(!state.history.some((entry) => entry.bay === 'A' && entry.type === 'reminder'))
})

test('reset starts a new sample run with distinct record IDs', () => {
  const first = createInitialSimulationState()
  const second = run(first, { type: 'RESET' })
  assert.notEqual(first.sessionId, second.sessionId)
  assert.notEqual(first.history[0].id, second.history[0].id)
})
