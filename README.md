# LogicLab

A small, dependency-free digital logic workbench for electrical and information engineering students, especially those studying introductory **Digitaltechnik** at TUM. Build combinational circuits, toggle binary inputs, and see live signal propagation and truth tables.

> Version 0.1.0 · Educational project, not an official TUM product or an HDL/electrical simulator.

## Quick start

No build step, account, API key, or internet connection is required. Download or clone the project and open `index.html` in a recent browser.

For a local HTTP server (recommended for consistent browser storage behavior):

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000>. To run the unit tests, use Node.js 20 or later:

```bash
npm test
```

No `npm install` is needed for either the simulator or the unit tests.

## How to use

1. Start with the **Half adder** example. Toggle A and B to observe SUM and CARRY.
2. Add components by clicking or dragging from the palette. Drag a component to reposition it. Scroll the canvas as needed.
3. Drag an output port to an input port, or click the output then click the input. One output can drive multiple inputs (fan-out). Connecting to an already-driven input replaces its wire.
4. Select a component or wire and press **Delete** or use **Delete selected**. Press **Escape** to cancel a connection or selection.
5. Select a node and edit its label in the inspector. Use the example menu to load another circuit.
6. Export a JSON file for backups or sharing; import it to restore the circuit. The current circuit is also saved in local browser storage when available.

The active truth-table row follows the current input switches. Logic 1 is green, 0 is grey, and an unconnected/unknown signal is shown as **?**.

## Features

- Seven gates: AND, OR, NOT, XOR, NAND, NOR, XNOR.
- Interactive input switches, output probes, drag-and-drop components and wiring.
- Live combinational evaluation and all input combinations for up to eight inputs (256 rows).
- Half adder and AND gate examples.
- Wire replacement, fan-out, cycle detection, component deletion and JSON round trips.
- No third-party runtime dependencies. The interface and simulation run entirely in the browser.

## Digital logic concepts

| Gate | Boolean expression | German terminology |
| --- | --- | --- |
| AND | A ∧ B | UND |
| OR | A ∨ B | ODER |
| NOT | ¬A | NICHT |
| XOR | A ⊕ B | Exklusiv-ODER |
| NAND | ¬(A ∧ B) | Nicht-UND |
| NOR | ¬(A ∨ B) | Nicht-ODER |
| XNOR | ¬(A ⊕ B) | Äquivalenz |

The half adder (Halbaddierer) adds two one-bit numbers. SUM = A XOR B and CARRY = A AND B.

| A | B | SUM | CARRY |
| --- | --- | --- | --- |
| 0 | 0 | 0 | 0 |
| 0 | 1 | 1 | 0 |
| 1 | 0 | 1 | 0 |
| 1 | 1 | 0 | 1 |

### How the simulation works

The circuit is a directed acyclic graph: nodes are components and wires connect source outputs to numbered destination inputs. Each node is evaluated recursively, and its result is memoized within a simulation pass. Input switches supply 0 or 1. Gates evaluate their Boolean function when all inputs are known. A disconnected input yields an unknown value (`null` internally, `?` in the UI); that value propagates conservatively. This is a deliberately simplified model, not full three-valued logic.

Before committing a connection, the model checks whether the destination already reaches the source through existing wires; if so, the new edge would introduce a cycle. Truth tables evaluate the same circuit with every binary input assignment, without changing the current switch values.

## Project structure

```text
LogicLab/
├── index.html                    # Semantic workbench layout
├── styles.css                    # Responsive dark theme
├── src/
│   ├── logic.js                  # Circuit model and pure gate evaluation
│   └── app.js                    # Rendering and pointer/keyboard interactions
├── tests/
│   ├── logic.test.js             # Dependency-free Node unit tests
│   └── browser_smoke.py          # Optional Chromium interaction tests
├── .github/workflows/pages.yml   # CI and manual GitHub Pages deployment
├── package.json
├── AGENTS.md                     # Contributor / coding-agent instructions
└── LICENSE
```

## Test and contribute

Run `npm test` before making changes. The unit tests cover all gate truth tables, the half adder, fan-out, unknown propagation, cycle rejection, disconnect/delete behavior and file import/export.

Optional browser smoke tests use Python Playwright and Chromium:

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

If Chromium is already installed, set `CHROMIUM_PATH` to its executable to use it instead of downloading. The smoke tests serve the app on a temporary local port and do not require external network access after setup.

## GitHub Pages release

The project is prepared for publishing but is not published by this repository package. Review it locally first.

1. Create a GitHub repository named `LogicLab` (initially private if you do not want the source public yet).
2. Upload the contents of this folder, including the hidden `.github` directory, or initialize Git locally and push to your empty repository:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial LogicLab release"
   git remote add origin https://github.com/YOUR_USERNAME/LogicLab.git
   git push -u origin main
   ```
3. When you are ready for a public release, confirm the repository visibility and license. In repository **Settings → Pages**, select **GitHub Actions** as the source.
4. In **Actions → LogicLab CI and Pages → Run workflow**, manually run the workflow on `main`. It runs unit tests and deploys the static site. The eventual URL is typically `https://YOUR_USERNAME.github.io/LogicLab/`.

GitHub Pages availability depends on your GitHub plan and repository visibility. Do not commit credentials or tokens. Use normal GitHub authentication outside the project. CI runs on pushes and pull requests; deployment requires a manual workflow run.

## Scope and roadmap

Current version targets combinational logic only: no latches, flip-flops, clocks, timing diagrams, electrical quantities, HDL export or layout auto-routing. The canvas is a fixed-size scrollable workspace. Truth tables are limited to eight switches; imported files are validated and limited in size.

Potential next steps: undo/redo, multiplexers, full adders, then clocked sequential logic (D flip-flops, Moore/Mealy finite-state machines) and timing diagrams. These require explicit state and clock semantics rather than feedback in the current DAG model.

## License

MIT — see [LICENSE](LICENSE).
