export type BrandFont = "pt-serif" | "poppins"

const STORAGE_KEY = "ql-brand-font"
const FONT_CHANGE_EVENT = "ql-brand-font-change"

export const defaultBrandFont: BrandFont = "pt-serif"

export function isBrandFont(value: string | null | undefined): value is BrandFont {
	return value === "pt-serif" || value === "poppins"
}

export function loadBrandFont(): BrandFont {
	if (typeof window === "undefined") return defaultBrandFont
	try {
		const value = window.localStorage.getItem(STORAGE_KEY)
		if (isBrandFont(value)) return value
	} catch {
		// ignore
	}
	return defaultBrandFont
}

export function saveBrandFont(font: BrandFont): void {
	window.localStorage.setItem(STORAGE_KEY, font)
	window.dispatchEvent(new CustomEvent(FONT_CHANGE_EVENT, { detail: font }))
}

export function subscribeBrandFont(onStoreChange: () => void): () => void {
	const onCustom = () => onStoreChange()
	const onStorage = (event: StorageEvent) => {
		if (event.key === STORAGE_KEY) onStoreChange()
	}
	window.addEventListener(FONT_CHANGE_EVENT, onCustom)
	window.addEventListener("storage", onStorage)
	return () => {
		window.removeEventListener(FONT_CHANGE_EVENT, onCustom)
		window.removeEventListener("storage", onStorage)
	}
}
