[![SHUTO EDEN · Bangladesh — a blue Kairo S1 on a rain-soaked street in Dhaka](docs/showcase/bangladesh.jpg)](https://nazmul1005.github.io/shuto-eden/)

<p align="center">
  <strong><a href="https://nazmul1005.github.io/shuto-eden/">Play in browser</a></strong> &nbsp; · &nbsp;
  <a href="https://github.com/Nazmul1005/shuto-eden/raw/refs/heads/main/dist/SHUTO-EDEN-source.zip">Download ZIP</a> &nbsp; · &nbsp;
  <a href="#eight-cities">Cities</a> &nbsp; · &nbsp;
  <a href="#garage">Garage</a> &nbsp; · &nbsp;
  <a href="#race-calendar">Races</a> &nbsp; · &nbsp;
  <a href="#controls">Controls</a> &nbsp; · &nbsp;
  <a href="ARCHITECTURE.md">Engineering notes</a>
</p>

# SHUTO EDEN · Bangladesh

Start under the lights of Shahbag, chase three rivals through Dhaka, then spend your winnings on a drift car. Or leave the starting grid behind and take the long way to the Buriganga.

**8 cities &nbsp; / &nbsp; 5 cars &nbsp; / &nbsp; 6 events &nbsp; / &nbsp; 56 discoveries**

This single-player arcade racer runs offline in one HTML file. Your browser generates the streets, vehicles and engine sounds. Bring a keyboard or a standard gamepad.

## First drive

1. [Play SHUTO EDEN](https://nazmul1005.github.io/shuto-eden/) in a desktop browser with graphics acceleration. For offline play, [download the ZIP](https://github.com/Nazmul1005/shuto-eden/raw/refs/heads/main/dist/SHUTO-EDEN-source.zip), extract it, and open `dist/SHUTO-EDEN.html`.
2. Press <kbd>W</kbd> to drive. At the starting point, press <kbd>E</kbd> to enter **Dhaka Sprint**. Wait for the countdown and take the cyan gates in order.
3. Watch for the red brake cue. Slow to about **45 km/h** before the first right turn, then ease off the brake as you steer. Press <kbd>R</kbd> to recover at the previous gate and repair damage. The clock keeps ticking.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/dhaka-sprint.jpg">
  <img width="100%" src="docs/showcase/dhaka-sprint.webp" alt="Dhaka Sprint gameplay. The white Kairo S1 pulls ahead of a red rival and passes the first checkpoint on wet streets.">
</picture>

*Dhaka Sprint · Chase camera · [Still frame](docs/showcase/dhaka-sprint.jpg)*

## Eight cities

Press <kbd>B</kbd> from the main menu or free roam to change divisions. Each city loads separately, with its own Bengali signs, river crossings and seven discovery points. The routes are fictional and share a 3.2 km × 3.2 km street grid. Keep left.

| Choose your next drive | Pick a destination |
| --- | --- |
| ![Eight illustrated cards in the Bangladesh division picker](docs/showcase/dhaka-divisions.jpg) | ![Map of Dhaka, including the Buriganga and numbered events](docs/showcase/dhaka-map.jpg) |
| Switch cities and return to your last stop. | Press **M** and select a landmark or click a road. |

Look for **Shaheed Minar** in Dhaka, the **port cranes** in Chattogram, the **silk market** in Rajshahi and the **shipyard** in Khulna. Further stops include **Ali Amjad’s Clock** in Sylhet, the **launch terminal** in Barishal, **Tajhat Palace** in Rangpur and **Shashi Lodge** in Mymensingh.

The map faces north. The radar turns with the car. Follow the cyan line for a suggested route, or use the arrow for the direct bearing. Pink numbers mark events. Each new discovery earns **650 CR** and a gold star.

## Garage

| Behind the wheel | In the garage |
| --- | --- |
| ![Kairo S1 cockpit on a wet evening in Shahbag](docs/showcase/dhaka-cockpit.jpg) | ![Blue Kairo S1, performance bars, paint swatches and stage one upgrade](docs/showcase/dhaka-garage.jpg) |
| Press **C** twice from chase view to get here. | Press **G** in free roam. Drag to rotate the car. |

**Your first unlock** — Win the sprint for 1,500 CR. With the initial 1,800 CR, you can buy the Raika GT and keep 100 CR. Choose **Free roam**, open the garage, select the Raika and choose **Unlock**.

| Car | Class and stock limit | Price | How to drive it |
| --- | --- | ---: | --- |
| <img width="172" src="docs/showcase/kairo-s1.jpg" alt="Pearl Kairo S1"><br>**Kairo S1** | Street · 268 km/h | Included | Learn the braking points with short steering taps. |
| <img width="172" src="docs/showcase/raika-gt.jpg" alt="Red Raika GT"><br>**Raika GT** | Drift · 281 km/h | 3,200 CR | Tap the handbrake and countersteer as the rear steps out. |
| <img width="172" src="docs/showcase/nami-r.jpg" alt="Blue Nami R"><br>**Nami R** | Sport · 296 km/h | 5,400 CR | Brake in a straight line and carry speed through the apex. |
| <img width="172" src="docs/showcase/tenko-v8.jpg" alt="Orange Tenko V8"><br>**Tenko V8** | Muscle · 319 km/h | 7,500 CR | Straighten the wheel before applying full throttle. |
| <img width="172" src="docs/showcase/zenith-x.jpg" alt="Mint Zenith X"><br>**Zenith X** | Hyper · 354 km/h | 11,400 CR | Use small inputs on long, fast straights. |

Paint changes are free for owned vehicles. Each car has three upgrade stages costing 850, 1,700 and 2,550 CR. Each adds 9 km/h to the speed limit, 0.7 m/s² to nominal acceleration, 0.045 g to grip and 0.5 m/s² to nominal braking. Slopes, grip, drag and available road length affect the speed achieved.

## Race calendar

Two events are open at the start. Each first win unlocks another route until all six are available. Cities share routes and rewards. The table uses Dhaka’s event names. Wins can be repeated for credits. Racing replaces regular road traffic with the event field. Timed and drift events run solo. For drift points, enter a turn with speed, briefly pull the handbrake, release it and countersteer. Points require forward speed and actual sideways motion. Recovery leaves the clock running.

| Event | Route length including laps | Win condition | Win payout |
| --- | ---: | --- | ---: |
| Dhaka Sprint | 1.20 km | Finish first | 1,500 CR |
| Ring Road Loop | 10.24 km | Finish first over two laps | 2,200 CR |
| Buriganga Rush | 2.64 km | Finish within 110 seconds | 2,800 CR |
| Tejgaon Slide | 2.24 km | Earn 600 drift points and finish | 3,500 CR |
| Ramna Run | 4.16 km | Finish within 145 seconds | 4,500 CR |
| Dhaka Grand Tour | 10.72 km | Finish first | 6,000 CR |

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
| Repair and recover on a road or at the previous gate | R | Left bumper |
| Change division outside races | B | Pause menu |
| World map | M | View |
| Set a waypoint outside races | Click the map | — |
| Garage outside races | G | Pause menu |
| Controls and bindings | H | Pause menu |
| Pause, back or dismiss tour | Esc | Start or B |
| Navigate menu buttons and confirm | ↑ / ↓ and Enter, or click | D-pad up / down and A |

The game pauses when the window loses focus. In **Controls**, select a key and press a letter, number, Shift or Space. Esc cancels capture and remains a back key. Assigning a used key swaps the bindings where possible. Arrows stay available for driving. Use **Reset bindings** for the defaults. Use the pointer for settings sliders, dropdowns and map placement.

## Progress and saves

**Continue** appears after progress is saved. It restores the last free-roam position. **Free Roam** returns to your current city’s starting point with your garage and records intact. **New Game** asks before replacing an existing profile. Settings survive a new game.

Each city remembers your last position and discoveries. Credits, cars, upgrades, race unlocks and best times travel with you. Changing cities clears your waypoint.

The game uses the browser's localStorage key `shuto-eden.1` for the profile, garage, credits, records, discoveries, free-roam coordinates and preferences. Saving happens after purchases and results, periodically while driving, and when leaving free roam. Races, waypoints and the weather clock are session state. Storage can be tied to the file path or browser profile. Keep the same path and browser to retain progress. Private browsing, blocked storage and clearing site data can make progress temporary.

## Graphics and sound

Choose **Settings** to see the active graphics backend. Balanced is the default. Performance reduces resolution, animation radius and particle count. Cinematic adds bloom, approximate screen-space ambient occlusion, distance blur on the menu and garage, and a speed-dependent radial blur on the road. Use a lower render scale or turn off road reflections and shadow maps if driving is choppy. Window resolution follows the viewport with a device pixel ratio cap of 1.5. Fixed choices set a target vertical resolution before render scale and adaptation. Render size is capped at 4096 × 3072.

Weather cycles through clear, cloudy, light rain, heavy rain, thunderstorms and fog. Rain wets the road and changes grip. Under Dynamic, a weather stage lasts about 82 seconds and a full day lasts about 15 minutes of active play. Individual settings allow fixed weather and time. **Storm includes flashing lightning.** Choose Clear to avoid dynamic flashes.

If WebGPU initialization fails, the game attempts WebGL2. On graphics device loss it attempts a compatibility restart with reduced effects. Append `?gl=1` to the HTML file address to force WebGL2. If both backends are unavailable, enable browser graphics acceleration or try another desktop browser. Sound uses Web Audio and starts after user interaction. Check the speaker button and volume under Settings if silent.

## Original city gallery

<details>
<summary>Open the first edition’s night race, skyline and district tour</summary>

The car portraits above and the following captures come from the [original SHUTO EDEN build](https://github.com/Nazmul1005/shuto-eden/raw/b84c467326b273e106972e7f6e54dc6f6429fe19/dist/SHUTO-EDEN-source.zip). Extract that ZIP and open `dist/SHUTO-EDEN.html` to drive Neon Downtown and Eden Forest.

![Original SHUTO EDEN title above the shopping street](docs/showcase/shuto-eden.jpg)

| Neon Sprint | Above the rooftops |
| --- | --- |
| <picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/neon-sprint.jpg"><img src="docs/showcase/neon-sprint.webp" alt="Racing through neon reflections in the original city"></picture> | <picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/dragon.jpg"><img src="docs/showcase/dragon.webp" alt="An articulated mechanical dragon flies between glass towers"></picture> |
| [Street racing still](docs/showcase/neon-sprint.jpg) | [Dragon still](docs/showcase/dragon.jpg) |

![A red Raika at Glass Falls, the research labs, the cargo terminal and the sea bridge](docs/showcase/districts.jpg)

| Cockpit | Garage |
| --- | --- |
| ![Original city from the driver’s seat](docs/showcase/cockpit.jpg) | ![Custom paint in the original garage](docs/showcase/garage.jpg) |
| **World map** | **Race result** |
| ![Map of Neon Downtown](docs/showcase/map.jpg) | ![First place in Neon Sprint with a 1,500 CR payout](docs/showcase/finish.jpg) |

</details>

## Development and verification

[Download the source ZIP](https://github.com/Nazmul1005/shuto-eden/raw/refs/heads/main/dist/SHUTO-EDEN-source.zip) or clone this repository. The distributed HTML works without Node.js. To rebuild locally, use Node.js 22 or newer with npm. Development was tested with Node.js 24.12.0. Package installation and the initial Playwright browser installation require network access unless already cached.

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
