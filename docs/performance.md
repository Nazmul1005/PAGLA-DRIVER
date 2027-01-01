# Performance comparison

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
