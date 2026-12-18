"use client"

import * as React from "react"
import QRCode from "qrcode"

import type { DocumentVerificationNotFound, DocumentVerificationVerified } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"

import { formatManilaDate, formatManilaDateTime, formatRoleLabel } from "../lib/format"
import { officialHost, officialVerifyUrl } from "./verification-ui"

/** Break a verify URL after punctuation so print wraps at dots and slashes, not mid-word. */
const URL_BREAK_AFTER = new Set(["/", ".", "?", "&", "=", "_", "-"])

function PrintableUrl({ url }: { url: string }) {
	const nodes: React.ReactNode[] = []
	let start = 0
	for (let index = 0; index < url.length; index++) {
		const character = url[index]
		if (!character || !URL_BREAK_AFTER.has(character)) continue
		nodes.push(
			<span key={index}>
				{url.slice(start, index + 1)}
				<wbr />
			</span>
		)
		start = index + 1
	}
	if (start < url.length) nodes.push(<span key="rest">{url.slice(start)}</span>)
	return <>{nodes}</>
}

function usePrintQrAndTimestamp(url: string) {
	const [qr, setQr] = React.useState<string | null>(null)
	const [printedAt, setPrintedAt] = React.useState(() => new Date().toISOString())

	React.useEffect(() => {
		let cancelled = false
		void QRCode.toDataURL(url, { margin: 1, width: 192, errorCorrectionLevel: "M" }).then(
			data => {
				if (!cancelled) setQr(data)
			},
			() => {
				if (!cancelled) setQr(null)
			}
		)
		return () => {
			cancelled = true
		}
	}, [url])

	React.useEffect(() => {
		const stamp = () => setPrintedAt(new Date().toISOString())
		window.addEventListener("beforeprint", stamp)
		return () => window.removeEventListener("beforeprint", stamp)
	}, [])

	return { qr, printedAt }
}

/**
 * Screen 6: Dedicated A4 portrait print sheet (`hidden print:block`) for Tier 1 Verified,
 * Voided, and Document Not Found. Outlined mono-readable status box, SC DOCUMENT INFORMATION
 * table, VERIFICATION DETAILS table, disclaimer, and printed timestamp.
 */
export function VerificationPrintSheet({
	result,
	matchedByUpload,
}: {
	result: DocumentVerificationVerified | DocumentVerificationNotFound
	matchedByUpload?: boolean
}) {
	const code = result.status === "verified" ? result.verificationCode : result.scannedCode || ""
	const url = officialVerifyUrl(code)
	const { qr, printedAt } = usePrintQrAndTimestamp(url)
	const enfName = brand.id === "notarioph" ? "Notario.PH" : brand.name
	const host = officialHost() || "notario.ph"

	const isNotFound = result.status === "not_found"
	const isVoided = result.status === "verified" && result.entryVoided
	const isOk = result.status === "verified" && !isVoided

	const statusColor = isOk ? "#1B7A3A" : "#B3141A"
	const statusSymbol = isOk ? "✓" : isVoided ? "!" : "✕"
	const statusTitle = isOk ? "VERIFIED" : isVoided ? "VOIDED" : "DOCUMENT NOT FOUND"
	const statusCopy = isOk
		? `This document has been successfully verified as having been electronically notarized using this facility (${enfName}).`
		: isVoided
			? "This document was electronically notarized and sealed on this platform, but its Notarial Book entry has since been voided. Do not rely on this document."
			: `Verification could not be completed. No record matching the scanned QR code (${code || "—"}) was found in the database of this facility (${enfName}).`

	return (
		<div className="sc-print-sheet hidden bg-white text-[12.5px] leading-[1.35] text-[#111827] print:block">
			{/* Top A4 Header */}
			<div className="flex items-start justify-between gap-4 border-b-[3px] border-[#0B2A68] pb-2">
				<div className="min-w-0">
					{/* eslint-disable-next-line @next/next/no-img-element -- static brand wordmark for print */}
					<img src={brandAssets.wordmark} alt={brand.name} className="h-8 w-auto" />
					<div className="mt-1.5 text-[17px] font-extrabold text-[#0B2A68]">
						eNotarized Document Verification
					</div>
					<div className="text-xs text-[#5B6170]">Electronic Notarization Facility: {enfName}</div>
				</div>
				<div className="text-right">
					{qr ? (
						// eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
						<img
							src={qr}
							alt={`QR code for ${url}`}
							className="ml-auto size-16 border border-[#111827] p-0.5"
						/>
					) : null}
					<div className="mt-1 max-w-[220px] font-mono text-[10px] leading-snug [overflow-wrap:break-word] [word-break:normal] text-[#3A3F4B]">
						Verify at: <PrintableUrl url={url} />
					</div>
				</div>
			</div>

			{/* Outlined Mono-Readable Status Box */}
			<div
				className="sc-print-status mt-3 flex items-center gap-3 rounded-[10px] border-2 px-4 py-2"
				style={{ borderColor: statusColor }}
			>
				<div
					className="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] text-2xl font-extrabold"
					style={{ borderColor: statusColor, color: statusColor }}
					aria-hidden
				>
					{statusSymbol}
				</div>
				<div>
					<div className="text-xl font-extrabold tracking-[0.05em]" style={{ color: statusColor }}>
						{statusTitle}
					</div>
					<p className="mt-0.5 text-[13px] text-[#111827]">{statusCopy}</p>
				</div>
			</div>

			{/* SC DOCUMENT INFORMATION Table (Verified / Voided only) */}
			{!isNotFound ? (
				<>
					<div className="sc-print-section mt-3 rounded-t-lg bg-[#EEF1F6] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-[#0B2A68]">
						DOCUMENT INFORMATION
					</div>
					<table className="w-full border-collapse border border-t-0 border-[#D6DCE8] text-[13px]">
						<tbody>
							<tr>
								<th
									scope="row"
									className="w-[42%] px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									Document Type/Title
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{result.document.documentType ? (
										<>
											<span>{result.document.documentType}</span>
											<br />
										</>
									) : null}
									<span>{result.document.title}</span>
								</td>
							</tr>
							<tr className="border-t border-[#E7EBF2]">
								<th
									scope="row"
									className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									Date of Notarization
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{formatManilaDate(result.document.notarizedAt)}
								</td>
							</tr>
							<tr className="border-t border-[#E7EBF2]">
								<th
									scope="row"
									className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									Name of Parties
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{result.parties.length
										? result.parties.map((party, index) => (
												<div key={`${party.role}:${party.name}:${index}`}>
													{party.name}{" "}
													<span className="font-medium text-[#5B6170]">
														· {formatRoleLabel(party.role)}
													</span>
												</div>
											))
										: "—"}
								</td>
							</tr>
							<tr className="border-t border-[#E7EBF2]">
								<th
									scope="row"
									className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									Name of ENP/Roll Number
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{result.notary.name}
									{result.notary.rollNumber ? ` / ${result.notary.rollNumber}` : ""}
								</td>
							</tr>
							<tr className="border-t-[5px] border-[#EEF1F6]">
								<th
									scope="row"
									className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									ENB Entry Number
									<span className="block text-[10px] font-normal text-[#5B6170]">
										Doc No.–Page No.–Month No.–Series Year
									</span>
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{result.enbEntryNumber ?? "—"}{" "}
									<span
										className="ml-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold"
										style={{
											borderColor: isVoided ? "#B3141A" : "#1B7A3A",
											color: isVoided ? "#B3141A" : "#1B7A3A",
										}}
									>
										{isVoided ? "Voided" : "Active"}
									</span>
								</td>
							</tr>
							<tr className="border-t border-[#E7EBF2]">
								<th
									scope="row"
									className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
								>
									Notarial Registry ID Number
								</th>
								<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
									{result.notarialRegistryId ? (
										<span className="[overflow-wrap:anywhere]">{result.notarialRegistryId}</span>
									) : (
										<span className="text-[#8A5A00]">
											Pending SC sync — not yet confirmed in the SC Central Notarial Database.
										</span>
									)}
								</td>
							</tr>
						</tbody>
					</table>
				</>
			) : null}

			{/* VERIFICATION DETAILS Table */}
			<div className="sc-print-section mt-3 rounded-t-lg bg-[#EEF1F6] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-[#0B2A68]">
				VERIFICATION DETAILS
			</div>
			<table className="w-full border-collapse border border-t-0 border-[#D6DCE8] text-[13px]">
				<tbody>
					<tr>
						<th
							scope="row"
							className="w-[42%] px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
						>
							{isNotFound ? "Code checked" : "QS code"}
						</th>
						<td className="px-3.5 py-1.5 align-top font-mono font-bold [overflow-wrap:anywhere] text-[#0B2A68]">
							{code || "—"}
						</td>
					</tr>
					<tr className="border-t border-[#E7EBF2]">
						<th
							scope="row"
							className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
						>
							Verification session ID
						</th>
						<td className="px-3.5 py-1.5 align-top font-mono font-bold [overflow-wrap:anywhere] text-[#0B2A68]">
							{result.verificationSessionId}
						</td>
					</tr>
					{!isNotFound ? (
						<tr className="border-t border-[#E7EBF2]">
							<th
								scope="row"
								className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
							>
								Sealed
							</th>
							<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
								{formatManilaDateTime(result.document.sealedAt)}
							</td>
						</tr>
					) : null}
					<tr className="border-t border-[#E7EBF2]">
						<th
							scope="row"
							className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
						>
							Checked
						</th>
						<td className="px-3.5 py-1.5 align-top font-bold [word-break:normal] text-[#0B2A68]">
							{formatManilaDateTime(result.checkedAt)}
							{!isNotFound
								? ` · ${matchedByUpload ? "PDF upload (SHA-256 match)" : "by verification code"}`
								: ""}
						</td>
					</tr>
					{!isNotFound ? (
						<tr className="border-t border-[#E7EBF2]">
							<th
								scope="row"
								className="px-3.5 py-1.5 text-left align-top font-medium [word-break:normal] text-[#5B6170]"
							>
								What we checked
							</th>
							<td className="px-3.5 py-1.5 align-top font-medium [word-break:normal] text-[#3A3F4B]">
								✓ Sealed on this platform · {isVoided ? "✕ ENB entry voided" : "✓ ENB entry active"}{" "}
								·{" "}
								{result.notarialRegistryId
									? "✓ SC Notarial Registry ID present"
									: "! SC Notarial Registry ID pending"}
							</td>
						</tr>
					) : null}
				</tbody>
			</table>

			{/* Disclaimer */}
			<p className="sc-print-disclaimer mt-2.5 text-[11px] leading-snug [word-break:normal] text-[#5B6170]">
				This printout shows the public (Tier 1) record only. It is not a certified true copy.
				Results are only trustworthy on {host}. As a last resort, verify with the SC Central
				Notarial Database through the SC Electronic Notary Services, quoting the session ID.
			</p>

			{/* Footer */}
			<div className="sc-print-footer mt-3 flex items-center justify-between border-t border-[#D6DCE8] pt-1.5 text-[10px] text-[#5B6170]">
				<span>Printed {formatManilaDateTime(printedAt)}</span>
				<span>Page 1 of 1</span>
			</div>
		</div>
	)
}
