"use client"

import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { witnessAttestationApplies, type SigningMode } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import type { NotarizationType, SignerPayload, WitnessPayload } from "../lib/fixtures"

interface StepAssignSignerProps {
	signer: SignerPayload
	witnesses: WitnessPayload[]
	notarizationType: NotarizationType
	principalLocked?: boolean
	reviewDocumentTitle?: string
	reviewDocumentIndex?: number
	reviewDocumentTotal?: number
	witnessesOnPlotStep?: boolean
	signingMode?: SigningMode
	error?: string | null
	onSignerChange: (next: SignerPayload) => void
	onWitnessesChange: (next: WitnessPayload[]) => void
}

const EMPTY_WITNESS: WitnessPayload = { email: "", firstName: "", lastName: "" }

export function StepAssignSigner({
	signer,
	witnesses,
	notarizationType,
	principalLocked = false,
	reviewDocumentTitle,
	reviewDocumentIndex,
	reviewDocumentTotal,
	witnessesOnPlotStep = false,
	signingMode = "live",
	error = null,
	onSignerChange,
	onWitnessesChange,
}: StepAssignSignerProps) {
	const witnessesAllowed = witnessAttestationApplies(notarizationType)

	function addWitness() {
		if (witnesses.length >= 2) return
		onWitnessesChange([...witnesses, { ...EMPTY_WITNESS }])
	}

	function updateWitness(index: number, patch: Partial<WitnessPayload>) {
		onWitnessesChange(witnesses.map((w, i) => (i === index ? { ...w, ...patch } : w)))
	}

	function removeWitness(index: number) {
		onWitnessesChange(witnesses.filter((_, i) => i !== index))
	}

	const isPreSignedReview = principalLocked && signingMode === "pre_signed"

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>
					{isPreSignedReview
						? "Review document"
						: principalLocked
							? witnessesOnPlotStep
								? "Confirm principal"
								: "Add witnesses"
							: "Assign signers"}
				</CardTitle>
				<CardDescription>
					{isPreSignedReview ? (
						<>
							The principal already signed{" "}
							{reviewDocumentTitle ? (
								<>
									<strong>{reviewDocumentTitle}</strong>
								</>
							) : (
								"this document"
							)}{" "}
							during review. Next you will plot notary fields, then sign as ENP to apply the seal
							and certificate.
							{typeof reviewDocumentIndex === "number" &&
							typeof reviewDocumentTotal === "number" &&
							reviewDocumentTotal > 1 ? (
								<>
									{" "}
									(Document {reviewDocumentIndex} of {reviewDocumentTotal}.)
								</>
							) : null}
						</>
					) : principalLocked ? (
						witnessesOnPlotStep ? (
							<>
								The principal was set during document review. On the next step you will add
								witnesses per document (if required), plot signature fields, and send signing links
								for all {reviewDocumentTotal ?? ""} documents.
							</>
						) : (
							<>
								The principal was set during document review
								{reviewDocumentTitle ? (
									<>
										{" "}
										for <strong>{reviewDocumentTitle}</strong>
									</>
								) : null}
								. Add any witnesses required for this document before plotting. Witnesses apply only
								to this file — other documents in the review are configured separately.
								{typeof reviewDocumentIndex === "number" &&
								typeof reviewDocumentTotal === "number" &&
								reviewDocumentTotal > 1 ? (
									<>
										{" "}
										(Document {reviewDocumentIndex} of {reviewDocumentTotal}.)
									</>
								) : null}{" "}
								Signing order: principal, then witness(es), then you (ENP).
							</>
						)
					) : (
						<>
							Enter the principal signer for this document
							{witnessesAllowed ? " and any witnesses required for this notarial act" : ""}.
						</>
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="space-y-4">
					<p className="text-sm font-medium">Principal</p>
					{principalLocked ? (
						<div className="bg-muted/40 space-y-1 rounded-lg border p-3 text-sm">
							<p className="font-medium">
								{[signer.firstName, signer.lastName].filter(Boolean).join(" ").trim() ||
									signer.email}
							</p>
							{signer.email ? (
								<p className="text-muted-foreground text-xs">{signer.email}</p>
							) : null}
						</div>
					) : (
						<>
							<div className="space-y-1.5">
								<Label htmlFor="qs-signer-email">Email</Label>
								<Input
									id="qs-signer-email"
									type="email"
									placeholder="signer@example.com"
									value={signer.email}
									onChange={e => onSignerChange({ ...signer, email: e.target.value })}
								/>
								<p className="text-muted-foreground text-xs">
									Use the email the principal will use for the signing session.
								</p>
							</div>

							<div className="grid grid-cols-2 gap-3">
								<div className="space-y-1.5">
									<Label htmlFor="qs-signer-first">First Name</Label>
									<Input
										id="qs-signer-first"
										placeholder="Juan"
										value={signer.firstName}
										onChange={e => onSignerChange({ ...signer, firstName: e.target.value })}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="qs-signer-last">Last Name</Label>
									<Input
										id="qs-signer-last"
										placeholder="Dela Cruz"
										value={signer.lastName}
										onChange={e => onSignerChange({ ...signer, lastName: e.target.value })}
									/>
								</div>
							</div>
						</>
					)}
				</div>

				{witnessesAllowed && !witnessesOnPlotStep ? (
					<div className="space-y-3 border-t pt-4">
						<div className="flex items-center justify-between gap-2">
							<div>
								<p className="text-sm font-medium">Witnesses</p>
								<p className="text-muted-foreground text-xs">
									Optional. Each witness needs a registered client account with this email.
								</p>
							</div>
							{witnesses.length < 2 ? (
								<Button type="button" variant="outline" size="sm" onClick={addWitness}>
									<HugeiconsIcon icon={PlusSignIcon} className="size-4" strokeWidth={2} />
									Add witness
								</Button>
							) : null}
						</div>

						{witnesses.length === 0 ? (
							<p className="text-muted-foreground text-xs">No witnesses added.</p>
						) : null}

						{witnesses.map((witness, index) => (
							<div key={`witness-${index}`} className="bg-muted/30 space-y-3 rounded-lg border p-3">
								<div className="flex items-center justify-between gap-2">
									<p className="text-xs font-medium">Witness {index + 1}</p>
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										onClick={() => removeWitness(index)}
										aria-label={`Remove witness ${index + 1}`}
									>
										<HugeiconsIcon icon={Delete02Icon} className="size-4" strokeWidth={2} />
									</Button>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor={`qs-witness-email-${index}`}>Email</Label>
									<Input
										id={`qs-witness-email-${index}`}
										type="email"
										placeholder="witness@example.com"
										value={witness.email}
										onChange={e => updateWitness(index, { email: e.target.value })}
									/>
								</div>
								<div className="grid grid-cols-2 gap-3">
									<div className="space-y-1.5">
										<Label htmlFor={`qs-witness-first-${index}`}>First Name</Label>
										<Input
											id={`qs-witness-first-${index}`}
											value={witness.firstName}
											onChange={e => updateWitness(index, { firstName: e.target.value })}
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor={`qs-witness-last-${index}`}>Last Name</Label>
										<Input
											id={`qs-witness-last-${index}`}
											value={witness.lastName}
											onChange={e => updateWitness(index, { lastName: e.target.value })}
										/>
									</div>
								</div>
							</div>
						))}
					</div>
				) : null}

				{error ? (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
