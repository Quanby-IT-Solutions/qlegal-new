"use client"

import * as React from "react"
import Link from "next/link"
import {
	Alert02Icon,
	InformationCircleIcon,
	PrinterIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationNotFound, DocumentVerificationVerified } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/core/components/ui/card"

import { remainingLabel } from "../lib/document-view-setting-client"
import { formatManilaDate, formatManilaDateTime, formatRoleLabel } from "../lib/format"
import { VerificationPrintHeader } from "./verification-print-header"
import {
	CopyableValue,
	MismatchHelp,
	NotarialRegistryIdValue,
	OfficialDomainNotice,
	RecordRow,
	RecordSection,
	ScLastResortNote,
	VerificationStatusHero,
	WhatWeChecked,
} from "./verification-ui"

function PrintButton() {
	return (
		<Button
			type="button"
			variant="outline"
			className="w-full sm:w-auto"
			onClick={() => window.print()}
		>
			<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} aria-hidden />
			Print verification details
		</Button>
	)
}

interface QsignPublicVerificationProps {
	result: DocumentVerificationVerified
	/** The page was reached by uploading a PDF whose SHA-256 matched this sealed document. */
	matchedByUpload?: boolean
}

/**
 * Tier 1 result (SC QR Verification V3): the status hero (VERIFIED, or VOIDED when the
 * notary marked the Notarial Book entry void), then the public record in Document / Notary /
 * Registry / Verification sections. No password: this is what anyone holding the QR or
 * printed code may see. Printable, with a print-only header carrying the verify URL and QR.
 */
export function QsignPublicVerification({ result, matchedByUpload }: QsignPublicVerificationProps) {
	const parties = result.parties
	const voided = result.entryVoided
	const synced = Boolean(result.notarialRegistryId)
	return (
		<Card className="print:border-0 print:py-0 print:shadow-none">
			<CardHeader className="gap-4 print:px-0">
				<VerificationPrintHeader
					code={result.verificationCode}
					sessionId={result.verificationSessionId}
				/>
				<VerificationStatusHero
					status={voided ? "voided" : "verified"}
					title={result.document.title}
					aside={
						<span className="text-muted-foreground inline-flex items-center text-xs">
							<span className="sr-only">Code </span>
							<CopyableValue value={result.verificationCode} label="QS code" />
						</span>
					}
				>
					<p>
						{voided
							? "This document was electronically notarized and sealed on this platform, but its Notarial Book entry has since been voided. The details below are the public record of the original notarial act."
							: "This document was electronically notarized and sealed on this platform. The details below are the public record of the notarial act."}
					</p>
					{matchedByUpload ? (
						<p className="text-foreground flex items-start gap-2">
							<HugeiconsIcon
								icon={Upload04Icon}
								strokeWidth={2}
								className="mt-0.5 size-4 shrink-0"
								aria-hidden
							/>
							<span>
								Your uploaded file matches this sealed document byte for byte, so it has not been
								changed since it was sealed.
							</span>
						</p>
					) : null}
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
			</CardHeader>
			<CardContent className="grid gap-4 md:grid-cols-2 print:px-0">
				<RecordSection id="record-document" title="Document">
					<RecordRow label="Document type">{result.document.documentType ?? "—"}</RecordRow>
					<RecordRow label="Date of notarization">
						{formatManilaDate(result.document.notarizedAt)}
					</RecordRow>
					<RecordRow label="Sealed">{formatManilaDateTime(result.document.sealedAt)}</RecordRow>
					<RecordRow label={parties.length === 1 ? "Party" : "Parties"}>
						{parties.length ? (
							<ul className="flex flex-col gap-0.5">
								{parties.map(party => (
									<li key={`${party.role}:${party.name}`}>
										{party.name}
										<span className="text-muted-foreground font-normal">
											{" "}
											· {formatRoleLabel(party.role)}
										</span>
									</li>
								))}
							</ul>
						) : (
							"—"
						)}
					</RecordRow>
				</RecordSection>
				<RecordSection id="record-notary" title="Notary">
					<RecordRow label="Electronic Notary Public">{result.notary.name}</RecordRow>
					<RecordRow label="Roll No.">{result.notary.rollNumber ?? "—"}</RecordRow>
				</RecordSection>
				<RecordSection id="record-registry" title="Registry">
					<RecordRow label="Notarial book entry no.">{result.enbEntryNumber ?? "—"}</RecordRow>
					<RecordRow label="Entry status">
						{voided ? <span className="text-destructive">Voided</span> : "Active"}
					</RecordRow>
					<RecordRow label="Notarial Registry ID (NRID)">
						<NotarialRegistryIdValue nrid={result.notarialRegistryId} />
					</RecordRow>
				</RecordSection>
				<RecordSection id="record-verification" title="Verification">
					<RecordRow label="Verification session ID">
						<CopyableValue value={result.verificationSessionId} label="Session ID" />
					</RecordRow>
					<RecordRow label="Checked">{formatManilaDateTime(result.checkedAt)}</RecordRow>
					<RecordRow label="Checked by">
						{matchedByUpload ? "PDF upload (SHA-256 match)" : "Verification code"}
					</RecordRow>
				</RecordSection>
				<div className="flex flex-col gap-4 rounded-xl border p-4 md:col-span-2 print:break-inside-avoid print:rounded-none print:p-3">
					<WhatWeChecked
						items={[
							{
								ok: true,
								text: matchedByUpload
									? "Your file's SHA-256 fingerprint matches the sealed copy on record."
									: "The code belongs to a document notarized and sealed on this platform.",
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
			<CardFooter className="flex flex-col items-stretch gap-6 border-t pt-6 print:px-0">
				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap print:hidden">
					<PrintButton />
					<Link
						href="/verify/document"
						className={buttonVariants({ variant: "ghost", className: "w-full sm:w-auto" })}
					>
						Verify another document
					</Link>
				</div>
				<MismatchHelp notary={result.notary} sessionId={result.verificationSessionId} />
			</CardFooter>
		</Card>
	)
}

/** Unknown code: say so plainly and give the next steps. */
export function QsignVerificationNotFound({ result }: { result: DocumentVerificationNotFound }) {
	return (
		<Card className="mx-auto w-full max-w-2xl print:border-0 print:py-0 print:shadow-none">
			<CardHeader className="gap-4 print:px-0">
				<VerificationPrintHeader
					code={result.scannedCode || ""}
					sessionId={result.verificationSessionId}
				/>
				<VerificationStatusHero status="not_found" title="No notarized document matches this code">
					<p>
						We checked{" "}
						<span className="text-foreground font-mono break-all">{result.scannedCode || "—"}</span>{" "}
						and found no document notarized and sealed on this platform.
					</p>
				</VerificationStatusHero>
			</CardHeader>
			<CardContent className="flex flex-col gap-4 text-sm print:px-0">
				<section aria-labelledby="not-found-next-heading">
					<h2 id="not-found-next-heading" className="font-medium">
						What to do next
					</h2>
					<ol className="text-muted-foreground mt-2 list-decimal space-y-1.5 pl-5">
						<li>
							Check the code printed under the QR on the notarized document (it looks like{" "}
							<span className="font-mono">QS-XXXXX-XXXXX</span>) and enter it again. Scanning the QR
							avoids typing mistakes.
						</li>
						<li>
							If the code is correct, ask the person who gave you the document, or the notary public
							named on it, to confirm it was notarized here.
						</li>
						<li>Treat the document with caution until it is confirmed.</li>
					</ol>
				</section>
				<p className="text-muted-foreground flex flex-wrap items-center gap-x-1 text-xs">
					Verification session ID{" "}
					<CopyableValue value={result.verificationSessionId} label="Session ID" />
					<span>· checked {formatManilaDateTime(result.checkedAt)}</span>
				</p>
				<OfficialDomainNotice />
			</CardContent>
			<CardFooter className="flex flex-col items-stretch gap-4 border-t pt-6 print:px-0">
				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap print:hidden">
					<Link
						href="/verify/document"
						className={buttonVariants({ variant: "default", className: "w-full sm:w-auto" })}
					>
						Verify another document
					</Link>
					<PrintButton />
				</div>
				<ScLastResortNote />
			</CardFooter>
		</Card>
	)
}

/**
 * "View document" under the public card. While the principal's view setting allows it,
 * verifiers get the Tier 2 email code; the document password always works as well.
 */
export function QsignFullRecordPrompt({
	view,
	onOpen,
	onRequestCode,
}: {
	view: DocumentVerificationVerified["fullDocumentView"]
	/** Open the document password card. */
	onOpen: () => void
	/** Start the Tier 2 email one-time code. */
	onRequestCode: () => void
}) {
	if (!view.allowed && !view.viewerIsParty) {
		return (
			<Alert className="print:hidden">
				<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
				<AlertTitle>Full document not shared</AlertTitle>
				<AlertDescription>
					<p>
						The principal has not allowed others to open the full document
						{view.mode === "off" ? "" : " right now (the viewing window has ended)"}. The verified
						record above still confirms the notarization.
					</p>
					<p className="mt-1">
						If you have the 12-character document password sent with the notarized copy, you can
						still open it.
					</p>
					<Button type="button" size="sm" variant="outline" className="mt-3" onClick={onOpen}>
						Open with document password
					</Button>
				</AlertDescription>
			</Alert>
		)
	}
	const left = view.allowed ? remainingLabel(view.expiresAt) : null
	return (
		<Alert className="print:hidden">
			<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
			<AlertTitle>View the full document</AlertTitle>
			<AlertDescription>
				<p>
					{view.allowed
						? "Verify your email with a one-time code to view the sealed document. The parties can also open it, with its signing history, signers and certificate of completion, using the 12-character document password sent with the notarized copy."
						: "The document itself, its signing history, signers and certificate of completion open with the 12-character document password sent with the notarized copy."}
				</p>
				{left && view.expiresAt ? (
					<p className="mt-1">
						The principal allows viewing until {formatManilaDateTime(view.expiresAt)} ({left}).
					</p>
				) : null}
				{!view.allowed ? (
					<p className="mt-1">
						Viewing is turned off for others; as a party to this document you can still open it with
						the document password.
					</p>
				) : null}
				{view.allowed ? (
					<div className="mt-3 flex flex-wrap gap-2">
						<Button type="button" size="sm" onClick={onRequestCode}>
							View document
						</Button>
						<Button type="button" size="sm" variant="outline" onClick={onOpen}>
							Open with document password
						</Button>
					</div>
				) : (
					<Button type="button" size="sm" className="mt-3" onClick={onOpen}>
						View document
					</Button>
				)}
			</AlertDescription>
		</Alert>
	)
}
