export type AuthFont = "pt-serif" | "inter"

const STORAGE_KEY = "ql-auth-font"
const FONT_CHANGE_EVENT = "ql-auth-font-change"

/** Auth pages default to Inter; independent from ENP portal font. */
export const defaultAuthFont: AuthFont = "inter"

export function isAuthFont(value: string | null | undefined): value is AuthFont {
	return value === "pt-serif" || value === "inter"
}

/** Map legacy Poppins preference to Inter. */
function normalizeAuthFont(value: string | null): AuthFont | null {
	if (value === "poppins") return "inter"
	if (isAuthFont(value)) return value
	return null
}

export function loadAuthFont(): AuthFont {
	if (typeof window === "undefined") return defaultAuthFont
	try {
		const value = window.localStorage.getItem(STORAGE_KEY)
		const font = normalizeAuthFont(value)
		if (font) return font
	} catch {
		// ignore
	}
	return defaultAuthFont
}

export function saveAuthFont(font: AuthFont): void {
	window.localStorage.setItem(STORAGE_KEY, font)
	window.dispatchEvent(new CustomEvent(FONT_CHANGE_EVENT, { detail: font }))
}

export function subscribeAuthFont(onStoreChange: () => void): () => void {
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
