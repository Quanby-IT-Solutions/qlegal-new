type Listener = () => void

const listeners = new Set<Listener>()

let commissionNoticeOpen = false
let dismissHandler: (() => void) | null = null

function notify() {
	listeners.forEach(listener => listener())
}

/** True while the ENP commission blocked/expiring AlertDialog is on screen. */
export function isEnpCommissionNoticeOpen() {
	return commissionNoticeOpen
}

export function setEnpCommissionNoticeOpen(open: boolean) {
	if (commissionNoticeOpen === open) return
	commissionNoticeOpen = open
	notify()
}

export function subscribeEnpCommissionNotice(listener: Listener) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/** Lets the notice dialog register a close callback (used before starting a tour). */
export function registerEnpCommissionNoticeDismiss(handler: () => void) {
	dismissHandler = handler
	return () => {
		if (dismissHandler === handler) dismissHandler = null
	}
}

export function dismissEnpCommissionNotice() {
	// Clear the flag first so tour launchers don't treat this as a blocking notice
	// while React applies the dialog close.
	setEnpCommissionNoticeOpen(false)
	dismissHandler?.()
}
