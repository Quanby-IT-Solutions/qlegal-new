"use client"

import * as React from "react"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	adjustQuotedFeePhpForEdstAmount,
	defaultEdstCountForNotarialAct,
	EDST_REQUIRED_FOR_ACT_MESSAGE,
	FEE_REMARKS_REQUIRED_MESSAGE,
	minEdstCountForNotarialAct,
	normalizeEdstAtcCode,
	notarialActRateFor,
	notarialActRequiresEdst,
	parseEdstAmountPhp,
	parseQuotedFeePhp,
	resolveQuotedFeeAndEdst,
	seedQuotedFeePhp,
	sessionUsesVideoMeeting,
	type Appointment,
	type AppointmentAttachment,
	type AppointmentBookedDocumentType,
	type BookingQuoteLineItem,
	type NotarialActRates,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { brand } from "@/core/brand/brand"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useSendBookingQuoteMutation } from "@/features/appointments/api/appointments.hooks"
import {
	asAttestationTemplateReadiness,
	useIenAttestationTemplateReadinessQuery,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useAppointmentAttachmentsQuery,
	useAppointmentBookedDocumentTypesQuery,
} from "@/features/appointments/api/meeting.hooks"
import { AttestationTemplateEditorDialog } from "@/features/appointments/components/attestation-templates/attestation-template-editor-dialog"
import { AttestationTemplateReadinessStatus } from "@/features/appointments/components/attestation-templates/attestation-template-readiness-card"
import { QuoteClientNotice } from "@/features/appointments/components/quote-client-notice"
import {
	QuoteEinvoiceRequirementNotice,
	useEsnappedQuoteBlocked,
} from "@/features/appointments/components/quote-einvoice-requirement-notice"
import {
	QuotePaymentChannelFields,
	quoteRetainerDraft,
	quoteSendPaymentSelection,
	useQuotePaymentChannelDraft,
} from "@/features/appointments/components/quote-payment-channel-fields"
import {
	renRecordingAvailable,
	RenRecordingPreferenceCheckbox,
} from "@/features/appointments/components/ren-recording-preference-checkbox"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { resolveEnpNotarialActOptions } from "@/features/appointments/lib/resolve-enp-notarial-act-options"
import {
	useClientBillingEligibilityQuery,
	useGrantBillingAccountMutation,
	useSetBillingRetainerMutation,
} from "@/features/client-billing/api/client-billing.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import {
	consultationQreditCountLabel,
	useAppointmentQreditPreview,
} from "@/features/tokens/components/enp-session-qredit-estimate"
import { SessionQuotationBreakdown } from "@/features/tokens/components/session-quotation-breakdown"
import { computeQuotationPesoPreview } from "@/features/tokens/lib/session-quotation-math"

import { FeeRemarksField, ZERO_PLATFORM_FEE_HELPER } from "./external-paid-quote-statement"

type NotarizationType = Appointment["notarizationType"]

function formatPhpLabel(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface QuoteLineDraft {
	fileObjectId: string
	label: string
	notarizationType: NotarizationType
	/** Whole-peso fee entered by the ENP. */
	feePhp: string
	feeRemarks: string
	enpDocumentTypeId: string
	edstCount: number
	edstAmountPhp: string
	edstAtcCode: string
}

interface SendBookingQuoteDialogProps {
	appointment: Appointment | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onSent?: () => void
}

export function SendBookingQuoteDialog({
	appointment,
	open,
	onOpenChange,
	onSent,
}: SendBookingQuoteDialogProps) {
	const sendQuote = useSendBookingQuoteMutation()
	const grantAccount = useGrantBillingAccountMutation()
	const setRetainer = useSetBillingRetainerMutation()
	const profileQ = useAuthProfileMeQuery()
	const altpaynetEnabled = profileQ.data?.paymentsModuleEnabled === true
	const attachmentsQ = useAppointmentAttachmentsQuery(appointment?.id, { enabled: open })
	const bookedTypesQ = useAppointmentBookedDocumentTypesQuery(appointment?.id)
	const [notes, setNotes] = React.useState("")
	const [secretaryName, setSecretaryName] = React.useState("")
	const [secretaryPhone, setSecretaryPhone] = React.useState("")
	const [enpRecordingRequested, setEnpRecordingRequested] = React.useState(false)
	const [lines, setLines] = React.useState<QuoteLineDraft[]>([])
	const paymentChannel = useQuotePaymentChannelDraft({
		open,
		saved: profileQ.data?.externalPaymentDetails,
		altpaynetEnabled,
	})
	const billingEligibilityQ = useClientBillingEligibilityQuery(appointment?.clientId, open)
	const needsGrantAccount =
		paymentChannel.channel === "billing_arrangement" &&
		paymentChannel.billingArrangementKind === "retainer" &&
		billingEligibilityQ.data?.reason === "no_account"
	const needsNewRetainer =
		paymentChannel.channel === "billing_arrangement" &&
		paymentChannel.billingArrangementKind === "retainer" &&
		(Boolean(billingEligibilityQ.data?.eligible) || needsGrantAccount) &&
		!billingEligibilityQ.data?.account?.activeRetainer
	const isOneTransactionBilling =
		paymentChannel.channel === "billing_arrangement" &&
		paymentChannel.billingArrangementKind === "one_transaction"
	const isArrangementChannel =
		paymentChannel.channel === "billing_arrangement" || paymentChannel.channel === "waived"
	const retainerRemainingPhp =
		billingEligibilityQ.data?.account?.activeRetainer?.remainingPhp ?? null
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)
	const [templateEditor, setTemplateEditor] = React.useState<{
		open: boolean
		notarizationType: NotarizationType
	}>({ open: false, notarizationType: "acknowledgment" })

	const actOptions = React.useMemo(
		() => resolveEnpNotarialActOptions(profileQ.data?.directorySpecializations),
		[profileQ.data?.directorySpecializations]
	)
	const defaultAct = actOptions[0] ?? "acknowledgment"
	const actRates = profileQ.data?.notarialActRates
	const actRatesKey = JSON.stringify(actRates ?? {})
	const selectedTemplateKeys = React.useMemo(() => {
		if (!appointment) return []
		const roles = ["enp", "principal", "witness"] as const
		return lines.flatMap(line =>
			roles.map(role => ({
				notarizationType: line.notarizationType,
				sessionMode: appointment.sessionMode,
				signingMode: "live" as const,
				role,
				signerCount:
					(appointment.expectedSessionSignerCount ?? 1) > 2
						? ("multiple" as const)
						: ("individual" as const),
				principalCapacity: "individual" as const,
			}))
		)
	}, [appointment, lines])
	const templateReadinessQ = useIenAttestationTemplateReadinessQuery(
		{
			appointmentId: appointment?.id,
			selected: selectedTemplateKeys,
		},
		{ enabled: open && Boolean(appointment?.id) && selectedTemplateKeys.length > 0 }
	)
	const templateReadiness = asAttestationTemplateReadiness(templateReadinessQ.data)

	React.useEffect(() => {
		const attachments = attachmentsQ.data as AppointmentAttachment[] | undefined
		const bookedTypes = bookedTypesQ.data as AppointmentBookedDocumentType[] | undefined
		if (!open || !attachments) return
		const defaultType = bookedTypes?.[0]
		const rates = JSON.parse(actRatesKey) as NotarialActRates
		const seedFeePhp = defaultType
			? defaultType.pricePhpSnapshot
			: (notarialActRateFor(rates, defaultAct) ?? 0)
		const seededEdstCount = defaultEdstCountForNotarialAct(defaultAct)
		setLines(
			attachments.map(att => ({
				fileObjectId: att.fileObjectId,
				label: att.documentName ?? att.fileObjectId.slice(0, 8),
				notarizationType: defaultAct,
				feePhp: String(seedQuotedFeePhp(seedFeePhp, 0)),
				feeRemarks: "",
				enpDocumentTypeId: defaultType?.id ?? "",
				edstCount: seededEdstCount,
				edstAmountPhp: "",
				edstAtcCode: "",
			}))
		)
		setNotes("")
		setSecretaryName("")
		setSecretaryPhone("")
		setEnpRecordingRequested(Boolean(appointment?.enpRecordingRequested))
	}, [
		open,
		attachmentsQ.data,
		bookedTypesQ.data,
		defaultAct,
		actRatesKey,
		appointment?.enpRecordingRequested,
	])

	const bookedTypes = bookedTypesQ.data as AppointmentBookedDocumentType[] | undefined

	function patchLine(fileObjectId: string, patch: Partial<QuoteLineDraft>) {
		setLines(prev =>
			prev.map(line => (line.fileObjectId === fileObjectId ? { ...line, ...patch } : line))
		)
	}

	function selectBookedType(fileObjectId: string, typeId: string) {
		const match = bookedTypes?.find(t => t.id === typeId)
		const line = lines.find(l => l.fileObjectId === fileObjectId)
		const stampAmount = line && line.edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
		patchLine(fileObjectId, {
			enpDocumentTypeId: typeId,
			feePhp: match
				? String(seedQuotedFeePhp(match.pricePhpSnapshot, stampAmount))
				: (line?.feePhp ?? ""),
		})
	}

	async function handleView(fileObjectId: string) {
		setFileBusy({ id: fileObjectId, action: "view" })
		try {
			await openReviewFile(fileObjectId)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open document")
		} finally {
			setFileBusy(null)
		}
	}

	async function handleDownload(fileObjectId: string, filename: string) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, filename)
			toast.success("Download started")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (
			!appointment ||
			sendQuote.isPending ||
			setRetainer.isPending ||
			grantAccount.isPending ||
			esnappedBlocked
		)
			return
		const booking = appointment

		const lineItems: BookingQuoteLineItem[] = []
		const missingRemarks = lines.find(
			line => parseQuotedFeePhp(line.feePhp) === 0 && line.feeRemarks.trim().length === 0
		)
		if (missingRemarks) {
			toast.error(`${missingRemarks.label}: ${FEE_REMARKS_REQUIRED_MESSAGE}`)
			return
		}

		const missingEdst = lines.find(
			line => notarialActRequiresEdst(line.notarizationType) && line.edstCount < 1
		)
		if (missingEdst) {
			toast.error(`${missingEdst.label}: ${EDST_REQUIRED_FOR_ACT_MESSAGE}`)
			return
		}

		for (const line of lines) {
			const edstAmountPhp = line.edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
			const edstAtcCode = line.edstCount > 0 ? normalizeEdstAtcCode(line.edstAtcCode) : null
			if (line.edstCount > 0 && edstAmountPhp <= 0) {
				toast.error(`${line.label}: Enter the eDST amount paid.`)
				return
			}
			if (line.edstCount > 0 && !edstAtcCode) {
				toast.error(`${line.label}: Enter the eDST ATC code.`)
				return
			}
			const { feePhp, edstCount } = resolveQuotedFeeAndEdst(
				parseQuotedFeePhp(line.feePhp),
				line.edstCount,
				edstAmountPhp
			)
			lineItems.push({
				fileObjectId: line.fileObjectId,
				notarizationType: line.notarizationType,
				feePhp,
				...(line.feeRemarks.trim() ? { feeRemarks: line.feeRemarks.trim() } : {}),
				edstCount,
				...(edstCount > 0 && edstAtcCode ? { edstAmountPhp, edstAtcCode } : {}),
				...(line.enpDocumentTypeId ? { enpDocumentTypeId: line.enpDocumentTypeId } : {}),
			})
		}

		function sendBookingQuote(hasActiveRetainer: boolean, remainingPhp?: number | null) {
			const payment = quoteSendPaymentSelection({
				totalPhp,
				selection:
					totalPhp === 0 ||
					needsPaymentChannel ||
					isArrangementChannel ||
					billingEligibilityQ.data?.eligible ||
					needsGrantAccount
						? paymentChannel.resolve()
						: { paymentChannel: "altpaynet" },
				billingEligible:
					Boolean(billingEligibilityQ.data?.eligible) || needsGrantAccount || hasActiveRetainer,
				hasActiveRetainer,
				billingArrangementKind: paymentChannel.billingArrangementKind,
				retainerRemainingPhp:
					remainingPhp ??
					(hasActiveRetainer && needsNewRetainer
						? Number.parseInt(paymentChannel.retainerDraft.monthlyAmountPhp, 10)
						: retainerRemainingPhp),
			})
			if (!payment.ok) {
				toast.error(payment.message)
				return
			}

			const clientPaysOnPlatform =
				totalPhp > 0 && payment.payment.paymentChannel !== "billing_arrangement"

			sendQuote.mutate(
				{
					id: booking.id,
					...payment.payment,
					...(payment.externalPaidFeePhp !== undefined
						? { externalPaidFeePhp: payment.externalPaidFeePhp }
						: {}),
					notes: notes.trim() || undefined,
					secretaryName: clientPaysOnPlatform ? secretaryName.trim() : "",
					secretaryPhone: clientPaysOnPlatform ? secretaryPhone.trim() : "",
					enpRecordingRequested: sessionUsesVideoMeeting(booking.sessionMode)
						? enpRecordingRequested
						: false,
					lineItems,
				},
				{
					onSuccess: () => {
						toast.success("Quote sent to client")
						onOpenChange(false)
						onSent?.()
					},
					onError: err => {
						toast.error(
							getOrpcMutationErrorMessage(
								err,
								"Unable to send quote. Please check the quote details."
							)
						)
					},
				}
			)
		}

		function saveRetainerThenSend(accountId: string) {
			const retainer = quoteRetainerDraft(paymentChannel.retainerDraft, {
				requireCompany: needsGrantAccount || !billingEligibilityQ.data?.account?.companyName,
			})
			if (!retainer.ok) {
				toast.error(retainer.message)
				return
			}
			setRetainer.mutate(
				{
					accountId,
					monthlyAmountPhp: retainer.monthlyAmountPhp,
					coverage: retainer.coverage,
					startsOn: retainer.startsOn,
					...(retainer.companyName ? { companyName: retainer.companyName } : {}),
				},
				{
					onSuccess: () => sendBookingQuote(true, retainer.monthlyAmountPhp),
					onError: error =>
						toast.error(getOrpcMutationErrorMessage(error, "Could not save the retainer.")),
				}
			)
		}

		if (needsNewRetainer) {
			const retainer = quoteRetainerDraft(paymentChannel.retainerDraft, {
				requireCompany: needsGrantAccount || !billingEligibilityQ.data?.account?.companyName,
			})
			if (!retainer.ok) {
				toast.error(retainer.message)
				return
			}
			const accountId = billingEligibilityQ.data?.account?.id
			if (!accountId) {
				if (!booking.clientId) {
					toast.error("Set a monthly retainer on this client's billing account first.")
					return
				}
				grantAccount.mutate(
					{
						clientUserId: booking.clientId,
						termsDays: 30,
						...(retainer.companyName ? { companyName: retainer.companyName } : {}),
					},
					{
						onSuccess: account => saveRetainerThenSend(account.id),
						onError: error =>
							toast.error(
								getOrpcMutationErrorMessage(error, "Could not grant the billing account.")
							),
					}
				)
				return
			}
			saveRetainerThenSend(accountId)
			return
		}

		sendBookingQuote(Boolean(billingEligibilityQ.data?.account?.activeRetainer))
	}

	const totalPhp = lines.reduce((sum, line) => {
		const feePhp = Number.parseInt(line.feePhp, 10)
		return sum + (Number.isFinite(feePhp) && feePhp > 0 ? feePhp : 0)
	}, 0)

	const qreditPreviewQ = useAppointmentQreditPreview(appointment?.id, {
		enabled: open && Boolean(appointment),
		expectedSessionSignerCount: appointment?.expectedSessionSignerCount,
		sessionMode: appointment?.sessionMode,
		appointmentPurpose: appointment?.appointmentPurpose ?? "notarization",
		clientRecordingRequested: Boolean(appointment?.clientRecordingRequested),
		enpRecordingRequested,
	})
	const qreditsConsumed = qreditPreviewQ.preview?.totalTokens ?? 0
	const isConsultationQuote = (appointment?.appointmentPurpose ?? "notarization") === "consultation"
	const qreditSignerCountLabel = isConsultationQuote
		? consultationQreditCountLabel(
				qreditPreviewQ.preview?.isEstimate ?? true,
				appointment?.durationMinutes
			)
		: `${appointment?.expectedSessionSignerCount ?? qreditPreviewQ.preview?.expectedSessionSignerCount ?? 2} signers for this session (including you and the principal).`
	const enpVatRegistered = profileQ.data?.vatRegistrationType === "vat"
	const quotedClientTotalPhp = computeQuotationPesoPreview({
		notarialFeePhp: totalPhp,
		qreditsConsumed,
		vatApplicable: enpVatRegistered,
	}).totalPhp
	const showQreditQuotation = Boolean(appointment)
	const clientPaysOnPlatform = totalPhp > 0 && !isArrangementChannel
	const needsPaymentChannel =
		clientPaysOnPlatform && appointment?.bookingPaymentMethod !== "cash"
	/** Keep Cash/External visible even when billing is selected so the ENP can switch back. */
	const showOutrightPayments =
		totalPhp > 0 && appointment?.bookingPaymentMethod !== "cash"
	const allowCashQuote =
		appointment?.sessionMode === "remote" &&
		(appointment?.appointmentPurpose ?? "notarization") === "notarization"
	const showPaymentFields =
		showOutrightPayments ||
		totalPhp === 0 ||
		isArrangementChannel ||
		Boolean(billingEligibilityQ.data?.eligible)
	const esnappedBlocked = useEsnappedQuoteBlocked(
		needsPaymentChannel && paymentChannel.channel === "altpaynet"
	)
	const feeFieldLabel = isOneTransactionBilling
		? "Notarial book / arrangement price (PHP)"
		: "Fee (PHP)"
	const feeFieldHelper = isOneTransactionBilling
		? `Client pays ₱0 on ${brand.shortName}. This amount appears on the notarial book and the billing statement.`
		: ZERO_PLATFORM_FEE_HELPER

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-4">
					<DialogHeader>
						<DialogTitle>Send booking quote</DialogTitle>
						<DialogDescription>
							Review each uploaded document, assign a notarial act from your profile, and set the
							fee. The client must accept before the appointment is confirmed.
						</DialogDescription>
					</DialogHeader>

					{attachmentsQ.isLoading ? (
						<p className="text-muted-foreground py-4 text-sm">Loading documents…</p>
					) : lines.length === 0 ? (
						<p className="text-muted-foreground py-4 text-sm">No booking documents found.</p>
					) : (
						<form id="send-booking-quote-form" onSubmit={handleSubmit} className="space-y-4 pb-4">
							<div className="space-y-3">
								{lines.map(line => {
									const selectedBookedType = bookedTypes?.find(t => t.id === line.enpDocumentTypeId)
									const isViewBusy =
										fileBusy?.id === line.fileObjectId && fileBusy.action === "view"
									const isDownloadBusy =
										fileBusy?.id === line.fileObjectId && fileBusy.action === "download"
									const anyFileBusy = fileBusy !== null
									return (
										<div
											key={line.fileObjectId}
											className="min-w-0 space-y-3 rounded-lg border p-3"
										>
											<div className="space-y-2">
												<p className="text-sm leading-snug font-medium break-all">{line.label}</p>
												<div className="flex flex-wrap gap-2">
													<Button
														type="button"
														variant="outline"
														size="sm"
														className="h-8"
														disabled={anyFileBusy}
														onClick={() => void handleView(line.fileObjectId)}
													>
														<HugeiconsIcon
															icon={ViewFreeIcons}
															className="size-3.5 shrink-0"
															strokeWidth={2}
														/>
														<span className="ml-1.5">{isViewBusy ? "Opening…" : "View"}</span>
													</Button>
													<Button
														type="button"
														variant="outline"
														size="sm"
														className="h-8"
														disabled={anyFileBusy}
														onClick={() => void handleDownload(line.fileObjectId, line.label)}
													>
														<HugeiconsIcon
															icon={Download04FreeIcons}
															className="size-3.5 shrink-0"
															strokeWidth={2}
														/>
														<span className="ml-1.5">
															{isDownloadBusy ? "Saving…" : "Download"}
														</span>
													</Button>
												</div>
											</div>
											<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
												<div className="space-y-1">
													<Label className="text-xs">Notarial act</Label>
													<Select
														value={line.notarizationType}
														onValueChange={v => {
															const act = v as NotarizationType
															const rate = notarialActRateFor(actRates, act)
															const nextEdstCount = Math.max(
																line.edstCount,
																minEdstCountForNotarialAct(act)
															)
															patchLine(line.fileObjectId, {
																notarizationType: act,
																...(nextEdstCount !== line.edstCount
																	? { edstCount: nextEdstCount }
																	: {}),
																...(rate !== null && !line.enpDocumentTypeId
																	? {
																			feePhp: String(
																				seedQuotedFeePhp(
																					rate,
																					nextEdstCount > 0
																						? parseEdstAmountPhp(line.edstAmountPhp)
																						: 0
																				)
																			),
																		}
																	: {}),
															})
														}}
													>
														<SelectTrigger className="w-full min-w-0">
															<span className="truncate text-left">
																{NOTARIZATION_TYPE_LABELS[line.notarizationType]}
															</span>
														</SelectTrigger>
														<SelectContent>
															{actOptions.map(opt => {
																const rate = notarialActRateFor(actRates, opt)
																return (
																	<SelectItem key={opt} value={opt}>
																		{rate !== null
																			? `${NOTARIZATION_TYPE_LABELS[opt]} · ${formatPhpLabel(rate)}`
																			: NOTARIZATION_TYPE_LABELS[opt]}
																	</SelectItem>
																)
															})}
														</SelectContent>
													</Select>
												</div>
												<div className="space-y-1">
													<Label className="text-xs">{feeFieldLabel}</Label>
													<Input
														type="number"
														min={0}
														step={1}
														inputMode="numeric"
														placeholder="e.g. 1500"
														value={line.feePhp}
														onChange={e => patchLine(line.fileObjectId, { feePhp: e.target.value })}
													/>
													<p className="text-muted-foreground text-xs">
														{line.edstCount > 0 && parseEdstAmountPhp(line.edstAmountPhp) > 0
															? `DST (${formatPhpLabel(parseEdstAmountPhp(line.edstAmountPhp))}) stays on the document. ${feeFieldHelper}`
															: feeFieldHelper}
													</p>
													<FeeRemarksField
														id={`booking-quote-fee-remarks-${line.fileObjectId}`}
														value={line.feeRemarks}
														onChange={feeRemarks => patchLine(line.fileObjectId, { feeRemarks })}
														required={parseQuotedFeePhp(line.feePhp) === 0}
														disabled={sendQuote.isPending}
													/>
												</div>
											</div>
											{(bookedTypes?.length ?? 0) > 0 && (
												<div className="space-y-1">
													<Label className="text-xs">Booked service type</Label>
													<Select
														value={line.enpDocumentTypeId || undefined}
														onValueChange={v => selectBookedType(line.fileObjectId, v ?? "")}
													>
														<SelectTrigger className="w-full min-w-0">
															<span className="truncate text-left">
																{selectedBookedType
																	? `${selectedBookedType.name} (${formatPhpLabel(selectedBookedType.pricePhpSnapshot)})`
																	: "Select type"}
															</span>
														</SelectTrigger>
														<SelectContent>
															{bookedTypes?.map(type => (
																<SelectItem key={type.id} value={type.id}>
																	{type.name} ({formatPhpLabel(type.pricePhpSnapshot)})
																</SelectItem>
															))}
														</SelectContent>
													</Select>
												</div>
											)}
											<EdstQuoteAttach
												editable
												count={line.edstCount}
												amountPhp={line.edstAmountPhp}
												atcCode={line.edstAtcCode}
												feeWaived={parseQuotedFeePhp(line.feePhp) === 0}
												minCount={minEdstCountForNotarialAct(line.notarizationType)}
												documentType={selectedBookedType?.name ?? line.label}
												onCountChange={edstCount => {
													const previousAmount =
														line.edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
													const nextAmount =
														edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
													patchLine(line.fileObjectId, {
														edstCount,
														...(edstCount === 0 ? { edstAmountPhp: "", edstAtcCode: "" } : {}),
														feePhp: String(
															adjustQuotedFeePhpForEdstAmount(
																parseQuotedFeePhp(line.feePhp),
																previousAmount,
																nextAmount
															)
														),
													})
												}}
												onAmountChange={edstAmountPhp => {
													const previousAmount =
														line.edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
													patchLine(line.fileObjectId, {
														edstAmountPhp,
														feePhp: String(
															adjustQuotedFeePhpForEdstAmount(
																parseQuotedFeePhp(line.feePhp),
																previousAmount,
																parseEdstAmountPhp(edstAmountPhp)
															)
														),
													})
												}}
												onAtcCodeChange={edstAtcCode =>
													patchLine(line.fileObjectId, { edstAtcCode })
												}
											/>
											{templateReadiness ? (
												<AttestationTemplateReadinessStatus
													readiness={templateReadiness}
													notarizationType={line.notarizationType}
													onSetText={() =>
														setTemplateEditor({
															open: true,
															notarizationType: line.notarizationType,
														})
													}
												/>
											) : null}
										</div>
									)
								})}
							</div>

							{clientPaysOnPlatform ? (
								<>
									<div className="space-y-1.5">
										<Label htmlFor="quote-secretary-name">Secretary name (optional)</Label>
										<Input
											id="quote-secretary-name"
											value={secretaryName}
											onChange={e => setSecretaryName(e.target.value)}
											maxLength={120}
											placeholder="Name the client should contact"
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="quote-secretary-phone">Contact number (optional)</Label>
										<Input
											id="quote-secretary-phone"
											value={secretaryPhone}
											onChange={e => setSecretaryPhone(e.target.value)}
											maxLength={40}
											placeholder="Phone number"
										/>
									</div>
									<div className="space-y-1.5">
										<p className="text-muted-foreground text-xs">What the client will see</p>
										<QuoteClientNotice
											secretaryName={secretaryName.trim()}
											secretaryPhone={secretaryPhone.trim()}
											feeRequired
										/>
									</div>
								</>
							) : null}
							<div className="space-y-1.5">
								<Label htmlFor="quote-notes">Notes for client (optional)</Label>
								<Textarea
									id="quote-notes"
									value={notes}
									onChange={e => setNotes(e.target.value)}
									rows={2}
									placeholder="Any clarifications about acts or fees…"
								/>
							</div>

							{/* Never for a consultation: privileged, and the API refuses to record one. */}
							{appointment &&
							renRecordingAvailable({
								sessionMode: appointment.sessionMode,
								appointmentPurpose: appointment.appointmentPurpose,
							}) ? (
								<RenRecordingPreferenceCheckbox
									id="booking-quote-enp-recording"
									checked={enpRecordingRequested}
									onCheckedChange={setEnpRecordingRequested}
									disabled={sendQuote.isPending}
									label="Record my screen in this session (optional)"
								/>
							) : null}

							{showQreditQuotation ? (
								<SessionQuotationBreakdown
									qreditLines={qreditPreviewQ.preview?.breakdown ?? []}
									qreditsConsumed={qreditsConsumed}
									notarialFeePhp={totalPhp}
									isLoading={qreditPreviewQ.isLoading}
									isError={qreditPreviewQ.isError}
									availableTokens={qreditPreviewQ.preview?.availableTokens}
									postpaidActive={qreditPreviewQ.preview?.postpaidActive}
									tokenDebt={qreditPreviewQ.preview?.tokenDebt}
									isEstimate={qreditPreviewQ.preview?.isEstimate ?? false}
									isConsultation={isConsultationQuote}
									signerCountLabel={qreditSignerCountLabel}
									showVat={enpVatRegistered}
								/>
							) : null}

							<p className="text-sm font-medium">
								{isArrangementChannel
									? `Platform due: ${formatPhpLabel(0)}${
											isOneTransactionBilling && totalPhp > 0
												? ` · Notarial book / arrangement: ${formatPhpLabel(totalPhp)}`
												: ""
										}`
									: `Total quoted: ${formatPhpLabel(quotedClientTotalPhp)}`}
							</p>
							{showPaymentFields ? (
								<QuotePaymentChannelFields
									state={paymentChannel}
									disabled={sendQuote.isPending}
									idPrefix="booking-quote-payment"
									showOutright={showOutrightPayments}
									showWaiver={totalPhp === 0}
									altpaynetEnabled={altpaynetEnabled}
									allowCash={allowCashQuote}
									eligibility={billingEligibilityQ.data ?? null}
								/>
							) : null}
							{paymentChannel.channel === "altpaynet" || !needsPaymentChannel ? (
								<QuoteEinvoiceRequirementNotice error={sendQuote.error} blocked={esnappedBlocked} />
							) : null}
						</form>
					)}
				</div>

				{!attachmentsQ.isLoading && lines.length > 0 ? (
					<DialogFooter className="shrink-0 flex-wrap gap-2 sm:flex-row sm:justify-end">
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="send-booking-quote-form"
							disabled={
								sendQuote.isPending ||
								setRetainer.isPending ||
								grantAccount.isPending ||
								esnappedBlocked ||
								(needsNewRetainer &&
									!quoteRetainerDraft(paymentChannel.retainerDraft, {
										requireCompany:
											needsGrantAccount ||
											!billingEligibilityQ.data?.account?.companyName,
									}).ok) ||
								lines.some(
									line =>
										parseQuotedFeePhp(line.feePhp) === 0 && line.feeRemarks.trim().length === 0
								)
							}
						>
							{sendQuote.isPending ? "Sending…" : "Send quote"}
						</Button>
					</DialogFooter>
				) : null}
			</DialogContent>
			<AttestationTemplateEditorDialog
				open={templateEditor.open}
				onOpenChange={open => setTemplateEditor(current => ({ ...current, open }))}
				initialNotarizationType={templateEditor.notarizationType}
				initialRole="enp"
				initialSessionMode={appointment?.sessionMode}
			/>
		</Dialog>
	)
}
