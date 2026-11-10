/**
 * Sidebar labels and URLs for the client and ENP portals.
 *
 * Transactions, Templates, Notarized, and QChat used to live at paths that
 * did not match those labels. The new paths are canonical. The old ones stay
 * reachable through a permanent redirect so shared links, query strings, and
 * any nested segment keep working. Role inboxes (`/admin/messages` and the
 * other staff QChat routes) are different paths and are not renamed.
 */
export const PORTAL_PATH_REDIRECTS = [
	{ from: "/book-appointments", to: "/transactions" },
	{ from: "/legal-templates", to: "/templates" },
	{ from: "/signed", to: "/notarized" },
	{ from: "/messages", to: "/qchat" },
] as const

export type PortalPathRedirect = (typeof PORTAL_PATH_REDIRECTS)[number]

/** Next.js `redirects()` entries. Query strings are forwarded by Next. */
export function portalRedirectRules(): Array<{
	source: string
	destination: string
	permanent: true
}> {
	return PORTAL_PATH_REDIRECTS.flatMap(rule => [
		{ source: rule.from, destination: rule.to, permanent: true as const },
		{
			source: `${rule.from}/:path*`,
			destination: `${rule.to}/:path*`,
			permanent: true as const,
		},
	])
}

/**
 * Where an old portal path should land, including a nested segment and query.
 * Returns null when `pathname` is not one of the renamed routes.
 */
export function searchParamsToQuery(
	searchParams: Record<string, string | string[] | undefined>
): string {
	const qs = new URLSearchParams()
	for (const [key, value] of Object.entries(searchParams)) {
		if (typeof value === "string") qs.append(key, value)
		else if (Array.isArray(value)) {
			for (const item of value) qs.append(key, item)
		}
	}
	return qs.toString()
}

/** Permanent-redirect target for a renamed portal page, including its query string. */
export function legacyPortalRedirectHref(
	from: PortalPathRedirect["from"],
	searchParams: Record<string, string | string[] | undefined>
): string {
	return legacyPortalRedirect(from, searchParamsToQuery(searchParams)) ?? from
}

export function legacyPortalRedirect(pathname: string, search = ""): string | null {
	const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname
	const match = PORTAL_PATH_REDIRECTS.find(
		rule => path === rule.from || path.startsWith(`${rule.from}/`)
	)
	if (!match) return null
	const suffix = path.slice(match.from.length)
	const query = search ? (search.startsWith("?") ? search : `?${search}`) : ""
	return `${match.to}${suffix}${query}`
}
