"use client"

import * as React from "react"

export type CompactPanelHeaderSlots = { subtitle: HTMLElement | null; actions: HTMLElement | null }

export const CompactPanelHeaderSlotsContext = React.createContext<CompactPanelHeaderSlots | null>(
	null
)

/**
 * DOM slots inside the compact panel header (a sub-line under the title and an actions area
 * before Close). A panel can portal small, data-dependent bits into them (for example the
 * document count and Upload) without owning the header. `null` outside a `CompactPanelFrame`.
 */
export function useCompactPanelHeaderSlots(): CompactPanelHeaderSlots | null {
	return React.useContext(CompactPanelHeaderSlotsContext)
}
