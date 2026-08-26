"use client"

import * as React from "react"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

type SavedCardChargeVariables = { savedCardId?: string; paymentOptionCode?: string }

interface UseAutoSavedCardChargeOptions {
	enabled: boolean
	savedCardId: string
	paid: boolean
	/** True when an in-flight intent already targets this saved card. */
	chargeAlreadyStarted: boolean
	createPayment: {
		mutateAsync: (vars?: SavedCardChargeVariables) => Promise<unknown>
		isPending: boolean
	}
}

/**
 * When a saved card is selected, create a schedule-based charge (no hosted checkout URL).
 */
export function useAutoSavedCardCharge({
	enabled,
	savedCardId,
	paid,
	chargeAlreadyStarted,
	createPayment,
}: UseAutoSavedCardChargeOptions) {
	const creatingForRef = React.useRef<string | null>(null)
	const failedForRef = React.useRef<string | null>(null)
	const mutateAsyncRef = React.useRef(createPayment.mutateAsync)
	const [chargeError, setChargeError] = React.useState<string | null>(null)

	React.useEffect(() => {
		mutateAsyncRef.current = createPayment.mutateAsync
	}, [createPayment.mutateAsync])

	React.useEffect(() => {
		failedForRef.current = null
		if (creatingForRef.current !== savedCardId) creatingForRef.current = null
		setChargeError(null)
	}, [savedCardId])

	React.useEffect(() => {
		if (!enabled || !savedCardId) return
		if (paid) {
			creatingForRef.current = null
			failedForRef.current = null
			return
		}
		if (chargeAlreadyStarted) {
			creatingForRef.current = null
			return
		}
		if (failedForRef.current === savedCardId) return
		if (creatingForRef.current === savedCardId) return
		if (createPayment.isPending) return

		creatingForRef.current = savedCardId
		void mutateAsyncRef
			.current({ savedCardId })
			.then(() => {
				failedForRef.current = null
				if (creatingForRef.current === savedCardId) creatingForRef.current = null
				setChargeError(null)
			})
			.catch(error => {
				const message = getOrpcMutationErrorMessage(error, "Could not charge saved card.")
				failedForRef.current = savedCardId
				if (creatingForRef.current === savedCardId) creatingForRef.current = null
				setChargeError(message)
				toast.error(message)
			})
	}, [enabled, savedCardId, paid, chargeAlreadyStarted, createPayment.isPending])

	return {
		preparing: enabled && Boolean(savedCardId) && !paid && !chargeAlreadyStarted && createPayment.isPending,
		chargeError,
	}
}
