export type NavbarItem = {
	label: string
	href: string
	external?: boolean
}

/** Lives outside `navbar.tsx` so server components can read it (client-module exports are references on the server). */
const SUPPORT_CENTER_URL = "https://support.notario.ph/"

export const defaultNavItems: NavbarItem[] = [
	{ label: "Book Consultation", href: "https://notario.ph/consultation" },
	{ label: "Upcoming Events", href: "#upcoming-events" },
	{ label: "Services", href: "#services" },
	{ label: "How It Works", href: "#how-it-works-faq" },
	{ label: "Notarization Options", href: "#notarize-options" },
	{ label: "Frequently Asked Questions", href: "#faqs" },
	{ label: "Support", href: SUPPORT_CENTER_URL, external: true },
]

/** Same items for pages other than `/`, where in-page anchors must point back to the landing page. */
export function landingNavItemsForSubpage(): NavbarItem[] {
	return defaultNavItems.map(item =>
		item.href.startsWith("#") ? { ...item, href: `/${item.href}` } : item
	)
}
