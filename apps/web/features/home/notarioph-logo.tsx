"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"

/** Horizontal lockup (icon + wordmark). Aspect ≈ 818∶305. */
const horizontalSizeMap = {
	sm: { width: 96, height: 36 },
	default: { width: 128, height: 48 },
	lg: { width: 200, height: 75 },
	hero: { width: 320, height: 120 },
} as const

/** Stacked square lockup for the hero orbit. */
const orbitSizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 48, height: 48 },
	lg: { width: 120, height: 120 },
	hero: { width: 260, height: 260 },
} as const

const LOGO = "/notarioph-logo.png?v=18"
const LIGHT_LOGO = "/notarioph-logo-light.png?v=18"
const ORBIT_LOGO = "/notarioph-logo-orbit.png?v=18"
const ORBIT_LIGHT_LOGO = "/notarioph-logo-orbit-light.png?v=18"

/**
 * NotarioPH mark. Pass `showWordmark` only when the image mark alone is too
 * small to read — the PNG lockup already includes “NotarioPH / BY QLEGAL”.
 * Light/dark variants are stacked in one box so theme toggles don’t shift layout.
 * Use `variant="orbit"` for the stacked square lockup inside the hero orbit.
 */
export function NotarioPhLogo({
	href = "/" as Route,
	size = "default",
	className,
	priority = false,
	showWordmark = false,
	variant = "horizontal",
}: {
	href?: Route<string> | null
	size?: keyof typeof horizontalSizeMap
	className?: string
	priority?: boolean
	/** Nav/footer: optional CSS wordmark if the lockup is too small to read */
	showWordmark?: boolean
	/** `orbit` = stacked square mark used in the hero orbit */
	variant?: "horizontal" | "orbit"
}) {
	const dims = (variant === "orbit" ? orbitSizeMap : horizontalSizeMap)[size]
	const lightSrc = variant === "orbit" ? ORBIT_LIGHT_LOGO : LIGHT_LOGO
	const darkSrc = variant === "orbit" ? ORBIT_LOGO : LOGO

	const image = (
		<span
			className="relative inline-flex shrink-0"
			style={{ width: dims.width, height: dims.height }}
		>
			<Image
				src={lightSrc}
				alt={showWordmark ? "" : "NotarioPH"}
				width={dims.width}
				height={dims.height}
				priority={priority}
				unoptimized
				className="size-full object-contain dark:hidden"
			/>
			<Image
				src={darkSrc}
				alt=""
				aria-hidden
				width={dims.width}
				height={dims.height}
				priority={priority}
				unoptimized
				className="absolute inset-0 hidden size-full object-contain dark:block"
			/>
		</span>
	)

	const content = showWordmark ? (
		<span className="inline-flex items-center gap-2.5">
			{image}
			<span className="text-foreground text-base font-semibold tracking-tight">
				Notario
				<span className="text-[var(--brand-red)]">PH</span>
			</span>
		</span>
	) : (
		image
	)

	if (!href) {
		return <span className={cn("inline-flex items-center", className)}>{content}</span>
	}

	return (
		<Link
			href={href}
			className={cn(
				"inline-flex items-center rounded-md transition-opacity hover:opacity-90",
				className
			)}
			aria-label="NotarioPH home"
		>
			{content}
		</Link>
	)
}
