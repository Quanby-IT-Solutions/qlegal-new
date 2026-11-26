import {
	syncEnpApplyDemoTourStep,
	syncEnpDemoTourStep,
	syncPrincipalDemoTourStep,
	syncRenPrincipalSessionDemoTourStep,
	syncRenSessionDemoTourStep,
	syncSessionDemoTourStep,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import {
	BOOK_NOTARIZATION_TOUR,
	ENP_APPLY_TOUR,
	ENP_PROFILE_TOUR,
	ENP_SEND_QUOTE_BTN_STEP,
	ENP_SEND_QUOTE_DIALOG_LAST_STEP,
	ENP_SEND_QUOTE_DIALOG_STEP,
	IEN_LIVE_ENP_SESSION_TOUR,
	IEN_LIVE_ENP_TOUR,
	IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
	IEN_SESSION_QUICKSIGN_FIRST_STEP,
	NOTARIAL_BOOK_TOUR,
	PRINCIPAL_REVIEW_QUOTE_DIALOG_STEP,
	REN_LIVE_ENP_SESSION_TOUR,
	REN_LIVE_PRINCIPAL_SESSION_TOUR,
	REN_PRINCIPAL_MEETING_FIRST_STEP,
	REN_SESSION_MEETING_FIRST_STEP,
	tourAnchors,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "@/features/guided-tours/lib/tour-ids"
import { getTourStepSelector } from "@/features/guided-tours/lib/tour-registry"
import {
	closeUploadDocumentForTour,
	openUploadDocumentForTour,
} from "@/features/guided-tours/lib/upload-document-tour-bridge"
import { syncProfileSectionTabForTour } from "@/features/profile/lib/profile-section-tab-tour-bridge"
import { getProfileTabsForRole, tabForProfileAnchor } from "@/features/profile/lib/profile-tabs"

const DIALOG_SCROLL_SETTLE_MS = 240
const DEFAULT_SCROLL_SETTLE_MS = 80
const ENP_SEND_QUOTE_BTN_SCROLL_SETTLE_MS = 0
const DEMO_DIALOG_MOUNT_MS = 220
// Book Notarization drives a real (animated) upload dialog, so it needs a longer
// settle than the default to let the dialog animation and smooth scroll finish
// before NextStep repositions the highlight card.
const BOOK_NOTARIZATION_SCROLL_SETTLE_MS = 360
// The Notarial Book register table scrolls horizontally, so far-right columns
// need extra time for the smooth scroll to finish before the highlight card
// repositions over the target cell.
const NOTARIAL_BOOK_SCROLL_SETTLE_MS = 320
const POLL_INTERVAL_MS = 16
const MAX_POLL_ATTEMPTS = 40

function isEnpSendQuoteButtonStep(tourId: string, stepIndex: number) {
	return tourId === IEN_LIVE_ENP_TOUR && stepIndex === ENP_SEND_QUOTE_BTN_STEP
}

function isBookNotarizationDialogStep(tourId: string, stepIndex: number) {
	return tourId === BOOK_NOTARIZATION_TOUR && stepIndex >= UPLOAD_FORM_TOUR_STEP_INDEX
}

function needsDemoDialogMountDelay(tourId: string, stepIndex: number) {
	return (
		(tourId === IEN_LIVE_ENP_TOUR &&
			stepIndex >= ENP_SEND_QUOTE_DIALOG_STEP &&
			stepIndex <= ENP_SEND_QUOTE_DIALOG_LAST_STEP) ||
		(tourId === IEN_LIVE_PRINCIPAL_QUOTE_TOUR && stepIndex >= PRINCIPAL_REVIEW_QUOTE_DIALOG_STEP) ||
		(tourId === IEN_LIVE_ENP_SESSION_TOUR && stepIndex >= IEN_SESSION_QUICKSIGN_FIRST_STEP) ||
		(tourId === REN_LIVE_ENP_SESSION_TOUR && stepIndex >= REN_SESSION_MEETING_FIRST_STEP) ||
		(tourId === REN_LIVE_PRINCIPAL_SESSION_TOUR && stepIndex >= REN_PRINCIPAL_MEETING_FIRST_STEP)
	)
}

function getTourUiSettleMs(tourId: string, stepIndex: number) {
	if (isEnpSendQuoteButtonStep(tourId, stepIndex)) return 0
	if (needsDemoDialogMountDelay(tourId, stepIndex)) return DEMO_DIALOG_MOUNT_MS
	return 0
}

function getScrollSettleMs(tourId: string, stepIndex: number) {
	if (isEnpSendQuoteButtonStep(tourId, stepIndex)) return ENP_SEND_QUOTE_BTN_SCROLL_SETTLE_MS
	if (needsDemoDialogMountDelay(tourId, stepIndex)) return DIALOG_SCROLL_SETTLE_MS
	if (tourId === BOOK_NOTARIZATION_TOUR) return BOOK_NOTARIZATION_SCROLL_SETTLE_MS
	if (tourId === NOTARIAL_BOOK_TOUR) return NOTARIAL_BOOK_SCROLL_SETTLE_MS
	return DEFAULT_SCROLL_SETTLE_MS
}

function needsTourUiSettle(tourId: string, stepIndex: number) {
	return (
		getTourUiSettleMs(tourId, stepIndex) > 0 ||
		isEnpSendQuoteButtonStep(tourId, stepIndex) ||
		tourId === ENP_PROFILE_TOUR
	)
}

function waitForDomPaint(doubleFrame = false): Promise<void> {
	return new Promise(resolve => {
		requestAnimationFrame(() => {
			if (doubleFrame) {
				requestAnimationFrame(() => resolve())
				return
			}
			resolve()
		})
	})
}

function isTourTargetVisible(element: Element) {
	if (!(element instanceof HTMLElement)) return false

	const rect = element.getBoundingClientRect()
	if (rect.width <= 0 || rect.height <= 0) return false

	let node: HTMLElement | null = element
	while (node) {
		const style = window.getComputedStyle(node)
		if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
			return false
		}
		node = node.parentElement
	}

	return true
}

function queryTourTarget(tourId: string, stepIndex: number): Element | null {
	const selector = getTourStepSelector(tourId, stepIndex)
	if (!selector) return null

	const element = document.querySelector(selector)
	if (!element || !isTourTargetVisible(element)) return null

	return element
}

function scrollTourTarget(tourId: string, stepIndex: number) {
	const element = queryTourTarget(tourId, stepIndex)
	if (!element) return

	const isDialogStep =
		needsDemoDialogMountDelay(tourId, stepIndex) || isBookNotarizationDialogStep(tourId, stepIndex)
	const isInstant = isEnpSendQuoteButtonStep(tourId, stepIndex)
	// The Notarial Book register scrolls horizontally; centering the highlighted
	// cell in both axes keeps the tour card from overflowing (and clipping its
	// Next button) when the target sits near the left or right edge of the table.
	const isRegisterCell =
		tourId === NOTARIAL_BOOK_TOUR && element.closest('[data-slot="table"]') !== null
	// Tall profile cards (schedule / reviews): pin the top into view so a
	// side:"top" instruction stays on-screen while the whole card is spotlighted.
	const isTallProfileSection =
		element.id === tourAnchors.profileScheduleAvailability ||
		element.id === tourAnchors.profileClientReviews
	// Profile sections/fields are tall; centering keeps the card (which renders
	// directly below the target) within the visible viewport.
	const centerBlock =
		!isTallProfileSection && (isDialogStep || tourId === ENP_PROFILE_TOUR || isRegisterCell)

	element.scrollIntoView({
		behavior: isInstant ? "auto" : "smooth",
		block: isTallProfileSection ? "start" : centerBlock ? "center" : "nearest",
		inline: isRegisterCell
			? "center"
			: tourId === BOOK_NOTARIZATION_TOUR && stepIndex === 1
				? "end"
				: "nearest",
	})
}

function notifyTourLayoutChange() {
	window.dispatchEvent(new Event("resize"))
}

export function prepareTourStep(tourId: string, stepIndex: number) {
	if (tourId === BOOK_NOTARIZATION_TOUR) {
		if (stepIndex >= UPLOAD_FORM_TOUR_STEP_INDEX) {
			openUploadDocumentForTour()
		} else {
			closeUploadDocumentForTour()
		}
		return
	}

	if (tourId === IEN_LIVE_ENP_TOUR) {
		syncEnpDemoTourStep(stepIndex)
		return
	}

	if (tourId === IEN_LIVE_PRINCIPAL_QUOTE_TOUR) {
		syncPrincipalDemoTourStep(stepIndex)
		return
	}

	if (tourId === IEN_LIVE_ENP_SESSION_TOUR) {
		syncSessionDemoTourStep(stepIndex)
		return
	}

	if (tourId === REN_LIVE_ENP_SESSION_TOUR) {
		syncRenSessionDemoTourStep(stepIndex)
		return
	}

	if (tourId === REN_LIVE_PRINCIPAL_SESSION_TOUR) {
		syncRenPrincipalSessionDemoTourStep(stepIndex)
		return
	}

	if (tourId === ENP_APPLY_TOUR) {
		syncEnpApplyDemoTourStep(stepIndex)
		return
	}

	if (tourId === ENP_PROFILE_TOUR) {
		const selector = getTourStepSelector(tourId, stepIndex)
		const id = selector?.startsWith("#") ? selector.slice(1) : selector
		if (!id) return
		const tab = tabForProfileAnchor(id, getProfileTabsForRole("enp", { includeSignature: true }))
		syncProfileSectionTabForTour(tab ?? "overview")
	}
}

async function waitForTourUiSettle(tourId: string, stepIndex: number) {
	if (!needsTourUiSettle(tourId, stepIndex)) return

	await waitForDomPaint(needsDemoDialogMountDelay(tourId, stepIndex) || tourId === ENP_PROFILE_TOUR)

	const settleMs = getTourUiSettleMs(tourId, stepIndex)
	if (settleMs > 0) {
		await new Promise<void>(resolve => window.setTimeout(resolve, settleMs))
	}
}

function finishTourTargetReady(tourId: string, stepIndex: number, onReady: () => void) {
	const scrollSettleMs = getScrollSettleMs(tourId, stepIndex)

	if (scrollSettleMs <= 0) {
		notifyTourLayoutChange()
		onReady()
		return
	}

	window.setTimeout(() => {
		notifyTourLayoutChange()
		onReady()
	}, scrollSettleMs)
}

async function whenTourTargetReady(
	tourId: string,
	stepIndex: number,
	onReady: () => void,
	attempt = 0,
	uiSettleDone = false
) {
	if (attempt === 0) {
		prepareTourStep(tourId, stepIndex)
	}

	if (!uiSettleDone) {
		await waitForTourUiSettle(tourId, stepIndex)
		uiSettleDone = true
	}

	const element = queryTourTarget(tourId, stepIndex)
	if (element) {
		scrollTourTarget(tourId, stepIndex)
		finishTourTargetReady(tourId, stepIndex, onReady)
		return
	}

	if (attempt >= MAX_POLL_ATTEMPTS) {
		onReady()
		return
	}

	window.setTimeout(
		() => void whenTourTargetReady(tourId, stepIndex, onReady, attempt + 1, uiSettleDone),
		POLL_INTERVAL_MS
	)
}

export function advanceTourToStep(tourId: string, stepIndex: number, advance: () => void) {
	void whenTourTargetReady(tourId, stepIndex, advance)
}

export function scrollTourTargetIntoView(tourId: string, stepIndex: number, delayMs = 0) {
	window.setTimeout(() => {
		void (async () => {
			prepareTourStep(tourId, stepIndex)
			await waitForTourUiSettle(tourId, stepIndex)
			scrollTourTarget(tourId, stepIndex)
			finishTourTargetReady(tourId, stepIndex, notifyTourLayoutChange)
		})()
	}, delayMs)
}

/** @deprecated Use scrollTourTargetIntoView(tourId, stepIndex) */
export function scrollBookNotarizationTourTargetIntoView(stepIndex: number, delayMs = 0) {
	scrollTourTargetIntoView(BOOK_NOTARIZATION_TOUR, stepIndex, delayMs)
}
