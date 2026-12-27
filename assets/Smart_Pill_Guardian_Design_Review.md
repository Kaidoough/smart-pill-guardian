# Smart Pill Guardian V3 — design review and verification plan

**Scope:** educational IoT concept for one person, up to four pre-assigned scheduled medication events per refill. Not a medical device, automatic dispenser, prescription authority, or proof of ingestion. All prototype testing uses labelled dummy packs only.

## Chosen architecture

- Four independent dose-event bays A–D, individually hinged, with permanent letters and status indicators. Each holds the packaging for one scheduled event, prepared and labelled by an authorised caregiver/pharmacist following the prescribed plan.
- Each bay has its own reed sensor/magnet and isolated load cell with HX711. The load cell supports the removable tray from below, with clearance from the fixed enclosure. Never treat a single weight reading as identity or proof of swallowing.
- Large backlit text display gives assigned bay and time; labels remain readable without power. A physical Alarm Silence button stops the sound but never confirms a dose. No powered locks or dispensing motors.
- ESP32, four independent HX711 modules, four reed switches, four status indicators (choose two-colour/RGB LEDs), large high-contrast display (e.g. 20x4 compatible I2C LCD), DS3231 RTC, buzzer, I2C GPIO expander if needed, regulated USB supply. Electronics physically isolated from medication packs. Validate pin mapping/voltage, component sizes and architecture before buying.
- Proposed enclosure: about 266 × 178 × 62 mm closed. Bay cavity approximately 49 × 94 mm in this concept; measure actual packs to validate. Larger packages or medicines requiring particular storage conditions may not fit or be appropriate.
- Local time and event schedule are primary. RTC retains time through interruption; it does NOT power the box. Store schedule/current event state and queued logs in nonvolatile memory, using unique event IDs. Cloud alerts are secondary.
- Caregiver setup/refill: enter person-specific schedule and explicit date, bay, prescribed medication names and dose information from authoritative instructions. Cross-check physical label/contents against list, tare empty trays and record expected loaded weights. Verify and acknowledge refill. Do not auto-assign new event just because time or day changes. A bay must be explicitly refilled and re-verified before reuse.
- Display states: Waiting, Due, Removal detected, Check dose, Not detected by alert time, Unavailable (fault/uncertain time). Use text and colour plus sound, not colour alone.

## Failure modes and controls

| Failure / hazard | Design control and expected behaviour | Residual risk |
|---|---|---|
| Wrong medicine loaded into bay | Independent permanent bay labels, checklist during refill, labelled original or professionally prepared pack, second check where feasible | Cannot identify chemistry or contents; human verification still needed |
| Incorrect schedule or dose entered | Caregiver-only authenticated setup, read-back name/time/date from authoritative instructions, confirmation before activating | Incorrect configuration remains possible |
| Medication changed by clinician | Disable previous affected events and replace schedule/pack with verified updated plan; retain old logs as history | Changes may not be communicated |
| Loose medicines mixed or stored improperly | No automatic mixing; retain original or pharmacist-approved packaging; assess suitability and storage conditions | Some medicines need a different routine |
| Multiple medications due together | One verified scheduled-event bay can contain multiple separately labelled compatible packs if pharmacist-approved; user checks label; partial removal flagged | Device cannot tell which pack was removed by total weight alone |
| More than four scheduled events | Use another approved reminder method, not duplicate or squeeze events into a bay; scope limit | Not a complete system for complex regimens |
| Wrong bay opened | Bay-specific reed switch; warn and record wrong bay/uncertain removal; never mark scheduled event removed | A warning cannot physically stop removal |
| Bay opened without removal | Stable before/after mass comparison after closure; keep event due if no change | Small changes may be below sensitivity |
| Partial removal / unexpected weight | Compare against calibrated expected full-pack removal and tolerance derived from measured noise; Check dose instead of declaring success | Weight does not identify individual tablets |
| Packet removed but not swallowed | Report Removal detected, not Taken or administered | No sensor can confirm ingestion |
| Pack returned / new mass registered | Record return / Check dose; do not silently reset event | Requires human reconciliation |
| Bay reopened after removal | Warn about possible repeat dose; never advise an additional dose | User can ignore warning |
| Due pack already absent | Check dose before reminder; alert caregiver if configured | Cannot know why absent |
| Missed alert threshold | Not detected by configured alert time; do not prescribe what to do next; follow existing instructions or contact clinician/pharmacist | Actual dose status could be unknown |
| Late removal | Record time as observed; retain prior missed alert; caregiver reconcile | Does not change prescription or future dose time |
| Lid left open | Display close/check message; only evaluate stable weight after closure | Can't verify removal until adequate readings |
| Sensor disconnected, drift, threshold below noise | Range and stability checks, independent calibration and no false success; show unavailable/check | All fault types cannot be detected |
| Bumping, finger pressure or cross-bay interference | Non-slip feet, clear gaps, stable samples after closure, each tray independently supported | Movement can still invalidate readings |
| Refill mistaken for consumption | Dedicated refill mode; increasing weight is restock/check, not removal; reset event only with explicit verified refill | Caregiver error still possible |
| RTC/schedule time invalid | Stop automated guidance until time is verified; show unavailable | User must follow existing medication instructions |
| Device loses power | RTC backup retains time; NVS retains state; on power-up show gap and reconcile; optional certified backup supply after testing | No buzzer/LED while main power off without backup |
| Wi-Fi/internet unavailable | Local reminders continue, queue events, visibly show offline; sync with unique IDs when connected | No immediate remote alert |
| Cloud API unavailable or duplicate event | Retry queued event, use unique event ID for idempotent sync, do not show sent until provider acknowledgement | A sent alert does not prove caregiver saw it |
| Family unavailable / notification ignored | Configure escalation/contact outside device; show alert sent vs acknowledged separately if implemented | No guarantee someone can respond |
| Colour blindness, poor vision, hearing loss or limited dexterity | Large high contrast text/letters, light + buzzer, wide tabs, silence button | Requires real usability evaluation |
| Child access, tampering, spill or cleaning | Not childproof; keep away from children, clean removable tray without exposing electronics, stable enclosure and strain relief | Needs material and safety validation; no clinical use |
| Privacy | Authorised recipients only, minimal necessary data, user consent, no credentials in client JS, secure transport, revoke access; simulated records for demonstration | Real health-data integration needs review |

## Firmware decision rules (pseudocode)
1. Verify clock, schedule, calibration and bay presence. If uncertain: UNAVAILABLE or CHECK DOSE; no automatic dosing instruction.
2. At due time: indicate the assigned bay and time, sound reminder. Do not instruct actual dose amount from sensor.
3. Wrong bay opened: warn and log. Assigned bay opened: wait for it to close.
4. Read stable calibrated mass for correct bay, compare with pre-event baseline and an independently verified expected pack delta. Within validated tolerance = REMOVAL DETECTED; unchanged = due; unstable, unexpected or partial = CHECK DOSE.
5. Reopening or returning the pack: warn, log new observation, do not automatically reset.
6. At configured alert deadline (30 minutes for classroom demo only): if removal not reliably detected, send queued notification labelled NOT DETECTED; do not advise compensatory medicine.
7. Keep events append-only, with unique ID, bay, schedule time, observed time, status, and sync state. Retain locally while offline. Caregiver verifies each refill and authorises next event.

## Acceptance tests (proposed, not performed)
Use dummy packs of varying mass; measure sensor noise and repeatability before selecting capacity and thresholds. Do at least 20 trials per scenario as a classroom screening goal, not as clinical validation. For each scripted trial record expected vs actual status, event ID and time. **Design goal: zero false 'Removal detected' outputs in wrong-bay, no-removal, partial, unstable, disconnected and re-open scenarios.** If failure: adjust/calibrate and retest. Also measure correct-pack detection rate, false warnings, alert latency while online, and duplicate records after reconnection. For ambiguous small masses, require CHECK DOSE instead of success.

1. Correct bay complete removal, unchanged pack, wrong bay, partial pack, pack returned, repeat opening, bay left open.
2. Pre-existing empty bay, restock in/out of refill mode, simultaneous lid openings, adjacent tray pressed.
3. Small/large dummy packs, uneven placement, vibration, sensor cable unplugged, drift over time.
4. Clock reset / wrong time, power off before reminder/on during due window/after removal, restart while log pending.
5. Wi-Fi loss, Telegram or Sheets rejected, reconnect, duplicate retry, notification unacknowledged.
6. User task test: identify displayed bay, read package label, remove dummy pack, silence buzzer without altering log; test accessibility and confusion with consenting peers (not medication use).
7. Fit test dimensions and clearances, lid hinges, sensor mounts, service access, USB opening, enclosure stability and cleaning compatibility.

## Build sequence
Start with a single isolated tray + HX711 + reed sensor + ESP32 using dummy packs. Prove calibrated decision logic. Then replicate to four channels, install the LCD and GPIO expansion, add DS3231 and persistent storage, then Wi-Fi and authorised cloud notifications. Verify power/fault behaviour before measuring enclosure and preparing manufacturing files. A concept render is not fabrication-ready CAD.

## Sources
- NHS, Medicines: tips for carers — https://www.nhs.uk/social-care-and-support/practical-tips-if-you-care-for-someone/medicines-tips-for-carers/
- NHS Specialist Pharmacy Service, Using the Medicines Compliance Aid Stability Tool — https://sps.nhs.uk/articles/using-the-medicines-compliance-aid-stability-tool/
- Analog Devices DS3231 product information — https://www.analog.com/en/products/ds3231.html
- Espressif ESP32 Preferences API — https://docs.espressif.com/projects/arduino-esp32/en/latest/tutorials/preferences.html
- Espressif GPIO reference — https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/peripherals/gpio.html
