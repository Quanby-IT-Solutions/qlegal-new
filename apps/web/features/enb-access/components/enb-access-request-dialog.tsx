"use client"

import * as React from "react"
import { toast } from "sonner"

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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"

import { useSubmitVirtualEnbAccessMutation } from "../api/enb-access.hooks"
import {
	createDefaultEnbComplianceFormState,
	toEnbCompliancePayload,
	validateEnbComplianceFormState,
	type EnbComplianceFormState,
} from "../lib/enb-compliance-form"
import { EnbComplianceRequestFields } from "./enb-compliance-request-fields"

function defaultRequesterName(profile: UserProfile | undefined): string {
	return profile?.name?.trim() ?? ""
}

function parseEntryRequested(raw: string): { bookNo: string; entryNumber?: string } | null {
	const trimmed = raw.trim()
	if (!trimmed) return null

	const normalized = trimmed.replace(/\s+/g, " ")
	const pieces = normalized
		.split(/\/|,|\|/g)
		.map(p => p.trim())
		.filter(Boolean)

	const first = pieces[0] ?? ""
	const second = pieces[1] ?? ""

	const bookNo = first.replace(/^book\s+/i, "").trim()
	const entry = second.replace(/^entry\s+/i, "").trim()

	if (!bookNo) return null
	if (entry) return { bookNo, entryNumber: entry }
	return { bookNo }
}

interface EnbAccessRequestDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	profile: UserProfile | undefined
	kycVerified: boolean
	isClient: boolean
}

export function EnbAccessRequestDialog({
	open,
	onOpenChange,
	profile,
	kycVerified,
	isClient,
}: EnbAccessRequestDialogProps) {
	const directoryQ = useNotaryDirectoryQuery({})
	const submitMutation = useSubmitVirtualEnbAccessMutation()
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)

	const [requestMode, setRequestMode] = React.useState<"physical" | "virtual">("virtual")
	const [enpUserId, setEnpUserId] = React.useState("")
	const [compliance, setCompliance] = React.useState<EnbComplianceFormState>(() =>
		createDefaultEnbComplianceFormState(defaultRequesterName(profile))
	)
	const [formError, setFormError] = React.useState<string | null>(null)

	const notaries = React.useMemo(() => directoryQ.data ?? [], [directoryQ.data])
	const selectedNotaryLabel = React.useMemo(() => {
		const match = notaries.find(n => n.id === enpUserId)
		if (!match) return ""
		const cityPart = match.city ? ` · ${match.city}` : ""
		return `${match.firstName} ${match.lastName}${cityPart}`.trim()
	}, [notaries, enpUserId])

	const formDisabled = submitMutation.isPending || (isClient && !kycVerified)

	React.useEffect(() => {
		if (!open) return
		setRequestMode("virtual")
		setEnpUserId("")
		setCompliance(createDefaultEnbComplianceFormState(defaultRequesterName(profile)))
		setFormError(null)
		padRef.current?.clear()
	}, [open, profile])

	React.useEffect(() => {
		if (requestMode === "physical") {
			setCompliance(prev => ({ ...prev, paymentMethod: "cash" }))
		}
	}, [requestMode])

	async function handleSubmit() {
		setFormError(null)
		if (!enpUserId.trim()) {
			setFormError("Select a notary (ENP).")
			return
		}

		const parsedEntry = parseEntryRequested(compliance.entryRequested)
		if (!parsedEntry) {
			setFormError("Entry requested is required (book no. with optional entry no.).")
			return
		}
		const complianceError = validateEnbComplianceFormState(compliance)
		if (complianceError) {
			setFormError(complianceError)
			return
		}
		const signatureImageData = padRef.current?.getSignatureDataUrl()
		if (!signatureImageData) {
			setFormError("Draw your e-signature in the pad above.")
			return
		}

		try {
			await submitMutation.mutateAsync({
				enpUserId: enpUserId.trim(),
				bookNo: parsedEntry.bookNo,
				entryNumber: parsedEntry.entryNumber,
				requestType: "inspect",
				requestMode,
				requesterName: compliance.requesterName.trim(),
				requesterAddress: "—",
				lawfulPurpose: compliance.purposeOfRequest.trim(),
				enbCompliance: toEnbCompliancePayload(compliance),
				signatureImageData,
			})
			toast.success(
				requestMode === "virtual"
					? "Virtual ENB access request sent to the notary."
					: "Physical ENB access request sent to the notary."
			)
			onOpenChange(false)
		} catch (e) {
			setFormError(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	return (
		<Dialog
			open={open}
			disablePointerDismissal={submitMutation.isPending}
			onOpenChange={next => !submitMutation.isPending && onOpenChange(next)}
		>
			<DialogContent
				className="flex max-h-[92vh] max-w-[min(100vw-1.5rem,42rem)] flex-col gap-4 overflow-hidden p-5 sm:max-w-[min(100vw-2rem,42rem)]"
				showCloseButton={!submitMutation.isPending}
			>
				<DialogHeader className="shrink-0 text-left">
					<DialogTitle className="text-base">Submit ENB inspect request</DialogTitle>
					<DialogDescription className="text-xs">
						{requestMode === "virtual"
							? "Virtually request inspection of an ENB entry through the ENF. Your notary reviews and grants or refuses the request."
							: "Submit before or when you appear in person to inspect an ENB entry. Your notary will review and record the outcome."}
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
					<div className="grid gap-5 md:grid-cols-2">
						<div className="space-y-2 md:col-span-2">
							<Label htmlFor="enb-request-mode">Request mode</Label>
							<Select
								value={requestMode}
								onValueChange={v => setRequestMode((v ?? "virtual") as "physical" | "virtual")}
							>
								<SelectTrigger id="enb-request-mode" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="virtual">Virtually inspect or request</SelectItem>
									<SelectItem value="physical">Physically inspect or request</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2 md:col-span-2">
							<Label htmlFor="enb-notary">Notary (ENP)</Label>
							<Select value={enpUserId} onValueChange={v => setEnpUserId(v ?? "")}>
								<SelectTrigger id="enb-notary" className="w-full">
									<span className="flex-1 text-left">
										{selectedNotaryLabel || "Select a notary"}
									</span>
								</SelectTrigger>
								<SelectContent>
									{notaries.map(n => (
										<SelectItem key={n.id} value={n.id}>
											{n.firstName} {n.lastName}
											{n.city ? ` · ${n.city}` : ""}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>

					<EnbComplianceRequestFields
						idPrefix="enb"
						values={compliance}
						onChange={patch => setCompliance(prev => ({ ...prev, ...patch }))}
						disabled={formDisabled}
						lockPaymentToCash={requestMode === "physical"}
					/>

					<EnbSignaturePad ref={padRef} disabled={formDisabled} layoutKey={open} />
				</div>

				{formError ? (
					<p className="text-destructive shrink-0 text-xs" role="alert">
						{formError}
					</p>
				) : null}

				<DialogFooter className="shrink-0 gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={formDisabled}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						size="sm"
						disabled={formDisabled}
						onClick={() => void handleSubmit()}
					>
						{submitMutation.isPending
							? "Submitting…"
							: requestMode === "virtual"
								? "Submit virtual request"
								: "Submit physical request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
