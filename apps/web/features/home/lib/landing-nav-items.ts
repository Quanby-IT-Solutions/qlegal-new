export type NavbarItem = {
	label: string
	href: string
	external?: boolean
}

/** Lives outside `navbar.tsx` so server components can read it (client-module exports are references on the server). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const SUPPORT_CENTER_URL = "https://support.notario.ph/"

export const defaultNavItems: NavbarItem[] = [
	{ label: "Book a Notary", href: "https://notario.ph/consultation?purpose=notarization" },
	{ label: "Book Consultation", href: "https://notario.ph/consultation" },
	{ label: "Events", href: "#upcoming-events" },
	{ label: "Check My Document", href: "#services" },
	{ label: "Notarization Options", href: "#notarize-options" },
	{ label: "How It Works", href: "#how-it-works-faq" },
	// Temporarily hidden while support.notario.ph is being troubleshot; uncomment to restore.
	// { label: "Support", href: SUPPORT_CENTER_URL, external: true },
]

/** Same items for pages other than `/`, where in-page anchors must point back to the landing page. */
export function landingNavItemsForSubpage(): NavbarItem[] {
	return defaultNavItems.map(item =>
		item.href.startsWith("#") ? { ...item, href: `/${item.href}` } : item
	)
}
