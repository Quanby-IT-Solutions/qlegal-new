"use client"

import * as React from "react"

/** DocOnChain may need a few seconds after signing before the sealed PDF shows the notarial seal. */
export const NOTARIZED_VIEW_READY_DELAY_MS = 10_000

/**
 * Pure UI delay before enabling notarized PDF View/Download after signing completes.
 * Does not prefetch or fetch the PDF — click handling stays unchanged.
 */
export function useNotarizedViewReadyDelay(signingComplete: boolean) {
	const [viewReady, setViewReady] = React.useState(false)

	React.useEffect(() => {
		if (!signingComplete) {
			setViewReady(false)
			return
		}

		setViewReady(false)
		const id = window.setTimeout(() => setViewReady(true), NOTARIZED_VIEW_READY_DELAY_MS)
		return () => window.clearTimeout(id)
	}, [signingComplete])

	const viewPreparing = signingComplete && !viewReady
	return { viewReady, viewPreparing }
}
