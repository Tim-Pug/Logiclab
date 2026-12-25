# LogicLab contributor guidance

## Purpose
An approachable browser-based digital logic simulator for TUM EI students.
Prioritize correctness, clarity, and learning over framework complexity.

## Project architecture
- `src/logic.js`: pure simulation model, usable in Node and in a browser.
- `src/app.js`: DOM interactions and rendering. Keep logic evaluation in the model.
- `index.html` and `styles.css`: accessible, responsive presentation.
- `tests/logic.test.js`: Node built-in test runner; no package installation required.
- `tests/browser_smoke.py`: optional browser interaction checks.

## Engineering rules
- Keep the runtime dependency-free, static, and offline-capable.
- Use small, readable functions and descriptive English identifiers.
- Treat signal values as 0, 1, or null (unknown); never silently coerce unknown to 0.
- Preserve one-driver-per-input, legal port direction, fan-out, cycle rejection and atomic failed connections.
- Evaluate truth tables without changing live switch values.
- Validate imported JSON, avoid HTML injection, and never store credentials.
- Favor clear labels and keyboard-operable controls; preserve responsive layout.
- Add a test for every logic change. Run `npm test`; run the optional browser smoke tests for interaction changes.
- Explain important technical concepts in English, with German terms where useful.
- Update README when features or limitations change.
- Do not push, change repository visibility, or deploy publicly without Tim's explicit approval.
