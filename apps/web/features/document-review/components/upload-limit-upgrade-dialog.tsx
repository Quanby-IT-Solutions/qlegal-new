"use client"

import * as React from "react"
import { toast } from "sonner"

import type { DocumentUploadLimitTargetMb, UploadLimitPaymentStatus } from "@repo/contracts"
import { uploadLimitUpgradeOptions } from "@repo/contracts"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"

import {
	useCreateUploadLimitPaymentMutation,
	useUploadLimitPaymentBrandsQuery,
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
	currentLimitMb: number
	onUpgraded: (next: { limitMb: number; paymentIntentId: string }) => void
}) {
	const options = uploadLimitUpgradeOptions(currentLimitMb)
	const [targetLimitMb, setTargetLimitMb] = React.useState<DocumentUploadLimitTargetMb | null>(
		options[0]?.targetLimitMb ?? null
	)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

	React.useEffect(() => {
		if (!open) return
		const nextOptions = uploadLimitUpgradeOptions(currentLimitMb)
		setTargetLimitMb(nextOptions[0]?.targetLimitMb ?? null)
		setSelectedBrandLabel("")
	}, [open, currentLimitMb])

	const statusQ = useUploadLimitPaymentStatusQuery({ enabled: open })
	const status = statusQ.data as UploadLimitPaymentStatus | undefined
	const brandsQ = useUploadLimitPaymentBrandsQuery({
		enabled: open && statusQ.isSuccess && !status?.paid,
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
		const limitMb = status.currentLimitMb
		if (limitMb <= currentLimitMb) return
		onUpgraded({ limitMb, paymentIntentId: status.paymentIntentId })
		toast.success(`Upload limit raised to ${limitMb}MB`)
		onOpenChange(false)
	}, [currentLimitMb, onOpenChange, onUpgraded, open, status?.currentLimitMb, status?.paid, status?.paymentIntentId])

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

	useRefetchOnPaymentReturn(() => void statusQ.refetch(), open && !status?.paid)

	const selectedOption = options.find(o => o.targetLimitMb === targetLimitMb) ?? null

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

						{brandsQ.isLoading ? (
							<p className="text-muted-foreground text-xs">Loading payment methods…</p>
						) : brandsQ.isError ? (
							<p className="text-destructive text-xs" role="alert">
								{getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")}
							</p>
						) : brands && brands.length > 0 ? (
							<MeetingPaymentBrandPicker
								brands={brands}
								selectedLabel={selectedBrandLabel}
								onSelect={setSelectedBrandLabel}
								disabled={preparing || createPayment.isPending}
							/>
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
