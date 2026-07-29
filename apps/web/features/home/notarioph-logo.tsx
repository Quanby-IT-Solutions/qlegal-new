"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

import { cn } from "@/core/lib/utils"

const sizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 44, height: 44 },
	lg: { width: 88, height: 88 },
	hero: { width: 300, height: 300 },
} as const

/** Dark-mode lockup (white stroke). Do not use in light mode. */
const DARK_LOGO = "/notarioph-logo.png?v=2"
/** Light-mode lockup (correctone, black canvas → transparent). */
const LIGHT_LOGO = "/notarioph-logo-light.png?v=6"

/**
 * NotarioPH lockup (icon + wordmark + tagline).
 * Light → `notarioph-logo-light.png` (transparent PNG — black canvas removed)
 * Dark → `notarioph-logo.png` (outlined variant)
 */
export function NotarioPhLogo({
	href = "/" as Route,
	size = "default",
	className,
	priority = false,
	showWordmark = false,
}: {
	href?: Route<string> | null
	size?: keyof typeof sizeMap
	className?: string
	priority?: boolean
	/** Nav/footer: mark + “NotarioPH” text for brand clarity at small sizes */
	showWordmark?: boolean
}) {
	const dims = sizeMap[size]
	const { resolvedTheme } = useTheme()
	const [mounted, setMounted] = useState(false)

	useEffect(() => {
		setMounted(true)
	}, [])

	const isDark = mounted && resolvedTheme === "dark"
	const src = isDark ? DARK_LOGO : LIGHT_LOGO

	const image = (
		<Image
			src={src}
			alt={showWordmark ? "" : "NotarioPH"}
			width={dims.width}
			height={dims.height}
			priority={priority}
			unoptimized
			className="object-contain"
		/>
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
