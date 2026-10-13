"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

/** Horizontal lockup (icon + wordmark). Aspect ≈ 818∶305. */
const horizontalSizeMap = {
	sm: { width: 96, height: 36 },
	default: { width: 128, height: 48 },
	lg: { width: 200, height: 75 },
	hero: { width: 320, height: 120 },
} as const

/** Landing-page header: display size of the opaque lockup (after padding crop). */
const headerWidthMap = {
	sm: 140,
	default: 168,
	lg: 196,
	hero: 230,
} as const

const HEADER_ASPECT = 375 / 666

/** Opaque content bounds inside the header lockup canvas. */
const HEADER_CONTENT = { x: 54, y: 119, w: 568, h: 147, canvasW: 666, canvasH: 375 } as const

/** Stacked square lockup for the hero orbit. */
const orbitSizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 48, height: 48 },
	lg: { width: 120, height: 120 },
	hero: { width: 260, height: 260 },
} as const

const LOGO = "/notarioph-logo.png?v=19"
const LIGHT_LOGO = "/notarioph-logo-light.png?v=19"
/** Horizontal lockup for landing nav (icon + wordmark). */
const HEADER_LOGO = "/notarioph-logo-header.png?v=2"
/** White + red wordmark for the header on dark surfaces. */
const HEADER_LOGO_DARK = "/notarioph-logo-header-dark.png?v=2"
/** Trimmed pixel size of `HEADER_LOGO_DARK`. */
const HEADER_DARK = { w: 603, h: 96 } as const
/** Primary stacked logo for hero orbit (light). */
const PRIMARY_LOGO = "/notarioph-primary-logo.png?v=6"
/** White outline primary logo for hero orbit (dark). */
const PRIMARY_LOGO_DARK = "/notarioph-primary-logo-dark.png?v=3"

/**
 * NotarioPH by QLegal mark. Pass `showWordmark` only when the image mark alone is too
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
	/** Nav/footer: optional text label if the lockup is too small to read */
	showWordmark?: boolean
	/** `orbit` = stacked square mark used in the hero orbit; `header` = landing nav lockup */
	variant?: "horizontal" | "orbit" | "header"
}) {
	if (variant === "header") {
		// Both PNGs are 666×375. We render at the target width and derive height
		// from the true aspect ratio so both images occupy identical space.
		const w = headerWidthMap[size]
		const h = Math.round(w * (375 / 666))

		const visibleH = Math.round(h * 0.65)

		const headerImage = (
			<span
				className="relative inline-block shrink-0 overflow-hidden"
				style={{ width: w, height: visibleH }}
			>
				<Image
					src={HEADER_LOGO}
					alt={showWordmark ? "" : brand.name}
					width={w}
					height={h}
					priority={priority}
					unoptimized
					className="absolute left-0 max-w-none dark:hidden"
					style={{ top: Math.round((visibleH - h) / 2) }}
				/>
				<Image
					src={HEADER_LOGO_DARK}
					alt=""
					aria-hidden
					width={w}
					height={h}
					priority={priority}
					unoptimized
					className="absolute left-0 hidden max-w-none dark:block"
					style={{ top: -Math.round(h * 0.05) }}
				/>
			</span>
		)

		if (!href) {
			return (
				<span className={cn("inline-flex shrink-0 items-center", className)}>{headerImage}</span>
			)
		}

		return (
			<Link
				href={href}
				className={cn(
					"inline-flex shrink-0 items-center rounded-md transition-opacity hover:opacity-90",
					className
				)}
				aria-label={`${brand.name} home`}
			>
				{headerImage}
			</Link>
		)
	}

	const dims = variant === "orbit" ? orbitSizeMap[size] : horizontalSizeMap[size]
	const lightSrc = variant === "orbit" ? PRIMARY_LOGO : LIGHT_LOGO
	const darkSrc = variant === "orbit" ? PRIMARY_LOGO_DARK : LOGO

	const image =
		variant === "orbit" ? (
			<span className="relative block size-full min-h-0 min-w-0">
				{/* Intrinsic width/height keeps layout even if the parent % box mis-resolves. */}
				<Image
					src={lightSrc}
					alt={showWordmark ? "" : brand.name}
					width={dims.width}
					height={dims.height}
					sizes="(max-width: 1024px) 180px, 260px"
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
					sizes="(max-width: 1024px) 180px, 260px"
					priority={priority}
					unoptimized
					className="absolute inset-0 hidden size-full object-contain object-center dark:block"
				/>
			</span>
		) : (
			<span
				className="relative inline-flex shrink-0 items-center justify-center"
				style={{ width: dims.width, height: dims.height }}
			>
				<Image
					src={lightSrc}
					alt={showWordmark ? "" : brand.name}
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
			<span
				className={cn(
					"inline-flex items-center justify-center",
					variant === "orbit" && "relative block size-full",
					className
				)}
			>
				{content}
			</span>
		)
	}

	return (
		<Link
			href={href}
			className={cn(
				"inline-flex items-center justify-center rounded-md transition-opacity hover:opacity-90",
				variant === "orbit" && "relative block size-full",
				className
			)}
			aria-label={`${brand.name} home`}
		>
			{content}
		</Link>
	)
}
