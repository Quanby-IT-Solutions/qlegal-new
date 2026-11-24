"use client"

import * as React from "react"

import { cn } from "@/core/lib/utils"

import {
	NOTARIZED_HIGHLIGHT_LABEL,
	NOTARIZED_HIGHLIGHT_MS,
	prefersReducedMotion,
} from "../lib/notarized-highlight"

/**
 * Arrival treatment for a deep-linked notarized card.
 * Color is paired with a text label, a focus ring, and an announcement.
 * The wash fades after a few seconds. Reduced motion skips the fade and the smooth scroll.
 * The query string is left in place, so a reload highlights the same card again.
 */
export function NotarizedHighlight({
	active,
	announcement,
	className,
	children,
}: {
	active: boolean
	announcement: string
	className?: string
	children: React.ReactNode
}) {
	const ref = React.useRef<HTMLDivElement>(null)
	const [shown, setShown] = React.useState(false)

	React.useEffect(() => {
		if (!active) return
		const node = ref.current
		if (!node) return
		const reduceMotion = prefersReducedMotion()
		if (typeof node.scrollIntoView === "function") {
			node.scrollIntoView({
				behavior: reduceMotion ? "auto" : "smooth",
				block: "center",
			})
		}
		node.focus({ preventScroll: true })
		setShown(true)
		const timeoutId = window.setTimeout(() => setShown(false), NOTARIZED_HIGHLIGHT_MS)
		return () => window.clearTimeout(timeoutId)
	}, [active])

	return (
		<div
			ref={ref}
			tabIndex={active ? -1 : undefined}
			aria-current={shown ? "location" : undefined}
			data-notarized-highlight={shown ? "true" : undefined}
			className={cn(
				"scroll-mt-24 rounded-xl transition-[background-color,box-shadow] duration-700 motion-reduce:transition-none",
				shown && "bg-primary/10 ring-primary ring-2 ring-inset",
				active && "focus:ring-primary focus:ring-2 focus:outline-none focus:ring-inset",
				className
			)}
		>
			{active ? (
				<p className="sr-only" role="status">
					{announcement}
				</p>
			) : null}
			{shown ? (
				<p className="text-primary px-4 pt-3 text-xs font-semibold" aria-hidden="true">
					{NOTARIZED_HIGHLIGHT_LABEL}
				</p>
			) : null}
			{children}
		</div>
	)
}
