# NotarioPH Mobile Reference-Board Redesign

## Objective

Rebuild the presentation layer of `apps/mobile` so the working Flutter application—not a detached mockup—matches the visual quality, hierarchy, density, and interaction clarity of `docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png`. Preserve all existing routes, state transitions, accessibility behavior, data contracts, and backend integrations.

## Source of truth

The implementation follows these sources in priority order:

1. Existing route and domain behavior in `apps/mobile/lib`.
2. The interaction and accessibility contract in `apps/mobile/DESIGN.md`.
3. The reference board for visual hierarchy, component anatomy, content density, imagery, and composition.
4. The existing localization catalogue for visible product copy.

The reference board is visual direction, not permission to invent a new route, notary-selection backend, payment capability, or legal claim.

## Visual system

- Standard design viewport: `390 × 844` logical pixels.
- Page gutter: `24 dp`; compact gutter: `16 dp` below `360 dp` width.
- Page background: warm gray `#F5F7FA`; cards: white `#FFFFFF`; guidance: light blue `#E8F1FF`.
- Headings and trust surfaces: navy `#0E2D66`; primary actions: royal blue `#1E4DB7`; restrained brand accent: red `#E11D2E`.
- UI font: Plus Jakarta Sans. Script lettering remains embedded only in approved campaign artwork.
- Screen title: `28–32 dp`, bold; section title: `20–24 dp`, semibold; body: `16 dp`; metadata: `14 dp`; button: `16 dp`, semibold.
- Control radius: `12 dp`; card radius: `16 dp`; modal radius: `24 dp`.
- Primary action height: `56 dp`; minimum touch target: `48 × 48 dp`.
- One visually dominant primary action per screen.
- Operational screens use compact, information-rich layouts. Large decorative empty regions are prohibited unless they communicate a deliberate waiting or completion state.

## Shared component direction

### Page composition

`QFormLayout` and screen-owned scroll views must reserve enough bottom space that pinned actions never cover content. At `390 × 844`, the final content item must be fully readable above the action region. Longer screens remain naturally scrollable; exported frames show a coherent first viewport rather than stitched content.

### Buttons

Primary actions are royal-blue, full width, and 56 dp high. Secondary actions use a royal-blue outline on the page surface. Tertiary actions are text only. Disabled buttons keep legible labels and show a plain-language reason directly below.

### Cards and rows

Use white cards for independently actionable objects, light-blue panels for guidance, and open rows with dividers for sequential instructions. Avoid nested cards. List rows use a 48 dp leading visual, a clear title/status pair, and one trailing affordance.

### Inputs

Fields use a persistent label, white surface, strong neutral border, 12 dp radius, and 16 dp padding. Focus uses a 2 dp royal-blue border. OTP uses six visible boxes without an opaque text-field fill.

### Navigation

The existing four destinations remain Home, Documents, Notifications, and Help. Active state uses royal blue plus filled icon treatment. Settings remains reachable from Home.

## Screen-family requirements

### Campaign, onboarding, and authentication

- Welcome uses the full-bleed Siargao campaign image, protected logo/copy panel, one royal-blue primary action, and a lower-weight sign-in action.
- How It Works uses four compact open instruction rows matching the board’s welcome/onboarding density.
- Name, email, verification, identity, ID capture, liveness, and result screens share one progress/header grammar and keep every action/content block visible at `390 × 844`.
- Sign-in and OTP use compact top branding, clear input hierarchy, and no oversized blank zones.

### Home, documents, notifications, and help

- Home follows board screen 4: compact greeting, campaign story, primary notarization action, then recent work.
- Document list follows board screen 13: compact filters and information-dense rows.
- Document preview follows board screen 8: visible page preview when a raster exists; honest unavailable panel otherwise.
- Notifications follow board screen 14 with compact segmented filters and grouped readable entries.
- Help uses searchable/common topics and compact support actions without multi-screen-height empty gaps.

### Request, payment, invitation, and booking

- Upload follows board screen 5 with a large drop/upload target plus photo/file alternatives.
- Identity explanation follows board screen 6.
- Existing assignment behavior remains authoritative; do not add board screen 7’s notary selector unless the backend supports it.
- Review follows board screen 8 with document preview, page position, explicit acknowledgement, and one proceed action where existing behavior permits.
- Quote and payment screens use a clear fee summary, total emphasis, trust message, and one primary decision.
- Deep-link states use centered, compact cards rather than small components floating in an oversized blank frame.

### Session, signing, and delivery

- Lobby follows board screen 9 with notary/session summary, three concise readiness checks, and pinned Join Session/Reschedule actions that do not overlap checks.
- Live session follows board screen 10 with remote video as the dominant region, a self-view, secure-session header, and five labelled controls.
- Processing follows board screen 11 using a visible checklist/progress treatment.
- Completion follows board screen 12 with celebratory confirmation, view-document action, and secondary return action.
- Signature/review screens keep the entire signing surface and final action reachable without clipped controls.

### Settings, profile, about, and operational states

- Settings follows board screen 15: compact grouped rows, visible profile/verification summary, and no stitched mega-page composition.
- Appearance, language, notification, and privacy detail screens reuse the same row/card anatomy.
- About/trust surfaces follow board screen 16’s restrained legal-team presentation where the current product has corresponding content.
- Loading, offline, timeout, maintenance, security, and unavailable states occupy a full viewport with centered, purposeful content and a clear recovery action where one exists.

## Accessibility and localization

- Preserve the existing `100%`, `150%`, and `200%` snapshot contract.
- All interactive targets remain at least 48 dp.
- Primary copy and controls wrap without ellipsis.
- Color is never the only status signal.
- All visible product copy remains localized.
- Focus, screen-reader labels, reduced motion, bold text, and high contrast behavior must continue to pass existing tests.

## Export contract

- Export one PNG per registered route and meaningful in-route state.
- Each export is a fresh `390 × 844` logical frame at `2×` density (`780 × 1688` pixels).
- Filenames are ordered and descriptive.
- Do not use pseudo-localized captures in the delivery folder.
- Do not use component-only crops, stitched scroll captures, cached stale frames, or screenshot-backed fake UI.
- Final deliverables live in `notario screen/` and are regenerated only after the Flutter tests and visual QA pass.

## Success criteria

1. Existing navigation and domain tests remain green.
2. Shared design tokens and primitives drive the redesign; screens do not accumulate one-off color/spacing values.
3. The complete current workflow is visually coherent with the reference board.
4. No visible clipping, footer overlap, blank secure-field overlay, malformed row, or incomplete action occurs at `390 × 844`.
5. One consistent PNG exists for every delivered screen/state.
