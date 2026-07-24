"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

const wideSizeMap = {
	sm: { width: 140, height: 28 },
	default: { width: 168, height: 34 },
	lg: { width: 220, height: 48 },
} as const

/**
 * Theme-safe Gorriceta wordmark: both assets in the DOM, toggled with CSS.
 * Avoids hydration mismatch from reading resolvedTheme during SSR.
 */
export function LandingBrandWordmark({
	href = "/" as Route,
	size = "sm",
	className,
}: {
	href?: Route
	size?: keyof typeof wideSizeMap
	className?: string
}) {
	const dimensions = wideSizeMap[size]
	const imgStyle = {
		height: dimensions.height,
		width: "auto" as const,
		maxWidth: "100%",
	}

	return (
		<Link
			href={href}
			aria-label={`Go to ${LANDING_BRAND.name} home`}
			className={cn(
				"flex max-w-full min-w-0 shrink items-center overflow-hidden rounded-md transition-colors hover:opacity-80",
				className
			)}
		>
			{/* Dark / navy → white wordmark */}
			<span className="light:hidden relative block max-w-full">
				<Image
					src={LANDING_BRAND.logoSrc}
					alt={LANDING_BRAND.logoAlt}
					width={dimensions.width}
					height={dimensions.height}
					priority
					quality={100}
					className="max-h-full max-w-full object-contain"
					style={imgStyle}
				/>
			</span>
			{/* Light → black wordmark */}
			<span className="light:block relative hidden max-w-full">
				<Image
					src={LANDING_BRAND.logoSrcDark}
					alt={LANDING_BRAND.logoAlt}
					width={dimensions.width}
					height={dimensions.height}
					priority
					quality={100}
					className="max-h-full max-w-full object-contain"
					style={imgStyle}
				/>
			</span>
		</Link>
	)
}

/** Theme-safe 3D monogram for the landing hero (CSS toggle, no theme hook). */
export function LandingHeroMonogram({ className }: { className?: string }) {
	return (
		<div className={cn("relative size-56", className)}>
			<span className="light:hidden absolute inset-0">
				<Image
					src={LANDING_BRAND.logoSrc3dLight}
					alt={LANDING_BRAND.logoAlt}
					width={320}
					height={340}
					priority
					quality={100}
					unoptimized
					className="size-56 object-contain"
				/>
			</span>
			<span className="light:block absolute inset-0 hidden">
				<Image
					src={LANDING_BRAND.logoSrc3dDark}
					alt={LANDING_BRAND.logoAlt}
					width={320}
					height={340}
					priority
					quality={100}
					unoptimized
					className="size-56 object-contain"
				/>
			</span>
		</div>
	)
}
