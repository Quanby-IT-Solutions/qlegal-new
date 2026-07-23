"use client"

import * as React from "react"
import { useSyncExternalStore } from "react"

import {
	defaultBrandFont,
	loadBrandFont,
	saveBrandFont,
	subscribeBrandFont,
	type BrandFont,
} from "@/core/lib/brand-font-preference"

interface BrandFontContextValue {
	font: BrandFont
	setFont: (font: BrandFont) => void
}

const BrandFontContext = React.createContext<BrandFontContextValue | null>(null)

function useBrandFontSnapshot(): BrandFont {
	return useSyncExternalStore(subscribeBrandFont, loadBrandFont, () => defaultBrandFont)
}

export function BrandFontProvider({ children }: { children: React.ReactNode }) {
	const font = useBrandFontSnapshot()

	const setFont = React.useCallback((next: BrandFont) => {
		saveBrandFont(next)
	}, [])

	const value = React.useMemo(() => ({ font, setFont }), [font, setFont])

	return <BrandFontContext.Provider value={value}>{children}</BrandFontContext.Provider>
}

export function useBrandFont(): BrandFontContextValue {
	const context = React.useContext(BrandFontContext)
	const font = useBrandFontSnapshot()

	if (!context) {
		return {
			font,
			setFont: saveBrandFont,
		}
	}

	return context
}
