import { useSyncExternalStore } from "react"

/** Matches the `lg` Tailwind breakpoint used for the in-card side panel. */
export const EDST_DESKTOP_MIN_WIDTH_PX = 1024

function subscribe(onChange: () => void): () => void {
	const mql = window.matchMedia(`(min-width: ${EDST_DESKTOP_MIN_WIDTH_PX}px)`)
	mql.addEventListener("change", onChange)
	window.addEventListener("resize", onChange)
	return () => {
		mql.removeEventListener("change", onChange)
		window.removeEventListener("resize", onChange)
	}
}

function getSnapshot(): boolean {
	return window.innerWidth >= EDST_DESKTOP_MIN_WIDTH_PX
}

export function useEdstDesktopLayout(): boolean {
	return useSyncExternalStore(subscribe, getSnapshot, () => true)
}
