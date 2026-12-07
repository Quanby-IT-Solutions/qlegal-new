"use client"

import * as React from "react"

/** Smallest gap between the layout and visual viewport bottoms that counts as the keyboard being open. */
const KEYBOARD_OPEN_MIN_INSET_PX = 120
/** Gap kept above the sheet while the keyboard is open. */
const KEYBOARD_TOP_GAP_PX = 8

/**
 * Bounds a bottom sheet to the visual viewport (same approach as the mobile eDST sheet). With the
 * iOS keyboard open the layout viewport keeps its full height, so a `bottom`-anchored `fixed`
 * sheet can end up partly off-screen. While the keyboard is open the sheet is pinned to the
 * visual viewport's top with an explicit height, so its header, scrolling body and footer fit.
 */
export function useViewportCappedSheetStyle(open: boolean): React.CSSProperties | undefined {
	const [style, setStyle] = React.useState<React.CSSProperties>()

	React.useEffect(() => {
		if (!open) {
			setStyle(undefined)
			return
		}
		const viewport = window.visualViewport
		if (!viewport) return

		const update = () => {
			const keyboardInset = Math.max(
				0,
				Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
			)
			if (keyboardInset >= KEYBOARD_OPEN_MIN_INSET_PX) {
				const height = Math.max(0, Math.round(viewport.height - KEYBOARD_TOP_GAP_PX))
				setStyle({
					top: Math.round(viewport.offsetTop) + KEYBOARD_TOP_GAP_PX,
					bottom: "auto",
					height,
					maxHeight: height,
				})
				return
			}
			setStyle({
				maxHeight: Math.round(Math.min(viewport.height, window.innerHeight * 0.9)),
			})
		}
		update()
		viewport.addEventListener("resize", update)
		viewport.addEventListener("scroll", update)
		window.addEventListener("resize", update)
		return () => {
			viewport.removeEventListener("resize", update)
			viewport.removeEventListener("scroll", update)
			window.removeEventListener("resize", update)
		}
	}, [open])

	return style
}
