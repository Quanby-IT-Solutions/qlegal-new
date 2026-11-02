"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	isNotarizedPdfNotReadyError,
	notarizedPdfOpenErrorMessage,
} from "@/features/appointments/lib/open-notarized-pdf"

/** Fixed UI wait after DocOnChain has not published the sealed PDF yet. */
export const NOTARIZED_PDF_NOT_READY_COOLDOWN_MS = 10_000

/**
 * After View fails because the sealed PDF is not published yet, keep a normal
 * loader on the button for 10s and block another click until it finishes.
 */
export function useNotarizedPdfViewCooldown() {
	const [opening, setOpening] = React.useState(false)
	const [cooldownUntil, setCooldownUntil] = React.useState<number | null>(null)

	const onCooldown = cooldownUntil != null && Date.now() < cooldownUntil
	const pending = opening || onCooldown

	React.useEffect(() => {
		if (cooldownUntil == null) return
		const remaining = cooldownUntil - Date.now()
		if (remaining <= 0) {
			setCooldownUntil(null)
			return
		}
		const id = window.setTimeout(() => setCooldownUntil(null), remaining)
		return () => window.clearTimeout(id)
	}, [cooldownUntil])

	async function runView(action: () => Promise<void>): Promise<void> {
		if (pending) return
		setOpening(true)
		try {
			await action()
		} catch (e) {
			const message = notarizedPdfOpenErrorMessage(e)
			if (message) toast.error(message)
			if (isNotarizedPdfNotReadyError(e)) {
				setCooldownUntil(Date.now() + NOTARIZED_PDF_NOT_READY_COOLDOWN_MS)
			}
		} finally {
			setOpening(false)
		}
	}

	const viewLabel = onCooldown ? "Pending…" : opening ? "Opening…" : "View"

	return {
		opening,
		onCooldown,
		pending,
		viewLabel,
		runView,
	}
}
