/**
 * Hover and keyboard-focus states for the controls in the in-house eKYC (KYC capture) dialog and its
 * subcomponents. The shared Button's default variant only changes colour on hover when it renders an
 * <a> ([a]:hover:bg-primary/80), so real <button> elements get no hover feedback without these.
 * Disabled buttons show the not-allowed cursor and keep their normal colour on hover.
 */
const KYC_DISABLED = "disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50"

/** Solid (default variant) buttons: darker primary on hover, ring on keyboard focus. */
export const KYC_BTN = `cursor-pointer hover:bg-primary/90 focus-visible:ring-ring/50 focus-visible:ring-3 ${KYC_DISABLED} disabled:hover:bg-primary`

/** Outline buttons: muted background on hover. */
export const KYC_BTN_OUTLINE = `cursor-pointer hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 focus-visible:ring-3 ${KYC_DISABLED} disabled:hover:bg-background dark:disabled:hover:bg-input/30`

/** Ghost buttons (e.g. "Use this photo anyway"). */
export const KYC_BTN_GHOST = `cursor-pointer hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 focus-visible:ring-3 ${KYC_DISABLED} disabled:hover:bg-transparent`

/** Text links rendered as buttons (e.g. "Continue on your phone"): colour change and thicker underline on hover. */
export const KYC_LINK =
	"text-primary cursor-pointer text-left font-medium underline underline-offset-2 transition-colors hover:text-primary/70 hover:decoration-2 focus-visible:ring-ring/50 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"

/** Upload drop area (label wrapping the hidden file input). */
export const KYC_UPLOAD =
	"hover:bg-muted hover:border-primary focus-within:border-primary focus-within:ring-ring/50 flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed p-6 text-center text-sm transition-colors focus-within:ring-3"

/** Selects (ID type, camera). */
export const KYC_SELECT =
	"bg-background hover:border-primary/60 focus-visible:border-ring focus-visible:ring-ring/50 cursor-pointer rounded-md border transition-colors focus-visible:ring-3 focus-visible:outline-none"
