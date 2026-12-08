"use client"

import * as React from "react"

/**
 * True only on the ENP Send quote page below md. Shared fields hide static helper
 * copy when this is set; desktop and every other page stay unchanged.
 */
export const SendQuoteMobileHintsContext = React.createContext(false)

export function useHideSendQuoteMobileHints(): boolean {
	return React.useContext(SendQuoteMobileHintsContext)
}
