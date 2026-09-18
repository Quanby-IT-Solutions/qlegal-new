/** Frontend-only sample ENPs for Find a Notary. No API or schema. */

export interface FindNotarySample {
	id: string
	displayName: string
	title: string
	/** Commission / practice area shown under the name */
	commissionArea: string
	city: string
	rating: number
	reviewCount: number
	notarizationRate: number
	consultationRate: number
	/** Short availability label, e.g. "Available Today" */
	availabilityLabel: string
	isAvailableSoon: boolean
	/** Portrait URL for demo avatars (regular img — no Next image domain needed). */
	avatarUrl: string
	initials: string
	bio: string
}

function avatarFor(seed: string) {
	return `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(seed)}&backgroundColor=e8eef7`
}

/** Sample featured ENPs for the Find a Notary tab (UI demo only). */
export function getFindNotarySamples(): FindNotarySample[] {
	return [
		{
			id: "find-enp-001",
			displayName: "Atty. Marie Santos",
			title: "Notarial Lawyer",
			commissionArea: "Quezon City",
			city: "Quezon City",
			rating: 4.9,
			reviewCount: 248,
			notarizationRate: 2000,
			consultationRate: 3000,
			availabilityLabel: "Available Today",
			isAvailableSoon: true,
			avatarUrl: avatarFor("MarieSantos"),
			initials: "MS",
			bio: "Licensed ENP specializing in real estate and corporate notarization across Metro Manila.",
		},
		{
			id: "find-enp-002",
			displayName: "Atty. Rafael Cruz",
			title: "Notarial Lawyer",
			commissionArea: "Makati City",
			city: "Makati City",
			rating: 4.8,
			reviewCount: 192,
			notarizationRate: 2500,
			consultationRate: 3500,
			availabilityLabel: "Available Today",
			isAvailableSoon: true,
			avatarUrl: avatarFor("RafaelCruz"),
			initials: "RC",
			bio: "Corporate-focused ENP serving Makati CBD with remote and hybrid sessions.",
		},
		{
			id: "find-enp-003",
			displayName: "Atty. Camille Reyes",
			title: "Notarial Lawyer",
			commissionArea: "Taguig City",
			city: "Taguig City",
			rating: 4.9,
			reviewCount: 176,
			notarizationRate: 2200,
			consultationRate: 3200,
			availabilityLabel: "Available Tomorrow",
			isAvailableSoon: true,
			avatarUrl: avatarFor("CamilleReyes"),
			initials: "CR",
			bio: "Trusted notary for family, civil, and immigration documents in Bonifacio Global City.",
		},
		{
			id: "find-enp-004",
			displayName: "Atty. Paolo Mendoza",
			title: "Notarial Lawyer",
			commissionArea: "Ortigas, Pasig",
			city: "Pasig City",
			rating: 4.7,
			reviewCount: 142,
			notarizationRate: 1800,
			consultationRate: 2800,
			availabilityLabel: "Available Today",
			isAvailableSoon: true,
			avatarUrl: avatarFor("PaoloMendoza"),
			initials: "PM",
			bio: "ENP covering Ortigas and eastern Metro Manila with flexible 24/7 booking windows.",
		},
		{
			id: "find-enp-005",
			displayName: "Atty. Elena Villanueva",
			title: "Notarial Lawyer",
			commissionArea: "Cebu City",
			city: "Cebu City",
			rating: 4.8,
			reviewCount: 131,
			notarizationRate: 1500,
			consultationRate: 2500,
			availabilityLabel: "Available Today",
			isAvailableSoon: true,
			avatarUrl: avatarFor("ElenaVillanueva"),
			initials: "EV",
			bio: "Central Visayas ENP with strong ratings for remote (REN) notarization.",
		},
		{
			id: "find-enp-006",
			displayName: "Atty. Diego Ramos",
			title: "Notarial Lawyer",
			commissionArea: "Davao City",
			city: "Davao City",
			rating: 4.6,
			reviewCount: 98,
			notarizationRate: 1600,
			consultationRate: 2400,
			availabilityLabel: "Available Tomorrow",
			isAvailableSoon: true,
			avatarUrl: avatarFor("DiegoRamos"),
			initials: "DR",
			bio: "Mindanao-based ENP offering hybrid and in-person (IEN) sessions.",
		},
	]
}

export function formatPhpRate(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export type FindNotaryLayout = "list" | "grid"

const FIND_NOTARY_LAYOUT_KEY = "qlegal.find-notary.layout"

export function readFindNotaryLayout(): FindNotaryLayout {
	if (typeof window === "undefined") return "grid"
	const stored = window.localStorage.getItem(FIND_NOTARY_LAYOUT_KEY)
	return stored === "list" ? "list" : "grid"
}

export function writeFindNotaryLayout(layout: FindNotaryLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(FIND_NOTARY_LAYOUT_KEY, layout)
}
