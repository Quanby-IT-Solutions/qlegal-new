"use client"

import { useCallback, useRef, useState } from "react"

/** Steps kept per direction. Enough for a long editing session, bounded so a
 *  large value (a field list, say) cannot pile up without limit. */
const DEFAULT_LIMIT = 50

type Timeline<T> = {
	past: T[]
	present: T
	future: T[]
}

export type UndoRedo<T> = {
	/** The current value. */
	present: T
	/** Record a new value. Discards anything that was redoable. */
	set: (next: T) => void
	/** Replace the value and forget the history — for a fresh source of truth. */
	reset: (value: T) => void
	/** Step back. Returns the restored value, or null if there is nothing to undo. */
	undo: () => T | null
	/** Step forward. Returns the restored value, or null if there is nothing to redo. */
	redo: () => T | null
	canUndo: boolean
	canRedo: boolean
}

/**
 * Undo/redo over a single value.
 *
 * `undo` and `redo` return the restored value rather than only updating state,
 * because callers generally have to do something with it beyond rendering —
 * persisting it, for instance. Reading it back from `present` would not work:
 * state updates are not visible until the next render.
 *
 * Successive calls are safe without waiting for a re-render. The timeline is
 * mirrored in a ref that each operation advances immediately, so holding down
 * Ctrl+Z steps back once per keypress rather than fighting a stale snapshot.
 */
export function useUndoRedo<T>(initial: T, limit: number = DEFAULT_LIMIT): UndoRedo<T> {
	const [timeline, setTimeline] = useState<Timeline<T>>({
		past: [],
		present: initial,
		future: [],
	})

	// Seeded once, then kept in step by `apply` — the only writer. Mirroring it
	// during render instead would not be safe under concurrent rendering.
	const timelineRef = useRef(timeline)

	const apply = useCallback((next: Timeline<T>) => {
		timelineRef.current = next
		setTimeline(next)
	}, [])

	const set = useCallback(
		(next: T) => {
			const current = timelineRef.current
			apply({
				// Oldest entries fall off the front once the limit is reached.
				past: [...current.past, current.present].slice(-limit),
				present: next,
				future: [],
			})
		},
		[apply, limit]
	)

	const reset = useCallback((value: T) => apply({ past: [], present: value, future: [] }), [apply])

	const undo = useCallback(() => {
		const current = timelineRef.current
		const previous = current.past.at(-1)
		if (previous === undefined) {
			return null
		}

		apply({
			past: current.past.slice(0, -1),
			present: previous,
			future: [current.present, ...current.future].slice(0, limit),
		})

		return previous
	}, [apply, limit])

	const redo = useCallback(() => {
		const current = timelineRef.current
		const [next, ...rest] = current.future
		if (next === undefined) {
			return null
		}

		apply({
			past: [...current.past, current.present].slice(-limit),
			present: next,
			future: rest,
		})

		return next
	}, [apply, limit])

	return {
		present: timeline.present,
		set,
		reset,
		undo,
		redo,
		canUndo: timeline.past.length > 0,
		canRedo: timeline.future.length > 0,
	}
}
