const EDGE_MARGIN_PX = 10

/**
 * Keeps the NextStep card inside the visual viewport. NextStep centers
 * `side: "top"|"bottom"` cards on the spotlight; narrow/right-edge targets
 * (e.g. Submit) push half the card off-screen on mobile/tablet.
 */
export function clampTourCardToViewport(card: HTMLElement, margin = EDGE_MARGIN_PX) {
	card.style.setProperty("--tour-clamp-x", "0px")
	card.style.setProperty("--tour-clamp-y", "0px")

	const rect = card.getBoundingClientRect()
	const vw = window.innerWidth
	const vh = window.innerHeight

	let shiftX = 0
	let shiftY = 0

	if (rect.left < margin) {
		shiftX = margin - rect.left
	} else if (rect.right > vw - margin) {
		shiftX = vw - margin - rect.right
	}

	if (rect.top < margin) {
		shiftY = margin - rect.top
	} else if (rect.bottom > vh - margin) {
		shiftY = vh - margin - rect.bottom
	}

	if (shiftX !== 0) {
		card.style.setProperty("--tour-clamp-x", `${shiftX}px`)
	}
	if (shiftY !== 0) {
		card.style.setProperty("--tour-clamp-y", `${shiftY}px`)
	}
}

export function findActiveTourCard(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-name="nextstep-card"]')
}
