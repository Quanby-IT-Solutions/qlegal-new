"use client"

import * as React from "react"
import { Delete02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	REVISION_FONT_SIZE_MAX,
	REVISION_FONT_SIZE_MIN,
	REVISION_TEXT_OVERLAY_CHARS_MAX,
	type RevisionTextOverlay,
} from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { nudge } from "../lib/overrides"

type Drag = {
	pointerId: number
	mode: "move" | "resize"
	startX: number
	startY: number
	origin: RevisionTextOverlay
	last: RevisionTextOverlay
}

/**
 * T-015 free-text box on a content page: move, resize from the corner, inline text, font size,
 * delete. Helvetica / WinAnsi on the PDF; overflow comes back as a save warning.
 */
export function TextOverlayBox({
	overlay,
	scale,
	selected,
	overflowing,
	disabled,
	autoFocus,
	onSelect,
	onMove,
	onCommit,
	onDelete,
}: {
	overlay: RevisionTextOverlay
	scale: number
	selected: boolean
	overflowing: boolean
	disabled?: boolean
	autoFocus?: boolean
	onSelect: () => void
	onMove: (overlay: RevisionTextOverlay) => void
	onCommit: (overlay: RevisionTextOverlay) => void
	onDelete: () => void
}) {
	const drag = React.useRef<Drag | null>(null)
	const textRef = React.useRef<HTMLTextAreaElement>(null)
	const [text, setText] = React.useState(overlay.text)

	React.useEffect(() => setText(overlay.text), [overlay.text])
	React.useEffect(() => {
		if (autoFocus) textRef.current?.focus()
	}, [autoFocus])

	const start = (mode: Drag["mode"]) => (event: React.PointerEvent<HTMLElement>) => {
		if (disabled || event.button !== 0) return
		event.preventDefault()
		event.stopPropagation()
		onSelect()
		event.currentTarget.setPointerCapture(event.pointerId)
		drag.current = {
			pointerId: event.pointerId,
			mode,
			startX: event.clientX,
			startY: event.clientY,
			origin: overlay,
			last: overlay,
		}
	}
	const move = (event: React.PointerEvent<HTMLElement>) => {
		const state = drag.current
		if (!state || state.pointerId !== event.pointerId) return
		const dx = (event.clientX - state.startX) / scale
		const dy = (event.clientY - state.startY) / scale
		const next =
			state.mode === "move"
				? { ...state.origin, x: state.origin.x + dx, y: state.origin.y + dy }
				: { ...state.origin, width: state.origin.width + dx, height: state.origin.height + dy }
		state.last = next
		onMove(next)
	}
	const end = (event: React.PointerEvent<HTMLElement>) => {
		const state = drag.current
		if (!state || state.pointerId !== event.pointerId) return
		drag.current = null
		event.currentTarget.releasePointerCapture(event.pointerId)
		onCommit(state.last)
	}

	return (
		<div
			className={cn(
				"absolute rounded-sm border border-dashed border-neutral-500 bg-white/60",
				selected && "ring-neutral-900 ring-2 ring-offset-1",
				overflowing && "border-red-700"
			)}
			style={{
				left: overlay.x * scale,
				top: overlay.y * scale,
				width: overlay.width * scale,
				height: overlay.height * scale,
			}}
			onPointerDown={() => onSelect()}
		>
			<div
				role="button"
				tabIndex={disabled ? -1 : 0}
				aria-label={`Move text box at ${overlay.x.toFixed(1)}, ${overlay.y.toFixed(1)} pt. Arrow keys move it; Delete removes it.`}
				className="absolute -top-4 left-0 h-4 cursor-move touch-none rounded-t-sm bg-neutral-700 px-1 text-[9px] leading-4 text-white select-none"
				onPointerDown={start("move")}
				onPointerMove={move}
				onPointerUp={end}
				onFocus={onSelect}
				onKeyDown={event => {
					if (disabled) return
					if (event.key === "Delete" || event.key === "Backspace") {
						event.preventDefault()
						onDelete()
						return
					}
					const next = nudge(overlay, event.key, event.shiftKey)
					if (!next) return
					event.preventDefault()
					onCommit({ ...overlay, ...next })
				}}
			>
				Text
			</div>
			<textarea
				ref={textRef}
				aria-label={`Text on page ${overlay.page}`}
				aria-invalid={overflowing || undefined}
				disabled={disabled}
				maxLength={REVISION_TEXT_OVERLAY_CHARS_MAX}
				value={text}
				onFocus={onSelect}
				onChange={event => setText(event.target.value)}
				onBlur={() => {
					const trimmed = text.trim()
					if (trimmed && trimmed !== overlay.text) onCommit({ ...overlay, text: trimmed })
					else setText(overlay.text)
				}}
				className="h-full w-full resize-none overflow-hidden bg-transparent p-0.5 leading-tight text-neutral-900 outline-none"
				style={{ fontFamily: "Helvetica, Arial, sans-serif", fontSize: overlay.fontSize * scale }}
			/>
			{selected && !disabled ? (
				<>
					<div className="absolute -top-4 right-0 flex h-4 items-center gap-1">
						<label className="sr-only" htmlFor={`font-${overlay.id}`}>
							Font size
						</label>
						<select
							id={`font-${overlay.id}`}
							className="h-4 rounded-sm bg-neutral-700 text-[9px] text-white"
							value={overlay.fontSize}
							onPointerDown={event => event.stopPropagation()}
							onChange={event => onCommit({ ...overlay, fontSize: Number(event.target.value) })}
						>
							{Array.from(
								{ length: REVISION_FONT_SIZE_MAX - REVISION_FONT_SIZE_MIN + 1 },
								(_, index) => REVISION_FONT_SIZE_MIN + index
							).map(size => (
								<option key={size} value={size}>
									{size} pt
								</option>
							))}
						</select>
						<button
							type="button"
							aria-label="Delete text box"
							className="flex h-4 w-4 items-center justify-center rounded-sm bg-neutral-700 text-white"
							onPointerDown={event => event.stopPropagation()}
							onClick={onDelete}
						>
							<HugeiconsIcon icon={Delete02Icon} className="size-3" strokeWidth={2} />
						</button>
					</div>
					<div
						role="presentation"
						aria-hidden
						className="absolute -right-1.5 -bottom-1.5 size-3 cursor-se-resize touch-none rounded-sm border border-white bg-neutral-700"
						onPointerDown={start("resize")}
						onPointerMove={move}
						onPointerUp={end}
					/>
				</>
			) : null}
		</div>
	)
}
