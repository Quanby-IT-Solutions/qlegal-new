"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useTheme } from "next-themes"

import { cn } from "@/core/lib/utils"

const sizeMap = {
	sm: { width: 36, height: 28 },
	default: { width: 48, height: 37 },
	lg: { width: 120, height: 93 },
	/** Full lockup ~875×786 */
	hero: { width: 260, height: 234 },
} as const

/** Full NotarioPH lockup (icon + wordmark + tagline). */
const LOGO = "/notarioph-logo.png?v=13"
const LIGHT_LOGO = "/notarioph-logo-light.png?v=13"

/**
 * NotarioPH mark. Pass `showWordmark` in nav/headers so “NotarioPH” stays
 * readable at small sizes (the PNG lockup compresses poorly under ~48px).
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
	const src = isDark ? LOGO : LIGHT_LOGO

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
