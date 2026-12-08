import * as React from "react"

/** The visible area must be this much shorter than the stable height to count as a keyboard. */
export const KEYBOARD_MIN_SHRINK_PX = 120

/** Fields that bring up the on-screen keyboard (checkboxes, radios and buttons do not). */
const NO_KEYBOARD_INPUT_TYPES = new Set([
	"button",
	"checkbox",
	"color",
	"file",
	"hidden",
	"image",
	"radio",
	"range",
	"reset",
	"submit",
])

function opensKeyboard(el: Element | null): el is HTMLElement {
	if (!(el instanceof HTMLElement)) return false
	if (el instanceof HTMLInputElement) {
		return !el.readOnly && !el.disabled && !NO_KEYBOARD_INPUT_TYPES.has(el.type)
	}
	if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled
	return el.isContentEditable
}

/**
 * True while the on-screen keyboard is open for a field outside `ignoreRef`.
 *
 * Needs both signals: an editable field has focus, and the visible area (visualViewport,
 * falling back to innerHeight) is clearly shorter than the stable layout height. On iOS the
 * keyboard shrinks the visual viewport and lifts `fixed bottom-0` elements above it, so
 * those elements compete with the field for the small visible area; callers hide them while
 * this is true and restore them, unchanged, when it turns false. Off unless `enabled`.
 */
export function useMobileKeyboardOpen(
	enabled: boolean,
	ignoreRef?: React.RefObject<HTMLElement | null>
): boolean {
	const [open, setOpen] = React.useState(false)
	React.useEffect(() => {
		if (!enabled) {
			setOpen(false)
			return
		}
		const viewport = window.visualViewport
		let stableHeight = Math.max(window.innerHeight, viewport?.height ?? 0)
		let stableWidth = window.innerWidth
		const visibleHeight = () => viewport?.height ?? window.innerHeight
		const update = () => {
			const active = document.activeElement
			const focused =
				opensKeyboard(active) && !(ignoreRef?.current && ignoreRef.current.contains(active))
			// A rotation changes the stable height; only learn it while no keyboard can be up.
			if (window.innerWidth !== stableWidth) {
				stableWidth = window.innerWidth
				stableHeight = Math.max(window.innerHeight, visibleHeight())
			} else if (!focused) {
				stableHeight = Math.max(window.innerHeight, visibleHeight())
			} else {
				stableHeight = Math.max(stableHeight, window.innerHeight)
			}
			setOpen(focused && stableHeight - visibleHeight() > KEYBOARD_MIN_SHRINK_PX)
		}
		let timer: number | undefined
		// Focus moves field to field through a brief gap with nothing focused; settle first.
		const onFocusOut = () => {
			window.clearTimeout(timer)
			timer = window.setTimeout(update, 0)
		}
		document.addEventListener("focusin", update)
		document.addEventListener("focusout", onFocusOut)
		window.addEventListener("resize", update)
		viewport?.addEventListener("resize", update)
		viewport?.addEventListener("scroll", update)
		update()
		return () => {
			window.clearTimeout(timer)
			document.removeEventListener("focusin", update)
			document.removeEventListener("focusout", onFocusOut)
			window.removeEventListener("resize", update)
			viewport?.removeEventListener("resize", update)
			viewport?.removeEventListener("scroll", update)
		}
	}, [enabled, ignoreRef])
	return enabled && open
}
