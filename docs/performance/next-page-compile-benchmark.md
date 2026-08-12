# Next Page Compile Benchmark

Date: 2026-08-12

## Baseline

The compile optimization tickets used these original baseline targets:

- Cold public/protected/admin route compile baseline: `17.6-19.3s`
- Meeting route-specific baseline: `8.3s`

## Final Static Checks

```text
pnpm --filter @repo/web typecheck
Result: passed
```

```text
pnpm --filter @repo/web lint
Result: passed with warnings
Warnings: 136 existing warnings, 0 errors
```

The lint warnings are broad pre-existing codebase warnings, primarily `no-explicit-any`,
React hook dependency warnings, unused variables, console statements, and several
Next image/link guidance warnings.

## Final Benchmark

The first NPC-8 benchmark was run concurrently with lint and produced outlier timings,
so the final acceptance benchmark was rerun alone.

```text
PAGE_COMPILE_BENCHMARK
{"route":"/","status":200,"seconds":13.524,"compileSeconds":12.2}
{"route":"/login","status":200,"seconds":2.619,"compileSeconds":2.3}
{"route":"/register","status":200,"seconds":1.213,"compileSeconds":1.128}
{"route":"/dashboard","status":307,"seconds":6.521,"compileSeconds":6.2}
{"route":"/admin","status":307,"seconds":1.826,"compileSeconds":1.479}
{"route":"/appointments/x/meeting","status":200,"seconds":7.547,"compileSeconds":7.3}
```

## Smoke Checks

- `/`: HTTP 200, public home rendered.
- `/login`: HTTP 200, auth route rendered. The response includes the expected
  Next client-side bailout marker for the development-only dynamic auth access
  panel.
- `/register`: HTTP 200, auth route rendered. The response includes the expected
  Next client-side bailout marker for the development-only dynamic auth access
  panel.
- `/dashboard`: HTTP 307 to `/` when unauthenticated, matching protected route
  behavior.
- `/appointments/x/meeting`: HTTP 200. Isolated dev-server smoke logged
  `GET /appointments/x/meeting 200`.

## Remaining Bottlenecks

- The public home route still loads large landing-page client chunks, including
  Mux and GSAP-backed modules. Those are below the original baseline but remain
  the largest public-route compile surface.
- Protected dashboard/admin routes still pull broad navigation, guided-tour,
  Hugeicons, and chart chunks. NPC-7 intentionally avoided a broad icon rewrite.
- Meeting remains below its route-specific baseline, but LiveKit-dependent
  meeting panels remain the main route-specific compile cost.
