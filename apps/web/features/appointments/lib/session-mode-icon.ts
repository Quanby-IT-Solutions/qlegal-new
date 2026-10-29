import { Building02Icon, UserMultiple02Icon, Video01Icon } from "@hugeicons/core-free-icons"
import type { IconSvgElement } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

/**
 * Video for REN, a building for IEN, people for Hybrid.
 *
 * Both brand palettes are short on hues once red is reserved for destructive — NotarioPH is
 * navy, blue and red; Quanby Legal purple, violet and magenta — so there is no honest way to
 * give each of the three modes its own tint. The icon is what carries the mode apart from the
 * words, the way the transactions status chips carry theirs by shape as well as colour.
 */
export function sessionModeIcon(mode: Appointment["sessionMode"]): IconSvgElement {
	if (mode === "remote") return Video01Icon
	if (mode === "hybrid") return UserMultiple02Icon
	return Building02Icon
}
