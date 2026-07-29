type EnpDemoPhase = "open" | "pending" | "approved"
type PrincipalDemoPhase = "quoted" | "reviewing" | "paying"

type EnpDemoHandlers = {
	switchToReviewsTab: () => void
}

type PrincipalDemoHandlers = {
	switchToQuotedTab: () => void
}

export type SessionDemoPhase =
	| "approved"
	| "initiate"
	| "plot_panel"
	| "witnesses"
	| "plot_signature"
	| "plot_confirm"
	| "send_links"
	| "signing_links"
	| "enp_sign"
	| "presence"
	| "notarized"
	| "enb"

type SessionDemoHandlers = {
	switchToReviewsTab?: () => void
	switchToSessionsTab?: () => void
	switchToApprovedTab?: () => void
	navigateToQuicksign?: () => void
	navigateToAppointments?: () => void
}

const SESSION_PHASES: SessionDemoPhase[] = [
	"approved",
	"initiate",
	"plot_panel",
	"witnesses",
	"plot_signature",
	"plot_confirm",
	"send_links",
	"signing_links",
	"enp_sign",
	"presence",
	"notarized",
	"enb",
]

const listeners = new Set<() => void>()

let enpDemoActive = false
let principalDemoActive = false
let enpPhase: EnpDemoPhase = "open"
let principalPhase: PrincipalDemoPhase = "quoted"
let enpSendQuoteOpen = false
let principalReviewOpen = false
let principalPaymentOpen = false
let enpHandlers: EnpDemoHandlers | null = null
let principalHandlers: PrincipalDemoHandlers | null = null
let sessionDemoActive = false
let sessionDemoPhase: SessionDemoPhase = "approved"
let sessionDemoOnQuicksign = false
let sessionHandlers: SessionDemoHandlers | null = null
let renSessionDemoActive = false
let renSessionDemoStep = 0
let renPrincipalSessionDemoActive = false
let renPrincipalSessionDemoStep = 0
let enpApplyDemoActive = false
let enpApplyDemoStep = 0

function notifyListeners() {
	listeners.forEach(listener => listener())
}

export function subscribeIenLiveDemo(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function getIenLiveDemoSnapshot() {
	return `${enpDemoActive}:${principalDemoActive}:${sessionDemoActive}:${enpPhase}:${principalPhase}:${sessionDemoPhase}:${sessionDemoOnQuicksign}:${enpSendQuoteOpen}:${principalReviewOpen}:${principalPaymentOpen}:${renSessionDemoActive}:${renSessionDemoStep}:${renPrincipalSessionDemoActive}:${renPrincipalSessionDemoStep}:${enpApplyDemoActive}:${enpApplyDemoStep}`
}

export function registerEnpIenDemoHandlers(next: EnpDemoHandlers) {
	enpHandlers = next
	return () => {
		if (enpHandlers === next) enpHandlers = null
	}
}

export function registerPrincipalIenDemoHandlers(next: PrincipalDemoHandlers) {
	principalHandlers = next
	return () => {
		if (principalHandlers === next) principalHandlers = null
	}
}

export function registerSessionDemoHandlers(next: SessionDemoHandlers) {
	sessionHandlers = { ...sessionHandlers, ...next }
	return () => {
		for (const key of Object.keys(next) as (keyof SessionDemoHandlers)[]) {
			if (sessionHandlers?.[key] === next[key]) {
				sessionHandlers = { ...sessionHandlers, [key]: undefined }
			}
		}
	}
}

export function setEnpDemoActive(active: boolean) {
	enpDemoActive = active
	enpPhase = "open"
	enpSendQuoteOpen = false
	notifyListeners()
}

export function setPrincipalDemoActive(active: boolean) {
	principalDemoActive = active
	if (!active) {
		principalPhase = "quoted"
		principalReviewOpen = false
		principalPaymentOpen = false
	}
	notifyListeners()
}

export function setSessionDemoActive(active: boolean) {
	sessionDemoActive = active
	if (!active) {
		sessionDemoPhase = "approved"
		sessionDemoOnQuicksign = false
	}
	notifyListeners()
}

export function isEnpDemoActive() {
	return enpDemoActive
}

export function isPrincipalDemoActive() {
	return principalDemoActive
}

export function isSessionDemoActive() {
	return sessionDemoActive
}

export function isSessionDemoOnQuicksign() {
	return sessionDemoOnQuicksign
}

export function getSessionDemoPhase() {
	return sessionDemoPhase
}

export function getEnpDemoPhase() {
	return enpPhase
}

export function getPrincipalDemoPhase() {
	return principalPhase
}

export function isEnpSendQuoteOpen() {
	return enpSendQuoteOpen
}

export function isPrincipalReviewQuoteOpen() {
	return principalReviewOpen
}

export function isPrincipalPaymentOpen() {
	return principalPaymentOpen
}

export function openPrincipalReviewQuoteForDemo() {
	if (!principalDemoActive) return
	principalPhase = "reviewing"
	principalReviewOpen = true
	principalPaymentOpen = false
	notifyListeners()
}

export function ensureEnpReviewsTabForDemo() {
	enpHandlers?.switchToReviewsTab()
}

export function ensurePrincipalQuotedTabForDemo() {
	principalHandlers?.switchToQuotedTab()
}

export function ensureSessionReviewsTabForDemo() {
	sessionHandlers?.switchToReviewsTab?.()
}

export function ensureSessionSessionsTabForDemo() {
	sessionHandlers?.switchToSessionsTab?.()
}

export function ensureSessionApprovedTabForDemo() {
	sessionHandlers?.switchToApprovedTab?.()
}

export function ensureSessionQuicksignForDemo() {
	sessionHandlers?.navigateToQuicksign?.()
}

export function openSessionQuicksignForDemo() {
	if (!sessionDemoActive) return
	sessionDemoOnQuicksign = true
	if (sessionDemoPhase === "approved") {
		sessionDemoPhase = "initiate"
	}
	ensureSessionQuicksignForDemo()
	notifyListeners()
}

export function syncEnpDemoTourStep(stepIndex: number) {
	if (!enpDemoActive) return

	if (stepIndex >= 1) {
		ensureEnpReviewsTabForDemo()
	}

	if (stepIndex <= 3) {
		enpPhase = "open"
		enpSendQuoteOpen = false
	} else if (stepIndex === 4) {
		enpPhase = "pending"
		enpSendQuoteOpen = false
	} else if (stepIndex >= 5 && stepIndex <= 9) {
		enpPhase = "pending"
		enpSendQuoteOpen = true
	} else {
		enpPhase = "approved"
		enpSendQuoteOpen = false
	}

	notifyListeners()
}

export function syncPrincipalDemoTourStep(stepIndex: number) {
	if (!principalDemoActive) return

	if (stepIndex >= 1) {
		ensurePrincipalQuotedTabForDemo()
	}

	if (stepIndex <= 3) {
		principalPhase = "quoted"
		principalReviewOpen = false
		principalPaymentOpen = false
	} else if (stepIndex >= 4 && stepIndex <= 5) {
		principalPhase = "reviewing"
		principalReviewOpen = true
		principalPaymentOpen = false
	} else {
		principalPhase = "paying"
		principalReviewOpen = false
		principalPaymentOpen = true
	}

	notifyListeners()
}

export function syncSessionDemoTourStep(stepIndex: number) {
	if (!sessionDemoActive) return

	sessionDemoPhase = SESSION_PHASES[stepIndex] ?? "enb"
	sessionDemoOnQuicksign = stepIndex >= 1

	if (stepIndex === 0) {
		ensureSessionSessionsTabForDemo()
	} else {
		ensureSessionQuicksignForDemo()
	}

	notifyListeners()
}

export function resetEnpDemo() {
	enpDemoActive = false
	enpPhase = "open"
	enpSendQuoteOpen = false
	notifyListeners()
}

export function resetPrincipalDemo() {
	principalDemoActive = false
	principalPhase = "quoted"
	principalReviewOpen = false
	principalPaymentOpen = false
	notifyListeners()
}

export function setRenSessionDemoActive(active: boolean) {
	renSessionDemoActive = active
	renSessionDemoStep = 0
	notifyListeners()
}

export function isRenSessionDemoActive() {
	return renSessionDemoActive
}

export function getRenSessionDemoStep() {
	return renSessionDemoStep
}

export function syncRenSessionDemoTourStep(stepIndex: number) {
	if (!renSessionDemoActive) return
	renSessionDemoStep = stepIndex
	notifyListeners()
}

export function resetRenSessionDemo() {
	renSessionDemoActive = false
	renSessionDemoStep = 0
	notifyListeners()
}

export function setRenPrincipalSessionDemoActive(active: boolean) {
	renPrincipalSessionDemoActive = active
	renPrincipalSessionDemoStep = 0
	notifyListeners()
}

export function isRenPrincipalSessionDemoActive() {
	return renPrincipalSessionDemoActive
}

export function getRenPrincipalSessionDemoStep() {
	return renPrincipalSessionDemoStep
}

export function syncRenPrincipalSessionDemoTourStep(stepIndex: number) {
	if (!renPrincipalSessionDemoActive) return
	renPrincipalSessionDemoStep = stepIndex
	notifyListeners()
}

export function resetRenPrincipalSessionDemo() {
	renPrincipalSessionDemoActive = false
	renPrincipalSessionDemoStep = 0
	notifyListeners()
}

export function setEnpApplyDemoActive(active: boolean) {
	enpApplyDemoActive = active
	enpApplyDemoStep = 0
	notifyListeners()
}

export function isEnpApplyDemoActive() {
	return enpApplyDemoActive
}

export function getEnpApplyDemoStep() {
	return enpApplyDemoStep
}

export function syncEnpApplyDemoTourStep(stepIndex: number) {
	if (!enpApplyDemoActive) return
	enpApplyDemoStep = stepIndex
	notifyListeners()
}

export function resetEnpApplyDemo() {
	enpApplyDemoActive = false
	enpApplyDemoStep = 0
	notifyListeners()
}

export function resetSessionDemo() {
	const wasOnQuicksign = sessionDemoOnQuicksign

	if (
		wasOnQuicksign &&
		typeof window !== "undefined" &&
		window.location.pathname === "/quicksign"
	) {
		sessionDemoActive = false
		sessionDemoPhase = "approved"
		sessionDemoOnQuicksign = false
		sessionHandlers?.navigateToAppointments?.()
		window.location.assign("/appointments")
		return
	}

	sessionDemoActive = false
	sessionDemoPhase = "approved"
	sessionDemoOnQuicksign = false
	notifyListeners()

	if (wasOnQuicksign) {
		sessionHandlers?.navigateToAppointments?.()
	}
}
