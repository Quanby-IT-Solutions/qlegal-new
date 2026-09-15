"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

/** One-shot refetch after AltPayNet redirects with ?payment=return (or ?transaction_id=…). */
export function useTlpePaymentReturnRefetch(
	refetch: () => void | Promise<void>,
	returnPath: string
) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const handledRef = React.useRef<string | null>(null)
	const returnRequestId = searchParams.get("requestId")?.trim() ?? ""
	const returnAppointmentId = searchParams.get("appointmentId")?.trim() ?? ""
	const returnPaymentIntentId = searchParams.get("paymentIntentId")?.trim() ?? ""
	const returnTransactionId =
		searchParams.get("transaction_id")?.trim() || searchParams.get("transactionId")?.trim() || ""
	const isPaymentReturn = searchParams.get("payment") === "return" || Boolean(returnTransactionId)

	React.useEffect(() => {
		if (!isPaymentReturn) {
			handledRef.current = null
			return
		}
		const key = `${returnPath}:${returnRequestId || returnAppointmentId || returnPaymentIntentId || returnTransactionId}`
		if (handledRef.current === key) return
		handledRef.current = key

		void (async () => {
			await refetch()
			router.replace(returnPath, { scroll: false })
		})()
	}, [
		isPaymentReturn,
		refetch,
		returnPath,
		returnRequestId,
		returnAppointmentId,
		returnPaymentIntentId,
		returnTransactionId,
		router,
	])
}
