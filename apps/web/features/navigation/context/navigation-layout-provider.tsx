"use client"

import {
	NAVIGATION_LAYOUT,
	type NavigationLayout,
} from "@/features/navigation/lib/navigation-layout-preference"

/**
 * Reports the navigation layout, which is fixed to the sidebar.
 *
 * This was a user preference backed by localStorage and a Settings → Appearance
 * toggle; both are gone. The hook remains because it is the single switch point
 * in `SiteNav` between the client/ENP/secretary sidebar shells and the top-bar
 * fallback that remaining operator roles still hit on `(site)` routes. There is
 * no provider and no setter — the value cannot change at runtime.
 */
export function useNavigationLayout(): { layout: NavigationLayout } {
	return { layout: NAVIGATION_LAYOUT }
}
