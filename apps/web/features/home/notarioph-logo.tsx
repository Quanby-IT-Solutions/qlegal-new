"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"

const sizeMap = {
	sm: { width: 36, height: 36 },
	default: { width: 44, height: 44 },
	lg: { width: 88, height: 88 },
	hero: { width: 300, height: 300 },
} as const

/**
 * NotarioPH mark for the landing page.
 * Source PNG already includes the navy plate + wordmark on a transparent canvas —
 * do not wrap it in another brand plate (that reads as white-label sticker).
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
	const image = (
		<Image
			src="/notarioph-logo.png"
			alt={showWordmark ? "" : "NotarioPH"}
			width={dims.width}
			height={dims.height}
			priority={priority}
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
