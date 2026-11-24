/** Resolve client dashboard welcome copy from firm branding when present. */
export function firmDashboardWelcome(args: {
	welcomeName: string | null
	dashboardHeadline?: string | null
	dashboardTagline?: string | null
}): { headline: string; tagline: string } {
	const headline =
		args.dashboardHeadline?.trim() ||
		(args.welcomeName ? `Welcome back, ${args.welcomeName}!` : "Welcome back!")
	const tagline =
		args.dashboardTagline?.trim() ||
		"Manage your notarizations, documents, and appointments in one place."
	return { headline, tagline }
}
