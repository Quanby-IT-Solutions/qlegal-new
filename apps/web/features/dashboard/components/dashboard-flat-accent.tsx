"use client"

import type { Route } from "next"
import Link from "next/link"
import { ArrowRight01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SurfaceTone } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"

/**
 * Approved v2 flat-accent chrome for the client and ENP overview cards.
 *
 * Accent is carried by a tinted tile, a tinted chevron, and label dots.
 * Classic navy/teal/crimson surfaces stay flat: white (the theme card), a
 * hairline border, and a light shadow. No top rule, no left rail, no
 * gradient, no glow. The client overview stats opt into tinted
 * `ClientStatTone` surfaces; ENP and other navy/teal/crimson users are
 * unchanged.
 *
 * `--flat-accent` is one of the brand tokens (`--brand-navy` #0B2A68,
 * `--brand-royal` #2F6BFF, `--brand-red` #D71920). A few mixes are darker
 * than the mockup's pale washes so icon, button, and dot contrast stays
 * at WCAG AA. Success green is #006b45 for the same reason (#00a36f on
 * the mint pill is about 2.9:1).
 *
 * Dark mode swaps the glyph to the lifted ink (`--flat-*-ink`) and mixes
 * the tile over the card instead of white, so these tiles stay fully dark.
 * Light classes are unchanged. Dark primary fills use `--flat-btn`
 * (#2F63E8 on NotarioPH). Dark ok/dim dots clear 3:1 on #0A1C3D.
 */
export type ClientStatTone = "action" | "documents" | "appointments" | "recordings"

export function isClientStatTone(
	tone: SurfaceTone | ClientStatTone
): tone is ClientStatTone {
	return (
		tone === "action" ||
		tone === "documents" ||
		tone === "appointments" ||
		tone === "recordings"
	)
}

/** Opt-in tinted surfaces for the client overview stats only. */
const clientStatClass: Record<ClientStatTone, string> = {
	action:
		"[--flat-accent:#B42323] dark:[--flat-accent-ink:#F28B8B] dark:[--flat-surface:#3A1E2B] bg-[#FDEEEE] border-[color-mix(in_srgb,#B42323_14%,#FDEEEE)] hover:bg-[#FDEEEE] dark:bg-[#3A1E2B] dark:border-[color-mix(in_srgb,#F28B8B_18%,#3A1E2B)] dark:hover:bg-[#3A1E2B]",
	documents:
		"[--flat-accent:#1F4FB8] dark:[--flat-accent-ink:#8FB4F5] dark:[--flat-surface:#182D5E] bg-[#EDF3FE] border-[color-mix(in_srgb,#1F4FB8_14%,#EDF3FE)] hover:bg-[#EDF3FE] dark:bg-[#182D5E] dark:border-[color-mix(in_srgb,#8FB4F5_18%,#182D5E)] dark:hover:bg-[#182D5E]",
	appointments:
		"[--flat-accent:#5A3A9E] dark:[--flat-accent-ink:#B9A5F0] dark:[--flat-surface:#261F55] bg-[#F3EFFB] border-[color-mix(in_srgb,#5A3A9E_14%,#F3EFFB)] hover:bg-[#F3EFFB] dark:bg-[#261F55] dark:border-[color-mix(in_srgb,#B9A5F0_18%,#261F55)] dark:hover:bg-[#261F55]",
	recordings:
		"[--flat-accent:#1C6E64] dark:[--flat-accent-ink:#7FD4C8] dark:[--flat-surface:#133A47] bg-[#EAF6F4] border-[color-mix(in_srgb,#1C6E64_14%,#EAF6F4)] hover:bg-[#EAF6F4] dark:bg-[#133A47] dark:border-[color-mix(in_srgb,#7FD4C8_18%,#133A47)] dark:hover:bg-[#133A47]",
}

const toneClass: Record<SurfaceTone, string> = {
	navy: "[--flat-accent:var(--brand-navy,#0b2a68)] dark:[--flat-accent-ink:var(--flat-navy,#8fb0ff)]",
	teal: "[--flat-accent:var(--brand-royal,#2f6bff)] dark:[--flat-accent-ink:var(--flat-blue,#7aa2ff)]",
	crimson:
		"[--flat-accent:var(--brand-red,#d71920)] dark:[--flat-accent-ink:var(--flat-red,#ff7a7f)]",
}

const focusRing =
	"focus-visible:ring-2 focus-visible:ring-[var(--flat-accent,var(--brand-royal,#2f6bff))] focus-visible:ring-offset-2 focus-visible:outline-none"

export const flatAccentSurfaceClass = cn(
	"border-border bg-card text-card-foreground rounded-[18px] border shadow-[0_1px_2px_rgba(15,27,51,0.04)]"
)

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]

export function FlatAccentIcon({ icon, size = "md" }: { icon: HugeIcon; size?: "md" | "lg" }) {
	return (
		<span
			className={cn(
				"flex shrink-0 items-center justify-center text-[var(--flat-accent)]",
				"dark:text-[var(--flat-accent-ink,var(--flat-accent))]",
				"bg-[color-mix(in_srgb,var(--flat-accent)_11%,white)]",
				"dark:bg-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_16%,var(--flat-surface,#0a1c3d))]",
				"shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-accent)_18%,transparent)]",
				"dark:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_22%,transparent)]",
				size === "lg" ? "size-[52px] rounded-[15px]" : "size-11 rounded-[13px]"
			)}
		>
			<HugeiconsIcon
				icon={icon}
				className={size === "lg" ? "size-[26px]" : "size-[22px]"}
				strokeWidth={2}
				aria-hidden
			/>
		</span>
	)
}

function FlatAccentChevron() {
	return (
		<span
			className={cn(
				"ml-auto flex size-[30px] shrink-0 items-center justify-center rounded-full text-[var(--flat-accent)]",
				"dark:text-[var(--flat-accent-ink,var(--flat-accent))]",
				"border border-[color-mix(in_srgb,var(--flat-accent)_16%,transparent)]",
				"dark:border-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_28%,transparent)]",
				"bg-[color-mix(in_srgb,var(--flat-accent)_8%,white)]",
				"dark:bg-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_16%,var(--flat-surface,#0a1c3d))]"
			)}
		>
			<HugeiconsIcon icon={ArrowRight01Icon} className="size-[15px]" strokeWidth={2} aria-hidden />
		</span>
	)
}

export function FlatAccentStat({
	href,
	icon,
	tone,
	label,
	value,
	valueColor,
	valueSize = "default",
	children,
}: {
	href: Route
	icon: HugeIcon
	tone: SurfaceTone | ClientStatTone
	label: string
	value: React.ReactNode
	/** `red` is brand-red on classic tones. Tinted client cards use `tone` ink, or `red` for a pending Action Required count. */
	valueColor?: "ink" | "red" | "tone"
	valueSize?: "default" | "money"
	children: React.ReactNode
}) {
	const tinted = isClientStatTone(tone)
	const resolvedValueColor = valueColor ?? (tinted ? "tone" : "ink")
	return (
		<Link
			href={href}
			className={cn(
				flatAccentSurfaceClass,
				tinted ? clientStatClass[tone] : toneClass[tone],
				focusRing,
				"flex h-full min-h-[188px] min-w-0 flex-col p-[22px] transition-shadow",
				"hover:shadow-[0_2px_6px_rgba(15,27,51,0.06)]",
				!tinted && "hover:bg-card"
			)}
		>
			<div className="flex items-center gap-3">
				<FlatAccentIcon icon={icon} />
				<span className="text-muted-foreground min-w-0 flex-1 text-[13px] leading-snug font-medium break-words">
					{label}
				</span>
				<FlatAccentChevron />
			</div>
			<p
				className={cn(
					"mt-5 mb-3.5 leading-none font-semibold tracking-[-0.6px] break-words tabular-nums",
					valueSize === "money" ? "text-[28px] sm:text-[30px]" : "text-[32px] sm:text-[34px]",
					resolvedValueColor === "ink"
						? "text-foreground"
						: tinted || resolvedValueColor === "tone"
							? "text-[var(--flat-accent)] dark:text-[var(--flat-accent-ink,var(--flat-accent))]"
							: "text-[var(--brand-red,#d71920)] dark:text-[color-mix(in_srgb,var(--brand-red,#d71920)_62%,white)]"
				)}
			>
				{value}
			</p>
			<div className="mt-auto min-w-0">{children}</div>
		</Link>
	)
}

export function FlatAccentChip({
	count,
	dot = "accent",
	children,
}: {
	count: number | string
	dot?: "accent" | "ok" | "dim"
	children: React.ReactNode
}) {
	return (
		<span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--flat-accent)_6%,#f4f6fa)] px-2.5 py-1 text-[11.5px] leading-none font-normal text-[#3a4256] dark:bg-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_16%,var(--flat-surface,#0a1c3d))] dark:text-[var(--flat-muted,#a7b4cc)]">
			<span
				className={cn(
					"size-1.5 shrink-0 rounded-full",
					dot === "accent" && "bg-[var(--flat-accent)]",
					// Darker than the mockup wash so the dot clears 3:1 on the chip.
					// Dark mix is 60% lifted ink on #0A1C3D (about 3.3:1 for blue).
					dot === "dim" &&
						"bg-[color-mix(in_srgb,var(--flat-accent)_45%,#3a4256)] dark:bg-[color-mix(in_srgb,var(--flat-accent-ink,#7aa2ff)_60%,#0a1c3d)]",
					dot === "ok" && "bg-[#006b45] dark:bg-[#4fd1a1]"
				)}
				aria-hidden
			/>
			<span className="font-semibold text-[#0f1b33] tabular-nums dark:text-[var(--flat-text,#e6ecf7)]">
				{count}
			</span>
			<span className="min-w-0 break-words">{children}</span>
		</span>
	)
}

export function FlatAccentChips({ children }: { children: React.ReactNode }) {
	return <div className="flex flex-wrap gap-1.5">{children}</div>
}

export function FlatAccentNote({
	dot = "accent",
	children,
}: {
	dot?: "accent" | "ok"
	children: React.ReactNode
}) {
	return (
		<p className="text-muted-foreground flex items-start gap-2 text-[12.5px] leading-relaxed font-normal">
			<span
				className={cn(
					"mt-1.5 size-1.5 shrink-0 rounded-full",
					dot === "ok" ? "bg-[#006b45] dark:bg-[#4fd1a1]" : "bg-[var(--flat-accent)]"
				)}
				aria-hidden
			/>
			<span className="min-w-0 break-words">{children}</span>
		</p>
	)
}

export function flatAccentButtonClass(
	kind: "primary" | "soft" | "outline" | "ghost",
	className?: string
) {
	const base = cn(
		"inline-flex h-auto min-h-10 items-center justify-center gap-1.5 rounded-[10px] px-4 py-[9px] text-[13px] font-medium whitespace-nowrap shadow-none",
		focusRing
	)
	if (kind === "primary") {
		return cn(
			base,
			"border border-transparent bg-[var(--flat-accent,var(--brand-royal,#2f6bff))] text-white",
			"dark:bg-[var(--flat-btn,#2f63e8)]",
			"hover:bg-[color-mix(in_srgb,var(--flat-accent,var(--brand-royal,#2f6bff))_92%,black)] hover:text-white",
			"dark:hover:bg-[color-mix(in_srgb,var(--flat-btn,#2f63e8)_92%,black)] dark:hover:text-white",
			className
		)
	}
	if (kind === "soft") {
		return cn(
			base,
			"border border-[color-mix(in_srgb,var(--flat-accent)_18%,transparent)]",
			"dark:border-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_28%,transparent)]",
			"bg-[color-mix(in_srgb,var(--flat-accent)_8%,white)]",
			"dark:bg-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_16%,var(--flat-surface,#0a1c3d))]",
			"text-[color-mix(in_srgb,var(--flat-accent)_78%,black)]",
			"dark:text-[var(--flat-accent-ink,var(--flat-accent))]",
			"hover:bg-[color-mix(in_srgb,var(--flat-accent)_14%,white)] hover:text-[color-mix(in_srgb,var(--flat-accent)_78%,black)]",
			"dark:hover:bg-[color-mix(in_srgb,var(--flat-accent-ink,var(--flat-accent))_24%,var(--flat-surface,#0a1c3d))] dark:hover:text-[var(--flat-accent-ink,var(--flat-accent))]",
			className
		)
	}
	if (kind === "ghost") {
		return cn(
			base,
			"text-muted-foreground hover:text-foreground min-h-0 border border-transparent bg-transparent px-2 hover:bg-transparent",
			className
		)
	}
	return cn(
		base,
		"text-foreground border border-[#e6eaf2] bg-white hover:bg-[#f7f9fc]",
		"dark:border-[var(--flat-border,#1c3463)] dark:bg-[var(--flat-raised,#0e2550)] dark:text-[var(--flat-text,#e6ecf7)]",
		"dark:hover:bg-[color-mix(in_srgb,var(--flat-blue,#7aa2ff)_8%,var(--flat-raised,#0e2550))] dark:hover:text-[var(--flat-text,#e6ecf7)]",
		className
	)
}

export function FlatAccentCta({
	tone,
	icon,
	title,
	description,
	action,
}: {
	tone: SurfaceTone
	icon: HugeIcon
	title: string
	description: string
	action: React.ReactNode
}) {
	return (
		<section
			className={cn(
				flatAccentSurfaceClass,
				toneClass[tone],
				"flex min-h-[120px] min-w-0 flex-col gap-4 p-6 sm:flex-row sm:items-center sm:gap-5 sm:p-7"
			)}
		>
			<FlatAccentIcon icon={icon} size="lg" />
			<div className="min-w-0 flex-1">
				<h2 className="text-foreground text-[17px] leading-snug font-medium break-words">
					{title}
				</h2>
				<p className="text-muted-foreground mt-1 max-w-[420px] text-[13px] leading-relaxed font-normal break-words">
					{description}
				</p>
			</div>
			<div className="w-full shrink-0 sm:ml-auto sm:w-auto">{action}</div>
		</section>
	)
}

export function FlatAccentStatusPill({ children }: { children: React.ReactNode }) {
	return (
		<span className="inline-flex items-center gap-1 rounded-full bg-[#e6f7f0] px-2 py-1 text-[10.5px] font-semibold tracking-[0.4px] text-[#006b45] uppercase dark:bg-[color-mix(in_srgb,#4fd1a1_16%,var(--flat-surface,#0a1c3d))] dark:text-[#4fd1a1]">
			<HugeiconsIcon icon={Tick02Icon} className="size-[11px]" strokeWidth={2.4} aria-hidden />
			{children}
		</span>
	)
}

export function FlatAccentCert({
	tone,
	icon,
	title,
	pill,
	children,
	actions,
}: {
	tone: SurfaceTone
	icon: HugeIcon
	title: string
	pill?: React.ReactNode
	children: React.ReactNode
	actions: React.ReactNode
}) {
	return (
		<section
			className={cn(
				flatAccentSurfaceClass,
				toneClass[tone],
				"flex min-w-0 flex-col px-5 py-[22px] sm:px-6"
			)}
		>
			<div className="flex items-start gap-4">
				<FlatAccentIcon icon={icon} size="lg" />
				<div className="min-w-0 flex-1">
					<h2 className="text-foreground flex flex-wrap items-center gap-2.5 text-base leading-snug font-medium break-words">
						{title}
						{pill}
					</h2>
					<div className="text-muted-foreground mt-1.5 text-[13px] leading-relaxed font-normal break-words">
						{children}
					</div>
				</div>
			</div>
			<div className="dark:border-border mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#eef1f6] pt-[18px]">
				{actions}
			</div>
		</section>
	)
}
