"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AppointmentAttachment, MeetingPaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAppointmentAttachmentsQuery,
	useCreateMeetingPaymentMutation,
	useMeetingPaymentStatusQuery,
	useSimulateMeetingPaymentMutation,
} from "../../api/meeting.hooks"
import {
	buildSessionChargesExportInput,
} from "@/features/appointments/lib/export-session-charges"
import { MeetingFeeBreakdownView } from "./meeting-fee-breakdown"
import { SessionChargesExportButtons } from "./session-charges-export-buttons"

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function qrImageUrl(payload: string): string {
	return `https://quickchart.io/qr?text=${encodeURIComponent(payload)}&size=240&margin=2&ecLevel=M`
}

function MeetingQrImage({ payload }: { payload: string }) {
	const [failed, setFailed] = React.useState(false)
	if (failed) return null
	return (
		// eslint-disable-next-line @next/next/no-img-element -- external QR render service
		<img
			src={qrImageUrl(payload)}
			alt="QRPH payment QR code"
			width={240}
			height={240}
			className="mx-auto rounded-md border bg-white p-2"
			onError={() => setFailed(true)}
		/>
	)
}

export function MeetingPaymentPanel({
	appointmentId,
	isClient,
	isEnp,
}: {
	appointmentId: string
	isClient: boolean
	isEnp: boolean
}) {
	const statusQ = useMeetingPaymentStatusQuery(appointmentId)
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const createPayment = useCreateMeetingPaymentMutation(appointmentId)
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)

	const status = statusQ.data as MeetingPaymentStatus | undefined
	const required = status?.required ?? false
	const paid = status?.paid ?? !required
	const totalFeePhp = status?.totalFeePhp ?? 0
	const paymentProvider = status?.paymentProvider ?? "tlpe"
	const sandboxTestMode = status?.sandboxTestMode ?? false
	const tlpeTestMode = status?.tlpeTestMode ?? false
	const devTestMode = sandboxTestMode || tlpeTestMode
	const qrStale = status?.qrStale ?? false

	async function handleCreatePayment() {
		try {
			await createPayment.mutateAsync()
			toast.success(
				devTestMode
					? paymentProvider === "hitpay"
						? "Payment link ready. HitPay sandbox cannot complete QRPH on the hosted page—use “Mark paid (sandbox test)” below."
						: "Payment link ready. Use “Mark paid (sandbox test)” below when testing with TLPE test API."
					: "QRPH payment ready. Scan with your banking app or open the payment link."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not start QRPH payment."))
		}
	}

	async function handleSimulatePayment() {
		try {
			await simulatePayment.mutateAsync()
			toast.success("Sandbox payment marked as paid. You can leave or end the session.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not simulate payment."))
		}
	}

	if (statusQ.isLoading) {
		return <p className="text-muted-foreground text-xs">Loading payment status…</p>
	}

	if (statusQ.isError) {
		return (
			<p className="text-destructive text-xs" role="alert">
				Could not load payment status.
			</p>
		)
	}

	if (!required) {
		return (
			<Card className="shadow-sm">
				<CardHeader className="px-3 pb-2">
					<CardTitle className="text-sm">Session payment</CardTitle>
					<CardDescription className="text-xs">
						No document fees are set for this session. You can end the meeting without QRPH payment.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	const qrPayload = status?.qrCode?.trim() ?? ""
	const checkoutUrl = status?.checkoutUrl?.trim() ?? ""
	const attachments = (attachmentsQ.data ?? []) as AppointmentAttachment[]
	const chargesExportInput = buildSessionChargesExportInput(
		appointmentId,
		undefined,
		attachments,
		status
	)

	return (
		<Card className="border-primary/25 shadow-sm" id="meeting-payment-panel">
			<CardHeader className="px-3 pb-2">
				<CardTitle className="text-sm">Pay session fees (QRPH)</CardTitle>
				<CardDescription className="text-xs leading-relaxed">
					{paid
						? "Payment received. The notary can end the session."
						: isEnp
							? "Waiting for the client to pay the total notarization fees before anyone can leave or end the meeting."
							: "Pay the total below via QRPH before leaving or before the notary ends the session."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex w-full flex-col items-stretch gap-3 px-3 pt-0 pb-4">
				{status?.breakdown ? (
					<div className="space-y-2">
						<div className="flex items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
							{chargesExportInput ? (
								<SessionChargesExportButtons
									exportInput={chargesExportInput}
									paymentStatus={status}
									size="sm"
								/>
							) : null}
						</div>
						<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
					</div>
				) : (
					<p className="text-center text-xl font-semibold tabular-nums">
						{formatFeePhp(totalFeePhp)}
					</p>
				)}

				{paid ? (
					<p className="text-center text-xs font-medium text-emerald-600">Payment complete</p>
				) : (
					<>
						{sandboxTestMode && paymentProvider === "hitpay" ? (
							<p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs leading-relaxed">
								HitPay sandbox cannot finish PHP payments on the hosted page—QRPh, GCash, and Pay
								all return &quot;Unknown error&quot; (500 on HitPay&apos;s API). That is expected.
								Use &quot;Mark paid (sandbox test)&quot; in this panel, or switch to production
								HitPay keys in apps/backend/.env to test a real charge like the Transactions
								dashboard.
							</p>
						) : null}
						{tlpeTestMode && paymentProvider === "tlpe" ? (
							<p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs leading-relaxed">
								TLPE test API: use &quot;Mark paid (sandbox test)&quot; to unblock session gates
								without a real charge, or pay on the hosted payment link when configured.
							</p>
						) : null}

						{qrStale ? (
							<p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs leading-relaxed">
								{isClient
									? "Document fees changed. Tap Update QRPH QR to refresh the payment link for the new total above."
									: "Document fees changed. Ask the client to tap Update QRPH QR for the new total."}
							</p>
						) : null}

						{isClient ? (
							<div className="flex w-full flex-col items-center gap-2 sm:flex-row sm:justify-center">
								{devTestMode ? (
									<Button
										type="button"
										size="sm"
										className="w-full sm:w-auto"
										disabled={simulatePayment.isPending}
										onClick={() => void handleSimulatePayment()}
									>
										{simulatePayment.isPending ? "Marking paid…" : "Mark paid (sandbox test)"}
									</Button>
								) : (
									<Button
										type="button"
										size="sm"
										className="w-full sm:w-auto"
										disabled={createPayment.isPending}
										onClick={() => void handleCreatePayment()}
									>
										{createPayment.isPending
											? "Preparing QR…"
											: qrStale || qrPayload || checkoutUrl
												? "Update QRPH QR"
												: "Show QRPH QR"}
									</Button>
								)}
							</div>
						) : null}

						{isClient && !devTestMode && !qrStale && qrPayload ? (
							<div className="flex flex-col items-center gap-2">
								<MeetingQrImage key={`${totalFeePhp}-${qrPayload}`} payload={qrPayload} />
								{qrPayload.startsWith("http") ? (
									<a
										href={qrPayload}
										target="_blank"
										rel="noopener noreferrer"
										className="text-primary text-center text-xs underline"
									>
										Open payment page in browser
									</a>
								) : null}
							</div>
						) : null}

						{isClient && !devTestMode && !qrStale && !qrPayload && checkoutUrl ? (
							<div className="flex flex-col items-center gap-2">
								<MeetingQrImage key={`${totalFeePhp}-${checkoutUrl}`} payload={checkoutUrl} />
								<a
									href={checkoutUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="text-primary text-center text-xs underline"
								>
									Open payment link
								</a>
							</div>
						) : null}

						{!devTestMode && !qrPayload && !checkoutUrl && isClient ? (
							<p className="text-muted-foreground text-center text-xs">
								Tap &quot;Show QRPH QR&quot; to generate a code for this session total.
							</p>
						) : null}

						{isClient && !devTestMode && !paid && (qrPayload || checkoutUrl) ? (
							<p className="text-muted-foreground text-center text-xs">
								Already paid via your bank? This page checks payment status every few seconds and
								will show paid once your bank confirms.
							</p>
						) : null}

						{!isClient && !paid && (qrPayload || checkoutUrl) ? (
							<p className="text-muted-foreground text-center text-xs leading-relaxed">
								QRPH payment is shown only to the client. Ask them to open the Payment tab to scan
								and pay {formatFeePhp(totalFeePhp)}.
							</p>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	)
}
