# SHUTO EDEN

A single-player, offline racing game set in a procedural Japanese-inspired metropolis. Drive a 3.2 km × 3.2 km street grid, search for six landmarks, or race from the downtown shopping streets to the outer sea bridges.

## Play

Open **[dist/SHUTO-EDEN.html](dist/SHUTO-EDEN.html)** in a desktop browser with hardware acceleration. The file contains the game, Three.js, typography and licenses. You can copy this file alone. The repository's [index.html](index.html) also opens the built file. There is no runtime download, account or local server requirement.

1. Choose **New Game** or press **W** to drive. Use a keyboard or pointer once to allow browser audio.
2. At the starting location press **E** to enter **Neon Sprint**. Wait for the countdown, then accelerate. Cyan gates must be taken in order. The center arrow points at the gate. LEFT or RIGHT describes the turn at that gate. A red cue estimates when to brake based on speed and road moisture.
3. For the first right turn, brake in a straight line to about 45 km/h, ease off the brake, and steer into the next avenue. Short taps work well for correcting a line at speed. Use **R** if you miss a turn.
4. A win pays 1,500 CR. Added to the starting 1,800 CR, this covers the Raika GT. Choose **Free roam**, press **G**, preview the next car and select **Unlock** to buy and equip it.

## Controls

| Action | Keyboard or pointer | Standard gamepad |
| --- | --- | --- |
| Accelerate | W or ↑ | Right trigger |
| Brake, then hold for reverse | S or ↓ | Left trigger |
| Steer | A / D or ← / → | Left stick horizontal |
| Handbrake | Space | A |
| Cycle chase, close chase, cockpit, hood and cinematic views | C | Y |
| Look around or turn the garage preview | Drag across the scene | — |
| Start or leave the five-stop city tour | J | Right bumper |
| Enter a nearby event or open the event list in free roam | E | X |
| Recover on a road or restart from the previous race gate | R | Left bumper |
| World map | M | View |
| Set a waypoint outside races | Click the map | — |
| Garage outside races | G | Pause menu |
| Controls and bindings | H | Pause menu |
| Pause, back or dismiss tour | Esc | Start or B |
| Navigate menu buttons and confirm | ↑ / ↓ and Enter, or click | D-pad up / down and A |

The game pauses when the window loses focus. In **Controls**, select a key and press a letter, number, Shift or Space. Esc cancels capture and remains a back key. Assigning a used key swaps the bindings where possible. Arrows stay available for driving. Use **Reset bindings** for the defaults. Use the pointer for settings sliders, dropdowns and map placement.

## Explore and progress

**Continue** appears after progress is saved. It restores the last free-roam position. **Free Roam** returns to the downtown start with your garage and records intact. **New Game** asks before replacing an existing profile. Settings survive a new game.

The city has 21 avenues in each direction, spaced 160 m apart. The elevated expressways form a large square. The map is north-up and the radar rotates with the car. Pink numbers mark available events, gold stars show discoveries, and the cyan line gives a suggested route. The arrow indicates the direct bearing to the destination. Discoveries pay 650 CR once each. Try the turnout west of downtown in Eden Forest, the covered ramp south of the starting point, the industrial railway in the east, or the bridges beyond the southern tunnel.

Two events are open at the start. Each new win opens another route. Wins can be repeated for credits. Racing replaces regular road traffic with the event field. Timed and drift events run solo. For drift points, enter a turn with speed, briefly pull the handbrake, release it and countersteer. Points require forward speed and actual sideways motion. Recovery leaves the clock running.

| Event | Route length including laps | Win condition | Win payout |
| --- | ---: | --- | ---: |
| Neon Sprint | 1.20 km | Finish first | 1,500 CR |
| Skyline Loop | 10.24 km | Finish first over two laps | 2,200 CR |
| Tidal Rush | 2.64 km | Finish within 110 seconds | 2,800 CR |
| Foundry Slide | 2.24 km | Earn 600 drift points and finish | 3,500 CR |
| Canopy Run | 4.16 km | Finish within 145 seconds | 4,500 CR |
| Eden Grand Tour | 10.72 km | Finish first | 6,000 CR |

| Vehicle | Class | Stock speed limit | Purchase price |
| --- | --- | ---: | ---: |
| Kairo S1 | Street | 268 km/h | Included |
| Raika GT | Drift | 281 km/h | 3,200 CR |
| Nami R | Sport | 296 km/h | 5,400 CR |
| Tenko V8 | Muscle | 319 km/h | 7,500 CR |
| Zenith X | Hyper | 354 km/h | 11,400 CR |

Paint changes are free for owned vehicles. Each car has three upgrade stages costing 850, 1,700 and 2,550 CR. Each adds 9 km/h to the speed limit, 0.7 m/s² to nominal acceleration, 0.045 g to grip and 0.5 m/s² to nominal braking. Slopes, grip, drag and available road length affect the speed achieved.

### Saves

The game uses the browser's localStorage key `shuto-eden.1` for the profile, garage, credits, records, discoveries, free-roam coordinates and preferences. Saving happens after purchases and results, periodically while driving, and when leaving free roam. Races, waypoints and the weather clock are session state. Storage can be tied to the file path or browser profile. Keep the same path and browser to retain progress. Private browsing, blocked storage and clearing site data can make progress temporary.

## Graphics and sound

Choose **Settings** to see the active graphics backend. Balanced is the default. Performance reduces resolution, animation radius and particle count. Cinematic adds bloom, approximate screen-space ambient occlusion, distance blur on the menu and garage, and a speed-dependent radial blur on the road. Use a lower render scale or turn off road reflections and shadow maps if driving is choppy. Window resolution follows the viewport with a device pixel ratio cap of 1.5. Fixed choices set a target vertical resolution before render scale and adaptation. Render size is capped at 4096 × 3072.

Weather cycles through clear, cloudy, light rain, heavy rain, thunderstorms and fog. Rain wets the road and changes grip. Under Dynamic, a weather stage lasts about 82 seconds and a full day lasts about 15 minutes of active play. Individual settings allow fixed weather and time. **Storm includes flashing lightning.** Choose Clear to avoid dynamic flashes.

If WebGPU initialization fails, the game attempts WebGL2. On graphics device loss it attempts a compatibility restart with reduced effects. Append `?gl=1` to the HTML file address to force WebGL2. If both backends are unavailable, enable browser graphics acceleration or try another desktop browser. Sound uses Web Audio and starts after user interaction. Check the speaker button and volume under Settings if silent.

## Development and verification

The distributed HTML works without Node.js. To rebuild locally, use Node.js 22 or newer with npm. Development was tested with Node.js 24.12.0. Package installation and the initial Playwright browser installation require network access unless already cached.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
node scripts/check.mjs gpu suite launcher
node scripts/check.mjs metal suite
node scripts/check.mjs gpu lap
node scripts/check.mjs gpu scenes
```

The GPU checks require a usable WebGPU adapter. The metal option runs full Chromium with WebGL2 and requests Metal on macOS. For a software WebGL2 check run `npm run test:browser`. Software rendering can be slow. Use `CHROMIUM_PATH` for an installed Chromium executable. Screenshots go to `artifacts/`. Run suite, lap and scenes as separate invocations so each starts with a fresh browser profile. Append `?debug=1` to the game address to inspect `window.eden` in developer tools.

See [ARCHITECTURE.md](ARCHITECTURE.md) for implementation, test coverage, trade-offs and performance measurements.
