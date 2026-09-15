"use client"

import * as React from "react"

const BURST_DELAYS_MS = [0, 2_000, 4_000, 8_000, 15_000, 30_000] as const

/** Refetch payment status when the user returns from an AltPayNet checkout tab/window. */
export function useRefetchOnPaymentReturn(refetch: () => void, enabled = true) {
	const refetchRef = React.useRef(refetch)

	React.useEffect(() => {
		refetchRef.current = refetch
	}, [refetch])

	React.useEffect(() => {
		if (!enabled) return

		const burstTimers = new Set<ReturnType<typeof setTimeout>>()

		const clearBurstTimers = () => {
			for (const timer of burstTimers) clearTimeout(timer)
			burstTimers.clear()
		}

		const runRefetch = () => {
			if (document.visibilityState !== "visible") return
			void refetchRef.current()
			clearBurstTimers()
			for (const delay of BURST_DELAYS_MS) {
				const timer = setTimeout(() => {
					burstTimers.delete(timer)
					if (document.visibilityState !== "visible") return
					void refetchRef.current()
				}, delay)
				burstTimers.add(timer)
			}
		}

		runRefetch()
		document.addEventListener("visibilitychange", runRefetch)
		window.addEventListener("focus", runRefetch)
		window.addEventListener("pageshow", runRefetch)
		return () => {
			document.removeEventListener("visibilitychange", runRefetch)
			window.removeEventListener("focus", runRefetch)
			window.removeEventListener("pageshow", runRefetch)
			clearBurstTimers()
		}
	}, [enabled])
}
