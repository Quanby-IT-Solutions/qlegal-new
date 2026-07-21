"use client"

import { useThemeTransition } from "@/core/context/theme-provider"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

/** Resolve Gorriceta wordmark for the current theme (white on navy, black on light). */
export function useLandingLogo() {
	const { resolvedTheme } = useThemeTransition()
	const isLight = resolvedTheme === "light"

	return {
		src: isLight ? LANDING_BRAND.logoSrcDark : LANDING_BRAND.logoSrc,
		tone: (isLight ? "dark" : "light") as "light" | "dark",
		alt: LANDING_BRAND.logoAlt,
	}
}
