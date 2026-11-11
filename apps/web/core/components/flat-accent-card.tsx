import type { ComponentProps } from "react"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SurfaceTone } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"

/**
 * Round-2 flat cards (QUA-511). Accent sits in a tinted tile, not a rail.
 * Light brand blue stays `--flat-btn` / `--brand-royal` (#2F6BFF). Dark mode
 * reads the fully-dark tokens on `.client-notarioph`.
 */
type HugeIcon = ComponentProps<typeof HugeiconsIcon>["icon"]

const toneIconClass: Record<SurfaceTone, string> = {
	navy: "text-[var(--flat-navy-ink)] bg-[color-mix(in_srgb,var(--flat-navy)_var(--flat-tint),var(--flat-surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-navy)_22%,transparent)]",
	teal: "text-[var(--flat-blue-ink)] bg-[color-mix(in_srgb,var(--flat-blue)_var(--flat-tint),var(--flat-surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-blue)_22%,transparent)]",
	crimson:
		"text-[var(--flat-red-ink)] bg-[color-mix(in_srgb,var(--flat-red)_var(--flat-tint),var(--flat-surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-red)_22%,transparent)]",
}

export const flatCardClass =
	"rounded-2xl border border-[var(--flat-border)] bg-[var(--flat-surface)] text-[var(--flat-text)] shadow-[var(--flat-shadow)]"

export const flatCardTitleClass =
	"text-[15px] leading-snug font-medium break-words text-[var(--flat-title)]"

export const flatCardBodyClass =
	"text-[13px] leading-relaxed font-normal break-words text-[var(--flat-muted)] [&_strong]:font-semibold [&_strong]:text-[var(--flat-text)]"

const focusRing =
	"focus-visible:ring-2 focus-visible:ring-[var(--flat-blue)] focus-visible:ring-offset-2 focus-visible:outline-none"

export function FlatCardIcon({
	icon,
	tone,
	size = "md",
}: {
	icon: HugeIcon
	tone: SurfaceTone
	size?: "sm" | "md"
}) {
	return (
		<span
			className={cn(
				"flex shrink-0 items-center justify-center",
				size === "sm" ? "size-[34px] rounded-[10px]" : "size-10 rounded-xl",
				toneIconClass[tone]
			)}
		>
			<HugeiconsIcon
				icon={icon}
				className={size === "sm" ? "size-[18px]" : "size-5"}
				strokeWidth={1.8}
				aria-hidden
			/>
		</span>
	)
}

export function FlatCardNumber({ value }: { value: number }) {
	return (
		<span
			className={cn(
				"flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
				"text-[var(--flat-blue-ink)]",
				"bg-[color-mix(in_srgb,var(--flat-blue)_var(--flat-tint),var(--flat-surface))]",
				"shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-blue)_28%,transparent)]"
			)}
		>
			{value}
		</span>
	)
}

export function flatCardButtonClass(kind: "primary" | "outline", className?: string) {
	const base = cn(
		"inline-flex h-auto min-h-10 items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[13px] font-medium shadow-none",
		focusRing
	)
	if (kind === "primary") {
		return cn(
			base,
			"border border-transparent bg-[var(--flat-btn)] text-white",
			"hover:bg-[color-mix(in_srgb,var(--flat-btn)_92%,black)] hover:text-white",
			className
		)
	}
	return cn(
		base,
		"border border-[var(--flat-border)] bg-[var(--flat-raised)] text-[var(--flat-text)]",
		"hover:bg-[color-mix(in_srgb,var(--flat-blue)_6%,var(--flat-raised))] hover:text-[var(--flat-text)]",
		className
	)
}

export function flatCardOptionClass(selected: boolean) {
	return cn(
		"flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
		selected
			? "border-[color-mix(in_srgb,var(--flat-blue)_var(--flat-ring),transparent)] bg-[color-mix(in_srgb,var(--flat-blue)_7%,var(--flat-surface))] shadow-[0_0_0_1px_color-mix(in_srgb,var(--flat-blue)_var(--flat-ring),transparent)]"
			: "border-[var(--flat-border)] bg-[var(--flat-surface)] hover:bg-[color-mix(in_srgb,var(--flat-blue)_5%,var(--flat-surface))]"
	)
}
