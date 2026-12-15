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
| `src/audio/MenuMusic.js` | Original stereo menu score with electric keys, plucked melody, bass and percussion |
| `src/ui/` | HTML interface, CSS, HUD and two canvas maps with road snapping and route hints |

### Timing and dynamics

The simulation uses meters, seconds and radians with north along negative Z. An independent timer polls input and accumulates elapsed time from the monotonic clock. Each update advances the vehicle and race by 1/120 s. A 250 ms catch-up cap limits work after a stall. Hidden documents discard elapsed time. Rendering and visual animation run on requestAnimationFrame. Both schedules share the browser main thread, so a long task can still delay input or produce several fixed steps in a batch.

The driving model integrates longitudinal, lateral and angular velocities in the chassis frame. Front and rear slip angles generate saturated lateral forces. Weight transfer, traction budget, drag, steering rate, road grade, surface type, moisture and the rear handbrake modify those forces. Steering eases toward a speed-dependent angle. Brake pressure builds progressively, with a quarter-second stop before reverse engages. The suspension limits pitch and roll at the lowest corner to keep the body above the road. The contact solver in `src/vehicles/Contacts.js` uses oriented rectangles for vehicles and queries obstacles in 40 m spatial bins. Near vehicles contribute moving contacts. Mass influences angular response and moving collisions. Traffic and rivals advance before each player contact check. Traffic brakes behind the player and queued vehicles, aiming for a 1.5 m gap. The chase camera pulls in around obstructions and turns around for deliberate reverse. Opponents use route distance, braking zones and curved corner paths. Rivals start in offset lanes, brake behind a slower player, and absorb the longitudinal component of an impact while staying on their routes. This is arcade handling with simplified tire, gearbox, suspension and collision models. Impacts can dent individual panels and reduce acceleration. Recovery checks for nearby obstacles and approaching traffic before placing and repairing the car. Switching vehicles clears damage and motion. The wheels animate without separate rigid bodies.

Gates are proximity checks with a 15 m radius, evaluated in order. AI position uses progress along the route. Finishing position, time limits and drift thresholds determine the payout. The race timer freezes on results and pauses in other screens. Free-roam saves deliberately retain the last street position during events. See [the player guide](README.md) for controls, economy and route lengths.

### Rendering and scaling

Three's WebGPURenderer selects WebGPU when available or falls back to WebGL2. TSL shader graphs compile to the active shader language. The build aliases Three imports to one WebGPU-capable module and changes its instancing cutoff from 1,000 to 255 matrices. Larger sets use attributes so they stay within the tested WebGL2 uniform limits. Recheck this version-specific build transform on a Three.js upgrade. The build embeds the JavaScript, style sheet, Latin Orbitron and Barlow fonts, and third-party licenses into the HTML. Noto Sans Bengali is also embedded for signs and the city picker.

The active city is generated at startup. Changing divisions releases the previous city group, road reflection targets, ripple textures, meshes and traffic before creating the next city. Each entry in `src/world/Bangladesh.js` supplies district names, a river crossing, a landmark and a procedural seed. The HUD and world map share the active district names. Each city has a stylized landmark on a solid plinth west of the central avenue with signs in Bengali and English. Block geometry is merged, and distance thresholds hide shopfronts, tree cutouts and distant architecture in stages. Shared instance buffers hold locally animated actors and effects. A periodic schedule introduces traffic into view. Each vehicle keeps its actual position while nearby, and blocked lanes skip new arrivals until traffic moves again. The garage lazily caches five cars and the race reuses up to three rivals. Bodies and interiors are batched by material. A two-link elbow solver follows glove targets attached to the turning steering wheel.

The five cars share the assembly and damage code in `src/vehicles/Models.js`. For each car, `Coachwork.js` defines the wheelbase, track, roof profile and body sections in metres. It samples the panels to place glass, seams and ducts. `Fascias.js` wraps the lights and grille openings around the curved bumper. `Wheels.js` generates the tread, spokes, hubs and brake rotors. The front and rear wheels on each side share geometry. The calipers steer with the axles while the rotors turn with the rims. Collision bounds stay common to the fleet and exclude the mirrors.

Vehicles and roads use physical materials. The city uses shaded vertex colors, a painted texture atlas and emissive accents. Light probes supply vehicle reflections. Side mirrors are modeled details with reflective surfaces. They do not provide live rear-view camera feeds. Cars cast local shadows onto road meshes, supplemented by contact shading. Wet roads sample a reduced-resolution mirrored scene with procedural ripple distortion. The mirror uses one plane at the current road height, so steep slopes and transitions can show offsets. Fog, rain, smoke and spray use depth haze and pooled particle layers. Cinematic mode adds bloom, a depth-neighborhood estimate of occlusion, distance-dependent menu blur and a speed-dependent radial effect. These are approximations. The renderer can bypass optional post-processing on failure.

The game samples intervals over roughly 60 frames and adjusts rendering scale between 56% and 100% of the selected target. At the low end it also suppresses the extra road reflection pass while driving. Distant geometry can pop in, ramp barriers approximate the grade in short sections, and the rectangular grid repeats blocks. Small decorative props, pedestrians and animals have no collision response. The compass and map use the same grid route. The garage has a dedicated approach through its ramp. Other lots have no obstacle-aware route planner.

Audio uses oscillators, filtered noise, gain envelopes, compression and an echo loop. Crankshaft harmonics depend on RPM, cylinder count and load. Cabin filtering changes in cockpit view. Rail and river sounds pan according to heading and distance. Sound output can be unavailable if the browser blocks Web Audio.

The game renders 32 bars of music at 100 BPM into one 24 kHz stereo buffer at startup. The final notes and echoes wrap into the first bar. A single looping source keeps time through menu changes, with separate gains for music and driving sounds under the master volume. Driving mode fades out the music even at a standstill. Hiding the tab suspends the shared audio context.

## Verification

- The extended test run passed 76 tests, including steering, braking, traffic queues, rear impacts and chase camera clearance. Vehicle tests cast rays against all five body profiles, spoke patterns, front windows and wheel arches. They also check paint, steering, tire contact and rolling direction. The geometry checks use real city and road generators with canvas painting stubbed. They cover 6,720 road links, 2,696 ground lots, 10,592 high-speed perimeter and water impacts, bridge posts, ramp access, tree separation, utility wires and pedestrian paths.
- The full driving sweep ran all 960 combinations of division, event, car and upgrade level with analog and digital controls on dry and saturated roads. The scripted driver used recovery 287 times after getting stuck. All 3,840 starts reached a result. It won 3,676 runs and had at least one win for every combination. The starter-car tests separately require clean wins without recovery in Dhaka.
- Offline Chromium passed both WebGPU and WebGL2 checks at 1280 × 720. They cover driving inputs, cameras, the city tour, maps, purchases, weather, race results and saved state. The results check moves directly to gates. A separate real-time keyboard run won Dhaka Sprint in 38.02 seconds with zero impacts and averaged 58 frames per second. Performance varies with hardware, browser and scene complexity.
- Each graphics backend reported 23 textures before travel and after 8 and 16 division changes. Each test profile earned exactly ৳36,400 for its 56 discoveries and returned to its saved stops. Device-loss simulation switched WebGPU to WebGL2 and resumed driving.
- A separate Chromium check exercised 215 individual values across the original 11 settings and reassigned all 14 bindings. It also drove down the parking ramp and verified damage and repair at an elevated boundary.
- The music checks cover loop continuity, clipping, saved levels and actual Web Audio output. Chromium samples the music, driving and master channels in menus, during car previews, in free roam, during races and at results.

Gamepad input was simulated. Physical controllers, speaker output and browsers outside Chromium remain unverified. The traffic and scenery checks sample positions and timing. They cannot rule out every possible collision or visual overlap.
