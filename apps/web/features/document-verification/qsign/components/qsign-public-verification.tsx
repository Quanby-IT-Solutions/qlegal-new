"use client"

import * as React from "react"
import Link from "next/link"
import {
	Alert02Icon,
	CheckmarkCircle02Icon,
	InformationCircleIcon,
	PrinterIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationNotFound, DocumentVerificationVerified } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"

import { remainingLabel } from "../lib/document-view-setting-client"
import { formatManilaDateTime, formatRoleLabel } from "../lib/format"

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

/** Text only on purpose: we do not link to an SC address we cannot vouch for. */
function ScLastResortNote() {
	return (
		<p className="text-muted-foreground text-xs leading-relaxed">
			If you still cannot confirm this document, contact the notary public named above, or as a last
			resort check it against the Supreme Court Central Notarial Database through the Supreme
			Court&apos;s Electronic Notary Services, quoting the verification session ID shown here.
		</p>
	)
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="grid gap-1 border-b py-3 last:border-b-0 sm:grid-cols-[13rem_1fr] sm:gap-4 print:break-inside-avoid">
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="break-words text-sm font-medium">{children}</dd>
		</div>
	)
}

interface QsignPublicVerificationProps {
	result: DocumentVerificationVerified
}

/**
 * Tier 1 result card (SC QR Verification V3): VERIFIED plus the public notarial record,
 * or a red VOIDED status when the notary marked the Notarial Book entry void. No password:
 * this is what anyone holding the QR or printed code may see. Printable.
 */
export function QsignPublicVerification({ result }: QsignPublicVerificationProps) {
	const parties = result.parties
	return (
		<Card className="print:border-0 print:shadow-none">
			<CardHeader className="gap-3">
				<div className="flex flex-wrap items-center gap-2">
					{result.entryVoided ? (
						<Badge className="gap-1 bg-red-600 px-2.5 py-1 text-sm text-white print:border print:border-red-600 print:bg-transparent print:text-red-700 dark:bg-red-500">
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
							VOIDED
						</Badge>
					) : (
						<Badge className="gap-1 bg-emerald-600 px-2.5 py-1 text-sm text-white dark:bg-emerald-500">
							<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />
							VERIFIED
						</Badge>
					)}
					<span className="text-muted-foreground font-mono text-xs">{result.verificationCode}</span>
				</div>
				<CardTitle className="text-xl leading-tight sm:text-2xl">{result.document.title}</CardTitle>
				<CardDescription>
					{result.entryVoided
						? "This document was electronically notarized and sealed on this platform, but its Notarial Book entry has since been voided. The details below are the public record of the original notarial act."
						: "This document was electronically notarized and sealed on this platform. The details below are the public record of the notarial act."}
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
			</CardHeader>
			<CardContent>
				<dl>
					<Row label="Document type">{result.document.documentType ?? "—"}</Row>
					<Row label="Date of notarization">{formatManilaDate(result.document.notarizedAt)}</Row>
					<Row label={parties.length === 1 ? "Party" : "Parties"}>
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
					</Row>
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
			<CardFooter className="flex flex-col items-stretch gap-4 border-t pt-6">
				<div className="flex flex-wrap gap-2 print:hidden">
					<Button type="button" variant="outline" onClick={() => window.print()}>
						<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} />
						Print verification details
					</Button>
				</div>
				<ScLastResortNote />
			</CardFooter>
		</Card>
	)
}

/** Unknown code: say so plainly and give the next steps. */
export function QsignVerificationNotFound({ result }: { result: DocumentVerificationNotFound }) {
	return (
		<Card className="mx-auto w-full max-w-2xl print:border-0 print:shadow-none">
			<CardHeader className="gap-3">
				<div className="flex flex-wrap items-center gap-2">
					<Badge variant="destructive" className="gap-1 px-2.5 py-1 text-sm">
						<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
						Document not found
					</Badge>
				</div>
				<CardTitle className="text-xl">No notarized document matches this code</CardTitle>
				<CardDescription>
					We checked <span className="font-mono">{result.scannedCode || "—"}</span> and found no
					document notarized and sealed on this platform.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4 text-sm">
				<div>
					<p className="font-medium">What to do next</p>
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
				</div>
				<p className="text-muted-foreground text-xs">
					Verification session ID <span className="font-mono">{result.verificationSessionId}</span>{" "}
					· checked {formatManilaDateTime(result.checkedAt)}
				</p>
			</CardContent>
			<CardFooter className="flex flex-col items-stretch gap-4 border-t pt-6">
				<div className="flex flex-wrap gap-2 print:hidden">
					<Link href="/verify/document" className={buttonVariants({ variant: "default" })}>
						Verify another document
					</Link>
					<Button type="button" variant="outline" onClick={() => window.print()}>
						<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} />
						Print verification details
					</Button>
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
						{view.mode === "off" ? "" : " right now (the viewing window has ended)"}. The
						verified record above still confirms the notarization.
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
						Viewing is turned off for others; as a party to this document you can still open it
						with the document password.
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
