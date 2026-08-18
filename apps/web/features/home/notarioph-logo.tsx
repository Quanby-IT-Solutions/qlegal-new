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

/** Landing-page header: display size of the opaque lockup (after padding crop). */
const headerWidthMap = {
	sm: 120,
	default: 148,
	lg: 176,
	hero: 210,
} as const

/** Opaque content bounds inside the header lockup canvas. */
const HEADER_CONTENT = { x: 54, y: 119, w: 568, h: 147, canvasW: 666, canvasH: 375 } as const

/** Stacked square lockup for the hero orbit. */
const orbitSizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 48, height: 48 },
	lg: { width: 120, height: 120 },
	hero: { width: 260, height: 260 },
} as const

const LOGO = "/notarioph-logo.png?v=18"
const LIGHT_LOGO = "/notarioph-logo-light.png?v=18"
/** Horizontal lockup for landing nav (icon + wordmark). */
const HEADER_LOGO = "/notarioph-logo-header.png?v=1"
/** White + red wordmark for the header on dark surfaces. */
const HEADER_LOGO_DARK = "/notarioph-logo-header-dark.png?v=1"
/** Trimmed pixel size of `HEADER_LOGO_DARK`. */
const HEADER_DARK = { w: 603, h: 96 } as const
/** Primary stacked logo for hero orbit (light). */
const PRIMARY_LOGO = "/notarioph-primary-logo.png?v=5"
/** White outline primary logo for hero orbit (dark). */
const PRIMARY_LOGO_DARK = "/notarioph-primary-logo-dark.png?v=2"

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
	/** Nav/footer: optional text label if the lockup is too small to read */
	showWordmark?: boolean
	/** `orbit` = stacked square mark used in the hero orbit; `header` = landing nav lockup */
	variant?: "horizontal" | "orbit" | "header"
}) {
	if (variant === "header") {
		const width = headerWidthMap[size]
		const scale = width / HEADER_CONTENT.w
		const height = Math.round(HEADER_CONTENT.h * scale)
		const imgW = Math.round(HEADER_CONTENT.canvasW * scale)
		const imgH = Math.round(HEADER_CONTENT.canvasH * scale)
		const offsetX = -Math.round(HEADER_CONTENT.x * scale)
		const offsetY = -Math.round(HEADER_CONTENT.y * scale)

		const headerImage = (
			<span className="relative inline-block shrink-0 overflow-hidden" style={{ width, height }}>
				<Image
					src={HEADER_LOGO}
					alt={showWordmark ? "" : "NotarioPH"}
					width={imgW}
					height={imgH}
					priority={priority}
					unoptimized
					className="pointer-events-none absolute max-w-none dark:hidden"
					style={{ width: imgW, height: imgH, left: offsetX, top: offsetY }}
				/>
				<Image
					src={HEADER_LOGO_DARK}
					alt=""
					aria-hidden
					width={HEADER_DARK.w}
					height={HEADER_DARK.h}
					priority={priority}
					unoptimized
					className="pointer-events-none absolute inset-0 hidden size-full object-contain object-left dark:block"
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
				aria-label="NotarioPH home"
			>
				{headerImage}
			</Link>
		)
	}

	const dims = variant === "orbit" ? orbitSizeMap[size] : horizontalSizeMap[size]
	const lightSrc = variant === "orbit" ? PRIMARY_LOGO : LIGHT_LOGO
	const darkSrc = variant === "orbit" ? PRIMARY_LOGO_DARK : LOGO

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
			<span className={cn("inline-flex items-center justify-center", className)}>{content}</span>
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
