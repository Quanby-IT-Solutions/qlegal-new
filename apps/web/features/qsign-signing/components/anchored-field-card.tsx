"use client"

import * as React from "react"

import { cn } from "@/core/lib/utils"

import { anchoredFieldPlacement, type AnchoredPlacement } from "../lib/anchored-field-placement"

/** The rendered field box on the PDF overlay, if one is on screen (desktop and mobile shells both mount a viewer). */
function findFieldNode(container: HTMLElement, fieldId: string): HTMLElement | null {
	const nodes = container.querySelectorAll<HTMLElement>('[data-testid^="signing-field-content-"]')
	for (const content of nodes) {
		if (content.dataset.testid !== `signing-field-content-${fieldId}`) continue
		const box = content.parentElement ?? content
		const rect = box.getBoundingClientRect()
		if (rect.width > 0 && rect.height > 0) return box
	}
	return null
}

function toRect(rect: DOMRect) {
	return { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
}

/**
 * A card pinned next to one field on the signing PDF (a bottom sheet on phones) (IEN: the ENP's notarial
 * certification pops up where the field was anchored). Follows the field while the
 * document scrolls or zooms; centred in the layout when the field is not on screen.
 */
export function AnchoredFieldCard({
	containerRef,
	fieldId,
	labelledBy,
	onEscape,
	fixedSheet = false,
	className,
	children,
}: {
	containerRef: React.RefObject<HTMLElement | null>
	fieldId: string
	labelledBy?: string
	onEscape?: () => void
	/**
	 * The phone shell is a full-viewport `fixed` layer (z-100, dock z-110) when the ceremony fills
	 * a dialog or page: pin the sheet to that same viewport layer instead of the layout box.
	 */
	fixedSheet?: boolean
	className?: string
	children: React.ReactNode
}) {
	const cardRef = React.useRef<HTMLDivElement>(null)
	const [placement, setPlacement] = React.useState<AnchoredPlacement | null>(null)

	React.useEffect(() => {
		let frame = 0
		let last = ""
		const tick = () => {
			const container = containerRef.current
			const card = cardRef.current
			if (container && card) {
				const fieldNode = findFieldNode(container, fieldId)
				const next = anchoredFieldPlacement({
					container: toRect(container.getBoundingClientRect()),
					field: fieldNode ? toRect(fieldNode.getBoundingClientRect()) : null,
					cardHeight: card.offsetHeight,
				})
				const key = `${Math.round(next.top)}:${Math.round(next.left)}:${Math.round(next.width)}:${next.side}`
				if (key !== last) {
					last = key
					setPlacement(next)
				}
			}
			frame = window.requestAnimationFrame(tick)
		}
		tick()
		return () => window.cancelAnimationFrame(frame)
	}, [containerRef, fieldId])

	// Escape closes only this card. A native listener on the card itself: the dialog listens for
	// Escape on the document, and React's own stopPropagation runs too late to keep it from there.
	const onEscapeRef = React.useRef(onEscape)
	React.useEffect(() => {
		onEscapeRef.current = onEscape
	}, [onEscape])
	React.useEffect(() => {
		const card = cardRef.current
		if (!card) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.isComposing) return
			event.stopPropagation()
			event.preventDefault()
			onEscapeRef.current?.()
		}
		card.addEventListener("keydown", onKeyDown)
		return () => card.removeEventListener("keydown", onKeyDown)
	}, [])

	// Move focus into the card so keyboard and screen-reader users land on the step.
	React.useEffect(() => {
		const card = cardRef.current
		if (!card) return
		const focusable = card.querySelector<HTMLElement>(
			"button:not([disabled]), [role=checkbox], textarea, input"
		)
		;(focusable ?? card).focus({ preventScroll: true })
	}, [fieldId])

	return (
		<div
			ref={cardRef}
			role="dialog"
			aria-modal="false"
			aria-labelledby={labelledBy}
			tabIndex={-1}
			data-testid="anchored-field-card"
			data-side={placement?.side ?? "center"}
			className={cn(
				// Above the phone shell (z-100) and its dock (z-110): under them the card was painted
				// but never visible, and every tap landed on the shell instead (QA: "page freezes").
				"bg-popover text-popover-foreground ring-primary/30 z-[120] overflow-y-auto p-3 shadow-xl ring-2 outline-none",
				placement?.side === "sheet" && fixedSheet ? "fixed" : "absolute",
				placement?.side === "sheet"
					? "rounded-t-2xl pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
					: "rounded-xl",
				!placement && "invisible",
				className
			)}
			style={
				placement?.side === "sheet"
					? { left: 0, right: 0, bottom: 0, maxHeight: fixedSheet ? "85dvh" : "85%" }
					: {
							top: placement?.top ?? 0,
							left: placement?.left ?? 0,
							width: placement?.width ?? undefined,
							maxHeight: "calc(100% - 16px)",
						}
			}
		>
			{children}
		</div>
	)
}
