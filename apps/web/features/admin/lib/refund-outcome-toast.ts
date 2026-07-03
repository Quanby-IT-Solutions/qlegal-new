import { toast } from "sonner"

import type { AdminRefundExecutionResult } from "@repo/contracts"

export function showRefundOutcomeToast(result: AdminRefundExecutionResult): void {
	const detail = result.providerStatusDescription?.trim()
	const message = detail ? `${result.message} (${detail})` : result.message

	switch (result.outcome) {
		case "succeeded":
			if (result.devFallback) {
				toast.warning(message, { duration: 10_000 })
			} else {
				toast.success(message)
			}
			break
		case "pending":
			toast.info(message, { duration: 8_000 })
			break
		case "failed":
			toast.error(message, { duration: 10_000 })
			break
	}
}
