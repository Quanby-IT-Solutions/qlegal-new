export type QuickSignPageMode = "standalone" | "ien-session"

export function resolveQuickSignPageMode({
	mode,
	sessionReady,
	ienFromReview,
	pendingIenChrome,
}: {
	mode: QuickSignPageMode
	sessionReady: boolean
	ienFromReview: boolean
	pendingIenChrome: boolean
}) {
	const showAsIenSession =
		mode === "ien-session" || ienFromReview || (!sessionReady && pendingIenChrome)

	return {
		showAsIenSession,
		showStandaloneWizard: !showAsIenSession,
		showWizardProgress: !showAsIenSession,
		shouldRedirectToAppointments: mode === "ien-session" && sessionReady && !ienFromReview,
		title: showAsIenSession ? "IEN Session" : "QuickSign",
		description: showAsIenSession
			? "Performing in-person electronic notarization with the principal."
			: "Quickly sign and send documents for e-signature.",
		restoringLabel: showAsIenSession
			? "Restoring your IEN session…"
			: "Restoring your QuickSign session…",
	}
}
