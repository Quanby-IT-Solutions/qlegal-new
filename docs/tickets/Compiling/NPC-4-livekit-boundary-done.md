# [NPC-4] Move LiveKit Stage Behind A Smaller Client Boundary

**Epic:** `NPC`  
**Source:** Task 4 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** High  
**Dependencies:** `NPC-1`, `NPC-3`

## Problem

`appointment-meeting-content.tsx` directly imports `@livekit/components-react` and `@livekit/components-styles`. LiveKit is only needed when a meeting room actually connects, but the route currently pays that compile cost during the page compile.

## User Story

As a developer opening the meeting route in dev, I want LiveKit isolated behind a focused dynamic boundary so that the page shell can compile before LiveKit code is loaded.

## Acceptance Criteria

- Given `appointment-meeting-content.tsx`, then it no longer statically imports `@livekit/components-react` or `@livekit/components-styles`.
- Given the LiveKit room is needed, then `LiveKitRoomBoundary` dynamically loads and renders `LiveKitRoom`, `RoomAudioRenderer`, and `ConnectionStateToast`.
- Given a real meeting flow, then the LiveKit room still connects.
- Given `/appointments/x/meeting` is benchmarked after this change, then compile time improves or stays no worse than after `NPC-3`.
- Given `pnpm --filter @repo/web typecheck` runs, then it passes.

## Scope

Create:

- `apps/web/features/appointments/components/meeting/livekit-room-boundary.tsx`

Modify:

- `apps/web/features/appointments/components/appointment-meeting-content.tsx`

## Implementation Notes

Create `LiveKitRoomBoundary` as a `"use client"` component that owns:

- `@livekit/components-react`
- `@livekit/components-styles`
- `LiveKitRoom`
- `RoomAudioRenderer`
- `ConnectionStateToast`

In `appointment-meeting-content.tsx`, import the boundary with `next/dynamic`:

```tsx
const LiveKitRoomBoundary = dynamic(
	() => import("./meeting/livekit-room-boundary").then((mod) => mod.LiveKitRoomBoundary),
	{ ssr: false }
)
```

Replace the direct `LiveKitRoom` JSX block with `LiveKitRoomBoundary`, preserving the same `serverUrl`, `token`, and `onDisconnected` expressions.

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check:

- meeting page shell renders
- LiveKit connects in a real meeting flow
- audio renderer and connection toast still work

## Definition Of Done

- LiveKit imports are isolated to the boundary file.
- Meeting route behavior is preserved.
- Benchmark result is recorded.

