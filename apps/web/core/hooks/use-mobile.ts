import * as React from "react"
import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

function subscribeToViewport(onChange: () => void): () => void {
	const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
	mql.addEventListener("change", onChange)
	window.addEventListener("resize", onChange)
	return () => {
		mql.removeEventListener("change", onChange)
		window.removeEventListener("resize", onChange)
	}
}

function getIsMobileSnapshot(): boolean {
	return window.innerWidth < MOBILE_BREAKPOINT
}

export function useIsMobile(): boolean {
	return useSyncExternalStore(subscribeToViewport, getIsMobileSnapshot, () => false)
}
