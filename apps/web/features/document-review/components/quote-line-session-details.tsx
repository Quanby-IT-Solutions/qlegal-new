"use client"

import type { SessionSignerRole, SessionSignerSlot, SigningMode } from "@repo/contracts"

import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"

import { signingPartyHasStatus, type SigningPartyStatusInput } from "../lib/signing-party-status"
import { QUOTE_SIGNING_MODE_LABELS } from "./quote-signing-mode-field"
import { SigningPartyStatusList } from "./signing-party-status-list"

export function resolveSignerCount(
	expectedSessionSignerCount?: number,
	sessionSignerRoles?: SessionSignerRole[],
	sessionSignerSlots?: SessionSignerSlot[]
): number {
	if (sessionSignerSlots?.length) return sessionSignerSlots.length
	if (sessionSignerRoles?.length) return sessionSignerRoles.length
	if (typeof expectedSessionSignerCount === "number" && expectedSessionSignerCount >= 2) {
		return expectedSessionSignerCount
	}
	return 2
}

function roleLabel(role: SessionSignerRole, name?: string | null): string {
	const base = role === "enp" ? "ENP" : role === "principal" ? "Client" : "Witness"
	const trimmed = name?.trim()
	return trimmed ? `${base} — ${trimmed}` : base
}

function formatSchedule(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

export function formatQuoteSignerCountLabel(
	count: number,
	signingMode: SigningMode = "live"
): string {
	if (signingMode === "pre_signed") {
		if (count === 1) return "1 — ENP only (client already signed)"
		if (count === 2) return "2 — ENP and 1 principal"
		return `${count} session signers`
	}
	if (count === 2) return "2 — you and the principal"
	return `${count} signers`
}

export function QuoteLineSessionDetails({
	documentType,
	signingMode = "live",
	expectedSessionSignerCount,
	sessionSignerRoles,
	sessionSignerSlots,
	signerNames,
	parties,
	showSigningDetails = true,
}: {
	documentType?: string | null
	signingMode?: SigningMode
	expectedSessionSignerCount?: number
	sessionSignerRoles?: SessionSignerRole[]
	sessionSignerSlots?: SessionSignerSlot[]
	/** Optional display names aligned to signer slots. */
	signerNames?: Array<string | null | undefined>
	/**
	 * Client party list. When present, these rows replace the session-seat
	 * list so the principal is the client, not the ENP user.
	 */
	parties?: readonly SigningPartyStatusInput[]
	/** False for consultation quotes (no signing/signers). */
	showSigningDetails?: boolean
}) {
	const trimmedDocumentType = documentType?.trim()
	const signerCount = resolveSignerCount(
		expectedSessionSignerCount,
		sessionSignerRoles,
		sessionSignerSlots
	)
	const slots =
		sessionSignerSlots && sessionSignerSlots.length > 0
			? sessionSignerSlots
			: (sessionSignerRoles ?? []).map(role => ({ role, scheduledAt: "" }))

	const listedParties = parties ?? []
	const showParties = listedParties.length > 0
	const showDocumentStatus = !signingPartyHasStatus(listedParties)

	if (!trimmedDocumentType && !showSigningDetails) return null

	return (
		<dl className="text-muted-foreground grid gap-x-3 gap-y-1.5 text-xs sm:grid-cols-[auto_1fr]">
			{trimmedDocumentType ? (
				<>
					<dt className="font-medium">Document type</dt>
					<dd>{trimmedDocumentType}</dd>
				</>
			) : null}
			{showSigningDetails ? (
				<>
					{showDocumentStatus ? (
						<>
							<dt className="font-medium">Signing status</dt>
							<dd>{QUOTE_SIGNING_MODE_LABELS[signingMode]}</dd>
						</>
					) : null}
					{showParties ? (
						<div className="sm:col-span-2">
							<SigningPartyStatusList parties={listedParties} signingMode={signingMode} />
						</div>
					) : (
						<>
							<dt className="font-medium">Signers</dt>
							<dd>
								{signerNames?.some(name => name?.trim()) ? (
									<ul className="space-y-0.5">
										{slots.map((slot, index) => (
											<li key={`${slot.role}-${index}`}>
												{roleLabel(slot.role, signerNames[index])}
											</li>
										))}
									</ul>
								) : (
									formatQuoteSignerCountLabel(signerCount, signingMode)
								)}
							</dd>
						</>
					)}
					{!HIDE_SCHEDULE_TIMES && slots.some(slot => slot.scheduledAt.trim()) ? (
						<>
							<dt className="font-medium">Schedules</dt>
							<dd>
								<ul className="space-y-0.5">
									{slots.map((slot, index) => (
										<li key={`${slot.role}-${index}`}>
											{roleLabel(slot.role, signerNames?.[index])}
											{slot.scheduledAt ? ` · ${formatSchedule(slot.scheduledAt)}` : null}
										</li>
									))}
								</ul>
							</dd>
						</>
					) : null}
				</>
			) : null}
		</dl>
	)
}
