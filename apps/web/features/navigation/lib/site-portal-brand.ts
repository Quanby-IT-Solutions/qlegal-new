import { env } from "@/env"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { PCMT_BRAND } from "@/features/home/lib/pcmt-brand"

export type SitePortalBrandKind = "gorriceta" | "pcmt"

/**
 * Active in-app white-label for ENP / client shells.
 * Landing + auth stay Gorriceta; set `NEXT_PUBLIC_PORTAL_BRAND=pcmt` for Point Care.
 */
export function getSitePortalBrandKind(): SitePortalBrandKind {
	return env.NEXT_PUBLIC_PORTAL_BRAND === "pcmt" ? "pcmt" : "gorriceta"
}

export function getSitePortalBrand() {
	const kind = getSitePortalBrandKind()

	if (kind === "pcmt") {
		return {
			kind: "pcmt" as const,
			brand: PCMT_BRAND,
			enpShellClass: "enp-pcmt",
			clientShellClass: "client-pcmt",
			contractPageClass: "contract-pcmt",
			useBrandFontSwitcher: false,
		}
	}

	return {
		kind: "gorriceta" as const,
		brand: LANDING_BRAND,
		enpShellClass: "enp-gorriceta",
		clientShellClass: "client-gorriceta",
		contractPageClass: null as string | null,
		useBrandFontSwitcher: true,
	}
}
