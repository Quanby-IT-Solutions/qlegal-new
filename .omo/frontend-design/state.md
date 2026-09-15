# NotarioPH mobile alignment state

## Current Objective

Align the existing Flutter mobile journey to `docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png` without changing backend or legal-flow behavior.

## Locked Decisions

- Preserve existing routes, callbacks, state handling, and four-tab shell.
- Use the reference board as the visual hierarchy and composition contract.
- Use the existing `apps/mobile/DESIGN.md`, shared Q* primitives, Plus Jakarta Sans, and supplied NotarioPH assets.
- Campaign photography is entry-only; operational screens remain clear and neutral.

## Design Brief

Primary users need a calm, legible, lawyer-led mobile journey with one obvious next action. The target is compact and approachable, with navy trust cues, royal-blue actions, restrained red accents, and Siargao campaign imagery only where the board shows it.

## Inclusive Personas

- Older or low-confidence mobile user: needs 48 dp targets, plain language, visible progress, and no clipped controls at 200% text.
- Screen-reader user: needs one semantic node per task/status and predictable action order.
- User on an unstable connection: must retain current recovery states without losing entered work.

## Adaptive Preferences

- Preserve 100-200% text reflow and the existing 310% guard rail.
- Preserve high-contrast and reduced-motion behavior.
- Keep all primary actions above keyboard and safe-area insets.

## Verification Matrix

- Targeted widget tests for entry, four-step welcome, dashboard, and shared primitives.
- Flutter analyze and design/accessibility gates.
- Fresh iPhone simulator captures plus reference-fidelity visual QA.

## Design Debt Register

- None accepted for this pass.

## Evidence Index

- Before: `.omo/evidence/notarioph-alignment/before/current-simulator.png`
- After: `.omo/evidence/notarioph-alignment/after/`
