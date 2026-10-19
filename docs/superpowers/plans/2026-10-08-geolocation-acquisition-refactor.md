# Geolocation Acquisition Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make lobby geolocation retry reliably by waiting for a fresh accurate browser fix instead of failing on the first low-accuracy position.

**Architecture:** Replace the one-shot `getCurrentPosition` lobby behavior with an acquisition-session model that starts a high-accuracy watch, tracks the best position seen, and resolves only when accuracy is acceptable or the acquisition window expires. Keep VPN checks and server verification unchanged; only refactor the browser GPS capture boundary that feeds them.

**Tech Stack:** Next.js 16 App Router, React 19 hooks, TypeScript, Vitest, Testing Library, browser Geolocation API, existing oRPC/TanStack Query location verification hooks.

**Spec:** User-reported behavior in this conversation: “Try again” currently does not recover accurate browser location unless users toggle Wi-Fi; browser-based app should avoid depending on Wi-Fi toggles by giving the OS/browser location provider time to refine accuracy.

## Global Constraints

- Do not change backend geofence, VPN, WebRTC, or proximity rules in this plan.
- Do not lower `NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M`; accuracy policy stays server/client-configured.
- Do not add new third-party geolocation libraries.
- Preserve the current liveness → VPN check → geolocation → server verify → WebRTC order.
- Keep browser geolocation requests behind `livenessVerified` and the quick VPN pass.
- Keep implementation in `apps/web`; no separate type-only files.
- Use direct imports; do not add app barrel files.
- Do not touch the unrelated untracked plan file `docs/superpowers/plans/2026-10-06-dynamic-better-auth-origin-plan.md`.

## Review Focus

- First browser fix is stale/low-accuracy, later watch fix is acceptable: lobby should verify using the later fix.
- No acceptable fix arrives before timeout: lobby should show `gps_accuracy_low` with best observed accuracy, not loop forever.
- Permission denied: lobby should show permission dialog immediately and must not start silent retries.
- Manual Try again after low accuracy: old watch must be cleared, old positions ignored, and a fresh acquisition must start.
- Component unmount/liveness reset: geolocation watch and timers must be cleaned up.

---

## File Structure

- Modify `apps/web/core/hooks/use-geolocation.ts`: expose an acquisition-oriented geolocation hook that watches immediately, tracks best accuracy, and reports lifecycle state.
- Modify `apps/web/core/hooks/use-geolocation.test.ts`: cover watch-first acquisition, best-position tracking, timeout, retry cleanup, and permission errors.
- Modify `apps/web/features/sessions/lib/progressive-geolocation.ts`: replace attempt-only options with acquisition option helpers and timeout constants.
- Modify `apps/web/features/sessions/lib/progressive-geolocation.test.ts`: pin the new acquisition options and timeout behavior.
- Modify `apps/web/features/sessions/components/lobby-location-blocker.tsx`: consume acquisition state, wait for acceptable accuracy, and submit only once per acquisition cycle.
- Create `apps/web/features/sessions/components/lobby-location-blocker.test.tsx`: isolate the lobby component with mocked geolocation/VPN/server hooks and test low-accuracy-to-good-accuracy behavior plus retry.
- Modify `apps/web/features/sessions/components/dialogs/location-error-dialog.tsx`: optionally render best observed accuracy copy when provided by the blocker.

## Task 1: Acquisition Hook

**Files:**
- Modify: `apps/web/core/hooks/use-geolocation.ts`
- Modify: `apps/web/core/hooks/use-geolocation.test.ts`

**Interfaces:**
- Consumes: Browser `navigator.geolocation.watchPosition`, `navigator.geolocation.clearWatch`.
- Produces:
  - `interface GeolocationAcquisitionOptions extends PositionOptions { targetAccuracyMeters?: number; acquisitionTimeoutMs?: number; cycle?: number }`
  - `interface GeolocationAcquisitionState { position: GeolocationPosition | null; bestPosition: GeolocationPosition | null; error: GeolocationPositionError | null; isLoading: boolean; isTimedOut: boolean; clearWatch: () => void }`
  - `function useGeolocation(options?: GeolocationAcquisitionOptions, enabled?: boolean): GeolocationAcquisitionState`
- Compatibility: keep the function name `useGeolocation` so existing imports do not move.

- [ ] **Step 1: Write failing tests for watch-first acquisition**

In `apps/web/core/hooks/use-geolocation.test.ts`, add:

```ts
it("starts watchPosition immediately and keeps the most accurate fix", async () => {
  let onSuccess: SuccessCallback | undefined
  watchPosition.mockImplementation((success: SuccessCallback) => {
    onSuccess = success
    return 42
  })

  const { result } = renderHook(() =>
    useGeolocation({ enableHighAccuracy: true, maximumAge: 0, timeout: 45_000, targetAccuracyMeters: 200 })
  )

  await flushMicrotasks()
  expect(getCurrentPosition).not.toHaveBeenCalled()
  expect(watchPosition).toHaveBeenCalledTimes(1)

  await act(async () => onSuccess?.(mockPosition(900)))
  expect(result.current.position?.coords.accuracy).toBe(900)
  expect(result.current.bestPosition?.coords.accuracy).toBe(900)

  await act(async () => onSuccess?.(mockPosition(120)))
  expect(result.current.position?.coords.accuracy).toBe(120)
  expect(result.current.bestPosition?.coords.accuracy).toBe(120)
})
```

- [ ] **Step 2: Write failing tests for timeout and cleanup**

Add tests:

```ts
it("marks acquisition timed out while retaining the best observed position", async () => {
  vi.useFakeTimers()
  let onSuccess: SuccessCallback | undefined
  watchPosition.mockImplementation((success: SuccessCallback) => {
    onSuccess = success
    return 42
  })

  const { result } = renderHook(() =>
    useGeolocation({ acquisitionTimeoutMs: 10_000, targetAccuracyMeters: 200 })
  )
  await act(async () => onSuccess?.(mockPosition(750)))
  await act(async () => vi.advanceTimersByTime(10_000))

  expect(result.current.isTimedOut).toBe(true)
  expect(result.current.bestPosition?.coords.accuracy).toBe(750)
  vi.useRealTimers()
})

it("clears the previous watch when cycle changes", async () => {
  const { rerender } = renderHook(({ cycle }) => useGeolocation({ cycle }), {
    initialProps: { cycle: 0 },
  })
  rerender({ cycle: 1 })
  expect(clearWatch).toHaveBeenCalledWith(42)
  expect(watchPosition).toHaveBeenCalledTimes(2)
})
```

- [ ] **Step 3: Implement `GeolocationAcquisitionOptions` and `GeolocationAcquisitionState`**

In `apps/web/core/hooks/use-geolocation.ts`, extend the existing options/state interfaces with the exact names from this task’s Interfaces block. Keep `position`, `error`, `isLoading`, and `clearWatch` backward-compatible.

- [ ] **Step 4: Replace one-shot start with immediate watch acquisition**

In `useGeolocation`, call `navigator.geolocation.watchPosition` directly when enabled. On every success:

- set `position` to the latest fix;
- set `bestPosition` only when there is no previous best or `pos.coords.accuracy < bestPosition.coords.accuracy`;
- clear `error`;
- keep the watch active until disabled/unmounted/cycle changes.

Use `options.cycle` in the effect dependency list to force manual retries.

- [ ] **Step 5: Add acquisition timeout**

In `useGeolocation`, when `acquisitionTimeoutMs` is provided, start a timer on acquisition start. When it fires, set `isTimedOut=true` and keep `bestPosition`. Clear the timer on cleanup.

- [ ] **Step 6: Preserve immediate hard errors**

In the watch error callback, set `error` when there is no successful fix yet. If a fix already exists, keep `bestPosition` and ignore transient watch errors.

- [ ] **Step 7: Run hook tests**

Run: `pnpm --filter web test -- core/hooks/use-geolocation.test.ts`

Expected: all `useGeolocation` tests pass.

- [ ] **Step 8: Commit**

```bash
git add apps/web/core/hooks/use-geolocation.ts apps/web/core/hooks/use-geolocation.test.ts
git commit -m "refactor: watch geolocation until accurate fix"
```

## Task 2: Progressive Geolocation Policy

**Files:**
- Modify: `apps/web/features/sessions/lib/progressive-geolocation.ts`
- Modify: `apps/web/features/sessions/lib/progressive-geolocation.test.ts`

**Interfaces:**
- Consumes: `GeolocationAcquisitionOptions` from `@/core/hooks/use-geolocation`.
- Produces:
  - `const GEO_ACQUISITION_TIMEOUT_MS = 45_000`
  - `function buildLobbyGeolocationOptions(input: { targetAccuracyMeters: number; timeoutMs: number; cycle: number }): GeolocationAcquisitionOptions`
  - Keep `locationStatusFromGeoErrorCode(errorCode: number)` unchanged.
  - Remove use of `GEO_PROGRESSIVE_MAX_ATTEMPTS`, `buildProgressiveGeolocationOptions`, and `shouldSilentRetryGeolocationError` from lobby code after Task 3.

- [ ] **Step 1: Write failing policy tests**

In `apps/web/features/sessions/lib/progressive-geolocation.test.ts`, replace the old option tests with:

```ts
it("builds high-accuracy no-cache acquisition options for lobby GPS", () => {
  expect(
    buildLobbyGeolocationOptions({ targetAccuracyMeters: 200, timeoutMs: 45_000, cycle: 3 })
  ).toEqual({
    enableHighAccuracy: true,
    timeout: 45_000,
    maximumAge: 0,
    targetAccuracyMeters: 200,
    acquisitionTimeoutMs: 45_000,
    cycle: 3,
  })
})
```

Keep the `locationStatusFromGeoErrorCode` tests.

- [ ] **Step 2: Implement `buildLobbyGeolocationOptions`**

In `progressive-geolocation.ts`, export `buildLobbyGeolocationOptions(input)` with the exact return shape from Step 1. Keep `GEO_TRANSIENT_ERROR_CODES` only if still used by tests or downstream code; otherwise remove it.

- [ ] **Step 3: Run policy tests**

Run: `pnpm --filter web test -- features/sessions/lib/progressive-geolocation.test.ts`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/features/sessions/lib/progressive-geolocation.ts apps/web/features/sessions/lib/progressive-geolocation.test.ts
git commit -m "refactor: define lobby geolocation acquisition options"
```

## Task 3: Lobby Location Gate Uses Best Accurate Fix

**Files:**
- Modify: `apps/web/features/sessions/components/lobby-location-blocker.tsx`
- Create: `apps/web/features/sessions/components/lobby-location-blocker.test.tsx`

**Interfaces:**
- Consumes:
  - `useGeolocation(options, enabled)` returns `position`, `bestPosition`, `error`, `isLoading`, `isTimedOut`.
  - `buildLobbyGeolocationOptions({ targetAccuracyMeters, timeoutMs, cycle })`.
  - `locationStatusFromGeoErrorCode(errorCode)`.
- Produces:
  - `LobbyLocationBlocker` waits for acceptable accuracy before calling `verifyLocation.mutate`.
  - Low-accuracy positions update status text but do not set `hasAttemptedVerification`.
  - Timeout creates `gps_accuracy_low` with `debugInfo.accuracyMeters` from `bestPosition` when present.

- [ ] **Step 1: Write failing component test for low-to-good accuracy**

Create `apps/web/features/sessions/components/lobby-location-blocker.test.tsx`. Mock:

- `@/core/hooks/use-geolocation`
- `@/features/sessions/api/location-verification.hooks`
- `@/core/hooks/use-webrtc-leak-detection`

Test:

```tsx
it("waits through a low-accuracy fix and verifies once accuracy becomes acceptable", async () => {
  mockUseQuickVpnCheckPassed()
  mockUseGeolocation
    .mockReturnValueOnce({ position: mockPosition(850), bestPosition: mockPosition(850), error: null, isLoading: false, isTimedOut: false, clearWatch: vi.fn() })
    .mockReturnValueOnce({ position: mockPosition(95), bestPosition: mockPosition(95), error: null, isLoading: false, isTimedOut: false, clearWatch: vi.fn() })

  render(<LobbyLocationBlocker appointmentId="apt-1" role="client" livenessVerified onVerifiedChange={vi.fn()} />)
  expect(verifyLocationMutate).not.toHaveBeenCalled()

  rerenderSameProps()
  expect(verifyLocationMutate).toHaveBeenCalledWith(
    expect.objectContaining({ accuracyMeters: 95 }),
    expect.any(Object)
  )
})
```

Use local helper functions for `mockPosition`, `mockUseQuickVpnCheckPassed`, and `rerenderSameProps`.

- [ ] **Step 2: Write failing component test for timeout with best low accuracy**

Add:

```tsx
it("shows gps_accuracy_low after acquisition timeout with best observed accuracy", async () => {
  mockUseQuickVpnCheckPassed()
  mockUseGeolocation.mockReturnValue({
    position: mockPosition(650),
    bestPosition: mockPosition(650),
    error: null,
    isLoading: false,
    isTimedOut: true,
    clearWatch: vi.fn(),
  })

  render(<LobbyLocationBlocker appointmentId="apt-1" role="client" livenessVerified onVerifiedChange={vi.fn()} />)

  expect(verifyLocationMutate).not.toHaveBeenCalled()
  expect(screen.getByText(/GPS Accuracy Too Low/i)).toBeInTheDocument()
  expect(screen.getByText(/650/i)).toBeInTheDocument()
})
```

- [ ] **Step 3: Write failing component test for manual retry**

Add:

```tsx
it("increments the geolocation cycle when retrying after low accuracy", async () => {
  mockUseQuickVpnCheckPassed()
  mockUseGeolocation.mockReturnValue({
    position: mockPosition(650),
    bestPosition: mockPosition(650),
    error: null,
    isLoading: false,
    isTimedOut: true,
    clearWatch: vi.fn(),
  })

  render(<LobbyLocationBlocker appointmentId="apt-1" role="client" livenessVerified onVerifiedChange={vi.fn()} />)
  await userEvent.click(screen.getByRole("button", { name: /try again/i }))

  expect(mockUseGeolocation).toHaveBeenLastCalledWith(
    expect.objectContaining({ cycle: 1 }),
    true
  )
})
```

- [ ] **Step 4: Replace progressive attempt state with acquisition cycle**

In `lobby-location-blocker.tsx`:

- remove `geoAttempt`;
- keep `geoCycle`;
- call `buildLobbyGeolocationOptions({ targetAccuracyMeters: maxGpsAccuracyMeters, timeoutMs: geolocationTimeoutMs, cycle: geoCycle })`;
- destructure `bestPosition` and `isTimedOut` from `useGeolocation`.

- [ ] **Step 5: Change low-accuracy handling to wait**

In the Step 3 effect:

- if `position.coords.accuracy > maxGpsAccuracyMeters` and `!isTimedOut`, keep `locationStatus` as `"checking_location"` and return without setting `hasAttemptedVerification`;
- if `position.coords.accuracy <= maxGpsAccuracyMeters`, set `hasAttemptedVerification=true`, set status `"verifying"`, and call `verifyLocation.mutate` with that position.

- [ ] **Step 6: Add timeout failure using best observed position**

Add an effect or branch that runs when `isTimedOut && !hasAttemptedVerification`. It should set:

```ts
setLocationStatus("error")
setVerificationResult({
  allowed: false,
  reason: "gps_accuracy_low",
  debugInfo: {
    errorCode: "GPS_ACCURACY_LOW",
    errorMessage: bestPosition
      ? `Best GPS accuracy is ${bestPosition.coords.accuracy.toFixed(1)}m, above the ${maxGpsAccuracyMeters}m threshold`
      : "No GPS fix arrived before the acquisition timeout",
    userMessage: "Your GPS signal is too weak to verify location accurately.",
    suggestedAction: "Move outdoors, wait for stronger signal, then retry.",
    timestamp: new Date().toISOString(),
    ...(bestPosition ? { accuracyMeters: bestPosition.coords.accuracy } : {}),
  },
})
setHasAttemptedVerification(true)
```

- [ ] **Step 7: Preserve permission and unavailable errors**

Keep the `geoError` handler, but remove silent progressive retry logic. For any `geoError` before a successful acceptable verification, set status with `locationStatusFromGeoErrorCode(geoError.code)` and mark attempted, except ignore transient watch errors when `bestPosition` exists and acquisition is still active.

- [ ] **Step 8: Update retry**

In `retryVerification`, reset `hasAttemptedVerification`, `verificationResult`, `vpnInfo`, `expectedIp`, `isClientValidationPending`, `handledGeoErrorRef`, and increment `geoCycle`. Do not reset to an attempt counter.

- [ ] **Step 9: Run lobby tests**

Run: `pnpm --filter web test -- features/sessions/components/lobby-location-blocker.test.tsx`

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add apps/web/features/sessions/components/lobby-location-blocker.tsx apps/web/features/sessions/components/lobby-location-blocker.test.tsx
git commit -m "fix: wait for accurate lobby geolocation"
```

## Task 4: User Feedback During Accuracy Acquisition

**Files:**
- Modify: `apps/web/features/sessions/components/lobby-location-blocker.tsx`
- Modify: `apps/web/features/sessions/components/dialogs/location-error-dialog.tsx`
- Test: `apps/web/features/sessions/components/lobby-location-blocker.test.tsx`

**Interfaces:**
- Consumes: `bestPosition`, `maxGpsAccuracyMeters`, `isTimedOut`.
- Produces:
  - Status label shows best observed accuracy while waiting.
  - Timeout dialog shows best observed accuracy and asks user to move/stand near a window instead of toggling Wi-Fi.

- [ ] **Step 1: Write failing status-copy test**

In `lobby-location-blocker.test.tsx`, add:

```tsx
it("shows best observed accuracy while waiting for a better fix", () => {
  mockUseQuickVpnCheckPassed()
  mockUseGeolocation.mockReturnValue({
    position: mockPosition(430),
    bestPosition: mockPosition(430),
    error: null,
    isLoading: false,
    isTimedOut: false,
    clearWatch: vi.fn(),
  })

  render(<LobbyLocationBlocker appointmentId="apt-1" role="client" livenessVerified onVerifiedChange={vi.fn()} />)
  expect(screen.getByText(/Accuracy improving/i)).toHaveTextContent("430")
})
```

- [ ] **Step 2: Implement status label copy**

In `lobby-location-blocker.tsx`, when `locationStatus === "checking_location"` and `bestPosition?.coords.accuracy` exists and exceeds `maxGpsAccuracyMeters`, set:

```ts
statusLabel = `Accuracy improving: ${bestPosition.coords.accuracy.toFixed(0)}m. Need ${maxGpsAccuracyMeters.toFixed(0)}m or better.`
```

- [ ] **Step 3: Update dialog copy for `gps_accuracy_low`**

In `location-error-dialog.tsx`, change the `gps_accuracy_low.description` to:

`"Your device has not produced an accurate enough location yet. Move outdoors or near a window, keep this page open for a few seconds, then try again."`

- [ ] **Step 4: Run focused tests**

Run:

```bash
pnpm --filter web test -- features/sessions/components/lobby-location-blocker.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/sessions/components/lobby-location-blocker.tsx apps/web/features/sessions/components/dialogs/location-error-dialog.tsx apps/web/features/sessions/components/lobby-location-blocker.test.tsx
git commit -m "feat: show live GPS accuracy feedback"
```

## Task 5: Integration Verification

**Files:**
- No source edits expected.

**Interfaces:**
- Consumes all prior task outputs.
- Produces branch-level confidence that the lobby still gates correctly.

- [ ] **Step 1: Run all geolocation/session focused tests**

Run:

```bash
pnpm --filter web test -- core/hooks/use-geolocation.test.ts features/sessions/lib/progressive-geolocation.test.ts features/sessions/components/lobby-location-blocker.test.tsx
```

Expected: PASS.

- [ ] **Step 2: Run typecheck for web**

Run:

```bash
pnpm --filter web typecheck
```

Expected: PASS.

- [ ] **Step 3: Manual QA on a mobile browser**

Use staging or local HTTPS. Steps:

1. Start a lobby flow that reaches location verification.
2. Confirm card shows VPN check before the browser location prompt.
3. Allow location.
4. If accuracy is initially poor, keep the page open and confirm the text updates with best observed accuracy.
5. Confirm the backend verification happens once accuracy crosses `NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M`.
6. Force a timeout condition if possible and confirm Try again restarts acquisition without refreshing the page.

- [ ] **Step 4: Commit test-only adjustments if needed**

If Task 5 required test fixture-only fixes:

```bash
git add <changed test files>
git commit -m "test: cover lobby geolocation acquisition"
```

## Self-Review

- Spec coverage: The plan addresses the reported failure mode by avoiding first-fix low-accuracy failure, making Try again start a clean acquisition, and preserving the existing compliance gates.
- Step scan: Each task has explicit files, signatures, test names, commands, and commit points.
- Type consistency: `useGeolocation` remains the hook name; new `bestPosition` and `isTimedOut` are consumed by the lobby task exactly as produced in Task 1.
- Review Focus: All five review-focus failure modes have tests assigned in Tasks 1, 3, or 4.
- Proportion: The plan is longer than the initial report because it specifies a multi-step refactor with tests, but it avoids full implementation bodies except where exact copy/state shape is required.
