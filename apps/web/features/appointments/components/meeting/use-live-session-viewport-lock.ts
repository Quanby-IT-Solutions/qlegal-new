"use client"

import * as React from "react"

const LOCK_ATTRIBUTE = "liveSessionLock"
const HEIGHT_VAR = "--live-vvh"
const OFFSET_VAR = "--live-vvt"

/**
 * Compact live session only: pins the page to the visible viewport while the session is open.
 *
 * iOS resolves `100vh` (the public layout's `min-h-screen`) to the large viewport, with
 * the browser toolbar retracted, while `100dvh` is the current, smaller one. The difference
 * let the page scroll and showed white body below the meeting card. Locking html/body overflow
 * and sizing the fixed shell from `visualViewport` keeps it to exactly one screen, including
 * in WKWebView browsers (Brave, Chrome on iOS) that resize their own toolbars.
 */
export function useLiveSessionViewportLock(enabled: boolean) {
	React.useEffect(() => {
		if (!enabled || typeof window === "undefined") return undefined
		const root = document.documentElement
		const viewport = window.visualViewport

		const sync = () => {
			const height = viewport?.height ?? window.innerHeight
			root.style.setProperty(HEIGHT_VAR, `${Math.round(height)}px`)
			// The keyboard can pan the visual viewport; follow it so the shell stays in view.
			root.style.setProperty(OFFSET_VAR, `${Math.max(0, Math.round(viewport?.offsetTop ?? 0))}px`)
		}

		root.dataset[LOCK_ATTRIBUTE] = "true"
		sync()
		viewport?.addEventListener("resize", sync)
		viewport?.addEventListener("scroll", sync)
		window.addEventListener("orientationchange", sync)
		window.addEventListener("resize", sync)

		return () => {
			viewport?.removeEventListener("resize", sync)
			viewport?.removeEventListener("scroll", sync)
			window.removeEventListener("orientationchange", sync)
			window.removeEventListener("resize", sync)
			delete root.dataset[LOCK_ATTRIBUTE]
			root.style.removeProperty(HEIGHT_VAR)
			root.style.removeProperty(OFFSET_VAR)
		}
	}, [enabled])
}

/** Render inside the compact live shell only, so lobby/loading screens keep normal scrolling. */
export function LiveSessionViewportLock() {
	useLiveSessionViewportLock(true)
	return null
}
