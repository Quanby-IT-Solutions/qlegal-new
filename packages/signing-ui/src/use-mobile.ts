"use client"

import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

/**
 * True when the viewport is narrower than `breakpoint`.
 *
 * The breakpoint is a parameter because "mobile" is not one number: the
 * default 768 suits the navbar and sidebar, but a screen whose layout only
 * resolves into columns at `xl` is still effectively a small screen at 1000px.
 * Passing the width that matters for a given layout beats forcing every caller
 * onto a single global threshold.
 *
 * Uses `useSyncExternalStore` so the first client paint matches the real
 * viewport — an `useState(undefined)` + effect pattern briefly reported
 * desktop and flashed the wrong shell on phones.
 */
export function useIsMobile(breakpoint: number = MOBILE_BREAKPOINT) {
	return useSyncExternalStore(
		onStoreChange => {
			const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`)
			mql.addEventListener("change", onStoreChange)
			return () => mql.removeEventListener("change", onStoreChange)
		},
		() => window.innerWidth < breakpoint,
		() => false
	)
}
