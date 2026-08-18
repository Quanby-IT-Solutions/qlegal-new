import * as React from "react"

type Listener = () => void

const listeners = new Set<Listener>()

let termsAcceptanceOpen = false

function notify() {
	listeners.forEach(listener => listener())
}

/** True while the first-login legal documents modal is on screen. */
export function isTermsAcceptanceOpen() {
	return termsAcceptanceOpen
}

export function setTermsAcceptanceOpen(open: boolean) {
	if (termsAcceptanceOpen === open) return
	termsAcceptanceOpen = open
	notify()
}

export function subscribeTermsAcceptance(listener: Listener) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/** Subscribe to the first-login terms modal so tours can wait until it closes. */
export function useTermsAcceptanceOpen() {
	const [open, setOpen] = React.useState(() => isTermsAcceptanceOpen())

	React.useEffect(() => {
		setOpen(isTermsAcceptanceOpen())
		return subscribeTermsAcceptance(() => {
			setOpen(isTermsAcceptanceOpen())
		})
	}, [])

	return open
}
