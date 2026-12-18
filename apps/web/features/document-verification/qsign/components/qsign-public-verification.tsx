"use client"

import * as React from "react"
import Link from "next/link"
import {
	Alert02Icon,
	ArrowRight01Icon,
	LockIcon,
	PrinterIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationNotFound, DocumentVerificationVerified } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { cn } from "@/core/lib/utils"

import { remainingLabel } from "../lib/document-view-setting-client"
import { formatManilaDate, formatManilaDateTime, formatRoleLabel } from "../lib/format"
import { QsignRevisionBanners } from "./qsign-revision-banners"
import { ScVerificationFrame, ScVerificationPageFooter } from "./sc-verification-frame"
import { VerificationPrintSheet } from "./verification-print-sheet"
import {
	CopyableValue,
	MismatchHelp,
	NotarialRegistryIdValue,
	OfficialDomainNotice,
	officialHost,
	ScLastResortNote,
	VerificationStatusHero,
	WhatWeChecked,
} from "./verification-ui"

interface QsignPublicVerificationProps {
	result: DocumentVerificationVerified
	/** The page was reached by uploading a PDF whose SHA-256 matched this sealed document. */
	matchedByUpload?: boolean
	/** Opens the VIEW DOCUMENT tab / Screen 3 (or unlocked document). */
	onViewDocument?: () => void
	/** Whether the View Document button should show unlocked state (party / already verified). */
	viewUnlocked?: boolean
	/**
	 * When true, render only the inner body content (used when the parent orchestrator
	 * already wraps this component in `ScVerificationFrame`).
	 */
	embedded?: boolean
}

/**
 * Tier 1 result (SC QR Verification V3, Screen 1):
 * Green VERIFIED (or red VOIDED) status panel, SC DOCUMENT INFORMATION table,
 * open-by-default Verification details disclosure, SC primary action buttons,
 * help card, and dedicated A4 print sheet.
 */
export function QsignPublicVerification({
	result,
	matchedByUpload,
	onViewDocument,
	viewUnlocked = false,
	embedded = false,
}: QsignPublicVerificationProps) {
	const parties = result.parties
	const voided = result.entryVoided
	const synced = Boolean(result.notarialRegistryId)
	const enfName = brand.id === "notarioph" ? "Notario.PH" : brand.name
	const host = officialHost() || "notario.ph"
	const viewReasonId = React.useId()

	const view = result.fullDocumentView
	const canOpenView =
		viewUnlocked || view.allowed || view.viewerIsParty || result.hasDocumentPassword !== false
	const left = view.allowed ? remainingLabel(view.expiresAt) : null
	const disabledReason =
		view.mode === "off"
			? "Viewing is turned off: the principal has not allowed others to open the full document."
			: "The viewing window has ended: the principal allowed others to view it for a limited time only."

	const panelBody = (
		<div className="flex flex-col print:hidden">
			{/* Status Panel */}
			<VerificationStatusHero
				status={voided ? "voided" : "verified"}
				title={voided ? "VOIDED" : "VERIFIED"}
				centered
			>
				<p>
					{voided ? (
						"This document was electronically notarized and sealed on this platform, but its Notarial Book entry has since been voided."
					) : (
						<>
							This document has been successfully verified as having been electronically notarized
							using this facility (<strong className="font-bold text-[#0B2A68]">{enfName}</strong>).
						</>
					)}
				</p>
				{matchedByUpload ? (
					<p className="mt-1 flex items-start justify-center gap-1.5 text-[13px] text-[#5B6170]">
						<HugeiconsIcon
							icon={Upload04Icon}
							strokeWidth={2}
							className="mt-0.5 size-4 shrink-0 text-[#1B7A3A]"
							aria-hidden
						/>
						<span>
							Your uploaded file matches this sealed document byte for byte, so it has not been
							changed since it was sealed.
						</span>
					</p>
				) : null}
			</VerificationStatusHero>

			{/* Revision / Superseded & Voided Alerts */}
			{result.revision ? (
				<div className="mt-4">
					<QsignRevisionBanners revision={result.revision} />
				</div>
			) : null}
			{voided ? (
				<Alert
					variant="destructive"
					className="mt-4 rounded-xl border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
				>
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="text-[#B3141A]" />
					<AlertTitle className="font-bold text-[#B3141A]">
						VOIDED: do not rely on this document
					</AlertTitle>
					<AlertDescription className="text-[#7A0D11]">
						The notary public recorded this entry as void in the Electronic Notarial Book. Contact
						the notary before relying on this document.
					</AlertDescription>
				</Alert>
			) : null}

			{/* DOCUMENT INFORMATION Table */}
			<div
				id="doc-info-heading"
				className="mt-6 rounded-t-[10px] bg-[#EEF1F6] px-4 py-3 text-center text-sm font-extrabold tracking-[0.08em] text-[#0B2A68]"
			>
				DOCUMENT INFORMATION
			</div>
			<table
				aria-labelledby="doc-info-heading"
				className="w-full border-collapse border border-t-0 border-[#D6DCE8] text-[15px]"
			>
				<tbody>
					<tr className="block sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							Document Type/Title
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold break-words text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							{result.document.documentType ? (
								<span className="block">{result.document.documentType}</span>
							) : null}
							<span className="block">{result.document.title}</span>
						</td>
					</tr>
					<tr className="block border-t border-[#E7EBF2] sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							Date of Notarization
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							{formatManilaDate(result.document.notarizedAt)}
						</td>
					</tr>
					<tr className="block border-t border-[#E7EBF2] sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							Name of Parties
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							{parties.length ? (
								<ul className="flex flex-col gap-1">
									{parties.map((party, index) => (
										<li key={`${party.role}:${party.name}:${index}`}>
											{party.name}
											<span className="text-[13px] font-medium text-[#5B6170]">
												{" "}
												· {formatRoleLabel(party.role)}
											</span>
										</li>
									))}
								</ul>
							) : (
								"—"
							)}
						</td>
					</tr>
					<tr className="block border-t border-[#E7EBF2] sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							Name of ENP/Roll Number
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							{result.notary.name}
							{result.notary.rollNumber ? ` / ${result.notary.rollNumber}` : ""}
						</td>
					</tr>
					{/* ENB Entry Number & NRID in their own group */}
					<tr className="block border-t-[6px] border-[#EEF1F6] sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							ENB Entry Number
							<span className="block text-[11px] font-medium text-[#5B6170]">
								Doc No.–Page No.–Month No.–Series Year
							</span>
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							<span className="inline-flex flex-wrap items-center gap-2">
								<span>{result.enbEntryNumber ?? "—"}</span>
								<span
									className={cn(
										"inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold",
										voided
											? "border-[#F2B2B4] bg-[#FDECEC] text-[#B3141A]"
											: "border-[#9FD3B0] bg-[#E9F6EE] text-[#1B7A3A]"
									)}
								>
									{voided ? "Voided" : "Active"}
								</span>
							</span>
						</td>
					</tr>
					<tr className="block border-t border-[#E7EBF2] sm:table-row">
						<th
							scope="row"
							className="block w-full px-3.5 pt-3 pb-0 text-left align-top text-[13px] font-medium text-[#5B6170] sm:table-cell sm:w-[42%] sm:px-[18px] sm:py-3.5 sm:text-sm"
						>
							Notarial Registry ID Number
						</th>
						<td className="block px-3.5 pt-0.5 pb-3 align-top font-bold break-all text-[#0B2A68] sm:table-cell sm:px-[18px] sm:py-3.5">
							<NotarialRegistryIdValue nrid={result.notarialRegistryId} />
						</td>
					</tr>
				</tbody>
			</table>

			{/* Verification Details Disclosure (OPEN BY DEFAULT) */}
			<details
				open
				className="group mt-5 rounded-xl border border-[#D6DCE8] bg-white px-4 py-1 sm:px-[18px]"
			>
				<summary className="sc-focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between font-bold text-[#0B2A68] [&::-webkit-details-marker]:hidden">
					<span>Verification details</span>
					<span
						aria-hidden
						className="text-xs text-[#5B6170] transition-transform group-open:rotate-180"
					>
						▾
					</span>
				</summary>
				<div className="pb-4">
					<dl className="grid grid-cols-1 gap-x-3 gap-y-2 text-sm sm:grid-cols-[42%_1fr]">
						<dt className="text-[#5B6170]">QS code</dt>
						<dd className="mb-1.5 font-semibold text-[#3A3F4B] sm:mb-0">
							<CopyableValue value={result.verificationCode} label="QS code" pill />
						</dd>
						<dt className="text-[#5B6170]">Verification session ID</dt>
						<dd className="mb-1.5 font-semibold text-[#3A3F4B] sm:mb-0">
							<CopyableValue value={result.verificationSessionId} label="Session ID" pill />
						</dd>
						<dt className="text-[#5B6170]">Sealed</dt>
						<dd className="mb-1.5 font-semibold text-[#3A3F4B] sm:mb-0">
							{formatManilaDateTime(result.document.sealedAt)}
						</dd>
						<dt className="text-[#5B6170]">Checked</dt>
						<dd className="mb-1.5 font-semibold text-[#3A3F4B] sm:mb-0">
							{formatManilaDateTime(result.checkedAt)}
						</dd>
						<dt className="text-[#5B6170]">Checked by</dt>
						<dd className="font-semibold text-[#3A3F4B]">
							{matchedByUpload ? "PDF upload (SHA-256 match)" : "Verification code (QR scan)"}
						</dd>
					</dl>
					<div className="mt-4 border-t border-[#E7EBF2] pt-3.5">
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
					</div>
				</div>
			</details>

			{/* SC Primary Action Pair */}
			<div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
				<button
					type="button"
					onClick={() => window.print()}
					className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-5 text-[15px] font-bold text-white transition-colors hover:bg-[#082052] sm:w-auto"
				>
					<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} className="size-4" aria-hidden />
					Print Verification Details
				</button>
				{onViewDocument ? (
					<button
						type="button"
						aria-disabled={!canOpenView || undefined}
						aria-describedby={!canOpenView ? viewReasonId : undefined}
						onClick={() => {
							if (canOpenView) onViewDocument()
						}}
						className={cn(
							"sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border-2 px-5 text-[15px] font-bold transition-colors sm:w-auto",
							canOpenView
								? "border-[#0B2A68] bg-white text-[#0B2A68] hover:bg-[#EEF1F6]"
								: "cursor-not-allowed border-[#E5E7EB] bg-[#E5E7EB] text-[#6B7280]"
						)}
					>
						{!viewUnlocked ? (
							<HugeiconsIcon icon={LockIcon} strokeWidth={2} className="size-4" aria-hidden />
						) : null}
						View Document
					</button>
				) : null}
			</div>

			{/* Viewing-window note / disabled reason + Verify another document */}
			<div className="mt-3 text-center text-[13px] text-[#5B6170]">
				{!canOpenView ? (
					<p id={viewReasonId} className="text-[#3A3F4B]">
						{disabledReason}
					</p>
				) : view.allowed ? (
					<p>
						{view.expiresAt ? (
							<>
								Viewing allowed by the principal until {formatManilaDateTime(view.expiresAt)}
								{left ? ` (${left})` : ""}.{" "}
							</>
						) : (
							"Viewing is allowed by the principal. "
						)}
					</p>
				) : null}
				<p className="mt-1">
					<Link
						href="/verify/document"
						className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
					>
						Verify another document
					</Link>
				</p>
			</div>
		</div>
	)

	const helpCard = (
		<div className="mx-auto mt-4 flex w-full max-w-[760px] flex-col gap-4 rounded-2xl border border-[#D6DCE8] bg-white p-5 text-sm shadow-[0_1px_2px_rgba(11,42,104,0.06)] sm:p-6 print:hidden">
			<MismatchHelp notary={result.notary} sessionId={result.verificationSessionId} />
			<div className="border-t border-[#E7EBF2] pt-4">
				<OfficialDomainNotice />
			</div>
		</div>
	)

	if (embedded) {
		return (
			<>
				{panelBody}
				<VerificationPrintSheet result={result} matchedByUpload={matchedByUpload} />
			</>
		)
	}

	return (
		<>
			<ScVerificationFrame activeTab="verification" viewTabDisabled={!onViewDocument}>
				{panelBody}
			</ScVerificationFrame>
			{helpCard}
			<ScVerificationPageFooter officialHost={host} />
			<VerificationPrintSheet result={result} matchedByUpload={matchedByUpload} />
		</>
	)
}

/**
 * Screen 2: Document Not Found (SC p.4), inside the SC card frame with merged 5-step
 * guidance, session ID with copy, Scan Another QR Code, Print, and dedicated A4 print sheet.
 */
export function QsignVerificationNotFound({ result }: { result: DocumentVerificationNotFound }) {
	const enfName = brand.id === "notarioph" ? "Notario.PH" : brand.name
	const host = officialHost() || "notario.ph"

	return (
		<>
			<ScVerificationFrame activeTab="verification" viewTabDisabled>
				<div className="flex flex-col print:hidden">
					<VerificationStatusHero status="not_found" title="DOCUMENT NOT FOUND" centered>
						<p>
							Verification could not be completed. No record matching the scanned QR code was found
							in the database of this facility (
							<strong className="font-bold text-[#0B2A68]">{enfName}</strong>).
						</p>
						<p className="mt-1 text-[13px] text-[#5B6170]">
							We checked{" "}
							<span className="rounded-md border border-[#D6DCE8] bg-white px-1.5 py-0.5 font-mono font-bold break-all text-[#0B2A68]">
								{result.scannedCode || "—"}
							</span>
						</p>
					</VerificationStatusHero>

					<section
						aria-labelledby="not-found-next-heading"
						className="mt-5 rounded-xl border border-[#D6DCE8] bg-[#F3F6FB] p-5 sm:p-6"
					>
						<h2
							id="not-found-next-heading"
							className="mb-2.5 flex items-center gap-2.5 text-lg font-bold text-[#0B2A68]"
						>
							<span
								aria-hidden
								className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0B2A68] text-sm font-extrabold text-white"
							>
								!
							</span>
							What to do next
						</h2>
						<ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#3A3F4B]">
							<li>
								Verify that you are using the correct verification portal: the ENF name on the
								printed document must match <strong className="text-[#0B2A68]">{enfName}</strong>{" "}
								shown at the top of this page, and the address bar must show{" "}
								<strong className="text-[#0B2A68]">{host}</strong>.
							</li>
							<li>
								Please ensure that the QR code is clear and free from damage before scanning again.
							</li>
							<li>
								Adjust your camera focus or lighting and try scanning again, or type the code
								printed under the QR (it looks like{" "}
								<span className="rounded-md border border-[#D6DCE8] bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-[#0B2A68]">
									QS-XXXXX-XXXXX
								</span>
								).
							</li>
							<li>
								If you are certain that this document should be valid, contact the issuing
								Electronic Notary Facility (ENF) Provider, {enfName}, or the notary named on the
								document, quoting the session ID below.
							</li>
							<li>
								You may also request to inspect or request a copy of the document in the Electronic
								Notarial Book (ENB) through the Electronic Notary Public (ENP).
							</li>
						</ol>
						<p className="mt-3 font-semibold text-[#0B2A68]">
							Treat the document with caution until it is confirmed.
						</p>
					</section>

					<p className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-[13px] text-[#5B6170]">
						<span>Verification session ID</span>
						<CopyableValue value={result.verificationSessionId} label="Session ID" pill />
						<span>· checked {formatManilaDateTime(result.checkedAt)}</span>
					</p>

					<div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
						<Link
							href="/verify/document"
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-5 text-[15px] font-bold text-white transition-colors hover:bg-[#082052] sm:w-auto"
						>
							Scan Another QR Code
							<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" aria-hidden />
						</Link>
						<button
							type="button"
							onClick={() => window.print()}
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-5 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] sm:w-auto"
						>
							<HugeiconsIcon icon={PrinterIcon} strokeWidth={2} className="size-4" aria-hidden />
							Print
						</button>
					</div>
				</div>
			</ScVerificationFrame>

			<div className="mx-auto mt-4 flex w-full max-w-[760px] flex-col gap-4 rounded-2xl border border-[#D6DCE8] bg-white p-5 text-sm shadow-[0_1px_2px_rgba(11,42,104,0.06)] sm:p-6 print:hidden">
				<ScLastResortNote />
				<div className="border-t border-[#E7EBF2] pt-4">
					<OfficialDomainNotice />
				</div>
			</div>

			<ScVerificationPageFooter officialHost={host} />
			<VerificationPrintSheet result={result} />
		</>
	)
}
