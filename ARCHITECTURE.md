# PAGLA DRIVER engineering notes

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

The active city is generated at startup. Changing divisions replaces the city group, road meshes, obstacles and traffic. Each entry in `src/world/Bangladesh.js` supplies district names, a river crossing, a landmark and a procedural seed. The HUD and world map share the active district names. Each city has a stylized landmark on a solid plinth west of the central avenue with signs in Bengali and English. Block geometry is merged, and distance thresholds hide shopfronts, tree cutouts and distant architecture in stages. Shared instance buffers hold locally animated actors and effects. Traffic uses periodic lane positions, so it can reappear without storing each distant car. The garage lazily caches five cars and the race reuses up to three rivals. Bodies and interiors are batched by material. A two-link elbow solver follows glove targets attached to the turning steering wheel.

Vehicles and roads use physical materials. The city uses shaded vertex colors, a painted texture atlas and emissive accents. Light probes supply vehicle reflections. Side mirrors are modeled details with reflective surfaces. They do not provide live rear-view camera feeds. Cars cast local shadows onto road meshes, supplemented by contact shading. Wet roads sample a reduced-resolution mirrored scene with procedural ripple distortion. The mirror uses one plane at the current road height, so steep slopes and transitions can show offsets. Fog, rain, smoke and spray use depth haze and pooled particle layers. Cinematic mode adds bloom, a depth-neighborhood estimate of occlusion, distance-dependent menu blur and a speed-dependent radial effect. These are approximations. The renderer can bypass optional post-processing on failure.

The game samples intervals over roughly 60 frames and adjusts rendering scale between 56% and 100% of the selected target. At the low end it also suppresses the extra road reflection pass while driving. Distant geometry can pop in, ramp barriers approximate the grade in short sections, and the rectangular grid repeats blocks. Small decorative props, pedestrians and animals have no collision response. The map's cyan route uses the street grid and does not plan obstacle avoidance through individual lots.

Audio uses oscillators, filtered noise, gain envelopes, compression and an echo loop. Crankshaft harmonics depend on RPM, cylinder count and load. Cabin filtering changes in cockpit view. Rail and river sounds pan according to heading and distance. Sound output can be unavailable if the browser blocks Web Audio.

## Verification

- The Bangladesh release passed 43 automated tests. They cover vehicle dynamics, crash damage, traffic, landmarks, all 40 district labels, map snapping, save migration and preferences. A scripted driver completes all six Dhaka events with analog and digital controls on dry and saturated roads. The world generators run with texture painting stubbed for these tests.
- Offline Chromium passed the WebGPU and WebGL2 suites at 1280 × 720. They cover the launcher or standalone game, bilingual title, taka balance, driving inputs, cameras, city tour, map, garage purchases, bindings, graphics, weather, races and saved state. The results check moves directly to gates. The WebGPU run also simulated device loss and resumed on WebGL2.
- The separate real-time keyboard test won Dhaka Sprint in 38.25 seconds with zero recorded impacts and averaged 59 frames per second. This measures one headless Chromium run. Hardware, browser and scene complexity affect performance.
- A separate browser check visited each division, selected its landmark on the map, verified discovery at the waypoint and checked the positions of the crossing towers. A test profile from the previous edition retained its division, car, balance and muted audio after a reload.

Gamepad input was simulated. Physical controllers, speaker output and browsers outside Chromium remain unverified. Known limitations include occasional intersections between scenery objects, uneven grip on some lanes and vehicle contacts immediately after recovery.
