"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"

const SCROLL_KEYS = new Set([
	"ArrowUp",
	"ArrowDown",
	"PageUp",
	"PageDown",
	"Home",
	"End",
	" ",
	"Spacebar",
])

function isTourUiTarget(target: EventTarget | null): boolean {
	if (!(target instanceof Element)) return false
	return Boolean(
		target.closest('[data-name="nextstep-card"], [data-tour-card], [data-name="nextstep-pointer"]')
	)
}

/**
 * Freezes user scrolling while a NextStep tour is visible so the spotlight
 * does not drift with page/dialog content. Programmatic scrollIntoView used
 * when advancing steps still works.
 */
export function TourScrollLock() {
	const { isNextStepVisible } = useNextStep()

	React.useEffect(() => {
		if (!isNextStepVisible) return

		const html = document.documentElement
		const body = document.body
		const previousHtmlOverflow = html.style.overflow
		const previousBodyOverflow = body.style.overflow
		const previousHtmlOverscroll = html.style.overscrollBehavior
		const previousBodyOverscroll = body.style.overscrollBehavior

		html.style.overflow = "hidden"
		body.style.overflow = "hidden"
		html.style.overscrollBehavior = "none"
		body.style.overscrollBehavior = "none"
		html.dataset.tourScrollLock = "true"

		const blockScrollGesture = (event: Event) => {
			if (isTourUiTarget(event.target)) return
			event.preventDefault()
		}

		const blockScrollKeys = (event: KeyboardEvent) => {
			if (!SCROLL_KEYS.has(event.key)) return
			if (isTourUiTarget(event.target)) return
			event.preventDefault()
		}

		window.addEventListener("wheel", blockScrollGesture, { passive: false, capture: true })
		window.addEventListener("touchmove", blockScrollGesture, { passive: false, capture: true })
		window.addEventListener("keydown", blockScrollKeys, { capture: true })

		return () => {
			html.style.overflow = previousHtmlOverflow
			body.style.overflow = previousBodyOverflow
			html.style.overscrollBehavior = previousHtmlOverscroll
			body.style.overscrollBehavior = previousBodyOverscroll
			delete html.dataset.tourScrollLock
			window.removeEventListener("wheel", blockScrollGesture, { capture: true })
			window.removeEventListener("touchmove", blockScrollGesture, { capture: true })
			window.removeEventListener("keydown", blockScrollKeys, { capture: true })
		}
	}, [isNextStepVisible])

	return null
}
