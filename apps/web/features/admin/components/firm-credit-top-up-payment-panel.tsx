"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type {
	FirmCreditTopUpPaymentStatus,
	MeetingPaymentBrands,
	TlpePaymentBrand,
} from "@repo/contracts"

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
import { defaultPaymentBrandLabel } from "@/features/appointments/components/meeting/meeting-payment-panel"
import {
	isCardPaymentBrand,
	isEmvQrPhPayload,
	isEwalletPaymentBrand,
	isHttpPaymentLink,
	isQrPhPaymentBrand,
	MeetingPaymentQrCanvas,
} from "@/features/appointments/components/meeting/meeting-payment-qr"
import {
	useCreateFirmCreditTopUpPaymentMutation,
	useFirmCreditTopUpPaymentBrandsQuery,
	useFirmCreditTopUpPaymentStatusQuery,
} from "@/features/admin/api/firm-credits.hooks"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function FirmCreditPaymentLinkDisplay({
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

			{ewallet || card || (qrPh && linkOnly) ? (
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

export function FirmCreditTopUpPaymentPanel({
	requestId,
	onPaid,
}: {
	requestId: string
	onPaid?: () => void
}) {
	const queryClient = useQueryClient()
	const statusQ = useFirmCreditTopUpPaymentStatusQuery(requestId)
	const brandsQ = useFirmCreditTopUpPaymentBrandsQuery(requestId)
	const createPayment = useCreateFirmCreditTopUpPaymentMutation(requestId)

	const status = statusQ.data as FirmCreditTopUpPaymentStatus | undefined
	const paid = status?.paid ?? false
	const brandsData = brandsQ.data as MeetingPaymentBrands | undefined
	const brands = React.useMemo<TlpePaymentBrand[]>(
		() => brandsData?.brands ?? [],
		[brandsData?.brands]
	)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some((b: TlpePaymentBrand) => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	useRefetchOnPaymentReturn(() => void statusQ.refetch(), Boolean(requestId) && !paid)

	React.useEffect(() => {
		const off = subscribeQlegalEvent("firm-credits:top-up-updated", payload => {
			if (payload.requestId && payload.requestId !== requestId) return
			void statusQ.refetch()
			void queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
			void queryClient.invalidateQueries({ queryKey: ["firmCredits", "mine"] })
		})
		return off
	}, [requestId, queryClient, statusQ])

	React.useEffect(() => {
		if (!paid) return
		void queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		void queryClient.invalidateQueries({ queryKey: ["firmCredits"] })
		onPaid?.()
	}, [paid, onPaid, queryClient])

	const hasBrands = brands.length > 0
	const brandCheckout = useAutoTlpePaymentLink({
		enabled: Boolean(requestId) && !paid && hasBrands,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})
	const fallbackCheckout = useAutoSinglePaymentLink({
		enabled: Boolean(requestId) && !paid && !hasBrands && !brandsQ.isLoading,
		paymentStatus: status,
		createPayment,
	})
	const { paymentUrl, linkReady, preparing, checkoutError } = hasBrands
		? brandCheckout
		: fallbackCheckout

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
					Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}. Credits have been
					applied to your wallet.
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
		<div className="space-y-3 text-sm">
			<p className="text-muted-foreground leading-relaxed">
				Pay for {(status?.credits ?? 0).toLocaleString()} platform credits via AltPayNet. Credits
				apply when payment succeeds.
			</p>

			<p className="text-lg font-semibold tabular-nums">
				{formatFeePhp(status?.totalFeePhp ?? 0)}
			</p>

			{brandsQ.isLoading ? (
				<p className="text-muted-foreground text-xs">Loading payment methods…</p>
			) : brands.length > 0 ? (
				<div className="space-y-2 rounded-md border px-3 py-3">
					<p className="text-muted-foreground text-xs font-medium">Payment method</p>
					<RadioGroup
						value={selectedBrandLabel}
						onValueChange={(value: unknown) => setSelectedBrandLabel(String(value ?? ""))}
						className="gap-2"
					>
						{brands.map((brand: TlpePaymentBrand) => {
							const domId = `firm-credit-pay-${brand.label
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

			{preparing ? (
				<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
			) : null}

			{checkoutError ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{checkoutError}
				</p>
			) : null}

			{linkReady && paymentUrl ? (
				<FirmCreditPaymentLinkDisplay
					paymentUrl={paymentUrl}
					brandLabel={displayBrandLabel}
					brandImage={displayBrandImage}
				/>
			) : null}

			{status?.status ? (
				<p className="text-muted-foreground text-center text-xs">
					Payment status: <span className="text-foreground font-medium">{status.status}</span>
				</p>
			) : null}
		</div>
	)
}
