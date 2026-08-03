"use client"

import type { ReactNode } from "react"

import type { CtcComplianceForm, EnbAccessRequest } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { EnbSignaturePreview } from "@/features/registry/components/enb-signature-preview"

import { resolveRequesterComplianceForm } from "@/features/enb-compliance/lib/resolve-requester-compliance"

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
	if (value === null || value === undefined || value === "") return null
	return (
		<div className="space-y-0.5">
			<p className="text-muted-foreground text-xs">{label}</p>
			<div className="text-sm leading-snug break-words whitespace-pre-wrap">{value}</div>
		</div>
	)
}

function requestModeLabel(mode: EnbAccessRequest["requestMode"]): string | null {
	if (mode === "virtual") return "Virtual"
	if (mode === "physical") return "Physical"
	return null
}

export function EnbComplianceFormSummary({ request }: { request: EnbAccessRequest }) {
	const compliance = resolveRequesterComplianceForm(request)
	if (!compliance) {
		return (
			<p className="text-muted-foreground text-sm">
				No compliance form was stored for this request.
			</p>
		)
	}

	const address =
		request.requesterAddress?.trim() && request.requesterAddress.trim() !== "—"
			? request.requesterAddress.trim()
			: null

	return (
		<div className="space-y-4">
			<div className="bg-muted/40 space-y-3 rounded-lg border px-3 py-3">
				<div className="flex flex-wrap items-center gap-2">
					<p className="text-sm font-medium">Requester compliance form</p>
					{request.certifiedTrueCopy ? (
						<Badge variant="secondary" className="text-[10px]">
							Certified true copy
						</Badge>
					) : (
						<Badge variant="outline" className="text-[10px] capitalize">
							{request.requestType}
						</Badge>
					)}
					{requestModeLabel(request.requestMode ?? null) ? (
						<Badge variant="outline" className="text-[10px]">
							{requestModeLabel(request.requestMode ?? null)}
						</Badge>
					) : null}
				</div>

				<div className="grid gap-3 sm:grid-cols-2">
					<SummaryRow label="Requesting party" value={request.requesterName} />
					<SummaryRow
						label="Requesting party identity check"
						value={compliance.requestingPartyIdentityCheck}
					/>
					<SummaryRow
						label="Date of the notarial act performed"
						value={compliance.notarialActDate}
					/>
					<SummaryRow label="Type of notarial document" value={compliance.documentType} />
					<SummaryRow label="Name of principals" value={compliance.principalNames} />
					{compliance.witnessNames?.trim() ? (
						<SummaryRow label="Name of witnesses" value={compliance.witnessNames} />
					) : null}
					<SummaryRow label="Purpose of the request" value={compliance.purposeOfRequest} />
					<SummaryRow
						label="Entry requested by the requesting party"
						value={compliance.entryRequested}
					/>
					<SummaryRow
						label="Payment"
						value={
							<span className="capitalize">
								{compliance.paymentMethod === "online" ? "Online (AltPayNet)" : "Cash"}
							</span>
						}
					/>
					{address ? <SummaryRow label="Requester address" value={address} /> : null}
					{request.registryActTitle ? (
						<SummaryRow label="Linked registry document" value={request.registryActTitle} />
					) : null}
					<SummaryRow
						label="Law enforcement court order"
						value={
							compliance.lawEnforcementCourtOrderAttached
								? compliance.lawEnforcementNotes?.trim() || "Attached (no description)"
								: "Not applicable"
						}
					/>
				</div>
			</div>

			{request.requesterSignatureImageData ? (
				<div className="space-y-2 rounded-lg border px-3 py-3">
					<p className="text-sm font-medium">Requester e-signature</p>
					<EnbSignaturePreview
						signatureImageData={request.requesterSignatureImageData}
						alt="Requester signature"
					/>
				</div>
			) : null}
		</div>
	)
}
