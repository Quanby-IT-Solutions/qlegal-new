import { bookNotarizationTour } from "@/features/guided-tours/lib/book-notarization-tour"
import { UPLOAD_FORM_TOUR_STEP_INDEX } from "@/features/guided-tours/lib/tour-ids"
import { openUploadDocumentForTour } from "@/features/guided-tours/lib/upload-document-tour-bridge"

const TOUR_SCROLL_SETTLE_MS = 360

function queryTourTarget(stepIndex: number): Element | null {
	const selector = bookNotarizationTour.steps[stepIndex]?.selector
	if (!selector) return null
	return document.querySelector(selector)
}

function scrollTourTarget(stepIndex: number) {
	const element = queryTourTarget(stepIndex)
	if (!element) return

	element.scrollIntoView({
		behavior: "smooth",
		block: stepIndex >= UPLOAD_FORM_TOUR_STEP_INDEX ? "center" : "nearest",
		inline: stepIndex === 1 ? "end" : "nearest",
	})
}

function notifyTourLayoutChange() {
	window.dispatchEvent(new Event("resize"))
}

function whenTourTargetReady(stepIndex: number, onReady: () => void, attempt = 0) {
	if (stepIndex === UPLOAD_FORM_TOUR_STEP_INDEX) {
		openUploadDocumentForTour()
	}

	const element = queryTourTarget(stepIndex)
	if (element) {
		scrollTourTarget(stepIndex)
		window.setTimeout(() => {
			notifyTourLayoutChange()
			onReady()
		}, TOUR_SCROLL_SETTLE_MS)
		return
	}

	if (attempt >= 30) {
		onReady()
		return
	}

	window.setTimeout(() => whenTourTargetReady(stepIndex, onReady, attempt + 1), 50)
}

export function advanceTourToStep(stepIndex: number, advance: () => void) {
	whenTourTargetReady(stepIndex, advance)
}

export function scrollTourTargetIntoView(stepIndex: number, delayMs = 0) {
	window.setTimeout(() => {
		scrollTourTarget(stepIndex)
		window.setTimeout(notifyTourLayoutChange, TOUR_SCROLL_SETTLE_MS)
	}, delayMs)
}
