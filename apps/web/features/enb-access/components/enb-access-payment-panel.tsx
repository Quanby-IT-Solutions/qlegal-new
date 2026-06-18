"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CtcPaymentMethod, CtcPaymentStatus, TlpePaymentBrand } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { cn } from "@/core/lib/utils"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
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
	useSimulateEnbAccessPaymentMutation,
} from "../api/enb-access.hooks"
import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function defaultPaymentBrandLabel(brands: TlpePaymentBrand[]): string {
	const qrPh = brands.find(b => /qr\s*ph|qrph/i.test(b.label))
	return qrPh?.label ?? brands[0]?.label ?? ""
}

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
					Open in {brandLabel ?? "wallet"}
				</a>
			) : card ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Open card checkout
				</a>
			) : null}

			{qrPh && linkOnly ? (
				<a
					href={paymentUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
				>
					Open QR Ph checkout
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
}: {
	requestId: string
	onPaid?: () => void
	compact?: boolean
}) {
	const queryClient = useQueryClient()
	const statusQ = useEnbAccessPaymentStatusQuery(requestId)
	const brandsQ = useEnbAccessPaymentBrandsQuery(requestId)
	const createPayment = useCreateEnbAccessPaymentMutation(requestId)
	const simulatePayment = useSimulateEnbAccessPaymentMutation(requestId)

	const status = statusQ.data as CtcPaymentStatus | undefined
	const paid = status?.paid ?? false
	const tlpeTestMode = status?.tlpeTestMode ?? false
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const refetchPaymentAndList = React.useCallback(async () => {
		const result = await statusQ.refetch()
		const latest = result.data as CtcPaymentStatus | undefined
		if (latest?.paid) {
			queryClient.setQueryData(
				api.enbAccess.listMyRequests.key(),
				(old: { id: string; ctcPaymentStatus?: string | null }[] | undefined) =>
					old?.map(row =>
						row.id === requestId ? { ...row, ctcPaymentStatus: "succeeded" as const } : row
					) ?? old
			)
		}
		await queryClient.refetchQueries({ queryKey: api.enbAccess.listMyRequests.key() })
	}, [queryClient, requestId, statusQ])

	useRefetchOnPaymentReturn(() => void refetchPaymentAndList(), Boolean(requestId) && !paid)

	React.useEffect(() => {
		if (!paid) return
		let cancelled = false
		void (async () => {
			await Promise.all([
				queryClient.refetchQueries({
					queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
				}),
				queryClient.refetchQueries({ queryKey: api.enbAccess.listMyRequests.key() }),
				queryClient.refetchQueries({ queryKey: api.registry.listEnbAccessRequests.key() }),
			])
			if (!cancelled) onPaid?.()
		})()
		return () => {
			cancelled = true
		}
	}, [paid, onPaid, queryClient, requestId])

	async function handleCreatePayment() {
		try {
			await createPayment.mutateAsync(
				selectedBrandLabel ? { paymentOptionCode: selectedBrandLabel } : undefined
			)
			toast.success("AltPayNet payment link ready.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not start payment."))
		}
	}

	async function handleSimulatePayment() {
		try {
			await simulatePayment.mutateAsync()
			toast.success("Sandbox payment marked as paid.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not simulate payment."))
		}
	}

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

	const qrPayload = status?.qrCode?.trim() ?? ""
	const checkoutUrl = status?.checkoutUrl?.trim() ?? ""
	const activeBrandLabel = status?.selectedPaymentBrand ?? null
	const displayBrandLabel = (activeBrandLabel ?? selectedBrandLabel) || null
	const displayBrandImage = brands.find(b => b.label === displayBrandLabel)?.image

	if (paid) {
		return (
			<p className="text-xs font-medium text-emerald-600">
				Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}
			</p>
		)
	}

	return (
		<div className={cn("space-y-3", compact ? "text-xs" : "text-sm")}>
			<p className="text-muted-foreground leading-relaxed">
				Pay the ENB access request fee via AltPayNet before access can be granted.
			</p>

			{status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
				</div>
			) : null}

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
						{brands.map(brand => {
							const domId = `enb-pay-${brand.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
							return (
								<div key={brand.label} className="flex items-center gap-3">
									<RadioGroupItem value={brand.label} id={domId} disabled={createPayment.isPending} />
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

			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					size="sm"
					disabled={createPayment.isPending || (brands.length > 0 && !selectedBrandLabel)}
					onClick={() => void handleCreatePayment()}
				>
					{createPayment.isPending
						? "Preparing…"
						: qrPayload || checkoutUrl
							? "Update payment link"
							: "Get payment link"}
				</Button>
				{tlpeTestMode ? (
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={simulatePayment.isPending}
						onClick={() => void handleSimulatePayment()}
					>
						{simulatePayment.isPending ? "Marking paid…" : "Mark paid (sandbox test)"}
					</Button>
				) : null}
			</div>

			{qrPayload || checkoutUrl ? (
				<EnbAccessPaymentLinkDisplay
					paymentUrl={qrPayload || checkoutUrl}
					brandLabel={displayBrandLabel}
					brandImage={displayBrandImage}
				/>
			) : null}

			{qrPayload || checkoutUrl ? (
				<p className="text-muted-foreground text-center text-xs leading-relaxed">
					Already paid? Return to this tab after checkout — payment status refreshes automatically
					when AltPayNet confirms.
				</p>
			) : null}
		</div>
	)
}

