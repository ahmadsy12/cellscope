# CellScope — Part 6 (WebXR) Design Decisions & Layer Analysis

## 1. XR Design Choices & Justification

### Placement and Scale
* **Choice:** **Tabletop model** (`XR_SCALE = 0.4`, `XR_POSITION = (0, 1.1, -0.8)`).
* **Alternatives Considered:** Room-scale (`b`) and user-controlled scale (`c`).
* **Justification:** Placing a `[-1, 1]` unit cube scaled to `0.4` produces an `0.8 m` wide cloud at `1.1 m` height and `0.8 m` forward along `-z`. This preserves a global structural overview of all cell clusters at chest/eye level while allowing natural physical inspection (leaning in or walking around) without the occlusion and disorientation of standing inside dense points at room scale.

### Information Panel Reference Frame
* **Choice:** **Hand-locked** (attached to `controllers[1]` at `(0, 0.06, -0.12)`, tilted `rotation.x = -0.6` on a `0.2 × 0.1 m` plane with a `512 × 256` high-contrast canvas texture).
* **Alternatives Considered:** Object-locked (`b`), world-locked (`c`), and head-locked (`d`).
* **Justification:** Attaching the panel to the non-pointing controller works like a wristwatch: it stays immediately accessible regardless of where the user walks or turns, never obscures the center of the field of view (unlike head-locked), and cannot get buried behind dense clusters (unlike object-locked).

### Navigation and Comfort
* **Choice:** **No artificial locomotion + World-in-Hand manipulation** (`squeezestart` / `squeezeend` using `Object3D.attach(dataGroup)`), disabling `OrbitControls` while `renderer.xr.isPresenting` is active.
* **Alternatives Considered:** Continuous thumbstick locomotion (`c`) and teleportation (`b`).
* **Justification:** Avoiding continuous camera motion eliminates visually induced motion sickness (vection conflict). Using `attach()` preserves world transforms so the cloud never jumps when grabbed, letting users rotate and bring distant regions closer naturally.

### Selection Modality
* **Choice:** **Controller target-ray with trigger (`selectstart`)** using `raycaster.setFromXRController(controller)` and local-space threshold `uWorldSize / 2`.
* **Alternatives Considered:** Gaze with dwell (`b`) and direct touch (`c`).
* **Justification:** Raycasting in local object space remains scale-invariant when `dataGroup` is scaled to `0.4`, enabling precise selection across the entire `0.8 m` volume without arm fatigue from reaching repeatedly into the cloud.

---

## 2. Empirical Observations (J4: Far-Side Aiming & Frame Rate)
* **Far-Side Selection:** Aiming at cells on the far side of the cloud (`+z` away from the user) is noticeably harder than front-facing cells due to angular jitter over distance and foreground cluster occlusion. Stereo disparity helps separate front and back layers in depth, while dimming unselected cells (`applyDimmingState`) reduces visual clutter around the target neighborhood. Grabbing and rotating `dataGroup` via the grip button (`squeeze`) provides the most reliable way to bring far-side clusters to the front before triggering selection.
* **Stereo Point Sizing & Frame Rate:** Computing `gl_PointSize` via `length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] * 0.5 * uViewportHeight / -mv.z` in `points.vert.glsl` with `onBeforeRender` keeps physical point sizes consistent across both eyes and matches desktop proportions. Driving rendering via `renderer.setAnimationLoop` and disabling split-screen compare in XR keeps frame timing synchronized with the headset refresh rate; logging frame intervals to the console confirms stable frame pacing without desktop HUD overhead.

---

## 3. Layer Analysis (R4)

| Layer | Question | Design Decisions and Justification |
| :--- | :--- | :--- |
| **Spatial** | Scale, distance, reference frame, data placement, user position | **Tabletop placement** (`0.8 m` width at `(0, 1.1, -0.8)`) inside a single `dataGroup` (`THREE.Group`), with the user starting at `(0, 0, 0)` looking along `-z`. The information panel uses a **hand-locked** frame on `controllers[1]`, while data manipulation uses **world-in-hand** attachment (`controller.attach(dataGroup)`). |
| **Perceptual** | Depth cues, point size, opacity/colour in headset, readable text, frame rate and latency | **Binocular stereo disparity** and **motion parallax** (head movement + object rotation) provide primary 3D structure cues, assisted by **perspective size attenuation** and **dimming of unselected cells** to mitigate lack of solid-surface occlusion. Point size uses per-eye `projectionMatrix[1][1]` and `uViewportHeight`. Text is rendered on a `512 × 256` `SRGBColorSpace` canvas (`#eee` on `#111`, `32px sans-serif`) for crisp legibility, driven by `renderer.setAnimationLoop`. |
| **Interaction** | Selection, manipulation, navigation, menus, input modality, error recovery | **Point-and-trigger raycasting** (`selectstart`) selects individual cells and updates both the hand-locked panel and neighborhood highlighting. **Grip grab (`squeeze`)** translates/rotates `dataGroup` directly without moving the camera. Desktop 2D HUD and split-screen compare are suppressed in XR; exiting XR (`sessionend`) cleanly resets `dataGroup` transform and restores `OrbitControls`. |

---

## 4. User Study Protocol & Methodological Scope (Desktop vs. XR)
* **Tasks Evaluated (from Part 3):**
  1. Locate a specified cell cluster (`cluster` identification).
  2. Identify cells expressing a target marker gene.
  3. Compare two cell selections / neighborhoods.
* **Metrics Collected:** Task correctness (accuracy), completion time in seconds (efficiency), and subjective ratings (`0–10`) for **ease of use** and **discomfort**.
* **What Can and Cannot Be Claimed (`n = 2–3` testers):** With only 2–3 participants, **statistical significance cannot be claimed** (no valid p-values or population-level generalization). However, this sample size is sufficient for **formative usability evaluation**: identifying recurring interaction bottlenecks (such as far-side ray jitter or wrist angle fatigue when reading the hand-locked panel), comparing qualitative workflow differences between 2D orbit navigation and 6-DOF manipulation, and verifying absence of acute cybersickness.

---

## 5. Answers to Reflection Questions

1. **Which desktop design decisions had to change fundamentally in XR, and why?**
   * **Camera control & render loop:** Desktop `OrbitControls` and `requestAnimationFrame` had to be replaced by `renderer.setAnimationLoop` and gated with `!renderer.xr.isPresenting`, because the XR runtime controls stereo camera poses and display refresh timing.
   * **Point-size projection math:** Fixed desktop `uPxPerUnit` broke in stereo because each eye has an asymmetric projection matrix and half-frame viewport; computing `gl_PointSize` from `projectionMatrix[1][1]`, `uViewportHeight`, and `length(modelViewMatrix[0].xyz)` was necessary so points scale properly per eye.
   * **UI & layout:** HTML overlays (`HUD`, tooltips) and side-by-side split comparison (`compare.js`) do not render inside a stereo WebXR framebuffer and had to be replaced by an in-scene 3D canvas panel and single-view rendering.

2. **Does the third dimension help the biology task, or does XR mostly help the feeling of exploring?**
   * For **3D embeddings** (e.g., 3D UMAP/PCA where clusters fold or overlap in 2D projections), stereoscopic depth and parallax genuinely help disambiguate whether two clusters are truly adjacent or merely projected on top of one another, and direct rotation makes inspecting cluster boundaries faster. However, for **quantitative biological verification** (reading exact gene expression rankings, p-values, or comparing tables), desktop 2D views remain faster and more precise; thus XR adds real structural insight for spatial topology while primarily enhancing spatial exploration and intuition.

3. **What risks (comfort, accessibility, misreading of depth) does immersion add for users of a scientific tool?**
   * **Misreading of depth:** Transparent or additive point clouds lack true surface occlusion, so bright or larger points in the background can appear closer than dim foreground points (depth-order ambiguity).
   * **Comfort & fatigue:** Holding controllers mid-air to aim rays at small distant points or tilting the wrist repeatedly to read a hand-locked panel causes arm/neck fatigue ("gorilla arm"), while any frame drop below native refresh rate induces eye strain or nausea.
   * **Accessibility:** Dual-controller ray pointing and grip squeezing exclude users with limited upper-limb mobility or single-hand use unless supplemented by dwell-gaze or seated snap-turn alternatives.