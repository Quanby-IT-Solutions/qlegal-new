"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"
import { cn } from "@/core/lib/utils"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"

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

const HEADER_ASPECT = brandAssets.headerCrop.aspect

/** Stacked square lockup for the hero orbit. */
const orbitSizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 48, height: 48 },
	lg: { width: 120, height: 120 },
	hero: { width: 260, height: 260 },
} as const

/** Wordmark for dark surfaces. */
const LOGO = brandAssets.wordmarkOnDark
/** Wordmark for light surfaces. */
const LIGHT_LOGO = brandAssets.wordmark
/** Horizontal lockup for landing nav (icon + wordmark). */
const HEADER_LOGO = brandAssets.header
/** The same lockup for the header on dark surfaces. */
const HEADER_LOGO_DARK = brandAssets.headerOnDark
/** Primary stacked logo for hero orbit (light). */
const PRIMARY_LOGO = brandAssets.primary
/** Stacked logo for hero orbit on dark surfaces. */
const PRIMARY_LOGO_DARK = brandAssets.primaryOnDark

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
		// Both PNGs share one canvas. We render at the target width and derive height from
		// the true aspect ratio so both images occupy identical space, then show only the
		// part of the canvas the lockup occupies.
		// The box the nav reserves, and the lockup drawn inside it. A brand whose asset has
		// no built-in padding draws smaller than the box, which is what keeps the first nav
		// item clear of it.
		const boxW = headerWidthMap[size]
		const w = Math.round(boxW * brandAssets.headerCrop.scale)
		const h = Math.round(w * HEADER_ASPECT)
		const insetX = Math.round((boxW - w) / 2)

		const visibleH = Math.round(h * brandAssets.headerCrop.visible)

		const headerImage = (
			<span
				className="relative inline-block shrink-0 overflow-hidden"
				style={{ width: boxW, height: visibleH }}
			>
				<Image
					src={HEADER_LOGO}
					alt={showWordmark ? "" : brand.name}
					width={w}
					height={h}
					priority={priority}
					unoptimized
					className="absolute max-w-none dark:hidden"
					style={{ left: insetX, top: Math.round((visibleH - h) / 2) }}
				/>
				<Image
					src={HEADER_LOGO_DARK}
					alt=""
					aria-hidden
					width={w}
					height={h}
					priority={priority}
					unoptimized
					className="absolute hidden max-w-none dark:block"
					style={{ left: insetX, top: -Math.round(h * brandAssets.headerCrop.darkOffset) }}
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
					className={cn(
						"size-full object-contain object-center dark:hidden",
						brand.id === "notarioph" && "[clip-path:inset(0_0_21.5%_0)]"
					)}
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
					className={cn(
						"absolute inset-0 hidden size-full object-contain object-center dark:block",
						brand.id === "notarioph" && "brightness-0 invert [clip-path:inset(0_0_21.5%_0)]"
					)}
				/>
				{brand.id === "notarioph" ? (
					<QuanbyLegalAttribution className="absolute right-[9%] bottom-[10%] w-[30%]" />
				) : null}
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
