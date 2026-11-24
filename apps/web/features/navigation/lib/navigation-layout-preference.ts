export type NavigationLayout = "sidebar" | "header"

/**
 * Navigation layout is fixed to the sidebar — the Settings → Appearance toggle
 * that let users switch to a top bar was removed, along with its localStorage
 * preference, so anyone who had opted into the top bar is back on the sidebar.
 *
 * The `"header"` layout is still a real render path: remaining operator roles
 * (e.g. warehouse) that land on a `(site)` route fall through to the top bar in
 * `SiteNav`. Client, ENP, and secretary use dedicated sidebar shells.
 */
export const NAVIGATION_LAYOUT: NavigationLayout = "sidebar"

export function isMeetingSessionPath(pathname: string): boolean {
	return /^\/appointments\/[^/]+\/meeting\/?$/.test(pathname)
}

export function isMessagesPath(pathname: string): boolean {
	return (
		pathname === "/qchat" ||
		pathname.startsWith("/qchat/") ||
		pathname === "/messages" ||
		pathname.startsWith("/messages/") ||
		pathname === "/admin/messages" ||
		pathname.startsWith("/admin/messages/") ||
		pathname === "/secretary/messages" ||
		pathname.startsWith("/secretary/messages/") ||
		pathname === "/sales/messages" ||
		pathname.startsWith("/sales/messages/") ||
		pathname === "/accounting/messages" ||
		pathname.startsWith("/accounting/messages/")
	)
}
