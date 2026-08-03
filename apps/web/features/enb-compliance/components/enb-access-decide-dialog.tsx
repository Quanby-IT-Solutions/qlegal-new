"use client"

import * as React from "react"

import type { EnbAccessRequest } from "@repo/contracts"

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

import { EnbComplianceFormSummary } from "@/features/enb-compliance/components/enb-compliance-form-summary"

interface EnbAccessDecideDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	request: EnbAccessRequest | null
	isSubmitting: boolean
	onGrant: (input?: { enpSignatureImageData?: string }) => void
	onRefuse: (refusalReason: string) => void
}

export function EnbAccessDecideDialog({
	open,
	onOpenChange,
	request,
	isSubmitting,
	onGrant,
	onRefuse,
}: EnbAccessDecideDialogProps) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const isCtc = Boolean(request?.certifiedTrueCopy)
	const [refusalReason, setRefusalReason] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [mode, setMode] = React.useState<"grant" | "refuse">("grant")

	React.useEffect(() => {
		if (!open || !request) return
		setRefusalReason("")
		setError(null)
		setMode("grant")
		padRef.current?.clear()
	}, [open, request])

	if (!request) return null

	function submitGrant() {
		setError(null)
		const enpSignatureImageData = padRef.current?.getSignatureDataUrl()
		if (!enpSignatureImageData) {
			setError("Draw your electronic signature as the Electronic Notary Public.")
			return
		}
		onGrant({ enpSignatureImageData })
	}

	function submitRefuse() {
		setError(null)
		if (!refusalReason.trim()) {
			setError("Refusal reason is required.")
			return
		}
		onRefuse(refusalReason.trim())
	}

	const dialogTitle = isCtc ? "Certified true copy request" : "Decide access request"

	const dialogDescription = isCtc ? (
		<>
			Review the requester&apos;s compliance form below, then sign as the Electronic Notary Public
			to grant this certified true copy.
		</>
	) : (
		<>
			Review the requester&apos;s compliance form below, then sign as the Electronic Notary Public
			to grant this {request.requestMode === "physical" ? "physical" : "virtual"}{" "}
			{request.requestType} request.
		</>
	)

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => !isSubmitting && onOpenChange(next)}
		>
			<DialogContent
				className="flex max-h-[92vh] max-w-[min(100vw-1.5rem,42rem)] flex-col gap-4 overflow-y-auto sm:max-w-[min(100vw-2rem,42rem)]"
				showCloseButton={!isSubmitting}
			>
				<DialogHeader className="text-left">
					<DialogTitle>{dialogTitle}</DialogTitle>
					<DialogDescription className="text-sm leading-relaxed">
						{dialogDescription}
					</DialogDescription>
				</DialogHeader>

				<div className="flex gap-2">
					<Button
						type="button"
						size="sm"
						variant={mode === "grant" ? "default" : "outline"}
						onClick={() => setMode("grant")}
						disabled={isSubmitting}
					>
						Grant
					</Button>
					<Button
						type="button"
						size="sm"
						variant={mode === "refuse" ? "destructive" : "outline"}
						onClick={() => setMode("refuse")}
						disabled={isSubmitting}
					>
						Refuse
					</Button>
				</div>

				{mode === "grant" ? (
					<div className="space-y-4">
						<EnbComplianceFormSummary request={request} />

						<div className="space-y-3 rounded-lg border px-4 py-4">
							<div>
								<p className="text-sm font-medium">
									Electronic Notary Public — Electronic Signature
								</p>
								<p className="text-muted-foreground mt-1 text-sm">
									{isCtc
										? "Sign below to attest this certified true copy access log entry."
										: `Sign below to attest this ${request.requestType} access log entry.`}
								</p>
							</div>
							<EnbSignaturePad
								ref={padRef}
								disabled={isSubmitting}
								padHeight={160}
								layoutKey={open}
							/>
						</div>
					</div>
				) : (
					<div className="space-y-4">
						<EnbComplianceFormSummary request={request} />
						<div className="space-y-2">
							<Label htmlFor="enb-refusal-reason">Refusal reason</Label>
							<Textarea
								id="enb-refusal-reason"
								value={refusalReason}
								onChange={e => setRefusalReason(e.target.value)}
								rows={4}
								disabled={isSubmitting}
							/>
						</div>
					</div>
				)}

				{error ? (
					<p className="text-destructive text-xs" role="alert">
						{error}
					</p>
				) : null}

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={isSubmitting}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					{mode === "grant" ? (
						<Button type="button" size="sm" disabled={isSubmitting} onClick={() => submitGrant()}>
							{isSubmitting ? "Granting…" : isCtc ? "Grant certified true copy" : "Grant access"}
						</Button>
					) : (
						<Button
							type="button"
							size="sm"
							variant="destructive"
							disabled={isSubmitting}
							onClick={() => submitRefuse()}
						>
							{isSubmitting ? "Refusing…" : "Refuse request"}
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
