type EnpDemoPhase = "open" | "pending" | "approved"
type PrincipalDemoPhase = "quoted" | "reviewing" | "paying"

type EnpDemoHandlers = {
	switchToReviewsTab: () => void
}

type PrincipalDemoHandlers = {
	switchToQuotedTab: () => void
}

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

function notifyListeners() {
	listeners.forEach(listener => listener())
}

export function subscribeIenLiveDemo(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function getIenLiveDemoSnapshot() {
	return `${enpDemoActive}:${principalDemoActive}:${enpPhase}:${principalPhase}:${enpSendQuoteOpen}:${principalReviewOpen}:${principalPaymentOpen}`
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

export function isEnpDemoActive() {
	return enpDemoActive
}

export function isPrincipalDemoActive() {
	return principalDemoActive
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
