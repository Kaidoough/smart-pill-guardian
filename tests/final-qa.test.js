import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createInitialSimulationState,
  formatSimulationDateTime,
  reduceSimulation,
  scheduleOffsetFromInput,
} from '../src/simulator.js'

function run(state, ...actions) {
  return actions.reduce((current, action) => reduceSimulation(current, action), state)
}

function partialCheckDose() {
  return run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'partial' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
}

test('power interruption and invalid clock prevent sensor results from being recorded', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'TOGGLE_POWER' })
  const powerHistoryLength = state.history.length
  state = run(state,
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.history.length, powerHistoryLength)
  assert.equal(state.bays.B.pendingChange, null)
  assert.notEqual(state.bays.B.status, 'Removal detected')

  let clockState = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'partial' },
    { type: 'CLOSE_BAY' },
    { type: 'INVALIDATE_CLOCK' })
  const clockHistoryLength = clockState.history.length
  clockState = run(clockState, { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(clockState.history.length, clockHistoryLength)
  assert.equal(clockState.bays.B.pendingChange, 'partial')
  assert.equal(clockState.bays.B.status, 'Unavailable')
})

test('next occurrences are strictly future across same-minute and overnight schedules', () => {
  const sameMinute = scheduleOffsetFromInput('08:00', 0)
  assert.equal(sameMinute.dueAt, 1440)
  assert.ok(sameMinute.dueAt > 0)

  const afterMidnight = scheduleOffsetFromInput('07:30', 900)
  assert.equal(afterMidnight.dueAt, 1410)
  assert.ok(afterMidnight.dueAt > 900)
  assert.equal(formatSimulationDateTime(afterMidnight.dueAt), '2026-04-16 07:30')

  const exactOccurrence = scheduleOffsetFromInput('23:30', 930)
  assert.equal(exactOccurrence.dueAt, 2370)
  assert.ok(exactOccurrence.dueAt > 930)
  assert.equal(formatSimulationDateTime(exactOccurrence.dueAt), '2026-04-16 23:30')
})

test('viewing another bay does not change the actual due compartment', () => {
  let state = run(createInitialSimulationState(), { type: 'SELECT_BAY', bay: 'A' })
  state = run(state, { type: 'OPEN_BAY', bay: 'A' })
  assert.equal(state.history.at(-1).type, 'wrong-bay-access')
  assert.equal(state.bays.B.status, 'Due')
  state = run(state, { type: 'CLOSE_BAY' }, { type: 'OPEN_BAY', bay: 'B' })
  assert.equal(state.history.at(-1).type, 'lid-opened')
  state = run(state,
    { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' },
    { type: 'CLOSE_BAY' },
    { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.selectedBay, 'A')
  assert.equal(state.bays.B.status, 'Removal detected')
})

test('schedule edits cannot bypass faults, unavailable states or unverified baselines', () => {
  const blockedStates = [
    run(createInitialSimulationState(), { type: 'SET_SENSOR_FAULT', bay: 'A' }),
    run(createInitialSimulationState(), { type: 'INVALIDATE_CLOCK' }),
    run(createInitialSimulationState(), { type: 'MARK_ABSENT', bay: 'B' }),
  ]

  for (const state of blockedStates) {
    const bayKey = state.bays.A.sensorFault ? 'A' : 'B'
    const original = state.bays[bayKey]
    const updated = run(state, { type: 'SET_SCHEDULE', bay: bayKey, time: '11:00' })
    assert.equal(updated.bays[bayKey].scheduleMinute, original.scheduleMinute)
    assert.equal(updated.bays[bayKey].dueAt, original.dueAt)
  }
})

test('a pending partial change cannot be overwritten into a successful removal', () => {
  let state = run(createInitialSimulationState(),
    { type: 'OPEN_BAY', bay: 'B' },
    { type: 'SET_WEIGHT_CHANGE', change: 'partial' })
  const pendingRecords = state.history.filter((entry) => entry.type === 'pending-weight-change').length
  state = run(state, { type: 'SET_WEIGHT_CHANGE', change: 'full-removal' })
  assert.equal(state.bays.B.pendingChange, 'partial')
  assert.equal(state.history.filter((entry) => entry.type === 'pending-weight-change').length, pendingRecords)

  state = run(state, { type: 'CLOSE_BAY' }, { type: 'MEASURE_STABLE', bay: 'B' })
  assert.equal(state.bays.B.status, 'Check dose')
  assert.ok(!state.history.some((entry) => entry.status === 'Removal detected · simulated only'))
})

test('unresolved partial change alerts after 30 minutes without changing uncertainty or history', () => {
  let state = partialCheckDose()
  const originalIds = state.history.map((entry) => entry.id)
  state = run(state, { type: 'ADVANCE_TIME', minutes: 29 })
  assert.ok(!state.history.some((entry) => entry.type === 'unresolved-event-deadline'))

  state = run(state, { type: 'ADVANCE_TIME', minutes: 1 })
  const alerts = state.history.filter((entry) => entry.type === 'unresolved-event-deadline')
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].time, '08:30')
  assert.equal(state.bays.B.status, 'Check dose')
  assert.ok(state.notifications.some((notification) => notification.id === alerts[0].id))
  assert.ok(originalIds.every((id) => state.history.some((entry) => entry.id === id)))

  state = run(state, { type: 'ADVANCE_TIME', minutes: 30 })
  assert.equal(state.history.filter((entry) => entry.type === 'unresolved-event-deadline').length, 1)
})
