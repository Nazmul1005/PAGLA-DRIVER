# SHUTO EDEN engineering notes

## Runtime

The entry point is `src/main.js`. The browser creates a single Three.js scene, camera, player state and world index. Geometry, textures, audio and animation are constructed locally. Blender was unavailable during development, so all models are generated in JavaScript. There are no exported mesh files to install or regenerate.

| Source | Responsibility |
| --- | --- |
| `src/core/Game.js` | Menu transitions, fixed steps, progression, recovery, race payouts, discoveries and autosaves |
| `src/core/Input.js` | Physical key codes, remapping, mouse drag, standard gamepad and focus handling |
| `src/core/Renderer.js`, `Effects.js`, `Studio.js` | Backend selection, ACES tone mapping, shadow maps, procedural HDR environment and post-processing |
| `src/core/Camera.js` | Body slope, five camera rigs, garage orbit, menu composition and tour |
| `src/vehicles/` | Five specifications, upgrades, chassis dynamics, parametric body and cabin geometry, steering and driver animation |
| `src/world/Layout.js`, `Roads.js` | District and surface queries, obstacle bins, junctions, elevation, ocean, artificial lakes, parking, tunnel and reflective road shader |
| `src/world/City.js`, `Atlas.js` | Seeded blocks, building skins, foliage, signage, markets, landmarks and utility wires |
| `src/world/Life.js`, `Sky.js` | Left-hand traffic, buses, rickshaws, crowds, birds, Dhaka metro, lighting cycle, storms and spray |
| `src/gameplay/` | Event routes, rival pace, checkpoints, scoring, visible gates, garage data and save validation |
| `src/audio/Audio.js` | Procedural engine, tires, shift, impacts, wind, local ambience, rain, thunder, menu and countdown voices |
| `src/ui/` | HTML interface, CSS, HUD and two canvas maps with road snapping and route hints |

### Timing and dynamics

The simulation uses meters, seconds and radians with north along negative Z. An independent timer polls input and accumulates elapsed time from the monotonic clock. Each update advances the vehicle and race by 1/120 s. A 250 ms catch-up cap limits work after a stall. Hidden documents discard elapsed time. Rendering and visual animation run on requestAnimationFrame. Both schedules share the browser main thread, so a long task can still delay input or produce several fixed steps in a batch.

The driving model integrates longitudinal, lateral and angular velocities in the chassis frame. Front and rear slip angles generate saturated lateral forces. Weight transfer, traction budget, drag, steering rate, road grade, surface type, moisture and the rear handbrake modify those forces. Body roll, pitch and damped heave drive visual suspension. The contact solver in `src/vehicles/Contacts.js` uses oriented rectangles for vehicles and queries obstacles in 40 m spatial bins. Near vehicles contribute moving contacts. Mass influences angular response and moving collisions. Traffic follows scripted lanes and opponents use route distance, braking zones and curved corner paths. The opponents keep following their paths after contact. This is arcade handling with simplified tire, gearbox, suspension and collision models. Impacts can dent individual panels and reduce acceleration. Recovery repairs the car. The wheels animate without separate rigid bodies.

Gates are proximity checks with a 15 m radius, evaluated in order. AI position uses progress along the route. Finishing position, time limits and drift thresholds determine the payout. The race timer freezes on results and pauses in other screens. Free-roam saves deliberately retain the last street position during events. See [the player guide](README.md) for controls, economy and route lengths.

### Rendering and scaling

Three's WebGPURenderer selects WebGPU when available or falls back to WebGL2. TSL shader graphs compile to the active shader language. The build aliases Three imports to one WebGPU-capable module and changes its instancing cutoff from 1,000 to 255 matrices. Larger sets use attributes so they stay within the tested WebGL2 uniform limits. Recheck this version-specific build transform on a Three.js upgrade. The build embeds the JavaScript, style sheet, Latin Orbitron and Barlow fonts, and third-party licenses into the HTML. Noto Sans Bengali is also embedded for signs and the city picker.

The active city is generated at startup. Changing divisions replaces the city group, road meshes, obstacles and traffic. Each entry in `src/world/Bangladesh.js` supplies local names, landmarks and a procedural seed. Block geometry is merged, and distance thresholds hide shopfronts, tree cutouts and distant architecture in stages. Shared instance buffers hold locally animated actors and effects. Traffic uses periodic lane positions, so it can reappear without storing each distant car. The garage lazily caches five cars and the race reuses up to three rivals. Bodies and interiors are batched by material. A two-link elbow solver follows glove targets attached to the turning steering wheel.

Vehicles and roads use physical materials. The city uses shaded vertex colors, a painted texture atlas and emissive accents. Light probes supply vehicle reflections. Side mirrors are modeled details with reflective surfaces. They do not provide live rear-view camera feeds. Cars cast local shadows onto road meshes, supplemented by contact shading. Wet roads sample a reduced-resolution mirrored scene with procedural ripple distortion. The mirror uses one plane at the current road height, so steep slopes and transitions can show offsets. Fog, rain, smoke and spray use depth haze and pooled particle layers. Cinematic mode adds bloom, a depth-neighborhood estimate of occlusion, distance-dependent menu blur and a speed-dependent radial effect. These are approximations. The renderer can bypass optional post-processing on failure.

The game samples intervals over roughly 60 frames and adjusts rendering scale between 56% and 100% of the selected target. At the low end it also suppresses the extra road reflection pass while driving. Distant geometry can pop in, ramp barriers approximate the grade in short sections, and the rectangular grid repeats blocks. Small decorative props, pedestrians and animals have no collision response. The map's cyan route uses the street grid and does not plan obstacle avoidance through individual lots.

Audio uses oscillators, filtered noise, gain envelopes, compression and an echo loop. Crankshaft harmonics depend on RPM, cylinder count and load. Cabin filtering changes in cockpit view. Rail and waterfall voices pan according to heading and distance. Sound output can be unavailable if the browser blocks Web Audio.

## Verification

The Bangladesh build passed all 38 tests in `npm test`, including the crash, handling, traffic and race cases. The offline Chromium driving checks passed on WebGPU and on WebGL2 with the WebGPU API hidden. Both runs checked the menu, acceleration, radar, shadow map allocation, wet road material and browser errors.

### Original city build (historical measurements)

- `npm test` passed 30 tests. They cover five vehicle specifications, acceleration, braking, reverse, steering, slip and wall contacts, traffic pools, map snapping, recovery, timeouts, drift scoring and results. A scripted driver wins all six routes under four combinations of analog or digital control and dry or saturated roads. These tests use generated road and city obstacles with canvas painting stubbed. Digital commands are held for ten physics steps at a time.
- `scripts/check.mjs` runs offline Chromium at 1280 × 720. Both WebGPU and WebGL2 passed the suite. It covers driving inputs, all cameras, tour, garage preview and purchase, controls, map, graphics options, six weather selections, countdown, rewards, retry and saved state after a reload. It checks for an allocated shadow map and the reflection material, tests the switches and watches browser errors. The fast results test moves directly to gates. The separate lap test drives the entire race using scripted keyboard events.
- `node scripts/check.mjs metal nogpu` hid the WebGPU API before startup and confirmed automatic WebGL2 driving. The WebGPU suite also invoked the device-loss callback and verified pause and resumption on WebGL2. This simulates loss and does not reproduce a physical driver failure.
- The final WebGPU lap run won Neon Sprint in about 38 seconds, recorded zero impacts and averaged 59 rendered frames per second over the countdown and race in this environment. This is a local headless Chromium measurement with Balanced settings and adaptive scaling. Frame times vary by browser, resolution, device and district.
- The screenshot pass covered all districts, the tunnel, underground parking, waterfalls, intersections and cockpit. The browser created a running AudioContext. Gamepad inputs were mocked. Physical controller behavior, audio quality over speakers, extended memory use and browser families outside Chromium remain unverified.
