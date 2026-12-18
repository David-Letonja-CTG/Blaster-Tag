## 1. Rules

- [x] 1.1 `practice.js`: `Drill` (spawning, placement, sway, aim, hits, timer, score, accuracy) with unit tests
- [x] 1.2 `compass.js`: view yaw and pitch from `deviceorientation`, smoothed; a test hook; unit tests

## 2. Screen

- [x] 2.1 Target practice button; motion permission; the round on the match screen (drones, lock-on, edge arrow, timer, score, quit)
- [x] 2.2 Results screen with accuracy, best score and new best; Again and Back
- [x] 2.3 Service worker lists `practice.js`

## 3. Validation

- [x] 3.1 E2E: one phone practises, destroys a drone, finishes and sees the results
- [x] 3.2 `npm test`, `npm run e2e`, `openspec validate target-practice --strict`; docs (gameplay, architecture, README)
- [ ] 3.3 Try on a real phone (owner): drones stay put in the room, the edge arrow helps
