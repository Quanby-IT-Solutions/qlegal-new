/**
 * Laptop band where the client sidebar icon-collapses.
 * Includes the 1024px QA breakpoint and stops before xl (1280), where the
 * expanded sidebar fits. Widths below 768 stay on the mobile drawer.
 */
export const CLIENT_SIDEBAR_ICON_COLLAPSE_MIN_PX = 768
export const CLIENT_SIDEBAR_ICON_COLLAPSE_MAX_PX = 1279

export const CLIENT_SIDEBAR_COLLAPSE_MEDIA_QUERY = `(min-width: ${CLIENT_SIDEBAR_ICON_COLLAPSE_MIN_PX}px) and (max-width: ${CLIENT_SIDEBAR_ICON_COLLAPSE_MAX_PX}px)`

export function shouldCollapseClientSidebar(width: number): boolean {
	return (
		width >= CLIENT_SIDEBAR_ICON_COLLAPSE_MIN_PX && width <= CLIENT_SIDEBAR_ICON_COLLAPSE_MAX_PX
	)
}
