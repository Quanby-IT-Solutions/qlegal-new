import { useSyncExternalStore } from "react"

/** Matches the existing `lg:` split: below 1024px the live session uses the compact (Meet-style) layout. */
export const MEETING_COMPACT_MAX_WIDTH = 1023

const QUERY = `(max-width: ${MEETING_COMPACT_MAX_WIDTH}px)`

function subscribe(onChange: () => void): () => void {
	const mql = window.matchMedia(QUERY)
	mql.addEventListener("change", onChange)
	window.addEventListener("orientationchange", onChange)
	return () => {
		mql.removeEventListener("change", onChange)
		window.removeEventListener("orientationchange", onChange)
	}
}

function getSnapshot(): boolean {
	return window.matchMedia(QUERY).matches
}

/** Server snapshot is `false` so SSR and desktop keep the existing layout path. */
export function useMeetingCompactLayout(): boolean {
	return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
