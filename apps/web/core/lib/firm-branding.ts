import { env } from "@/env"

export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/

export const FIRM_THEME_VAR_KEYS = [
	"--primary",
	"--primary-foreground",
	"--sidebar-primary",
	"--sidebar-primary-foreground",
	"--ring",
	"--secondary",
	"--secondary-foreground",
	"--accent",
	"--accent-foreground",
] as const

export type FirmThemeBranding = {
	primaryColor: string | null
	accentColor: string | null
}

/** Relative `/v1/files/:id` paths become an absolute API URL for credentialed fetches. */
export function absoluteApiFileUrl(path: string | null | undefined): string | null {
	const raw = path?.trim()
	if (!raw) return null
	if (/^https?:\/\//i.test(raw)) return raw
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	if (raw.startsWith("/")) return `${base}${raw}`
	return `${base}/${raw}`
}

export function contrastForeground(hex: string): string {
	const value = hex.trim()
	if (!HEX_COLOR_PATTERN.test(value)) return "#ffffff"
	const r = Number.parseInt(value.slice(1, 3), 16)
	const g = Number.parseInt(value.slice(3, 5), 16)
	const b = Number.parseInt(value.slice(5, 7), 16)
	const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
	return luminance > 0.55 ? "#0a0a0a" : "#ffffff"
}

export function firmThemeCssVars(
	branding: FirmThemeBranding | null | undefined
): Record<(typeof FIRM_THEME_VAR_KEYS)[number], string> | null {
	const primary = branding?.primaryColor?.trim()
	if (!primary || !HEX_COLOR_PATTERN.test(primary)) return null
	const primaryFg = contrastForeground(primary)
	const accentRaw = branding?.accentColor?.trim()
	const accent = accentRaw && HEX_COLOR_PATTERN.test(accentRaw) ? accentRaw : primary
	const accentFg = contrastForeground(accent)
	return {
		"--primary": primary,
		"--primary-foreground": primaryFg,
		"--sidebar-primary": primary,
		"--sidebar-primary-foreground": primaryFg,
		"--ring": primary,
		"--secondary": accent,
		"--secondary-foreground": accentFg,
		"--accent": accent,
		"--accent-foreground": accentFg,
	}
}

export function applyFirmThemeVars(
	target: CSSStyleDeclaration,
	vars: Record<string, string> | null
): void {
	for (const key of FIRM_THEME_VAR_KEYS) {
		if (vars?.[key]) target.setProperty(key, vars[key]!)
		else target.removeProperty(key)
	}
}
