"use client"

import * as React from "react"
import { Alert02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentHashLegacyVerified } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Card, CardContent, CardFooter, CardHeader } from "@/core/components/ui/card"

import { formatManilaDate, formatManilaDateTime } from "../lib/format"
import {
	CopyableValue,
	MismatchHelp,
	NotarialRegistryIdValue,
	OfficialDomainNotice,
	RecordRow,
	RecordSection,
	VerificationStatusHero,
	WhatWeChecked,
} from "./verification-ui"

/**
 * An uploaded PDF that matches, byte for byte, a package sealed on this platform before
 * code-based verification existed. There is no QS code, so no Tier 2 and no document
 * view: only a subset of the Tier 1 public record (no parties). Built from the same
 * primitives as the QS result so both read the same way.
 */
export function QsignLegacyHashVerification({ result }: { result: DocumentHashLegacyVerified }) {
	const voided = result.entryVoided
	const synced = Boolean(result.notarialRegistryId)
	return (
		<Card className="rounded-2xl shadow-sm">
			<CardHeader className="gap-4">
				{/* The upload page already has its own h1. */}
				<VerificationStatusHero
					status={voided ? "voided" : "verified"}
					title={result.document.title}
					headingLevel={2}
				>
					<p>
						This file matches, byte for byte, a document electronically notarized and sealed on this
						platform.
					</p>
				</VerificationStatusHero>
				{voided ? (
					<Alert variant="destructive">
						<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
						<AlertTitle>VOIDED: do not rely on this document</AlertTitle>
						<AlertDescription>
							The notary public recorded this entry as void in the Electronic Notarial Book. Contact
							the notary before relying on this document.
						</AlertDescription>
					</Alert>
				) : null}
				<Alert>
					<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
					<AlertTitle>Sealed before code-based verification</AlertTitle>
					<AlertDescription>
						This document was sealed before verification codes were introduced, so it has no QS
						code. Only the public details below are shown.
					</AlertDescription>
				</Alert>
			</CardHeader>
			<CardContent className="grid gap-4 md:grid-cols-2">
				<RecordSection id="legacy-document" title="Document">
					<RecordRow label="Document type">{result.document.documentType ?? "—"}</RecordRow>
					<RecordRow label="Date of notarization">
						{formatManilaDate(result.document.notarizedAt)}
					</RecordRow>
					<RecordRow label="Sealed">{formatManilaDateTime(result.document.sealedAt)}</RecordRow>
				</RecordSection>
				<RecordSection id="legacy-notary" title="Notary">
					<RecordRow label="Electronic Notary Public">{result.notary.name}</RecordRow>
					<RecordRow label="Roll No.">{result.notary.rollNumber ?? "—"}</RecordRow>
				</RecordSection>
				<RecordSection id="legacy-registry" title="Registry">
					<RecordRow label="Notarial book entry no.">{result.enbEntryNumber ?? "—"}</RecordRow>
					<RecordRow label="Entry status">
						{voided ? <span className="text-destructive">Voided</span> : "Active"}
					</RecordRow>
					<RecordRow label="Notarial Registry ID (NRID)">
						<NotarialRegistryIdValue nrid={result.notarialRegistryId} />
					</RecordRow>
				</RecordSection>
				<RecordSection id="legacy-verification" title="Verification">
					<RecordRow label="Verification session ID">
						<CopyableValue value={result.verificationSessionId} label="Session ID" />
					</RecordRow>
					<RecordRow label="Checked">{formatManilaDateTime(result.checkedAt)}</RecordRow>
					<RecordRow label="Checked by">PDF upload (SHA-256 match)</RecordRow>
				</RecordSection>
				<div className="flex flex-col gap-4 rounded-xl border p-4 md:col-span-2">
					<WhatWeChecked
						items={[
							{
								ok: true,
								text: "Your file's SHA-256 fingerprint matches the sealed copy on record.",
							},
							{
								ok: !voided,
								text: voided
									? "The Notarial Book entry has been voided by the notary."
									: "The Notarial Book entry is active (not voided).",
							},
							{
								ok: synced,
								pending: !synced,
								text: synced
									? "The entry has a Supreme Court Notarial Registry ID."
									: "Supreme Court registry confirmation is pending.",
							},
						]}
					/>
					<OfficialDomainNotice />
				</div>
			</CardContent>
			<CardFooter className="border-t pt-6">
				<MismatchHelp notary={result.notary} sessionId={result.verificationSessionId} />
			</CardFooter>
		</Card>
	)
}
