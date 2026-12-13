# NotarioPH Mobile Design System

This file is the authoritative visual and interaction contract for the Flutter application in `apps/mobile`. It is mobile-only and is extracted from `docs/design/notarioph-reference-assets/NotarioPH_Brand_and_Digital_Product_Style_Guide_v1.0.pdf`, the supplied reference boards, and the existing centralized Flutter theme and Q* component architecture. The PDF guide governs when a board or mockup conflicts with it. This is an existing-product extraction, so there is intentionally no greenfield research log.

## 1. Atmosphere & Identity

NotarioPH feels calm, lawyer-led, credible, human, and progressive. White and warm-gray operational surfaces keep legal work clear; navy establishes authority; royal blue marks actions and progress; red appears only as a restrained brand accent or an explicit error/destructive signal. Tropical imagery adds a sense of place only on campaign and entry surfaces, never inside the legal journey. The signature is **quiet legal confidence**: generous, readable single-column screens in which one clear next step sits within a restrained navy-and-blue trust frame.

### Product and brand hierarchy

1. **NotarioPH** is the permanent service and product identity.
2. **Real lawyers and notaries** provide legal authority. Names, roles, credentials, portraits, and institutional relationships must be genuine and approved.
3. **Campaign talent and the "From Siargao. Notarized." treatment** are temporary, optional awareness layers.
4. **QLegal attribution** is subordinate and quiet. It must never compete with NotarioPH or imply an unapproved provider relationship.

The permanent brand promise is "Legal confidence, wherever you are." "Same island. Bigger possibilities." and "Digital. Secure. Trusted." may be used only as approved brand copy through the localization catalogue. Interface copy is calm, direct, specific, and in sentence case. It tells the user what is happening, why it matters, and what to do next. It never blames the user, exposes raw error codes, uses vague status language, or embeds meaningful copy in imagery.

### Scope and implementation boundary

- This contract governs presentation only: Flutter theme tokens, Q* widgets, visual states, responsive composition, motion, accessibility presentation, and approved asset use.
- Backend, domain, data, security, session, payment, storage, and navigation behavior remain unchanged.
- The current four-tab navigation remains **Home, Documents, Notifications, Help**. Do not add, remove, rename, or reorder routes or tabs under this design-system work.
- Reference-board screens are **visual archetypes**, not authorization to add routes, features, claims, data, or workflow steps. Existing flows remain the source of truth.
- The app must work end to end without campaign content. Campaign expiry, denial, loading failure, or asset removal must not block, reorder, or resize the legal journey.
- Existing purple theme values and the current Quanby Legal `QBrandLockup` prove the architecture but are not NotarioPH visual authority. A later presentation-only implementation must remap those centralized tokens and assets to this contract without changing product behavior.

### Reference-board screen mapping

`docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png` is the composition contract for the existing mobile journey. Native launch maps to board screen 1; `WelcomeScreen` maps to the campaign intro on screen 2; `HowItWorksScreen` maps to the compact four-step welcome on screen 3; the existing home, request, identity, review, session, processing, completion, documents, notifications, settings, and about surfaces map in order to screens 4-16. Existing routes and domain behavior stay authoritative, but each mapped screen follows the board's hierarchy, density, action placement, and component anatomy.

At a standard phone width, entry copy sits in a protected white panel over full-bleed campaign photography; operational screens use a compact 24 dp page gutter, a 24-28 dp screen-heading range, 16 dp body copy, 10-14 dp component radii, and one 52-56 dp full-width primary action. Step lists are open rows with a numbered light-blue marker and no enclosing cards or decorative connector arrows. The dashboard places its compact campaign story before the primary action; document content follows below without a giant nested hero card.

## 2. Color

**Aligned to the NotarioPH web portal on 2026-12-14:** the app copies the web app's mobile view in its light theme. Near-white page (`#FAFBFC`; pure white fails the contrast check on text under a pinned button), white cards with a `#E6EAF2` hairline, `#EEF1F6` muted panels, and the portal blue `#2455CE` for primary buttons, active states and the accent. The portal's lighter `#2F6BFF` is not used because white text on it falls just under 4.5:1. Navy stays for headings and trust surfaces.

The shipped mobile appearance is light. A dark appearance is not approved by the supplied guide and must not be enabled or inferred without a separately reviewed palette.

### Core palette

| Role | Flutter token intent | Hex | Usage |
|---|---|---:|---|
| Authority navy | `brand.navy` / `ColorScheme.secondary` | `#0B2A68` | Screen headings, app bars, trust surfaces |
| Action royal blue | `brand.royalBlue` / `ColorScheme.primary` | `#2455CE` | Primary action fill, eyebrows, links, focus, active states, information |
| Restrained accent red | `brand.accentRed` | `#D71920` | Small brand accents and campaign strokes only; never routine body copy or generic decoration |
| Light blue | `surface.info` / `ColorScheme.primaryContainer` | `#E8F1FF` | Information panels, selected soft surfaces, focus halo |
| Warm gray | `surface.page` / `ColorScheme.surface` | `#EEF1F6` | Muted panels and segmented tracks; the page itself is `#FAFBFC` |
| Dark gray | `text.body` / `ColorScheme.onSurface` | `#3A3F4B` | Body copy and secondary interface copy |
| White | `surface.card` / `ColorScheme.surfaceContainerLowest` | `#FFFFFF` | Cards, forms, dialogs, high-clarity surfaces, text on approved dark fills |
| Campaign sand | `campaign.sand` | `#FFF7E6` | Optional campaign-only warmth; never an operational or semantic surface |

Aim for approximately 60% neutral surfaces, 20% navy, 12% royal blue, 6% light blue, and no more than 2% accent red on a typical brand/entry composition. Operational screens are more neutral and use red only for errors or destructive actions.

### Semantic and supporting tokens

Supporting values below are the named accessible counterparts required to implement the guide's states. They live only in the centralized theme; widgets consume semantic theme roles rather than importing color constants directly.

| Role | Flutter token intent | Hex | Pairing and use |
|---|---|---:|---|
| Success | `semantic.success` | `#15803D` | Completed, verified, paid; with icon and text |
| Success container | `semantic.successContainer` | `#ECFDF3` | Soft success status background; success foreground |
| Warning | `semantic.warning` | `#B45309` | Waiting, attention, unstable connectivity; with icon and text |
| Warning container | `semantic.warningContainer` | `#FFF7ED` | Soft warning status background; warning foreground |
| Error | `ColorScheme.error` | `#B42318` | Failed, invalid, destructive; not interchangeable with accent red |
| Error container | `ColorScheme.errorContainer` | `#FEF3F2` | Soft error background; error foreground |
| Information | `semantic.info` | `#2455CE` | Guidance, progress, explanation |
| Information container | `semantic.infoContainer` | `#E8F1FF` | Soft information background; information foreground |
| Text primary | `text.primary` | `#0B2A68` | Headings and trust-leading text on light surfaces |
| Text body | `text.body` | `#3A3F4B` | Body copy and control labels on light surfaces |
| Text secondary | `text.secondary` | `#3F4A5A` | Hints and secondary metadata; not primary instructions |
| Disabled foreground | `semantic.disabledForeground` | `#667085` | Disabled labels and icons, always paired with a reason |
| Disabled surface | `semantic.disabledSurface` | `#E4E7EC` | Disabled control fill |
| Border strong | `semantic.borderStrong` | `#64748B` | Resting input boundaries and meaningful control outlines |
| Border subtle | `semantic.borderSubtle` | `#E6EAF2` | Decorative dividers and quiet surface separation |
| Focus ring | `semantic.focusRing` | `#2455CE` | 2 dp visible focus boundary with light-blue outer halo where space permits |
| Scrim | `semantic.scrim` | `#0B2A68` at 56% opacity | Modal separation only; content remains on an opaque dialog surface |

### Color rules

- Use `ThemeData`, `ColorScheme`, and `QSemanticColors`; no raw color literals outside centralized theme files and this specification.
- Navy on white, royal blue on white, dark gray on white, success on white, and error on white meet or exceed WCAG AA for normal text. Every new pairing must be tested, not assumed.
- Body text requires at least 4.5:1 contrast; large text and meaningful non-text UI require at least 3:1.
- Color never carries state alone. Status always includes a distinct icon, a plain-text label, and the semantic color.
- Primary actions use royal blue at rest and navy when pressed. Focus uses a 2 dp royal-blue boundary; selection also changes shape, weight, icon fill, or border thickness.
- Accent red `#D71920` is not the error token. Error and destructive UI use `#B42318`.
- Text never sits directly over detailed tropical imagery. Use an opaque white protection panel or a controlled navy scrim that has passed contrast testing.
- Do not introduce gradients on operational/legal screens. A neutral image fallback may use a flat warm-gray/light-blue tonal transition only after it is tokenized and reviewed.

## 3. Typography

### Font family

- Primary UI family: **Montserrat**, the typeface of notario.ph.
- Required weights: Regular `400`, Medium `500`, SemiBold `600`, Bold `700`.
- Fallback order: `Montserrat`, `Inter`, `Noto Sans`, platform sans-serif. The fallback is resilience, not permission to ship without the approved family.
- Campaign-only script lettering may use Allura or an approved custom master only inside approved campaign artwork. Never use script for instructions, statuses, identity, consent, payment, signing, document review, live session, or buttons.
- Use no more than the UI family plus an approved campaign-art family. There is no mobile monospace or serif role in this system.

### Type scale

All sizes and line heights are logical Flutter units at 100% text scale. Flutter `TextScaler` must scale them; do not place text in fixed-height containers.

| Role | Size / line height | Weight | Material mapping | Usage |
|---|---:|---:|---|---|
| Display | `40 / 48` | `700` | `displayLarge` | Campaign or major entry statement only |
| Screen title | `32 / 40` | `700` | `headlineLarge` | Primary screen heading |
| Section title | `24 / 32` | `600` | `headlineMedium` | Major group within a screen |
| Card title | `18 / 26` | `600` | `titleMedium` | Card and list-row hierarchy |
| Body | `16 / 24` | `400` | `bodyMedium` | Default explanatory copy |
| Body emphasized | `16 / 24` | `600` | `bodyMedium` plus semantic emphasis | Important short statements, never full paragraphs |
| Label | `14 / 20` | `500` | `labelMedium` | Persistent field and metadata labels |
| Caption | `14 / 20` | `400` | `bodySmall` | Secondary information; absolute readable floor |
| Button | `16 / 20` | `600` | `labelLarge` | Action labels |
| Accessible reading body | `18 / 27` | `400` | existing `bodyLarge` | Senior-user primary reading lines where already used |

### Typography rules

- The guide scale above is authoritative for new presentation work. Preserve existing `bodyLarge` at `18 / 27` where it supports the app's senior-user accessibility stance; do not downsize it to achieve layout fit.
- Interface headings, labels, buttons, and statuses use sentence case. Uppercase is limited to short approved overlines or metadata and must not carry instructions.
- Readable text never uses a weight below `400` or a size below `14`.
- Body line height is at least 1.4 times the font size; the system uses 1.5 times for body roles.
- Prefer plain, concrete labels. Destructive actions name the verb and object, such as "Delete document", never "OK" or "Confirm".
- Long and localized strings wrap without ellipsis on primary content and controls. Do not shrink type, clip labels, or cap helper/error copy to one line.
- All product copy comes from the localization catalogue. Components do not hardcode visible copy, error strings, semantic labels, or status words.

## 4. Spacing & Layout

### Base unit and spacing scale

All spacing derives from a **4 dp base unit**. Use intent-named centralized tokens.

| Token intent | Value | Usage |
|---|---:|---|
| `space.1` | `4 dp` | Micro separation within one control; status icon to text |
| `space.2` | `8 dp` | Icon gap; minimum non-interactive space between adjacent controls |
| `space.3` | `12 dp` | Tight internal padding |
| `space.4` | `16 dp` | Standard inset; minimum separation around destructive actions |
| `space.5` | `20 dp` | Comfortable card inset only; not an inter-control rhythm step |
| `space.6` | `24 dp` | Page gutter, section spacing, generous component padding |
| `space.8` | `32 dp` | Major section separation |
| `space.10` | `40 dp` | Space before a screen's primary action or major transition |
| `space.12` | `48 dp` | Top-of-screen breathing room when safe area permits |

Default horizontal page gutter is `24 dp`. Vertical spacing between sections is `24-32 dp`. Adjacent interactive controls have at least `8 dp` of non-interactive separation; destructive controls have at least `16 dp` from another action.

### Sizing and shape

| Token intent | Value | Usage |
|---|---:|---|
| `size.targetMin` | `48 x 48 dp` | Minimum interactive target on all supported platforms |
| `size.action` | `52-56 dp` | Primary and secondary action height; content may grow at large text |
| `size.icon` | `24 x 24 dp` | Standard interface and navigation icon canvas |
| `stroke.icon` | `2 dp` | Rounded icon stroke, caps, and joins |
| `radius.control` | `10 dp` | Buttons, inputs, compact interactive tiles |
| `radius.card` | `18 dp` | Cards and information panels |
| `radius.dialog` | `24 dp` | Dialogs and modal sheets |
| `radius.pill` | `999 dp` | Status pills only; not a default button shape |

### Spatial model

- All legal and operational work uses one readable column. Multi-column interactive forms are prohibited.
- Retain the existing `AppLayout.maxContentWidth` cap of `560 dp` for forms and reading content. On wide devices, center this column rather than stretching fields and primary actions edge to edge.
- The screen or `QFormLayout` owns vertical scrolling. Nested cards and controls do not create competing vertical scroll regions.
- Primary form actions remain pinned above the keyboard and safe area. If the pinned region would exceed 60% of the usable viewport at extreme text scale, that region scrolls independently while the action stays reachable.
- Respect notches, system bars, rounded corners, display cutouts, keyboard insets, and the persistent support affordance.
- One question or decision and one clear primary action per screen. Secondary and tertiary actions must be visually lower weight.
- Avoid cards inside cards. Use spacing and tonal hierarchy before adding another container.

### Device and text-scale behavior

| Context | Composition rule |
|---|---|
| Narrow phone, below `360 dp` logical width | Keep the `24 dp` gutter unless it leaves less than `280 dp` for primary content; then use the tokenized `16 dp` compact gutter. One column, wrapping labels, full-width actions, horizontal scrolling only for the existing four-tab navigation when labels cannot fit. |
| Standard phone, `360-599 dp` | Use the `24 dp` gutter, `24-32 dp` section rhythm, full-width primary action, and one dominant illustration only where the guide permits it. |
| Tablet or landscape, `600 dp` and wider | Center a single readable column capped at `560 dp`. Do not turn legal tasks into a multi-column flow. Optional campaign/entry media may sit beside the capped content only if the legal action order and reading order remain linear. |
| 100% text | Apply the defined type scale and standard spacing. |
| 150% text | Reflow cards, fields, statuses, and action labels; allow intrinsic height and scrolling. Keep all controls and help reachable. |
| 200% text | Same content and action order; no clipping, ellipsis, hidden action, fixed-height copy box, or text reduction. Navigation may scroll horizontally. Dialog actions stack vertically with the safe action first. |

The in-app text-size control may continue to offer its existing 100%, 125%, 150%, 175%, and 200% steps and must never reduce an OS-selected scale. OS scales above 200% remain unclamped.

## 5. Components

All product screens compose the existing shared Q* layer. A worker extends the centralized theme or a Q* primitive first when a new visual need is genuinely reusable; one-off screen styling must not bypass the system. The existing component gallery remains the primitive state harness and must be updated by any later component implementation.

### QButton

- **Structure:** semantic Material button containing a localized text label, optional leading icon/art, and optional loading indicator; disabled reason renders directly below.
- **Variants:** `primary`, `secondary`, `tertiary`, `destructive`. Primary is full width by default and is limited to one per screen. Destructive is reached only through `QConfirmationDialog`.
- **Tokens:** navy fill and white label for primary; strong royal-blue outline for secondary; royal-blue label for tertiary; semantic error fill for destructive; `52-56 dp` action height, `48 dp` minimum target, `10 dp` radius, `24 dp` horizontal inset, `16/20 600` label.
- **States:** default; pressed keeps the portal blue fill with an immediate tactile ink response; focus uses a visible 2 dp focus ring; disabled uses named disabled tokens plus a plain-language reason; loading disables repeat activation and shows a calm spinner with a specific loading label. Error belongs to the surrounding flow, not an unexplained button tint. Empty is not applicable because a label is required.
- **Accessibility:** essential icons always accompany text; loading copy is announced; long labels wrap and grow the control; destructive labels name the exact action; analytics identifiers are stable tokens, never visible copy or personal data.
- **Motion:** pressed/focus feedback uses the micro token. Loading never delays cancellation or navigation behavior supplied by the flow.
- **Layout:** cluster inside a full-width action region; primary and secondary stack with at least `8 dp`, and destructive neighbors use at least `16 dp`.

### QCard

- **Structure:** one surface with tokenized padding around child content; an optional whole-card tap target requires a semantic label.
- **Variants:** `surface` maps to white, `tinted` maps to light blue or warm gray by meaning, and `hero` is restricted to approved campaign/entry or trust surfaces. Operational cards do not use decorative gradients.
- **Tokens:** `18 dp` radius, `20-24 dp` content inset, mixed tonal/border/shadow depth from Section 7.
- **States:** default; pressed/focus only when tappable, using Material ink plus a visible focus boundary; disabled/loading/empty/error are expressed by composed children rather than a generic card-wide state. An empty card is prohibited; use a purposeful `QIllustration` empty-state composition instead.
- **Accessibility:** tappable cards are one labelled button node and meet `48 dp`; non-interactive cards remain content containers; never hide several unrelated controls behind one card semantic label.
- **Motion:** no decorative entrance motion. A tappable card uses micro state feedback only.
- **Layout:** stack or cluster surface. Cards group one purpose and do not nest other surface cards without explicit design review.

### QTextField

- **Structure:** persistent localized label, input, then exactly one below-field message slot for helper, disabled reason, or error.
- **Variants:** single-line, secure, and intrinsically growing multi-line fields through the existing API. Placeholder text is supplementary, never the label.
- **Tokens:** white fill, `10 dp` radius, strong resting border, 2 dp royal-blue focus border, 2 dp error border, `16 dp` internal inset, `8 dp` label gap.
- **States:** default; focus strengthens and recolors the border; disabled uses named disabled tokens and requires an explanatory reason; error uses an error icon, plain-language message, and live-region announcement; loading is owned by the submitting action; empty is a valid input value and must not be styled as an error before validation. Preserve entered data after validation or network failure.
- **Accessibility:** visible label remains after entry; helper and error copy wrap; errors announce after submit and follow the pattern what happened, why it matters, what to do next; keyboard type, capitalization, autocorrect, autofill, and input action match the data contract.
- **Motion:** focus and error-state transitions use the micro token; no animated floating placeholder is required.
- **Layout:** vertical stack within `QFormLayout`; no fixed-height error or helper container.

### QNavBar

- **Structure:** safe-area bottom surface containing the existing four `QNavDestination` controls: Home, Documents, Notifications, Help.
- **Variants:** outline icon when inactive, filled icon when active. No icon-only or unlabeled variant exists.
- **Tokens:** white raised surface, 24 x 24 icon, label role, `48 dp` minimum destination target, `8 dp` neighbor separation, `10 dp` control radius.
- **States:** default/inactive; selected uses royal blue plus a filled icon and selected semantics; pressed uses Material ink feedback; focus has a visible ring; disabled/loading/empty/error are not destination states. A route-level error does not remove or recolor the navigation.
- **Accessibility:** label is required and announced with selected state; selection never relies on color alone; focus order follows visual order.
- **Motion:** tab feedback uses micro timing. Navigation transition follows Section 6 and must not change route behavior.
- **Layout:** horizontal cluster owned by the app shell. It uses intrinsic destination widths and scrolls horizontally at large text rather than clipping labels or adding a fifth route.

### QStatusBadge

- **Structure:** distinct status icon followed by a plain-text localized label on a soft semantic container.
- **Variants:** neutral, in progress/information, success, warning, error. Product copy must be specific, such as "Waiting for notary" or "Could not upload", not bare "Pending".
- **Tokens:** semantic foreground/container pair, `24 x 24` grammar scaled to the existing compact icon token where needed, `4-8 dp` internal gaps, pill radius.
- **States:** the badge represents a state rather than receiving press/focus; loading becomes a labelled in-progress/waiting badge; empty is replaced by explanatory empty-state content; errors use icon, text, and error color. Interactive status rows place the badge inside a separately labelled `QCard` or control.
- **Accessibility:** status is understandable in grayscale and by screen reader; important asynchronous changes are announced politely, with assertive announcements reserved for immediate safety/time constraints.
- **Motion:** a status update may fade over `300-500 ms`; reduced motion swaps this for an instant update plus announcement.
- **Layout:** inline cluster that grows vertically and wraps its label at 150-200% text scale.

### QFormLayout

- **Structure:** safe-area column with always-scrollable content and a separate pinned action region above keyboard and bottom insets.
- **Variants:** required primary action and optional lower-weight secondary action. There is no multi-column variant.
- **Tokens:** `24 dp` page gutter, `560 dp` content cap, `16 dp` action-region top inset, `8 dp` action separation, 60% maximum pinned-region fraction.
- **States:** default; keyboard open; long/error content; and 100-200% text reflow are first-class layout states. Loading/disabled behavior comes from its composed `QButton`; empty content is invalid because a form must explain its task.
- **Accessibility:** action remains discoverable and reachable without shrinking text; scroll interaction is consistent at every scale; logical focus proceeds through content, primary action, then secondary escape action.
- **Motion:** keyboard and system inset behavior follows the platform; do not add decorative form movement.
- **Layout:** single-column shell and vertical scroll owner for form screens.

### QConfirmationDialog

- **Structure:** explicit title, plain-language consequence, then vertically stacked safe and confirm actions.
- **Variants:** destructive by default; significant non-destructive confirmation uses a primary confirm action while retaining safe-action-first order.
- **Tokens:** white elevated surface, `24 dp` radius, `24 dp` inset, raised depth, `16 dp` destructive action separation.
- **States:** default; focus opens inside the modal and reaches the safe action first; destructive confirmation uses error tokens; loading must occur after dismissal in the owning flow, not trap the modal; failure returns to recoverable flow content. Empty title, consequence, or action label is invalid. Disabled confirmation requires an explicit reason through `QButton`.
- **Accessibility:** visible cancel action, labelled dismissible barrier, Escape/system back, scoped route semantics, and consequence copy. Barrier dismissal resolves safely to false.
- **Motion:** essential fade using the standard token; reduced motion uses a brief fade rather than spatial movement.
- **Layout:** modal stack; actions remain vertical at every text scale.

### QIcon

- **Structure:** monochrome SVG asset inheriting size and color from `IconTheme`, with an optional semantic label.
- **Variants:** platform icons for universal concepts; supplied product SVGs only when a domain concept has no honest platform equivalent. Navigation uses matched outline/filled pairs.
- **Tokens:** 24 x 24 grid, 2 dp rounded stroke, navy default, royal-blue active, semantic color only when the icon conveys status.
- **States:** default, active, disabled, focus/pressed only through the parent control. Loading, empty, and error are semantic icon choices, not animation modes.
- **Accessibility:** null semantic label means explicitly decorative; standalone meaningful icons require a localized label. Essential controls are never icon-only.
- **Motion:** icons do not spin, bounce, or pulse decoratively. A loading icon may rotate calmly only with explanatory text and reduced-motion handling.
- **Layout:** inline glyph within a labelled control; SVG is preferred, PNG only for platform fallback or preview.

### QIllustration

- **Structure:** fixed-color raster or approved vector subject rendered contained, never cropped, and classified as decorative or informative at the call site.
- **Variants:** card `64-96 dp`, empty state `120-180 dp`, hero `200-280 dp`; the existing `72/112/180 dp` sizes remain valid named points within those ranges.
- **States:** default; missing/loading reserves intrinsic space without exposing broken-image UI; empty-state illustration accompanies a heading, explanation, and next action; informative error art never replaces error text. Pressed/focus/disabled are not applicable because illustrations are not controls.
- **Accessibility:** decorative art is excluded; informative alt text explains what the image teaches, not merely what it depicts. One dominant illustration per screen.
- **Motion:** static by default. Any approved success animation has a static reduced-motion alternative and never carries the result alone.
- **Layout:** contained media block with a stable aspect ratio. Generic 3D assets remain decorative pending approval.

### QBrandLockup

- **Structure:** source asset rendered at intrinsic aspect ratio, without tint, crop, distortion, reconstruction, effects, or live-text substitution; semantics are explicitly informative or decorative.
- **Variants:** future official NotarioPH horizontal, mark-only, and reversed masters; campaign lockups are separate optional artwork and are not product identity variants.
- **States:** default on white/light blue; reversed only on an approved navy surface; loading/missing preserves layout and falls back to localized live text only when the official brand team explicitly approves that fallback. Pressed/focus/disabled/error are not applicable because the lockup is not a control.
- **Accessibility:** announce "NotarioPH" where identity is not already present; otherwise mark decorative. Maintain at least provisional 1x clear space, horizontal width at least 120 px, and mark size at least 32 px until official geometry supersedes these values.
- **Motion:** no logo animation except an approved `500-800 ms` splash surface transition; static under reduced motion.
- **Layout:** compact header lockup or mark on operational screens; larger treatments only on entry/campaign surfaces and always clear of safe-area edges.

**Release constraint:** the existing Flutter `QBrandLockup` currently renders supplied Quanby Legal raster assets. It must not be relabelled, recolored, or treated as a NotarioPH master. Section 8 records the missing official standalone NotarioPH logo master as release-blocking.

### State coverage matrix

| Primitive | Default | Pressed | Focus | Disabled | Loading | Empty | Error |
|---|---|---|---|---|---|---|---|
| `QButton` | Required | Required | Required | Reason required | Label required | Invalid | Flow-owned |
| `QCard` | Required | If tappable | If tappable | Child-owned | Child-owned | Use composed empty state | Child-owned |
| `QTextField` | Required | Platform input | Required | Reason required | Submit-owned | Valid until submit | Icon + text + live region |
| `QNavBar` | Required | Required | Required | Not used | Not used | Not used | Route-owned |
| `QStatusBadge` | Required | Not interactive | Not interactive | Not used | In-progress label | Replace with empty state | Icon + text + color |
| `QFormLayout` | Required | Child-owned | Logical order | Child-owned | Child-owned | Invalid | Reflow + preserve data |
| `QConfirmationDialog` | Required | Buttons | Safe action first | Reason if needed | Owning flow | Invalid | Recoverable consequence |
| `QIcon` | Required | Parent-owned | Parent-owned | Parent-owned | Labelled parent only | Semantic choice | Semantic choice |
| `QIllustration` | Required | Not interactive | Not interactive | Not used | Reserve space | Composed state | Never alone |
| `QBrandLockup` | Official master required | Not interactive | Not interactive | Not used | Reserve space | Localized approved fallback | Never redraw |

## 6. Motion & Interaction

Motion explains a state change, confirms an action, or preserves spatial context. It is never decorative filler and never delays input.

| Token | Duration | Flutter curve | Usage |
|---|---:|---|---|
| `motion.micro` | `150 ms` | `easeOutCubic` | Button press, focus, selection, inline state |
| `motion.screen` | `200 ms` | `easeInOut` | Screen fade or short slide; within the guide's 180-250 ms range |
| `motion.surface` | `300 ms` | enter `easeOutCubic`, exit `easeInCubic` | Dialog, sheet, or panel transition |
| `motion.status` | `300-500 ms` | `easeInOut` | Status update with accompanying announcement |
| `motion.splash` | `500-800 ms` | `easeOutCubic` | Approved logo/surface-only splash transition |
| `motion.success` | `700-1000 ms` | `easeOutCubic` | Optional success check, always paired with text |
| `motion.loadingLoop` | `2-4 s` | linear loop | Calm continuous loading indicator with explanatory copy |

### Interaction rules

- Use transform, opacity, and Flutter paint/compositor-safe state transitions. Do not animate layout dimensions, padding, or positions that force repeated reflow.
- Every interactive element exposes default, pressed, and visible focus states; disabled and loading states are defined when supported.
- Touch activation never depends on precision, hover, multi-finger gestures, dragging, or timing. Provide a tap alternative for gesture-only tasks where the domain permits it.
- Motion never communicates success, failure, selection, recording, waiting, or connectivity by itself.
- Respect the OS reduced-motion preference through the shared `MotionPolicy`. Remove non-essential movement, replace spatial transitions with a brief fade or instant state update, and keep a static result visible.
- Focus moves only for a real context change such as opening a dialog or moving to a confirmed step. Status announcements do not steal focus.
- Loading copy says what is happening. Long-running or connectivity-sensitive work preserves user data and offers the existing retry/cancel/support path rather than a silent indefinite spinner.
- One-tap support remains available from every route, including capture, liveness, signing, and live-session surfaces.

## 7. Depth & Surface

### Strategy: restrained mixed depth

NotarioPH uses tonal shift first, a border when a boundary or state must be understood, and a soft shadow only for true elevation. The material should feel clear and trustworthy, not glossy, glass-like, ornamental, or synthetic.

| Level | Token recipe | Usage |
|---|---|---|
| Level 0, base | Warm-gray page with white or light-blue tonal sections; optional 1 dp subtle border | Page groups, static panels, dividers |
| Level 1, card | White surface, optional 1 dp subtle border, navy-tinted shadow `0 1 2` at 4% | Resting cards and floating guidance where elevation clarifies grouping |
| Level 2, raised | White opaque surface, navy-tinted shadow `0 4 24` at 12%, scrim behind modal | Dialogs, sheets, bottom navigation |
| Meaningful boundary | 1 dp strong border; 2 dp when selected, focused, or invalid | Inputs, selected controls, focus, errors |

### Surface rules

- Do not combine every treatment. A card uses tonal shift, border, or shadow according to hierarchy; it does not automatically use all three.
- Shadows share one overhead light direction, carry navy rather than dirty black, and never imply clickability on static content.
- Operational/legal screens use white, warm gray, and light blue only. No glass, glow, bevel, noise, texture, decorative gradient, or detailed photography.
- Tropical photography is limited to approved campaign and brand-entry surfaces. It is prohibited on home operations, About/legal trust content, completion details, identity, consent, payment, signing, document review, and live-session screens.
- Detailed imagery never sits behind form fields, legal copy, status, or primary actions. Protect text with an opaque surface or approved navy scrim.
- Illustration subjects are legal-tech objects: white/clear forms, navy structure, royal-blue focus, and a restrained red accent. Do not depict cartoon authority figures, official seals, real ID data, or synthetic people presented as lawyers/notaries.

### Asset manifest and governance

| Supplied asset | Classification | Allowed use | Governance status |
|---|---|---|---|
| `NotarioPH_Brand_and_Digital_Product_Style_Guide_v1.0.pdf` and `.pptx` | Authoritative guide | Source for tokens, hierarchy, accessibility, and asset rules | PDF guide governs implementation; PPTX is a parallel source document |
| `NotarioPH_Final_Reference_Board.png` | AI-generated concept board | Visual archetypes for hierarchy, tone, component anatomy, and permitted image moments | Reference-only; raster screens, claims, portraits, logos, routes, and data are not production authorization |
| `NotarioPH_Brand_Quick_Reference.png` and duplicate `(1)` | Guide summary boards | Quick review aid | Reference-only summary; full guide overrides omissions |
| `ChatGPT Image Sep 11, 2026, 04_13_41 PM.png` | AI-generated icon/brand concept board | Icon categories and visual direction | Reference-only; embedded claims, slogans, roles, and logos require separate approval |
| `NotarioPH_Icons_PNG_SVG.zip` | Supplied 61-icon SVG master set plus PNG previews | Implementation candidate for approved domain icons; use SVG source, 24 x 24 grammar, and outline/filled navigation pairs | Actual SVG files exist in the zip, so they are not raster-reference-only. They still require visual, semantic, licensing, and brand approval before release; PNGs are previews/fallbacks |
| `NotarioPH_From_Siargao_Lockup_PNG_SVG.zip` | Campaign phrase lockup; SVG trace plus PNG variants | Optional, time-bounded campaign artwork on approved entry/campaign surfaces | Not the standalone NotarioPH identity logo. README calls it a working trace and requires replacement by the original client vector master when available |
| `ChatGPT Image Sep 11, 2026, 03_37_30 PM.png`, `03_37_34 PM.png`, `03_37_36 PM.png` | AI-generated or unverified tropical landscape concepts | Campaign/entry background candidates only | Reference-only until provenance, commercial rights, location truth, territory, channel, term, expiry, and fallback are approved; never claim the scene is Siargao without verification |
| `ChatGPT Image Sep 11, 2026, 04_41_50 PM (1).png` through `04_41_57 PM (10).png` | Generic AI-generated 3D legal-tech illustrations | Decorative concept candidates for approved entry, empty, guidance, or completion surfaces | Decorative and pending approval. They cannot substantiate security, identity verification, legal validity, delivery, or professional claims and must not carry informative meaning alone |
| Current `apps/mobile/assets/brand/quanby-legal-*` through `QBrandLockup` | Existing Flutter architecture asset | Architecture evidence and current legacy presentation only | Not a NotarioPH logo and not authorization to recreate one |

Asset owners must record source, version, approval owner/date, permitted surfaces, semantic classification, territory/channel, start/end term where relevant, rights evidence, fallback, and expiry behavior. No asset is imported from the boards by cropping or tracing. No synthetic portrait may be presented as a real professional, client, endorser, or credential holder. Legal-provider names, marks, credentials, and relationship language require verified source files and written approval.

## 8. Accessibility Constraints & Accepted Debt

### Personas and measurable constraints

| Persona | Needs and risks | Measurable constraint |
|---|---|---|
| First-time filer | May not understand electronic notarization, required evidence, or what happens next | One question/decision and one primary action per screen; persistent labels; each instruction states the next step; errors state what happened, why it matters, and what to do next; no entered data is lost after validation or recoverable network failure |
| Older or low-vision user | Needs larger reading text, strong contrast, calm pacing, and stable layout | Default body is at least `16/24`, with existing primary reading body at `18/27`; all screens pass at 100%, 150%, and 200% text scale without clipping, ellipsis, unreachable actions, or horizontal scrolling of primary content; body contrast at least 4.5:1 |
| Limited-dexterity user | Risks mis-taps, drag failure, and difficulty reaching small or adjacent controls | Every target is at least `48 x 48 dp`; controls have at least `8 dp` separation and destructive actions `16 dp`; no required action depends on hover, precision drag, multi-touch, or a short timeout; gesture tasks expose an equivalent tap path when permitted |
| Unstable-connectivity user | Risks duplicate submissions, lost work, ambiguous waiting, and campaign failure | Preserve form/document state; show a labelled warning or in-progress state; explain whether retry is safe; prevent repeat activation while submitting; keep support one tap away; campaign or remote-image failure never blocks or shifts the legal task |
| Screen-reader user | Needs unambiguous controls, ordered focus, state announcements, and quiet decorative media | Every essential icon has a localized label or adjacent text; decorative images are excluded; statuses expose icon meaning plus full text; focus order matches reading order; dialogs have three accessible exits; asynchronous material state changes are announced exactly once |

### Release constraints

- Target WCAG 2.2 AA as a release gate: 4.5:1 for normal text, 3:1 for large text and meaningful non-text UI, visible focus, complete keyboard/switch reachability, and reduced-motion support.
- Test every primitive and affected screen in the component gallery or equivalent harness at narrow phone, standard phone, and tablet/landscape widths, with 100%, 150%, and 200% text scale. Also preserve the existing no-clamp behavior for larger OS accessibility sizes.
- Test grayscale status recognition, focus order, screen-reader names/roles/states, keyboard-open form reachability, destructive-dialog escape paths, long localization strings, empty content, loading, recoverable errors, and image/campaign failure.
- Labels on essential icons are mandatory. Screen-reader output such as "button, button" is a release failure.
- No hardcoded user-visible copy, semantic labels, colors, spacing, type sizes, radii, shadows, or motion durations outside their centralized owners.
- Accessibility outranks aesthetic fidelity. Usability outranks style. The guide outranks concept-board pixels.

### Accepted debt and blockers

| ID | Severity / status | Item and location | Affected users | Why recorded | Owner / exit criterion |
|---|---|---|---|---|---|
| `MOB-DS-001` | **Release blocker, open; not accepted for release** | Missing official standalone NotarioPH horizontal, mark-only, and reversed vector logo masters for `QBrandLockup` | All users; especially low-vision users who need a crisp, legible identity | The supplied boards contain raster concepts. The lockup zip contains only the campaign phrase "From Siargao. Notarized." and explicitly describes its SVG as a working trace. Neither is the official standalone NotarioPH identity master. Cropping, tracing, typing, or inventing a logo is prohibited. | Brand owner supplies approved SVG/PDF masters, intrinsic geometry, clear-space rule, minimum size, variants, and written approval; implementation and visual/accessibility QA then pass before release |
| `MOB-DS-002` | Major implementation gap, open | Current centralized Flutter theme and gallery still use legacy purple/lavender values and several legacy radii/type roles | All mobile users | This task defines the authority but intentionally changes no Dart. Leaving the mismatch undocumented would let implementation workers treat legacy values as approved NotarioPH styling. | Mobile presentation owner remaps `core/theme` and Q* component themes to Sections 2-7, updates the gallery, and passes token, accessibility, widget, and visual QA gates without changing behavior |
| `MOB-DS-003` | Major implementation gap, open | Current `QBrandLockup` renders Quanby Legal raster identity assets | All users; screen-reader users receiving identity semantics | The widget architecture is reusable, but the asset and identity are not NotarioPH and may not be relabelled or recolored. | Exit only after `MOB-DS-001` is resolved and the presentation owner integrates approved masters at intrinsic ratio with correct semantics |
| `MOB-DS-004` | Pending approval, excluded from required flows | Generic 3D illustration raster set in `docs/design/notarioph-reference-assets` | Users who may infer security, legal validity, or identity claims; screen-reader users | The files are concept-quality and may imply verified identity, secure storage, legal approval, or guaranteed delivery. They are decorative only pending approval. | Brand/legal owner approves provenance, rights, subject meaning, surfaces, and alt/decorative classification; otherwise do not ship them |
| `MOB-DS-005` | Pending approval, non-blocking while platform icons remain available | Supplied 61-icon SVG pack | All users; screen-reader and low-vision users | Real SVG masters exist, but visual consistency, semantics, licensing, and claim implications are not yet recorded as approved. | Design owner approves the set, checks 24 x 24 / 2 dp consistency and outline/filled pairs, maps each icon to a localized meaning, and passes contrast/semantics QA |

New debt is added here when discovered, with severity, affected users, owner, and an objective exit. Critical accessibility failures and identity/legal-claim risks are blockers, not silently accepted debt.
