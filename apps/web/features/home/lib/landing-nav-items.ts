export type NavbarItem = {
	label: string
	href: string
}

/** Lives outside `navbar.tsx` so server components can read it (client-module exports are references on the server). */
export const defaultNavItems: NavbarItem[] = [
	{ label: "Book a consultation", href: "https://notario.ph/consultation" },
	{ label: "Why QLegal", href: "#why-qlegal" },
	{ label: "How it works", href: "#how-it-works" },
	{ label: "Features", href: "#solutions" },
	{ label: "Pricing", href: "#get-started" },
	{ label: "FAQs", href: "#faqs" },
	{ label: "Contact", href: "#contact" },
]

/** Same items for pages other than `/`, where in-page anchors must point back to the landing page. */
export function landingNavItemsForSubpage(): NavbarItem[] {
	return defaultNavItems.map(item =>
		item.href.startsWith("#") ? { ...item, href: `/${item.href}` } : item
	)
}
