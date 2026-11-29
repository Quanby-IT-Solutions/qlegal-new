import {
	ENP_JUMP_SECTIONS,
	jumpHashForAnchor,
	parseProfileHash,
	PROFILE_JUMP_HIGHLIGHT_CLASS,
	PROFILE_JUMP_HIGHLIGHT_MS,
	profileAnchorForFocus,
	type EnpJumpHash,
} from "./profile-tabs"

let highlightTimer: number | undefined

export function prefersReducedMotion(): boolean {
	if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
		return false
	}
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function setProfileJumpHash(hash: EnpJumpHash) {
	if (typeof window === "undefined") return
	const { pathname, search } = window.location
	window.history.replaceState(window.history.state, "", `${pathname}${search}#${hash}`)
}

export function clearProfileJumpHighlights() {
	document
		.querySelectorAll(`.${PROFILE_JUMP_HIGHLIGHT_CLASS}`)
		.forEach(element => element.classList.remove(PROFILE_JUMP_HIGHLIGHT_CLASS))
}

export function highlightProfileJumpSection(hash: EnpJumpHash) {
	if (typeof document === "undefined") return
	clearProfileJumpHighlights()
	const section = document.querySelector(`[data-profile-jump="${hash}"]`)
	if (!(section instanceof HTMLElement)) return
	// Restart the pulse if the same section is jumped to again.
	void section.offsetWidth
	section.classList.add(PROFILE_JUMP_HIGHLIGHT_CLASS)
	window.clearTimeout(highlightTimer)
	highlightTimer = window.setTimeout(() => {
		section.classList.remove(PROFILE_JUMP_HIGHLIGHT_CLASS)
	}, PROFILE_JUMP_HIGHLIGHT_MS)
}

export function activateProfileJump(
	hash: string,
	options?: { updateHash?: boolean; scroll?: boolean }
): boolean {
	const parsed = parseProfileHash(hash)
	if (!parsed) return false
	const meta = ENP_JUMP_SECTIONS.find(section => section.hash === parsed)
	if (!meta) return false

	if (options?.updateHash !== false) setProfileJumpHash(parsed)

	const section = document.querySelector(`[data-profile-jump="${parsed}"]`)
	const heading = document.getElementById(meta.headingId)
	if (options?.scroll !== false && section instanceof HTMLElement) {
		section.scrollIntoView({
			behavior: prefersReducedMotion() ? "auto" : "smooth",
			block: "start",
		})
	}

	highlightProfileJumpSection(parsed)
	heading?.focus({ preventScroll: true })
	return true
}

export function activateProfileFocusTarget(focus: string): boolean {
	const anchorId = profileAnchorForFocus(focus)
	if (!anchorId) return false
	const target = document.getElementById(anchorId)
	if (target) {
		target.scrollIntoView({
			behavior: prefersReducedMotion() ? "auto" : "smooth",
			block: "start",
		})
	}
	const hash = jumpHashForAnchor(anchorId)
	if (hash) highlightProfileJumpSection(hash)
	return Boolean(target) || Boolean(hash)
}
