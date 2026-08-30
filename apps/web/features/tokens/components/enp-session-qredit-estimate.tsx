"use client"

import { SessionQreditEstimateCard } from "@/features/tokens/components/session-qredit-estimate-card"
import {
	useDocumentReviewTokenEstimateQuery,
	useSessionTokenChargePreviewQuery,
} from "@/features/tokens/api/session-token-estimate.hooks"

export function DocumentReviewQreditEstimate({
	reviewRequestId,
	expectedSessionSignerCount,
	enabled = true,
	className,
}: {
	reviewRequestId: string
	expectedSessionSignerCount: number
	enabled?: boolean
	className?: string
}) {
	const estimateQ = useDocumentReviewTokenEstimateQuery(reviewRequestId, { enabled })

	return (
		<SessionQreditEstimateCard
			className={className}
			preview={estimateQ.data}
			isLoading={estimateQ.isLoading}
			isError={estimateQ.isError}
			signerCountLabel={`Client declared ${expectedSessionSignerCount} signer${expectedSessionSignerCount === 1 ? "" : "s"} (including you and the principal).`}
		/>
	)
}

export function AppointmentQreditEstimate({
	appointmentId,
	expectedSessionSignerCount,
	enabled = true,
	className,
}: {
	appointmentId: string
	expectedSessionSignerCount?: number
	enabled?: boolean
	className?: string
}) {
	const previewQ = useSessionTokenChargePreviewQuery(appointmentId, { enabled })
	const count =
		expectedSessionSignerCount ?? previewQ.data?.expectedSessionSignerCount ?? 2

	return (
		<SessionQreditEstimateCard
			className={className}
			preview={previewQ.data}
			isLoading={previewQ.isLoading}
			isError={previewQ.isError}
			signerCountLabel={
				expectedSessionSignerCount
					? `Client declared ${count} signer${count === 1 ? "" : "s"} (including you and the principal).`
					: undefined
			}
		/>
	)
}
