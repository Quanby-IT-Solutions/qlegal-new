"use client"

import * as React from "react"

import type { SealCardPosition } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { nudge } from "../lib/overrides"

/**
 * T-015 movable seal card (content pages only). Fixed size; drag with pointer capture, Arrow
 * 1 pt, Shift+Arrow 10 pt. Selected: `ring-neutral-900` outline on the white page (3:1+ in every theme).
 */
export function SealCardBox({
	position,
	size,
	scale,
	selected,
	disabled,
	onSelect,
	onMove,
	onCommit,
}: {
	position: SealCardPosition
	size: { width: number; height: number }
	scale: number
	selected: boolean
	disabled?: boolean
	onSelect: () => void
	/** Live move while dragging (not yet an undo step). */
	onMove: (position: SealCardPosition) => void
	/** The move is finished (one undo step). */
	onCommit: (position: SealCardPosition) => void
}) {
	const drag = React.useRef<{
		pointerId: number
		startX: number
		startY: number
		origin: SealCardPosition
		last: SealCardPosition
	} | null>(null)

	return (
		<div
			role="button"
			tabIndex={disabled ? -1 : 0}
			aria-label={`Seal card at ${position.x.toFixed(1)}, ${position.y.toFixed(1)} pt. Use the arrow keys to move it.`}
			aria-pressed={selected}
			aria-disabled={disabled}
			className={cn(
				"absolute flex touch-none items-center justify-center rounded-sm border border-dashed border-current bg-white/40 text-[10px] font-medium text-neutral-800 select-none motion-safe:transition-shadow",
				disabled ? "cursor-not-allowed" : "cursor-move",
				selected && "ring-neutral-900 ring-2 ring-offset-1"
			)}
			style={{
				left: position.x * scale,
				top: position.y * scale,
				width: size.width * scale,
				height: size.height * scale,
			}}
			onPointerDown={event => {
				if (disabled || event.button !== 0) return
				event.preventDefault()
				onSelect()
				event.currentTarget.setPointerCapture(event.pointerId)
				drag.current = {
					pointerId: event.pointerId,
					startX: event.clientX,
					startY: event.clientY,
					origin: position,
					last: position,
				}
			}}
			onPointerMove={event => {
				const state = drag.current
				if (!state || state.pointerId !== event.pointerId) return
				const next = {
					x: state.origin.x + (event.clientX - state.startX) / scale,
					y: state.origin.y + (event.clientY - state.startY) / scale,
				}
				state.last = next
				onMove(next)
			}}
			onPointerUp={event => {
				const state = drag.current
				if (!state || state.pointerId !== event.pointerId) return
				drag.current = null
				event.currentTarget.releasePointerCapture(event.pointerId)
				onCommit(state.last)
			}}
			onPointerCancel={() => {
				const state = drag.current
				drag.current = null
				if (state) onCommit(state.origin)
			}}
			onFocus={onSelect}
			onKeyDown={event => {
				if (disabled) return
				const next = nudge(position, event.key, event.shiftKey)
				if (!next) return
				event.preventDefault()
				onCommit(next)
			}}
		>
			Seal card
		</div>
	)
}
