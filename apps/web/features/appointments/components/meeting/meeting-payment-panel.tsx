"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AppointmentAttachment, MeetingPaymentStatus, TlpePaymentBrand } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { storeTlpeCheckoutTransactionId } from "@/core/lib/tlpe-transaction-id"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { buildSessionChargesExportInput } from "@/features/appointments/lib/export-session-charges"
import {
	clientShouldSeeExtensionCashRejectedNotice,
	EXTENSION_CASH_REJECTED_NOTICE,
} from "@/features/appointments/lib/extension-cash-rejection"
import {
	resolveExtensionDisplayUnit,
	unpaidClientPaysEnpCanCoverHint,
} from "@/features/appointments/lib/meeting-extension-copy"

import {
	useAppointmentAttachmentsQuery,
	useConfirmRenExtensionCashPaymentMutation,
	useCreateMeetingPaymentMutation,
	useCreateRenExtensionCashPaymentMutation,
	useCreateRenExtensionExternalPaymentMutation,
	useRejectRenExtensionCashPaymentMutation,
	useMeetingPaymentBrandsQuery,
	useMeetingPaymentStatusQuery,
	useSimulateMeetingPaymentMutation,
	useSyncMeetingTimeBlockMutation,
} from "../../api/meeting.hooks"
import { MeetingExtensionDirectPayment } from "./meeting-extension-direct-payment"
import { MeetingFeeBreakdownView } from "./meeting-fee-breakdown"
import {
	isCardPaymentBrand,
	isEmvQrPhPayload,
	isEwalletPaymentBrand,
	isHttpPaymentLink,
	isQrPhPaymentBrand,
	MeetingPaymentQrCanvas,
} from "./meeting-payment-qr"
import { SessionChargesExportButtons } from "./session-charges-export-buttons"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function formatFeePhp(amountPhp: number): string {
	return `₱${amountPhp.toLocaleString("en-PH")}`
}

export function MeetingPaymentLinkDisplay({
	paymentUrl,
	brandLabel,
}: {
	paymentUrl: string
	brandLabel: string | null
}) {
	const ewallet = isEwalletPaymentBrand(brandLabel)
	const qrPh = isQrPhPaymentBrand(brandLabel)
	const card = isCardPaymentBrand(brandLabel)
	const emvQr = isEmvQrPhPayload(paymentUrl)
	const linkOnly = isHttpPaymentLink(paymentUrl) && !emvQr

	return (
		<div className="flex flex-col items-center gap-3">
			{brandLabel ? (
				<p className="text-muted-foreground text-center text-xs">Paying with {brandLabel}</p>
			) : null}

			{ewallet ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Checkout
				</a>
			) : card ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Checkout
				</a>
			) : null}

			{qrPh && linkOnly ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Checkout
				</a>
			) : null}

			{emvQr ? (
				<>
					<p className="text-muted-foreground text-center text-xs leading-relaxed">
						Scan with your banking app or QR Ph–enabled e-wallet.
					</p>
					<MeetingPaymentQrCanvas
						key={paymentUrl}
						payload={paymentUrl}
						label="QR Ph payment code"
					/>
				</>
			) : null}

			{!emvQr && !linkOnly ? (
				<>
					<MeetingPaymentQrCanvas key={paymentUrl} payload={paymentUrl} />
					<a
						href={paymentUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary text-center text-xs underline"
					>
						Checkout
					</a>
				</>
			) : null}

			{linkOnly && !ewallet && !card && !qrPh ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Checkout
				</a>
			) : null}
		</div>
	)
}

export function defaultPaymentBrandLabel(brands: TlpePaymentBrand[]): string {
	const mastercard = brands.find(b => /master\s*card|mastercard/i.test(b.label))
	if (mastercard) return mastercard.label
	return brands[0]?.label ?? ""
}

function brandDomId(label: string): string {
	return label
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
}

export function MeetingPaymentBrandPicker({
	brands,
	selectedLabel,
	onSelect,
	disabled,
	defaultOpen = true,
}: {
	brands: TlpePaymentBrand[]
	selectedLabel: string
	onSelect: (label: string) => void
	disabled?: boolean
	defaultOpen?: boolean
}) {
	const selected = brands.find(b => b.label === selectedLabel)

	return (
		<Collapsible
			defaultOpen={defaultOpen}
			className="border-foreground/15 overflow-hidden rounded-md border"
		>
			<CollapsibleTrigger
				className="hover:bg-muted/40 group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors"
				aria-label="Toggle payment methods"
			>
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-xs font-medium">Payment method</p>
					{selected ? (
						<p className="mt-0.5 flex items-center gap-2 text-sm font-medium">
							{selected.image ? (
								// eslint-disable-next-line @next/next/no-img-element -- TLPE brand icon from API
								<img src={selected.image} alt="" className="size-5 object-contain" />
							) : null}
							{selected.label}
						</p>
					) : (
						<p className="text-muted-foreground mt-0.5 text-xs">Choose how to pay</p>
					)}
				</div>
				<HugeiconsIcon
					icon={ArrowDown01Icon}
					strokeWidth={2}
					className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-180"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="border-foreground/10 space-y-3 border-t px-3 py-3">
					<RadioGroup
						value={selectedLabel}
						onValueChange={(value: unknown) => onSelect(String(value ?? ""))}
						className="gap-3"
					>
						{brands.map(brand => {
							const domId = `meeting-pay-${brandDomId(brand.label)}`
							return (
								<div key={brand.label} className="flex items-center gap-3">
									<RadioGroupItem value={brand.label} id={domId} disabled={disabled} />
									<Label
										htmlFor={domId}
										className="flex flex-1 cursor-pointer items-center gap-2 font-normal"
									>
										{brand.image ? (
											// eslint-disable-next-line @next/next/no-img-element -- TLPE brand icon from API
											<img src={brand.image} alt="" className="size-5 object-contain" />
										) : null}
										<span className="text-sm font-medium">{brand.label}</span>
									</Label>
								</div>
							)
						})}
					</RadioGroup>
				</div>
			</CollapsibleContent>
		</Collapsible>
	)
}

export function MeetingPaymentPanel({
	isConsultation = false,
	appointmentId,
	isClient,
	isEnp,
}: {
	appointmentId: string
	isClient: boolean
	isEnp: boolean
	isConsultation?: boolean
}) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const createPayment = useCreateMeetingPaymentMutation(appointmentId)
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)
	const createExtensionCash = useCreateRenExtensionCashPaymentMutation(appointmentId)
	const createExtensionExternal = useCreateRenExtensionExternalPaymentMutation(appointmentId)
	const confirmExtensionCash = useConfirmRenExtensionCashPaymentMutation(appointmentId)
	const rejectExtensionCash = useRejectRenExtensionCashPaymentMutation(appointmentId)
	const syncMeetingTimeBlock = useSyncMeetingTimeBlockMutation()
	const [rejectCashOpen, setRejectCashOpen] = React.useState(false)

	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const statusQ = useMeetingPaymentStatusQuery(appointmentId, {
		paymentOptionCode: selectedBrandLabel || undefined,
	})
	const status = statusQ.data as MeetingPaymentStatus | undefined
	const required = status?.required ?? false
	const paid = status?.paid ?? !required
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const totalFeePhp = status?.totalFeePhp ?? 0
	const amountDuePhp = status?.amountDuePhp ?? totalFeePhp
	const chargePhp =
		!paid && amountDuePhp > 0 && amountDuePhp < totalFeePhp ? amountDuePhp : totalFeePhp
	const paymentProvider = status?.paymentProvider ?? "tlpe"
	const qrStale = status?.qrStale ?? false
	const extensionOwedPhp = status?.extensionFeeOwedPhp ?? 0
	const extensionPending = status?.extensionPaymentPending === true || extensionOwedPhp > 0
	const extensionUnit = resolveExtensionDisplayUnit({
		extensionBlockMinutes: status?.extensionBlockMinutes,
		extensionFeePerBlockPhp: status?.extensionFeePerBlockPhp,
		extensionFeeOwedPhp: extensionOwedPhp,
		isConsultation,
	})
	const extensionDueLabel = formatFeePhp(
		extensionOwedPhp > 0 ? extensionOwedPhp : extensionUnit.feePhp
	)
	const settlesOutside =
		status?.bookingPaymentMethod === "cash" || status?.bookingPaymentMethod === "billed"
	const extensionChannelOpen =
		extensionPending && (paymentProvider === "cash" || paymentProvider === "external")
	const openExternalExtension =
		extensionPending &&
		!settlesOutside &&
		paymentProvider === "external" &&
		Boolean(status?.externalPayment)
	const openCashExtension = extensionPending && !settlesOutside && paymentProvider === "cash"
	const timeAlreadyGranted = (status?.extensionFeePhp ?? 0) > 0
	const showTlpeBrands =
		isClient && !paid && paymentProvider === "tlpe" && !devSimulateEnabled && !extensionPending

	const brandsQ = useMeetingPaymentBrandsQuery(appointmentId, { enabled: showTlpeBrands })
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const refetchStatus = React.useCallback(async () => {
		await statusQ.refetch()
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
	}, [appointmentId, queryClient, statusQ])

	useRefetchOnPaymentReturn(() => void refetchStatus(), Boolean(appointmentId) && required && !paid)

	React.useEffect(() => {
		if (!paid || !required) return
		void queryClient.invalidateQueries({
			queryKey: api.appointment.getMeetingPaymentStatus.key({ input: { id: appointmentId } }),
		})
	}, [paid, required, queryClient, appointmentId])

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: isClient && required && !paid && showTlpeBrands,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})

	React.useEffect(() => {
		if (!isClient || paid) return
		storeTlpeCheckoutTransactionId(appointmentId, paymentUrl || status?.checkoutUrl || null)
	}, [appointmentId, isClient, paid, paymentUrl, status?.checkoutUrl])
	if (statusQ.isLoading && !status) {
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
						No document fees are set for this session. You can end the meeting without payment.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	const qrPayload = status?.qrCode?.trim() ?? ""
	const checkoutUrl = status?.checkoutUrl?.trim() ?? ""
	const legacyPaymentUrl = qrPayload || checkoutUrl
	const activeBrandLabel = status?.selectedPaymentBrand ?? null
	const attachments = (attachmentsQ.data ?? []) as AppointmentAttachment[]
	const chargesExportInput = buildSessionChargesExportInput(
		appointmentId,
		undefined,
		attachments,
		status,
		{ isConsultation }
	)
	const displayPaymentUrl = showTlpeBrands ? paymentUrl : legacyPaymentUrl
	const showPaymentLink = showTlpeBrands
		? linkReady && Boolean(paymentUrl)
		: Boolean(legacyPaymentUrl)

	return (
		<Card className="border-primary/25 shadow-sm" id="meeting-payment-panel">
			<CardHeader className="px-3 pb-2">
				<CardTitle className="text-sm">{isEnp ? "Session payment" : "Pay session fees"}</CardTitle>
				<CardDescription className="text-xs leading-relaxed">
					{extensionPending
						? timeAlreadyGranted
							? `Session fees are paid. Settle the ${extensionDueLabel} extra meeting time before notarized documents unlock.`
							: `Extra ${extensionUnit.durationPhrase} ${extensionUnit.durationPhrase.endsWith("s") ? "were" : "was"} requested. Confirm the ${extensionDueLabel} on this tab to start the clock.`
						: paid
							? "Payment received. The notary can end the session."
							: isEnp
								? "Waiting for the client to pay the total notarization fees before anyone can leave or end the meeting."
								: "Choose a payment method and pay the total below before leaving or before the notary ends the session."}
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
						<MeetingFeeBreakdownView
							breakdown={status.breakdown}
							isConsultation={isConsultation}
							className="w-full"
						/>
						{chargePhp < totalFeePhp ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								{formatFeePhp(totalFeePhp - chargePhp)} is already covered. Pay the remaining{" "}
								{formatFeePhp(chargePhp)} before notarized documents are released.
							</p>
						) : null}
					</div>
				) : (
					<p className="text-center text-xl font-semibold tabular-nums">
						{formatFeePhp(chargePhp)}
					</p>
				)}

				{paid ? (
					<div className="space-y-2">
						<p className="text-center text-xs font-medium text-emerald-600">
							{extensionPending
								? `Base fee paid${activeBrandLabel && !extensionChannelOpen ? ` · ${activeBrandLabel}` : ""}`
								: `Payment complete${activeBrandLabel ? ` · ${activeBrandLabel}` : ""}`}
						</p>
						{!extensionPending ? (
							<PaymentSettlementHint
								settlementStatus={status?.settlementStatus}
								settlementDueAt={status?.settlementDueAt}
								settledAt={status?.settledAt}
							/>
						) : null}
					</div>
				) : null}

				{extensionPending ? (
					<div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
						<p className="text-xs font-medium">
							Extra meeting time · {extensionDueLabel} due
						</p>
						{isEnp ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								{unpaidClientPaysEnpCanCoverHint(extensionDueLabel)} Use Actions → Switch to ENP
								covers.
							</p>
						) : null}
						{!settlesOutside && !extensionChannelOpen && isClient ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								The base session fee does not cover this. Choose how to pay the new{" "}
								{extensionDueLabel}, then upload proof if you pay by transfer.
							</p>
						) : null}
						{isClient &&
						clientShouldSeeExtensionCashRejectedNotice(status ?? {}) &&
						!extensionChannelOpen ? (
							<p className="text-xs leading-relaxed text-amber-800 dark:text-amber-200" role="status">
								{EXTENSION_CASH_REJECTED_NOTICE}
							</p>
						) : null}
						{settlesOutside ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs leading-relaxed">
									{isEnp
										? `Confirm when you have received the ${extensionDueLabel}. That starts the next ${extensionUnit.durationPhrase} and charges Qredits.`
										: `Pay ${extensionDueLabel} to your notary in person. The extra ${extensionUnit.durationPhrase} start when they record it.`}
								</p>
								{isEnp ? (
									<Button
										type="button"
										size="sm"
										className="w-full"
										disabled={syncMeetingTimeBlock.isPending}
										onClick={() =>
											syncMeetingTimeBlock.mutate(
												{ appointmentId, confirmCashReceived: true },
												{
													onSuccess: result => {
														void refetchStatus()
														toast.success(
															result.message ??
																`${extensionDueLabel} recorded. The next ${extensionUnit.durationPhrase} have started.`
														)
													},
													onError: err =>
														toast.error(
															getOrpcMutationErrorMessage(
																err,
																`Could not record the ${extensionDueLabel}`
															)
														),
												}
											)
										}
									>
										{syncMeetingTimeBlock.isPending
											? "Recording…"
											: `Record ${extensionDueLabel} received`}
									</Button>
								) : null}
							</div>
						) : openExternalExtension && status?.externalPayment ? (
							<MeetingExtensionDirectPayment
								appointmentId={appointmentId}
								summary={status.externalPayment}
								amountDuePhp={extensionOwedPhp > 0 ? extensionOwedPhp : extensionUnit.feePhp}
								blockMinutes={extensionUnit.blockMinutes}
								isClient={isClient}
								isEnp={isEnp}
								intentId={status.paymentIntentId}
								timeAlreadyGranted={timeAlreadyGranted}
							/>
						) : openCashExtension ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs leading-relaxed">
									{isClient
										? `Hand ${extensionDueLabel} cash to your notary. They will confirm once received — that starts the next ${extensionUnit.durationPhrase}.`
										: `The client chose to pay the extra ${extensionDueLabel} in cash. Confirming starts the next ${extensionUnit.durationPhrase}.`}
								</p>
								{isEnp ? (
									<div className="flex flex-col gap-2 sm:flex-row">
										<Button
											type="button"
											size="sm"
											className="w-full sm:flex-1"
											disabled={confirmExtensionCash.isPending || rejectExtensionCash.isPending}
											onClick={() =>
												confirmExtensionCash.mutate(undefined as never, {
													onSuccess: () =>
														toast.success(
															`Cash received. The next ${extensionUnit.durationPhrase} have started.`
														),
													onError: err =>
														toast.error(
															getOrpcMutationErrorMessage(
																err,
																"Could not confirm the cash payment"
															)
														),
												})
											}
										>
											{confirmExtensionCash.isPending
												? "Confirming…"
												: `Confirm ${extensionDueLabel} cash received`}
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="text-destructive w-full sm:flex-1"
											disabled={confirmExtensionCash.isPending || rejectExtensionCash.isPending}
											onClick={() => setRejectCashOpen(true)}
										>
											Reject
										</Button>
									</div>
								) : null}
								<Dialog open={rejectCashOpen} onOpenChange={setRejectCashOpen}>
									<DialogContent>
										<DialogHeader>
											<DialogTitle>Reject cash payment?</DialogTitle>
											<DialogDescription>
												The client will be asked to choose Pay cash or Pay externally again.
											</DialogDescription>
										</DialogHeader>
										<DialogFooter className="flex-col gap-2 sm:flex-row">
											<Button
												type="button"
												variant="outline"
												onClick={() => setRejectCashOpen(false)}
												disabled={rejectExtensionCash.isPending}
											>
												Cancel
											</Button>
											<Button
												type="button"
												variant="destructive"
												disabled={rejectExtensionCash.isPending}
												onClick={() =>
													rejectExtensionCash.mutate(undefined as never, {
														onSuccess: () => {
															setRejectCashOpen(false)
															void refetchStatus()
															toast.success(
																"Cash rejected. The client can choose another payment method."
															)
														},
														onError: err =>
															toast.error(
																getOrpcMutationErrorMessage(
																	err,
																	"Could not reject the cash payment"
																)
															),
													})
												}
											>
												{rejectExtensionCash.isPending ? "Rejecting…" : "Reject cash"}
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>
							</div>
						) : isClient ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs leading-relaxed">
									Pay the notary directly. The extra {extensionUnit.durationPhrase} start after
									they confirm.
								</p>
								<div className="flex flex-col gap-2 sm:flex-row">
									<Button
										type="button"
										variant="outline"
										size="sm"
										className="flex-1"
										disabled={createExtensionCash.isPending || createExtensionExternal.isPending}
										onClick={() =>
											createExtensionCash.mutate(undefined as never, {
												onSuccess: () =>
													toast.success(
														`Tell your notary you will pay ${extensionDueLabel} in cash.`
													),
												onError: err =>
													toast.error(
														getOrpcMutationErrorMessage(err, "Could not start cash payment")
													),
											})
										}
									>
										{createExtensionCash.isPending ? "Starting…" : "Pay cash"}
									</Button>
									<Button
										type="button"
										size="sm"
										className="flex-1"
										disabled={createExtensionCash.isPending || createExtensionExternal.isPending}
										onClick={() =>
											createExtensionExternal.mutate(undefined as never, {
												onSuccess: () => toast.success("Pay the notary, then upload your proof."),
												onError: err =>
													toast.error(
														getOrpcMutationErrorMessage(err, "Could not start direct payment")
													),
											})
										}
									>
										{createExtensionExternal.isPending ? "Starting…" : "Pay externally"}
									</Button>
								</div>
								{createExtensionCash.isError || createExtensionExternal.isError ? (
									<p className="text-destructive text-xs" role="alert">
										{getOrpcMutationErrorMessage(
											createExtensionCash.error ?? createExtensionExternal.error,
											"Could not start the extension payment."
										)}
									</p>
								) : null}
							</div>
						) : (
							<p className="text-muted-foreground text-xs leading-relaxed">
								Waiting for the client to choose cash or a direct transfer for the{" "}
								{extensionDueLabel}.
							</p>
						)}
					</div>
				) : null}

				{!paid && !extensionPending ? (
					<>
						{qrStale ? (
							<p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs leading-relaxed">
								{isClient
									? "Document fees changed. Choose your payment method again for the updated total above."
									: "Document fees changed. Ask the client to choose their payment method again for the new total."}
							</p>
						) : null}

						{showTlpeBrands ? (
							brandsQ.isLoading ? (
								<p className="text-muted-foreground text-xs">Loading payment methods…</p>
							) : brandsQ.isError ? (
								<p className="text-destructive text-xs" role="alert">
									Could not load AltPayNet payment methods.
								</p>
							) : brands.length > 0 ? (
								<MeetingPaymentBrandPicker
									key={appointmentId}
									brands={brands}
									selectedLabel={selectedBrandLabel}
									onSelect={setSelectedBrandLabel}
									disabled={preparing}
								/>
							) : null
						) : null}

						{isClient && preparing && showTlpeBrands ? (
							<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
						) : null}

						{isClient && checkoutError && showTlpeBrands ? (
							<p className="text-destructive text-center text-xs" role="alert">
								{checkoutError}
							</p>
						) : null}

						{isClient && showPaymentLink && !qrStale ? (
							<MeetingPaymentLinkDisplay
								paymentUrl={displayPaymentUrl}
								brandLabel={(activeBrandLabel ?? selectedBrandLabel) || null}
							/>
						) : null}

						{isClient && devSimulateEnabled && !paid ? (
							<div className="space-y-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
								<p className="text-muted-foreground text-xs">
									Dev mode (REN only): skip AltPayNet and confirm session fees for local testing
									(booking quote or in-meeting payment tab).
								</p>
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="w-full"
									disabled={simulatePayment.isPending}
									onClick={() => simulatePayment.mutate()}
								>
									{simulatePayment.isPending ? "Confirming…" : "Skip payment (dev)"}
								</Button>
								{simulatePayment.isError ? (
									<p className="text-destructive text-xs" role="alert">
										{getOrpcMutationErrorMessage(
											simulatePayment.error,
											"Could not simulate payment."
										)}
									</p>
								) : null}
							</div>
						) : null}

						{!isClient && !paid && legacyPaymentUrl ? (
							<p className="text-muted-foreground text-center text-xs leading-relaxed">
								Payment QR is shown only to the client. Ask them to open the Payment tab to pay{" "}
								{formatFeePhp(chargePhp)}
								{activeBrandLabel ? ` via ${activeBrandLabel}` : ""}.
							</p>
						) : null}
					</>
				) : null}
			</CardContent>
		</Card>
	)
}
