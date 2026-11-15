"use client"

import * as React from "react"
import {
	Alert02Icon,
	CheckmarkCircle02Icon,
	InformationCircleIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentHashLegacyVerified } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"

import { formatManilaDateTime } from "../lib/format"

const MANILA_DATE = new Intl.DateTimeFormat("en-PH", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "long",
	day: "numeric",
})

function formatManilaDate(value: string): string {
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? "—" : MANILA_DATE.format(date)
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="grid gap-1 border-b py-3 last:border-b-0 sm:grid-cols-[13rem_1fr] sm:gap-4">
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="text-sm font-medium break-words">{children}</dd>
		</div>
	)
}

/**
 * An uploaded PDF that matches, byte for byte, a package sealed on this platform before
 * code-based verification existed. There is no QS code, so no Tier 2 and no document
 * view: only a subset of the Tier 1 public record (no parties).
 */
export function QsignLegacyHashVerification({ result }: { result: DocumentHashLegacyVerified }) {
	return (
		<Card className="rounded-2xl shadow-sm">
			<CardHeader className="gap-3">
				<div className="flex flex-wrap items-center gap-2">
					{result.entryVoided ? (
						<Badge className="gap-1 bg-red-600 px-2.5 py-1 text-sm text-white dark:bg-red-500">
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
							VOIDED
						</Badge>
					) : (
						<Badge className="gap-1 bg-emerald-600 px-2.5 py-1 text-sm text-white dark:bg-emerald-500">
							<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />
							VERIFIED
						</Badge>
					)}
				</div>
				<CardTitle className="text-xl leading-tight">{result.document.title}</CardTitle>
				<CardDescription>
					This file matches, byte for byte, a document electronically notarized and sealed on this
					platform.
				</CardDescription>
				{result.entryVoided ? (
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
			<CardContent>
				<dl>
					<Row label="Document type">{result.document.documentType ?? "—"}</Row>
					<Row label="Date of notarization">{formatManilaDate(result.document.notarizedAt)}</Row>
					<Row label="Electronic Notary Public">
						{result.notary.name}
						{result.notary.rollNumber ? (
							<span className="text-muted-foreground block text-xs font-normal">
								Roll No. {result.notary.rollNumber}
							</span>
						) : null}
					</Row>
					<Row label="Notarial book entry no.">{result.enbEntryNumber ?? "—"}</Row>
					<Row label="Notarial Registry ID (NRID)">
						{result.notarialRegistryId ? (
							<span className="font-mono">{result.notarialRegistryId}</span>
						) : (
							<span className="text-amber-700 dark:text-amber-400">Pending SC sync</span>
						)}
					</Row>
					<Row label="Sealed">{formatManilaDateTime(result.document.sealedAt)}</Row>
					<Row label="Verification session ID">
						<span className="font-mono">{result.verificationSessionId}</span>
						<span className="text-muted-foreground block text-xs font-normal">
							Checked {formatManilaDateTime(result.checkedAt)}
						</span>
					</Row>
				</dl>
			</CardContent>
		</Card>
	)
}
