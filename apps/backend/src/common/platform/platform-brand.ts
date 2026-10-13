/**
 * Customer-facing product name per platform. The platform seeds
 * (`PlatformBootstrapService`) write these same values to `platforms.brand_name`, so
 * presentation code can name the product without a database round trip.
 */
export const DEFAULT_BRAND_PLATFORM_ID = "qlegal"

export const PLATFORM_BRAND_NAMES: Readonly<Record<string, string>> = {
	qlegal: "QLegal",
	notarioph: "Notario.ph",
}

export function platformBrandName(platformId: string | null | undefined): string {
	return (
		PLATFORM_BRAND_NAMES[platformId ?? DEFAULT_BRAND_PLATFORM_ID] ??
		PLATFORM_BRAND_NAMES[DEFAULT_BRAND_PLATFORM_ID]!
	)
}
