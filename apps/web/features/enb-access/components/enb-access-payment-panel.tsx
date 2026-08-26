"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { CtcPaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { buttonVariants } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import {
	useAutoSinglePaymentLink,
	useAutoTlpePaymentLink,
} from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import { defaultPaymentBrandLabel } from "@/features/appointments/components/meeting/meeting-payment-panel"
import { useTlpeSavedCardsQuery } from "@/features/tlpe-saved-cards/api/tlpe-saved-cards.hooks"
import { SavedCardPaymentPicker } from "@/features/tlpe-saved-cards/components/saved-cards-manager"
import { useAutoSavedCardCharge } from "@/features/tlpe-saved-cards/hooks/use-auto-saved-card-charge"
import {
	isCardPaymentBrand,
	isEmvQrPhPayload,
	isEwalletPaymentBrand,
	isHttpPaymentLink,
	isQrPhPaymentBrand,
	MeetingPaymentQrCanvas,
} from "@/features/appointments/components/meeting/meeting-payment-qr"

import {
	useCreateEnbAccessPaymentMutation,
	useEnbAccessPaymentBrandsQuery,
	useEnbAccessPaymentStatusQuery,
} from "../api/enb-access.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function EnbAccessPaymentLinkDisplay({
	paymentUrl,
	brandLabel,
	brandImage,
}: {
	paymentUrl: string
	brandLabel: string | null
	brandImage?: string
}) {
	const ewallet = isEwalletPaymentBrand(brandLabel)
	const qrPh = isQrPhPaymentBrand(brandLabel)
	const card = isCardPaymentBrand(brandLabel)
	const emvQr = isEmvQrPhPayload(paymentUrl)
	const linkOnly = isHttpPaymentLink(paymentUrl) && !emvQr

	return (
		<div className="flex flex-col items-center gap-3">
			{brandLabel ? (
				<p className="text-muted-foreground flex items-center justify-center gap-2 text-center text-xs">
					{brandImage ? (
						// eslint-disable-next-line @next/next/no-img-element -- TLPE brand icon from API
						<img src={brandImage} alt="" className="size-5 object-contain" />
					) : null}
					Paying with {brandLabel}
				</p>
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
				<MeetingPaymentQrCanvas key={paymentUrl} payload={paymentUrl} label="QR Ph payment code" />
			) : null}
		</div>
	)
}

export function EnbAccessPaymentPanel({
	requestId,
	onPaid,
	compact = false,
	enabled = true,
}: {
	requestId: string
	onPaid?: () => void
	compact?: boolean
	enabled?: boolean
}) {
	const queryClient = useQueryClient()
	const statusQ = useEnbAccessPaymentStatusQuery(requestId, { enabled })
	const brandsQ = useEnbAccessPaymentBrandsQuery(requestId, { enabled })
	const createPayment = useCreateEnbAccessPaymentMutation(requestId)

	const status = statusQ.data as CtcPaymentStatus | undefined
	const paid = status?.paid ?? false
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [selectedSavedCardId, setSelectedSavedCardId] = React.useState("")
	const usingSavedCard = Boolean(selectedSavedCardId)

	React.useEffect(() => {
		if (!enabled) {
			setSelectedBrandLabel("")
			setSelectedSavedCardId("")
			return
		}
		if (!brands.length || usingSavedCard) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands, enabled, usingSavedCard])

	useRefetchOnPaymentReturn(() => void statusQ.refetch(), Boolean(requestId) && enabled && !paid)

	React.useEffect(() => {
		if (!paid) return
		void queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		void queryClient.invalidateQueries({
			queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.registry.listEnbAccessRequests.key(),
		})
		onPaid?.()
	}, [paid, onPaid, queryClient, requestId])

	const savedCardsQ = useTlpeSavedCardsQuery(enabled && Boolean(requestId) && !paid)
	const savedCards = React.useMemo(
		() => (savedCardsQ.data?.cards ?? []).filter((c: { status: string }) => c.status === "active"),
		[savedCardsQ.data?.cards]
	)

	const hasBrands = brands.length > 0
	const brandCheckout = useAutoTlpePaymentLink({
		enabled: enabled && Boolean(requestId) && !paid && hasBrands && !usingSavedCard,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})
	const fallbackCheckout = useAutoSinglePaymentLink({
		enabled:
			enabled && Boolean(requestId) && !paid && !hasBrands && !brandsQ.isLoading && !usingSavedCard,
		paymentStatus: status,
		createPayment,
	})
	const { paymentUrl, linkReady, preparing, checkoutError } = hasBrands
		? brandCheckout
		: fallbackCheckout

	const savedChargeStarted =
		usingSavedCard &&
		(status?.status === "processing" || status?.status === "succeeded") &&
		!status?.checkoutUrl?.trim()

	const { preparing: preparingSavedCharge, chargeError } = useAutoSavedCardCharge({
		enabled: enabled && Boolean(requestId) && !paid && usingSavedCard,
		savedCardId: selectedSavedCardId,
		paid,
		chargeAlreadyStarted: savedChargeStarted,
		createPayment,
	})

	if (statusQ.isLoading) {
		return <p className="text-muted-foreground text-xs">Loading payment…</p>
	}
	if (statusQ.isError) {
		return (
			<p className="text-destructive text-xs" role="alert">
				Could not load payment status.
			</p>
		)
	}

	const activeBrandLabel = status?.selectedPaymentBrand ?? null
	const displayBrandLabel = (activeBrandLabel ?? selectedBrandLabel) || null
	const displayBrandImage = brands.find(b => b.label === displayBrandLabel)?.image

	if (paid) {
		return (
			<div className="space-y-2">
				<p className="text-xs font-medium text-emerald-600">
					Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}
				</p>
				<PaymentSettlementHint
					settlementStatus={status?.settlementStatus}
					settlementDueAt={status?.settlementDueAt}
					settledAt={status?.settledAt}
				/>
			</div>
		)
	}

	return (
		<div className={cn("space-y-3", compact ? "text-xs" : "text-sm")}>
			{status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
				</div>
			) : null}

			<SavedCardPaymentPicker
				cards={savedCards}
				selectedId={selectedSavedCardId}
				disabled={preparing || preparingSavedCharge}
				onSelect={id => {
					setSelectedSavedCardId(id)
					setSelectedBrandLabel("")
				}}
			/>
			{brandsQ.isLoading ? (
				<p className="text-muted-foreground text-xs">Loading payment methods…</p>
			) : brands.length > 0 ? (
				<div className="space-y-2 rounded-md border px-3 py-3">
					<p className="text-muted-foreground text-xs font-medium">Payment method</p>
					<RadioGroup
						value={usingSavedCard ? "" : selectedBrandLabel}
						onValueChange={(value: unknown) => {
							setSelectedBrandLabel(String(value ?? ""))
							setSelectedSavedCardId("")
						}}
						className="gap-2"
					>
						{brands.map(brand => {
							const domId = `enb-pay-${brand.label
								.trim()
								.toLowerCase()
								.replace(/[^a-z0-9]+/g, "-")}`
							return (
								<div key={brand.label} className="flex items-center gap-3">
									<RadioGroupItem value={brand.label} id={domId} disabled={preparing} />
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
			) : null}

			{preparing && !usingSavedCard ? (
				<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
			) : null}

			{(preparingSavedCharge || savedChargeStarted) && !paid ? (
				<p className="text-muted-foreground text-center text-xs">
					Charging saved card… confirmation usually arrives within a couple of minutes.
				</p>
			) : null}

			{checkoutError && !usingSavedCard ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{checkoutError}
				</p>
			) : null}

			{chargeError && usingSavedCard ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{chargeError}
				</p>
			) : null}

			{linkReady && paymentUrl && !usingSavedCard ? (
				<EnbAccessPaymentLinkDisplay
					paymentUrl={paymentUrl}
					brandLabel={displayBrandLabel}
					brandImage={displayBrandImage}
				/>
			) : null}
		</div>
	)
}
