export type FontSizePreference = "small" | "normal" | "large"

/**
 * Stored on this device, like the theme. The root `font-size` for each value lives in
 * globals.css (`html[data-font-size]`); every rem-based size in the app scales from it.
 */
const STORAGE_KEY = "qlegal-font-size"

export const defaultFontSizePreference: FontSizePreference = "normal"

function isFontSizePreference(value: unknown): value is FontSizePreference {
	return value === "small" || value === "normal" || value === "large"
}

export function loadFontSizePreference(): FontSizePreference {
	if (typeof window === "undefined") return defaultFontSizePreference
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY)
		return isFontSizePreference(stored) ? stored : defaultFontSizePreference
	} catch {
		return defaultFontSizePreference
	}
}

export function applyFontSizePreference(preference: FontSizePreference): void {
	document.documentElement.dataset.fontSize = preference
}

export function saveFontSizePreference(preference: FontSizePreference): void {
	applyFontSizePreference(preference)
	try {
		window.localStorage.setItem(STORAGE_KEY, preference)
	} catch {
		// Storage can be blocked (private mode); the choice still applies for this page view.
	}
}

/**
 * Inline script for the root layout. It runs before first paint so a saved "large" or
 * "small" choice does not visibly resize the page after hydration.
 */
export const fontSizeInitScript = `try{var f=localStorage.getItem(${JSON.stringify(
	STORAGE_KEY
)});if(f==="small"||f==="large")document.documentElement.dataset.fontSize=f}catch(e){}`
