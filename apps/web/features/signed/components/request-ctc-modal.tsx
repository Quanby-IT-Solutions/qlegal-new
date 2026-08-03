"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { CtcComplianceForm, UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"
import { EnbComplianceRequestFields } from "@/features/enb-compliance/components/enb-compliance-request-fields"
import {
	createCtcCompliancePrefill,
	toEnbCompliancePayload,
	validateEnbComplianceFormState,
	type EnbComplianceFormState,
} from "@/features/enb-compliance/lib/enb-compliance-form"

export function RequestCtcModal({
	open,
	onOpenChange,
	documentTitle,
	documentType,
	enpName,
	entryHint,
	requesterName,
	defaultAddress,
	kycVerified,
	isSubmitting,
	onSubmit,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentTitle: string
	documentType?: string | null
	enpName: string
	entryHint?: string | null
	requesterName: string
	defaultAddress: string
	kycVerified: boolean
	isSubmitting: boolean
	onSubmit: (input: {
		requesterAddress: string
		enbCompliance: CtcComplianceForm
		signatureImageData: string
	}) => Promise<void>
}) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const [compliance, setCompliance] = React.useState<EnbComplianceFormState>(() =>
		createCtcCompliancePrefill({
			requesterName,
			documentTitle,
			documentType,
			entryHint,
		})
	)
	const [formError, setFormError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		setCompliance(
			createCtcCompliancePrefill({
				requesterName,
				documentTitle,
				documentType,
				entryHint,
			})
		)
		setFormError(null)
		padRef.current?.clear()
	}, [open, documentTitle, documentType, entryHint, requesterName])

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => !isSubmitting && onOpenChange(next)}
		>
			<DialogContent
				className="flex max-h-[92vh] max-w-[min(100vw-1.5rem,56rem)] flex-col gap-4 overflow-y-auto p-6 sm:max-w-[min(100vw-2rem,56rem)] sm:p-8"
				showCloseButton={!isSubmitting}
			>
				<DialogHeader className="text-left">
					<DialogTitle className="text-base">Request certified true copy</DialogTitle>
					<DialogDescription className="text-sm leading-relaxed">
						Complete the ENB compliance form below and sign as the requesting party. Your request is
						sent to {enpName} for review. Your notary signs to grant the copy — they do not re-enter
						this form. If you choose online payment, you can pay from the Signed page after
						approval.
					</DialogDescription>
				</DialogHeader>

				{!kycVerified ? (
					<p className="text-destructive text-sm" role="alert">
						Complete identity verification on your Profile before submitting this request.
					</p>
				) : null}

				<div className="space-y-6">
					<div className="bg-muted/50 rounded-md border px-3 py-2 text-sm">
						<p>
							<span className="text-muted-foreground">Document:</span>{" "}
							<span className="font-medium">{documentTitle}</span>
						</p>
						{entryHint ? (
							<p className="mt-1">
								<span className="text-muted-foreground">Registry entry:</span>{" "}
								<span className="font-mono font-medium">{entryHint}</span>
							</p>
						) : null}
					</div>

					<EnbComplianceRequestFields
						idPrefix="ctc"
						values={compliance}
						onChange={patch => setCompliance(prev => ({ ...prev, ...patch }))}
						disabled={isSubmitting || !kycVerified}
						entryPlaceholder={entryHint?.trim() || "e.g. Book 6 / Entry 103"}
						lockEntryRequested={Boolean(entryHint?.trim())}
					/>

					<EnbSignaturePad ref={padRef} disabled={isSubmitting || !kycVerified} layoutKey={open} />
				</div>

				{formError ? (
					<p className="text-destructive text-xs" role="alert">
						{formError}
					</p>
				) : null}

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						disabled={isSubmitting}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						disabled={isSubmitting || !kycVerified}
						onClick={async () => {
							setFormError(null)
							const complianceError = validateEnbComplianceFormState(compliance)
							if (complianceError) {
								setFormError(complianceError)
								return
							}
							const requesterAddress = defaultAddress.trim()
							if (!requesterAddress) {
								setFormError(
									"Complete your address on your Profile before submitting this request."
								)
								return
							}
							const signatureImageData = padRef.current?.getSignatureDataUrl()
							if (!signatureImageData) {
								setFormError("Draw your e-signature in the pad above.")
								return
							}
							await onSubmit({
								requesterAddress,
								enbCompliance: toEnbCompliancePayload(compliance),
								signatureImageData,
							})
						}}
					>
						{isSubmitting ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-4 animate-spin"
									strokeWidth={2}
								/>
								Submitting…
							</>
						) : (
							"Submit request"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

export function defaultRequesterAddress(profile: UserProfile | undefined): string {
	if (!profile) return ""
	return (
		profile.residentialAddress?.trim() ||
		profile.officeAddress?.trim() ||
		profile.regionProvinceCity?.trim() ||
		""
	)
}

export function defaultRequesterName(profile: UserProfile | undefined): string {
	return profile?.name?.trim() ?? ""
}
