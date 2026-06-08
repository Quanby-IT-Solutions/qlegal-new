"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"

const ACK_TEXT =
	"I request a certified true copy of the notarized document described below and affirm that the information provided is true."

export function RequestCtcModal({
	open,
	onOpenChange,
	documentTitle,
	enpName,
	entryHint,
	defaultAddress,
	kycVerified,
	isSubmitting,
	onSubmit,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentTitle: string
	enpName: string
	entryHint?: string | null
	defaultAddress: string
	kycVerified: boolean
	isSubmitting: boolean
	onSubmit: (input: {
		requesterAddress: string
		lawfulPurpose: string
		signatureImageData: string
	}) => void
}) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const [address, setAddress] = React.useState(defaultAddress)
	const [purpose, setPurpose] = React.useState("")
	const [signatureError, setSignatureError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		setAddress(defaultAddress)
		setPurpose("")
		setSignatureError(null)
		padRef.current?.clear()
	}, [open, defaultAddress, documentTitle])

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => !isSubmitting && onOpenChange(next)}
		>
			<DialogContent
				className="max-w-4xl gap-4 sm:max-w-[min(100vw-2rem,56rem)]"
				showCloseButton={!isSubmitting}
			>
				<DialogHeader className="text-left">
					<DialogTitle className="text-sm">Request certified true copy</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						Your request is sent to {enpName} for review. Identity on file and your e-signature are
						required under ENB access rules.
					</DialogDescription>
				</DialogHeader>

				{!kycVerified ? (
					<p className="text-destructive text-xs" role="alert">
						Complete identity verification on your Profile before submitting this request.
					</p>
				) : null}

				<div className="grid gap-5 text-xs lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
					<div className="space-y-3">
						<div className="bg-muted/50 rounded-md border px-3 py-2">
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

						<div className="space-y-1.5">
							<p className="text-muted-foreground">Acknowledgment</p>
							<div className="bg-muted/40 rounded-md border px-3 py-2">
								<p className="text-xs leading-relaxed">{ACK_TEXT}</p>
							</div>
						</div>

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="ctc-address">Your address</Label>
								<Textarea
									id="ctc-address"
									value={address}
									onChange={e => setAddress(e.target.value)}
									rows={4}
									disabled={isSubmitting}
									className="min-h-24 resize-none"
								/>
							</div>

							<div className="space-y-2">
								<Label htmlFor="ctc-purpose">Lawful purpose</Label>
								<Textarea
									id="ctc-purpose"
									value={purpose}
									onChange={e => setPurpose(e.target.value)}
									placeholder="e.g. Submission to BIR, bank loan application, court filing"
									rows={4}
									disabled={isSubmitting}
									className="min-h-24 resize-none"
								/>
							</div>
						</div>
					</div>

					<div className="space-y-2 lg:pt-1">
						<EnbSignaturePad
							ref={padRef}
							disabled={isSubmitting || !kycVerified}
							className="h-full"
							padHeight={160}
						/>
					</div>
				</div>

				{signatureError ? (
					<p className="text-destructive text-xs" role="alert">
						{signatureError}
					</p>
				) : null}

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isSubmitting}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						size="sm"
						className="text-xs"
						disabled={isSubmitting || !kycVerified}
						onClick={() => {
							setSignatureError(null)
							if (!address.trim()) {
								setSignatureError("Please enter your address.")
								return
							}
							if (!purpose.trim()) {
								setSignatureError("Please state your lawful purpose for this request.")
								return
							}
							const signatureImageData = padRef.current?.getSignatureDataUrl()
							if (!signatureImageData) {
								setSignatureError("Please draw your signature in the pad.")
								return
							}
							onSubmit({
								requesterAddress: address.trim(),
								lawfulPurpose: purpose.trim(),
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
