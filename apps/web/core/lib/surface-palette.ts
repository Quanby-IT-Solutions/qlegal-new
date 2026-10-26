/** Shared navy, teal, and crimson for the dashboard, transactions, and QChat surfaces. */
export type SurfaceTone = "navy" | "teal" | "crimson"

export const surfaceMark: Record<SurfaceTone, string> = {
	navy: "bg-[#384B70]/10 text-[#384B70] dark:bg-[#384B70]/40 dark:text-[#d7e0ef]",
	teal: "bg-[#507687]/15 text-[#507687] dark:bg-[#507687]/35 dark:text-[#d5e4ea]",
	crimson: "bg-[#B8001F]/10 text-[#B8001F] dark:bg-[#B8001F]/30 dark:text-[#ffc2cc]",
}

export const surfaceText: Record<SurfaceTone, string> = {
	navy: "text-[#384B70] dark:text-[#d7e0ef]",
	teal: "text-[#507687] dark:text-[#d5e4ea]",
	crimson: "text-[#B8001F] dark:text-[#ffc2cc]",
}

export const surfaceEdge: Record<SurfaceTone, string> = {
	navy: "border-t-[#384B70]",
	teal: "border-t-[#507687]",
	crimson: "border-t-[#B8001F]",
}

export const surfaceSolid: Record<SurfaceTone, string> = {
	navy: "bg-[#384B70] text-white",
	teal: "bg-[#507687] text-white",
	crimson: "bg-[#B8001F] text-white",
}
