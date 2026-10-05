/** Shared smooth hover treatment for landing interactive cards. */
export const landingCardHoverClassName = [
	"shadow-sm will-change-transform",
	"transition-[transform,box-shadow,border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
	"hover:-translate-y-0.5 hover:border-[var(--brand-royal)]/30 hover:bg-white hover:shadow-[0_10px_28px_-12px_rgba(3,70,180,0.28)]",
	"dark:hover:bg-[var(--brand-midnight-elevated)] dark:hover:shadow-[0_10px_28px_-12px_rgba(91,141,255,0.22)]",
].join(" ")
