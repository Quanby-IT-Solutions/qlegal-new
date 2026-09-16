"use client"

import * as React from "react"
import { toast } from "sonner"

import type { DocumentUploadLimitMb, DocumentUploadLimitTargetMb } from "@repo/contracts"
import { normalizeDocumentUploadLimitMb, uploadLimitUpgradeOptions } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"

import {
	useCreateUploadLimitPaymentMutation,
	useUploadLimitPaymentBrandsQuery,
	useUploadLimitPaymentRealtimeSync,
	useUploadLimitPaymentStatusQuery,
} from "../api/document-review.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function UploadLimitUpgradeDialog({
	open,
	onOpenChange,
	currentLimitMb,
	onUpgraded,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	currentLimitMb: DocumentUploadLimitMb
	onUpgraded: (next: { limitMb: DocumentUploadLimitMb; paymentIntentId: string }) => void
}) {
	const options = uploadLimitUpgradeOptions(currentLimitMb)
	const [targetLimitMb, setTargetLimitMb] = React.useState<DocumentUploadLimitTargetMb | null>(
		options[0]?.targetLimitMb ?? null
	)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const upgradedIntentRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		const nextOptions = uploadLimitUpgradeOptions(currentLimitMb)
		setTargetLimitMb(nextOptions[0]?.targetLimitMb ?? null)
		setSelectedBrandLabel("")
		upgradedIntentRef.current = null
	}, [open, currentLimitMb])

	const statusQ = useUploadLimitPaymentStatusQuery({
		enabled: open,
		pollWhileUnpaid: open,
	})
	useUploadLimitPaymentRealtimeSync(open)
	const status = statusQ.data
	/** Load brands as soon as the dialog opens — do not wait on status success (that hid APN on status errors/pending). */
	const brandsQ = useUploadLimitPaymentBrandsQuery({
		enabled: open && !status?.paid,
	})
	const brands = brandsQ.data?.brands
	const createPayment = useCreateUploadLimitPaymentMutation()

	React.useEffect(() => {
		if (!brands?.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	React.useEffect(() => {
		if (!open || !status?.paid || !status.paymentIntentId) return
		if (upgradedIntentRef.current === status.paymentIntentId) return
		const paidTarget =
			status.targetLimitMb != null
				? normalizeDocumentUploadLimitMb(status.targetLimitMb)
				: status.currentLimitMb
		const limitMb = paidTarget > status.currentLimitMb ? paidTarget : status.currentLimitMb
		if (limitMb <= currentLimitMb) return
		upgradedIntentRef.current = status.paymentIntentId
		onUpgraded({ limitMb, paymentIntentId: status.paymentIntentId })
		toast.success(`Upload limit raised to ${limitMb}MB`)
		onOpenChange(false)
	}, [
		currentLimitMb,
		onOpenChange,
		onUpgraded,
		open,
		status?.currentLimitMb,
		status?.paid,
		status?.paymentIntentId,
		status?.targetLimitMb,
	])

	const createForTarget = React.useMemo(
		() => ({
			isPending: createPayment.isPending,
			mutateAsync: async (vars?: { paymentOptionCode?: string }) => {
				if (!targetLimitMb) throw new Error("Select an upgrade tier")
				return createPayment.mutateAsync({
					targetLimitMb,
					paymentOptionCode: vars?.paymentOptionCode ?? (selectedBrandLabel || undefined),
				})
			},
		}),
		[createPayment, selectedBrandLabel, targetLimitMb]
	)

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: open && Boolean(targetLimitMb) && Boolean(brands?.length) && !status?.paid,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment: createForTarget,
	})

	const syncStatusFromTlpe = React.useCallback(() => {
		void statusQ.syncFromRemote()
	}, [statusQ])

	useRefetchOnPaymentReturn(syncStatusFromTlpe, open && !status?.paid)
	useTlpePaymentReturnRefetch(syncStatusFromTlpe, "/book-appointments")

	const selectedOption = options.find(o => o.targetLimitMb === targetLimitMb) ?? null
	const showPaymentMethods = !status?.paid

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Increase upload limit</DialogTitle>
					<DialogDescription>
						Your current limit for this request is {currentLimitMb}MB. Pay once to raise it for this
						upload only.
					</DialogDescription>
				</DialogHeader>

				{options.length === 0 ? (
					<p className="text-muted-foreground text-sm">You already have the maximum 50MB limit.</p>
				) : (
					<div className="space-y-4">
						<div className="grid gap-2">
							{options.map(option => (
								<button
									key={option.targetLimitMb}
									type="button"
									className={
										targetLimitMb === option.targetLimitMb
											? "border-primary bg-primary/5 rounded-lg border p-3 text-left"
											: "hover:bg-muted/40 rounded-lg border p-3 text-left"
									}
									onClick={() => setTargetLimitMb(option.targetLimitMb)}
								>
									<p className="text-sm font-medium">
										{option.targetLimitMb}MB total · {formatPhp(option.amountPhp)}
									</p>
									<p className="text-muted-foreground mt-0.5 text-xs">
										{currentLimitMb}MB → {option.targetLimitMb}MB for this request
									</p>
								</button>
							))}
						</div>

						{selectedOption ? (
							<p className="text-sm font-medium">
								Total due: {formatPhp(selectedOption.amountPhp)}
							</p>
						) : null}

						{statusQ.isError ? (
							<p className="text-destructive text-xs" role="alert">
								{getOrpcMutationErrorMessage(
									statusQ.error,
									"Could not load payment status. Try closing and opening again."
								)}
							</p>
						) : null}

						{showPaymentMethods ? (
							brandsQ.isLoading || brandsQ.isPending ? (
								<p className="text-muted-foreground text-xs">Loading payment methods…</p>
							) : brandsQ.isError ? (
								<p className="text-destructive text-xs" role="alert">
									{getOrpcMutationErrorMessage(
										brandsQ.error,
										"Could not load AltPayNet payment methods."
									)}
								</p>
							) : brands && brands.length > 0 ? (
								<MeetingPaymentBrandPicker
									brands={brands}
									selectedLabel={selectedBrandLabel}
									onSelect={setSelectedBrandLabel}
									disabled={preparing || createPayment.isPending}
								/>
							) : brandsQ.isSuccess ? (
								<p className="text-destructive text-xs" role="alert">
									No AltPayNet payment methods are available right now. Try again shortly.
								</p>
							) : null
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
							<MeetingPaymentLinkDisplay
								paymentUrl={paymentUrl}
								brandLabel={status?.selectedPaymentBrand ?? selectedBrandLabel}
							/>
						) : null}

						{status && !status.paid && (status.checkoutUrl || status.qrCode) ? (
							<p className="text-muted-foreground text-center text-xs">
								After paying, return here — we will confirm the upgrade automatically.
							</p>
						) : null}

						<div className="flex justify-end">
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								Close
							</Button>
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
