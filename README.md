# MR-ACCC Technical Specification
**Regional Rail & Interlocking CTC Simulation (`MR-ACCC-improved-rail-simulation.html`)**

---

## 1. System Overview & Purpose

**MR-ACCC** (*Regional CTC / NORAC*) is a single-file, browser-hosted simulation and dispatch console modeling regional rail operations across a multi-corridor network. It combines:

- **Fixed-Block Signaling & Interlocking Rules:** Enforces occupancy separation, switch lock states, maintenance speed restrictions, bad-order block holds, single-track opposing movement prevention, and terminal turnback behavior.
- **Continuous Tick Simulation:** Advances train positions along pre-defined station and line block sequences at a 50 ms tick interval (`20 ticks/sec`), modeling acceleration, braking, station dwell times, cumulative corridor delay, and hub-based branch routing.
- **Client-Side Relational Persistence:** Uses `sql.js` (SQLite compiled to WebAssembly) paired with `localStorage` snapshot serialization and binary `.db` file import/export.
- **Human-in-the-Loop (HITL) Safety & Delay Advisor:** Evaluates live telemetry via a structured JSON Gemini API request with a deterministic rule-based fallback, routing proposed actions (`REROUTE_TRAIN`, `CAP_TRAIN_SPEED`, `CLEAR_BLOCK_FAULT`) through an explicit dispatcher approval queue.

---

## 2. Architecture & Runtime Topology

The application is delivered as a standalone HTML5 document styled with Tailwind CSS and custom console styling, executing entirely on the client:

1. **Presentation & Dispatch Layer (`#view-dashboard`):**
   - Top status header displaying simulation readiness, corridor delay (`total-delay-readout`), and tick counter (`global-tick-count`).
   - Transport and persistence control bar (`Start`, `Pause`, `Step (+1)`, `Reset`, `Save Snapshot`, `Load .db`, `Export .db`).
   - Interlocking & hazard drill bar (`Fault Main T2`, `MOW North Branch`, `South Junction Fault`, `Clear All Blocks`).
   - Interactive HTML5 `<canvas>` network schematic (`#networkCanvas`) with point-to-segment hit testing, hover tooltips, dual-aspect signal rendering, and a quick block strip.
   - Right-hand **Interlocking & Block Control** inspector for viewing and modifying block states, switch locks, and work order notes.
   - **Multi-Train Consist, Station Stops & Route Assignment** grid for dispatching trains, assigning routes, and adjusting speed targets.
   - Live SQLite table views for `trains` and `track_segments`.
2. **Safety & Delay Advisor Layer (`#view-advisor`):**
   - Triggers safety scans against current database rows and renders hazard level (`NOMINAL`, `WARNING`, `CRITICAL`), operational summaries, dispatcher recommendations, and the HITL approval queue.
3. **Simulation & Rule Engine (`NetworkSim`, `Train`, `evaluateRuleAuthority`):**
   - Object-oriented `Train` instances track route index, intra-block progress (`[0, 1]`), speed/target speed, signal aspect, dwell timers, and trip counters.
   - `NetworkSim.tick()` executes state transitions, updates `delaySeconds`, moves trains across blocks, and synchronizes state back to SQLite.
4. **Embedded SQLite & Storage Engine (`sql.js` + `localStorage`):**
   - Initializes or restores an in-memory SQLite database (`sqlDb`) from Base64-encoded binary snapshots in `localStorage` (`mr_accc_network_db_v3`) alongside simulation metadata (`mr_accc_network_meta_v3`).

---

## 3. Network Topology, Blocks & Routes

### 3.1 Signaled Block Sections (`BLOCK_DEFS`)

The network defines **26 signaled blocks** (12 station platform blocks and 14 line blocks) normalized to unit coordinates `(x, y) in [0, 1] x [0, 1]`:

| Corridor / Type | Block IDs | Signaling Characteristic |
| :--- | :--- | :--- |
| **Station Platform Blocks** (`STATION`) | `STN-PAOLI`, `STN-ARDMORE`, `STN-30TH`, `STN-GLENSIDE`, `STN-DOYLESTOWN`, `STN-WARMINSTER`, `STN-FRANKFORD`, `STN-TRENTON`, `STN-FOXCHASE`, `STN-MEDIA`, `STN-ELWYN`, `STN-AIRPORT` | Marked with `isStation: true`; triggers scheduled station dwell when a train passes mid-block (`0.35 <= progress <= 0.65`). |
| **Western Main Line T1 (EB)** (`MAIN-T1`) | `ML-T1-B1`, `ML-T1-B2` | Double-track bidirectional topology (`singleTrack: false`). |
| **Western Main Line T2 (WB)** (`MAIN-T2`) | `ML-T2-B2`, `ML-T2-B3` | Double-track bidirectional topology (`singleTrack: false`). |
| **North Branch** (`NORTH`) | `NB-B1`, `NB-B2`, `NB-B3` | Single-line CTC (`singleTrack: true`); checks opposing occupancy and next-block intent. |
| **Warminster Branch** (`WARMINSTER`) | `WM-B1` | Single-line CTC (`singleTrack: true`) branching from `STN-GLENSIDE`. |
| **Northeast Line** (`NORTHEAST`) | `NE-B1`, `NE-B2` | Single-line CTC (`singleTrack: true`) branching from `STN-30TH`. |
| **Fox Chase Line** (`FOXCHASE`) | `FC-B1` | Single-line CTC (`singleTrack: true`) branching from `STN-FRANKFORD`. |
| **Media / Elwyn Line** (`MEDIA`) | `ME-B1`, `ME-B2` | Single-line CTC (`singleTrack: true`) branching from `STN-30TH`. |
| **Airport Line** (`AIRPORT`) | `AP-B1` | Single-line CTC (`singleTrack: true`) branching from `STN-30TH`. |

### 3.2 Defined Routes (`ROUTES`)

Each route is an ordered array of block IDs with a corridor maximum speed (`maxSpeed` in `km/h`):

- `PAOLI-MAIN-EB`: `STN-PAOLI -> ML-T1-B1 -> STN-ARDMORE -> ML-T1-B2 -> STN-30TH` (`maxSpeed: 85`)
- `PAOLI-MAIN-WB`: `STN-30TH -> ML-T2-B2 -> STN-ARDMORE -> ML-T2-B3 -> STN-PAOLI` (`maxSpeed: 85`)
- `NORTH-DOYLESTOWN`: `STN-30TH -> NB-B1 -> STN-GLENSIDE -> NB-B2 -> NB-B3 -> STN-DOYLESTOWN` (`maxSpeed: 70`)
- `NORTH-WARMINSTER`: `STN-30TH -> NB-B1 -> STN-GLENSIDE -> WM-B1 -> STN-WARMINSTER` (`maxSpeed: 70`)
- `EAST-TRENTON`: `STN-30TH -> NE-B1 -> STN-FRANKFORD -> NE-B2 -> STN-TRENTON` (`maxSpeed: 80`)
- `EAST-FOXCHASE`: `STN-30TH -> NE-B1 -> STN-FRANKFORD -> FC-B1 -> STN-FOXCHASE` (`maxSpeed: 65`)
- `SOUTH-MEDIA-ELWYN`: `STN-30TH -> ME-B1 -> STN-MEDIA -> ME-B2 -> STN-ELWYN` (`maxSpeed: 65`)
- `SOUTH-AIRPORT`: `STN-30TH -> AP-B1 -> STN-AIRPORT` (`maxSpeed: 65`)

---

## 4. Database Schema & Persistence Model

### 4.1 SQLite Tables

The schema is initialized via `ensureSchemaAndSeed(db, forceSeed)`:

```sql
CREATE TABLE IF NOT EXISTS track_segments (
    segment_id TEXT PRIMARY KEY,
    is_occupied INTEGER NOT NULL DEFAULT 0,
    switch_locked INTEGER NOT NULL DEFAULT 1,
    maintenance_mode INTEGER NOT NULL DEFAULT 0,
    bad_order INTEGER NOT NULL DEFAULT 0,
    hazard_note TEXT NOT NULL DEFAULT '',
    authorized_status TEXT NOT NULL DEFAULT 'CLEAR'
);

CREATE TABLE IF NOT EXISTS trains (
    train_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    route_id TEXT NOT NULL DEFAULT 'PAOLI-MAIN-EB',
    direction INTEGER NOT NULL DEFAULT 1,
    speed REAL NOT NULL DEFAULT 0,
    target_speed REAL NOT NULL DEFAULT 0,
    current_segment TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'STOPPED',
    delay_seconds INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (current_segment) REFERENCES track_segments(segment_id) ON UPDATE CASCADE
);
```

### 4.2 Default Seeded Fleet

On initial seed or reset, six trains are inserted into `trains` and instantiated in `NetworkSim`:

| Train ID | Name | Initial Route | Initial Block | Desired Speed |
| :--- | :--- | :--- | :--- | :--- |
| `T-501` | Paoli Exp 501 | `PAOLI-MAIN-EB` | `ML-T1-B1` | `65 km/h` |
| `T-502` | Main Local 502 | `PAOLI-MAIN-WB` | `ML-T2-B2` | `55 km/h` |
| `T-701` | Doylestown 701 | `NORTH-DOYLESTOWN` | `NB-B1` | `55 km/h` |
| `T-801` | Trenton Exp 801 | `EAST-TRENTON` | `NE-B1` | `65 km/h` |
| `T-301` | Media/Elwyn 301 | `SOUTH-MEDIA-ELWYN` | `ME-B2` | `50 km/h` |
| `T-901` | Airport Exp 901 | `SOUTH-AIRPORT` | `AP-B1` | `55 km/h` |

### 4.3 Snapshot & File Persistence

- **Throttled Auto-Save:** `persistSnapshotToLocalStorage(false)` writes serialized SQLite bytes and simulation metadata when at least `SAVE_THROTTLE_MS` (`1000 ms`) has elapsed since the prior save; forced saves occur on discrete actions (`Start` pause, `Step`, `Reset`, block state changes, route changes, train spawns, and `beforeunload`).
- **SQL Normalization:** `normalizeSqlForSqlite()` converts boolean literals `TRUE`/`FALSE` to `1`/`0` before statement execution.
- **Binary `.db` I/O:** `exportDbFile()` downloads `mr_accc_network.db` from `sqlDb.export()`, while `handleDbFileUpload()` loads a user-selected `.db`/`.sqlite`/`.sqlite3` file into `sql.js`.

---

## 5. Simulation Loop, Signaling & Interlocking Logic

Each call to `NetworkSim.tick()` increments `tickCount` and processes every train in `NetworkSim.trains`:

1. **Station Dwell Handling:** When a train reaches `0.35 <= progress <= 0.65` in a station block (`isStation === true`) not yet recorded in `lastStationBlock`, `stationStopTicks` is set to `60` (`3.0 s` at `50 ms/tick`). While `stationStopTicks > 0`, the train decelerates by `5 km/h` per tick toward `0` and reports `STATION_DWELL`.
2. **Rule Authority & 4-Aspect Lookahead (`evaluateRuleAuthority`):**
   - **Terminal Turnback (`TERMINAL_TURNBACK`):** Triggered if there is no next block on the route (`next1Idx === null`) or if the train is at the forward or reverse route endpoint (`progress >= 0.85` or `progress <= 0.15`). Once speed reaches `0`, `dwellTicks` increments up to `10`, reversing `direction` (`*= -1`). When `autoMode` is active and the train is back at `STN-30TH`, `T-801` alternates between `EAST-TRENTON` and `EAST-FOXCHASE`, and `T-701` alternates between `NORTH-DOYLESTOWN` and `NORTH-WARMINSTER`.
   - **Stop Aspect (`STOP`, `speedCap: 0`, `mustStop: true`):** Triggered if the immediate next block (`seg1`) is restrictive (`isBlockRestrictiveForTrain`), meaning `bad_order === 1`, `switch_locked === 0`, occupied by another train, or on a single-track block (`singleTrack === true`) with an opposing train occupying or targeting `seg1`.
   - **Approach Aspect (`APPROACH`, `speedCap: 30`):** Triggered if `seg1` has `maintenance_mode === 1` or the second block ahead (`seg2`) is restrictive.
   - **Approach Medium Aspect (`APPROACH_MEDIUM`, `speedCap: 48`):** Triggered if the third block ahead (`seg3`) is restrictive.
   - **Clear Aspect (`CLEAR`, `speedCap: desiredSpeed`):** Triggered when lookahead blocks are clear.
3. **Speed & Position Integration:**
   - Target speed is `0` when `mustStop` is true, or `Math.min(desiredSpeed, maxSpeed, speedCap)` otherwise.
   - Current `speed` accelerates by up to `+2 km/h` per tick or brakes by up to `-3 km/h` per tick.
   - If `mustStop` or `aspect === 'APPROACH'` restricts speed below `cappedDesired`, `delaySeconds` increments by `1` every 4 ticks (`tickCount % 4 === 0`).
   - When `speed > 0`, `progress` advances by `(speed / 35000) * direction`, transitioning to the adjacent block in `routeBlocks` when crossing `>= 1` or `<= 0`.

---

## 6. AI Safety Advisor & Human-in-the-Loop Workflow

`fetchAIHazardAnalysis()` queries `trains` and `track_segments` from SQLite and invokes `callGeminiHazardAdvisor()` against `gemini-3-flash-preview` with a structured JSON schema (`hazardLevel`, `summary`, `recommendations`, `directives`).

- **Retry & Fallback:** `callGeminiHazardAdvisor()` retries transient failures with backoff delays (`1000 ms`, `2000 ms`, `4000 ms`). If the API call fails or returns an invalid payload, `buildDeterministicHazardFallback()` generates a rule-based assessment from bad-order blocks, maintenance zones, and held/braking trains.
- **HITL Approval Queue:** Proposed directives enter `pendingAiDirectives` with `state: 'PENDING'`. Dispatchers can:
  - **Approve & Dispatch (`approveAiDirective`):** Executes `REROUTE_TRAIN`, `CAP_TRAIN_SPEED`, or `CLEAR_BLOCK_FAULT`, marks the directive `APPROVED`, increments `aiAuditCounters.approved`, and persists the updated state.
  - **Reject (`rejectAiDirective`):** Marks the directive `REJECTED` without modifying simulation or SQLite state, and increments `aiAuditCounters.rejected`.

---

## 7. Key Functions & Extension Points

| Symbol | Responsibility | Primary Extension / Customization Point |
| :--- | :--- | :--- |
| `BLOCK_DEFS` & `ROUTES` | Defines network geometry, station/single-track flags, and route block sequences. | Add new stations, line blocks, or branch routes. |
| `evaluateRuleAuthority` | Computes signal aspect, speed caps, stop holds, and terminal turnbacks. | Adjust speed step-down thresholds, braking/dwell constants, or headway rules. |
| `NetworkSim.tick` | Advances simulation time, dwell timers, train motion, delay counters, and SQL updates. | Change tick interval (`50 ms`), block traversal scale (`35000`), or turnback logic. |
| `initSqliteEngine` & `ensureSchemaAndSeed` | Initializes `sql.js`, restores `localStorage` snapshots, and creates/seeds tables. | Extend `track_segments` or `trains` columns or add audit/event tables. |
| `fetchAIHazardAnalysis` & `approveAiDirective` | Runs safety scans, builds fallback diagnostics, and applies approved HITL actions. | Add new directive `actionType` handlers or configure API authentication in `callGeminiHazardAdvisor`. |