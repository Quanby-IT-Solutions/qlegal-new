# Homepage Hero and Why QLegal Design QA

- Source visual truth: user-provided image/text layout references in the conversation, plus `apps/web/public/about/qlegal1.jpg` through `qlegal9.jpg`
- Implementation: `apps/web/features/home/hero.tsx` and `apps/web/features/home/why-qlegal.tsx`
- Implementation screenshot: unavailable
- Intended viewport: responsive desktop and mobile homepage section
- Source pixels: reference screenshot 931 × 452; supplied content images 1024 × 1024 each
- Implementation pixels/CSS size/density: unavailable because no browser surface is connected
- State: default homepage, light theme, including the revised digital-economy hero message, the three-button hero CTA row, nine alternating Why QLegal story rows with entry transitions, and the closing gradient CTA
- Additional target: Talk to Sales header uses the compact QLegal logo lockup shown in the user-provided reference

## Full-view comparison evidence

Blocked. The in-app browser and Chrome browser surfaces were both unavailable, so the rendered homepage could not be opened or captured for a screenshot comparison.

## Focused-region comparison evidence

Blocked for the same reason. Code-level review confirms all nine supplied images are placed in separate responsive image/text rows with subtle entry transitions, but code inspection is not a substitute for rendered visual evidence.

## Findings

- No code-level P0/P1/P2 issue was found in the responsive structure, copy, image mapping, navigation anchor, gradient CTA, button destinations, or accessibility markup.
- Visual fidelity, final image cropping, typography wrapping, spacing rhythm, color balance, and responsive presentation remain unverified without a connected browser.

## Comparison history

- Initial visual comparison: blocked because no browser surface was available.
- No visual fixes or post-fix comparison could be performed.

## Automated verification scope

- Revised hero headline and three-part message, plus the `Why QLegal` anchor after `Talk to sales`
- Component content and all nine image paths
- One image/content pairing per story and per-row entry transitions
- Talk to Sales header QLegal branding and removal of the NotarioPH label
- Responsive stacked-to-two-column structure
- Navigation anchor and section placement
- Responsive gradient headline, notarization dialog trigger, and ENP application link
- TypeScript, ESLint, formatting, and focused tests

final result: blocked
