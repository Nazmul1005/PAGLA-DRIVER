# Performance comparison

## Mobile image clarity

Mobile Automatic rendering now starts at up to 1.5× CSS density on devices
reporting two or fewer CPU cores or 2 GB or less memory, 2× on the standard
profile, and 2.5× on devices reporting at least eight cores and at least 6 GB
of memory (or no memory hint). Missing hints use the standard profile. These
are initial estimates, not measured GPU rankings. Actual DPR, a per-profile
pixel budget (720p, 1080p or 1440p), and frame-time adaptation bound the work.

At a 390 × 844 CSS viewport and 3× display DPR, the initial automatic buffers
are 585 × 1266, 780 × 1688 and 975 × 2110 respectively. The previous mobile
build began at 390 × 844 and could drop to 195 × 422. Automatic adaptation
now has a 2-second warmup, accepts stable 30 FPS, bottoms out at 40% of the
chosen size, and preserves at least CSS-pixel detail where the initial pixel
budget permits it. Stable fast frames gradually restore resolution. Explicit
render scale and fixed resolution settings remain available.

Maximum clarity holds the chosen resolution, up to 3× DPR within a 1440p
pixel budget. Battery saver starts at up to 1× DPR with a 720p budget. All
mobile modes enable MSAA and mipmapped texture anisotropy capped to the
graphics backend's supported limit (4× on the light profile, 8× otherwise).
Mobile Cinematic omits distance and speed blur. Fixed mobile resolutions
refer to the shorter viewport edge, preserving detail after rotation.

Run `npm run test:clarity` for simulated device profiles and exact render
dimensions, plus real browser checks of rotation, anti-aliasing, filtering,
clarity settings and saved preferences. Screenshots and dimensions are written
to `artifacts/clarity`. These checks run on the host GPU and do not measure
physical phone performance or establish a frame-rate guarantee.

## Mobile driving pauses

The January 1, 2027 comparison used Chromium 156 with WebGL2/Metal, an
844 × 390 CSS touch viewport, 2.75× display DPR, eight CPU cores and 4 GB
memory hints, and 6× CPU throttling. Each scenario ran for seven seconds
after 2.5 seconds of warmup. The driving scenarios hold the actual Accelerate
touch control. Both builds rendered at 1688 × 780; the baseline was `ed4c277`.

| Scenario | Baseline long tasks | Updated long tasks | Baseline longest frame | Updated longest frame |
| --- | ---: | ---: | ---: | ---: |
| Menu | 2 | 0 | 100 ms | 16.8 ms |
| Downtown driving | 9 | 0 | 100 ms | 16.8 ms |
| Metropolitan waypoint | 0 | 0 | 16.8 ms | 16.8 ms |
| Rain driving | 0 | 0 | 16.8 ms | 16.8 ms |

The downtown car covered about 183 m in both samples. Mean CPU time in
the render method fell from 10.22 ms to 6.55 ms. Matrix attributes share
graphics programs across scenery batch sizes, nearby offscreen streets
prepare before play, and fixed scenery avoids repeated matrix updates.
Input and physics now share the rendering frame, with at most eight mobile
physics steps after a stall. Automatic resolution can reach CSS-pixel detail
on an overloaded high-density phone, and unchanged dimensions leave the
drawing buffer alone. The comparison holds resolution fixed.

Run `npm run build`, then
`node scripts/perf.mjs --mobile --cpu 6 --duration 7000` to repeat the
comparison. Use `--scenario downtown-driving` for a single route, `--backend
gpu` for WebGPU, or `--profile` to save a Chrome CPU profile beside the JSON
report. Throttling runs on the host GPU; it does not reproduce a physical
Realme phone's GPU or establish a frame-rate guarantee.

## Desktop measurements

Measurements on January 1, 2027 used Chromium 156, WebGL2 with Metal on macOS,
a 1280 × 720 render size, Balanced quality and a 4× CPU slowdown through the
Chrome DevTools Protocol. Each scenario was sampled for six seconds after
2.5 seconds of warmup. A single browser ran the final comparison, with no
test suite running alongside it. The baseline is commit `f45663c`.

| Scenario | Baseline average FPS | Updated average FPS | Baseline HUD ms/frame | Updated HUD ms/frame |
| --- | ---: | ---: | ---: | ---: |
| Menu | 47.5 | 54.7 | 0.005 | 0.001 |
| Downtown free roam | 53.4 | 57.2 | 1.321 | 0.201 |
| Metropolitan waypoint | 59.8 | 59.8 | 1.411 | 0.666 |

Downtown HUD work decreased by about 85%. Its 95th percentile frame interval
decreased from 33.3 ms to 16.8 ms. A settled, fixed sky performed zero new
environment texture uploads in the two driving samples, compared with 16
uploads per sample in the baseline. Menu samples include initial traffic
shader compilation and the weather settling toward the selected rain stage.

The comparison keeps the render size fixed; it does not count a reduction in
image resolution as a rendering speedup. In normal play, automatic pixel
budgets also reduce excess work on high DPI and 4K displays, and scale adapts
to sustained load. The profiling tool uses `?debug=1&benchmark=1` to hold the
render size during comparisons. Pass `--adaptive` to measure normal adaptation.

CPU throttling is a repeatable stress test, not a measurement on a Windows
laptop or an emulation of its GPU. Hardware, browser, viewport and other
applications affect results. The menu can still incur initial shader
compilation pauses; these changes do not guarantee 60 FPS on every device.

Run `npm run perf -- --cpu 4 --output artifacts/performance/latest.json` to
record another sample. The JSON report includes frame distributions,
long tasks, method timings, texture uploads and the actual render dimensions.
