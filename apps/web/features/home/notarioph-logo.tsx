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

/** Landing-page header lockup (icon + wordmark). Aspect ≈ 591∶160. */
const headerSizeMap = {
	sm: { width: 118, height: 32 },
	default: { width: 148, height: 40 },
	lg: { width: 192, height: 52 },
	hero: { width: 266, height: 72 },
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
const HEADER_LOGO = "/notarioph-logo-header.png?v=20"
const HEADER_DARK_LOGO = "/notarioph-logo-header-dark.png?v=20"
const ORBIT_LOGO = "/notarioph-logo-orbit.png?v=31"
const ORBIT_LIGHT_LOGO = "/notarioph-logo-orbit-light.png?v=31"

/**
 * Text-only lockup: NotarioPH + BY QLEGAL (matches brand wordmark art).
 * Use above hero headlines when the brand must lead the first viewport.
 */
export function NotarioPhWordmark({
	className,
	size = "hero",
}: {
	className?: string
	size?: "default" | "hero"
}) {
	const hero = size === "hero"
	return (
		<div
			className={cn("inline-flex flex-col items-end", hero ? "gap-0.5" : "gap-px", className)}
			aria-label="NotarioPH by QLegal"
		>
			<span
				className={cn(
					"leading-none font-bold tracking-tight text-[var(--brand-navy)] dark:text-white",
					hero
						? "text-3xl sm:text-4xl lg:text-[2.75rem] xl:text-5xl"
						: "text-xl sm:text-2xl"
				)}
			>
				Notario
				<span className="text-[var(--brand-red)]">PH</span>
			</span>
			<span
				className={cn(
					"leading-none tracking-[0.16em] text-[var(--brand-dark-gray)] uppercase dark:text-white/85",
					hero ? "text-[0.625rem] sm:text-[0.7rem]" : "text-[0.55rem]"
				)}
			>
				<span className="font-normal">BY </span>
				<span className="font-bold">QLEGAL</span>
			</span>
		</div>
	)
}

/**
 * NotarioPH mark. Pass `showWordmark` only when the image mark alone is too
 * small to read — the PNG lockup already includes “NotarioPH / BY QLEGAL”.
 * Light/dark variants are stacked in one box so theme toggles don’t shift layout.
 * Use `variant="orbit"` for the stacked square lockup inside the hero orbit.
 * Use `variant="header"` for the landing-page nav lockup only.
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
	/** `orbit` = stacked square mark used in the hero orbit; `header` = landing nav */
	variant?: "horizontal" | "orbit" | "header"
}) {
	const dims =
		variant === "orbit"
			? orbitSizeMap[size]
			: variant === "header"
				? headerSizeMap[size]
				: horizontalSizeMap[size]
	const lightSrc =
		variant === "orbit"
			? ORBIT_LIGHT_LOGO
			: variant === "header"
				? HEADER_LOGO
				: LIGHT_LOGO
	const darkSrc =
		variant === "orbit" ? ORBIT_LOGO : variant === "header" ? HEADER_DARK_LOGO : LOGO

	const image = (
		<span
			className={cn(
				"relative inline-flex shrink-0 items-center justify-center",
				variant === "orbit" && "size-full"
			)}
			style={variant === "orbit" ? undefined : { width: dims.width, height: dims.height }}
		>
			<Image
				src={lightSrc}
				alt={showWordmark ? "" : "NotarioPH"}
				width={dims.width}
				height={dims.height}
				priority={priority}
				unoptimized
				className="size-full object-contain object-center dark:hidden"
			/>
			<Image
				src={darkSrc}
				alt=""
				aria-hidden
				width={dims.width}
				height={dims.height}
				priority={priority}
				unoptimized
				className="absolute inset-0 hidden size-full object-contain object-center dark:block"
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
		return (
			<span className={cn("inline-flex items-center justify-center", className)}>
				{content}
			</span>
		)
	}

	return (
		<Link
			href={href}
			className={cn(
				"inline-flex items-center justify-center rounded-md transition-opacity hover:opacity-90",
				className
			)}
			aria-label="NotarioPH home"
		>
			{content}
		</Link>
	)
}
