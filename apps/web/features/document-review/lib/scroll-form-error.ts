/**
 * Bring the first invalid control into one scrollport.
 *
 * `Element.scrollIntoView` also scrolls the page behind a fixed dialog, so callers
 * pass the modal's own overflow element and this module never touches `window`.
 */

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"
const REVEAL_PADDING = 12

const CANDIDATE_SELECTOR = [
	"input",
	"select",
	"textarea",
	"button",
	"a[href]",
	"[role='combobox']",
	"[role='radio']",
	"[role='checkbox']",
	"[role='switch']",
	"[tabindex]",
].join(", ")

export type InvalidFieldTarget = {
	focus: HTMLElement
	/** Label, control, and linked description/error nodes to keep on screen. */
	reveal: HTMLElement[]
}

function isHidden(el: HTMLElement): boolean {
	if (el.hidden || el.getAttribute("aria-hidden") === "true") return true
	if (el.closest("[hidden], [aria-hidden='true'], [inert]")) return true
	let current: HTMLElement | null = el
	while (current) {
		const style = window.getComputedStyle(current)
		if (
			style.display === "none" ||
			style.visibility === "hidden" ||
			style.visibility === "collapse"
		) {
			return true
		}
		current = current.parentElement
	}
	return false
}

function isDisabled(el: HTMLElement): boolean {
	if (el.getAttribute("aria-disabled") === "true") return true
	return el.matches(":disabled")
}

/** Native fields plus the combobox and radio primitives this form actually renders. */
function isFocusableControl(el: HTMLElement): boolean {
	if (isHidden(el) || isDisabled(el)) return false
	if (el instanceof HTMLInputElement && el.type === "hidden") return false
	if (
		el instanceof HTMLInputElement ||
		el instanceof HTMLSelectElement ||
		el instanceof HTMLTextAreaElement ||
		el instanceof HTMLButtonElement ||
		(el instanceof HTMLAnchorElement && el.hasAttribute("href"))
	) {
		return true
	}
	const role = el.getAttribute("role")
	if (role === "combobox" || role === "radio" || role === "checkbox" || role === "switch") {
		return true
	}
	const tabIndex = el.getAttribute("tabindex")
	if (tabIndex === null) return false
	const index = Number(tabIndex)
	return Number.isFinite(index) && index >= 0
}

function resolveFocusable(el: HTMLElement): HTMLElement | null {
	if (isFocusableControl(el)) return el
	const descendants = el.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR)
	for (const node of descendants) {
		if (isFocusableControl(node)) return node
	}
	return null
}

function pushNode(nodes: HTMLElement[], node: Element | null) {
	if (!(node instanceof HTMLElement) || isHidden(node) || nodes.includes(node)) return
	nodes.push(node)
}

function linkedNodes(owner: HTMLElement, attribute: "aria-labelledby" | "aria-describedby") {
	return (owner.getAttribute(attribute) ?? "").split(/\s+/).filter(Boolean)
}

function revealNodes(invalid: HTMLElement, focus: HTMLElement): HTMLElement[] {
	const nodes: HTMLElement[] = []
	pushNode(nodes, focus)
	pushNode(nodes, invalid)
	const labelOwner = focus.id ? focus : invalid
	if (labelOwner.id) {
		pushNode(
			nodes,
			labelOwner.ownerDocument.querySelector(`label[for="${CSS.escape(labelOwner.id)}"]`)
		)
	}
	for (const id of [
		...linkedNodes(focus, "aria-labelledby"),
		...linkedNodes(invalid, "aria-labelledby"),
		...linkedNodes(focus, "aria-describedby"),
		...linkedNodes(invalid, "aria-describedby"),
	]) {
		pushNode(nodes, invalid.ownerDocument.getElementById(id))
	}
	return nodes
}

/** First enabled, visible, focusable invalid control in document order. */
export function firstInvalidField(root: ParentNode): InvalidFieldTarget | null {
	const marked = root.querySelectorAll<HTMLElement>('[aria-invalid="true"]')
	for (const el of marked) {
		if (isHidden(el)) continue
		const focus = resolveFocusable(el)
		if (!focus) continue
		return { focus, reveal: revealNodes(el, focus) }
	}
	return null
}

function scrollBehavior(): ScrollBehavior {
	return window.matchMedia(REDUCED_MOTION_QUERY).matches ? "auto" : "smooth"
}

/** Scroll `container` only, enough to show the label and the linked error. */
export function revealInScrollport(container: HTMLElement, reveal: readonly HTMLElement[]): void {
	const visible = reveal.filter(node => node.isConnected && !isHidden(node))
	if (visible.length === 0) return

	let top = Infinity
	let bottom = -Infinity
	for (const node of visible) {
		const rect = node.getBoundingClientRect()
		top = Math.min(top, rect.top)
		bottom = Math.max(bottom, rect.bottom)
	}
	if (!Number.isFinite(top) || !Number.isFinite(bottom)) return

	const containerRect = container.getBoundingClientRect()
	const viewTop = containerRect.top + REVEAL_PADDING
	const viewBottom = containerRect.bottom - REVEAL_PADDING
	const unionHeight = bottom - top
	const viewHeight = viewBottom - viewTop
	let delta = 0
	if (unionHeight > viewHeight) {
		delta = top - viewTop
	} else if (top < viewTop) {
		delta = top - viewTop
	} else if (bottom > viewBottom) {
		delta = bottom - viewBottom
	} else {
		return
	}

	const nextTop = Math.max(0, container.scrollTop + delta)
	if (nextTop === container.scrollTop) return
	container.scrollTo({ top: nextTop, behavior: scrollBehavior() })
}

/** Nearest ancestor that actually scrolls, if any. Never returns `window`. */
export function closestScrollport(start: HTMLElement): HTMLElement | null {
	let current: HTMLElement | null = start.parentElement
	while (current && current !== current.ownerDocument.documentElement) {
		const overflowY = window.getComputedStyle(current).overflowY
		if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
			return current
		}
		current = current.parentElement
	}
	return null
}

/**
 * Focus the first visible invalid control and scroll only its overflow parent
 * (or `preferredContainer`) far enough to show it.
 */
export function revealAndFocusFirstInvalidField(
	root: ParentNode,
	preferredContainer?: HTMLElement | null
): HTMLElement | null {
	const target = firstInvalidField(root)
	if (!target) return null
	const container = preferredContainer ?? closestScrollport(target.focus)
	if (container) revealInScrollport(container, target.reveal)
	target.focus.focus({ preventScroll: true })
	return target.focus
}
