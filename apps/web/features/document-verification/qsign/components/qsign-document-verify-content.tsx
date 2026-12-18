"use client"

import * as React from "react"
import Link from "next/link"
import { LockIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationResult, VerifierCodeVerifyResult } from "@repo/contracts"

import { Skeleton } from "@/core/components/ui/skeleton"

import {
	clearAccessToken,
	DocumentAccessError,
	readStoredAccessToken,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import {
	fetchPublicVerification,
	type VerificationScanChannel,
} from "../lib/document-verification-client"
import { DocumentPasswordCard } from "./document-password-card"
import { QsignDocumentVerification } from "./qsign-document-verification"
import { QsignPublicVerification, QsignVerificationNotFound } from "./qsign-public-verification"
import { QsignVerifierCodeFlow } from "./qsign-verifier-code-flow"
import { QsignVerifierDocumentView } from "./qsign-verifier-document-view"
import {
	ScVerificationFrame,
	ScVerificationPageFooter,
	type ScVerifyTab,
} from "./sc-verification-frame"
import { VerificationPrintSheet } from "./verification-print-sheet"
import {
	MismatchHelp,
	OfficialDomainNotice,
	officialHost,
	VerificationStatusHero,
} from "./verification-ui"

type Phase =
	| { kind: "checking" }
	| { kind: "error"; message: string; rateLimited: boolean }
	| { kind: "done"; result: DocumentVerificationResult }

/**
 * The gated record under VIEW DOCUMENT: signed-in party cookie / legacy password (full
 * record) or the Tier 2 email code (sealed PDF only).
 */
type FullRecord =
	| { kind: "closed" }
	| { kind: "locked" }
	| { kind: "open"; token: string | null; password?: string }
	| { kind: "code" }
	| { kind: "verifier"; verified: VerifierCodeVerifyResult }

interface QsignDocumentVerifyContentProps {
	code: string
	/** Labels the gated access log (`verify_page` or `enb`). */
	channel: DocumentAccessChannel
	/** Labels the public verification trail (QR / link, typed code, or ENB). */
	scanChannel: VerificationScanChannel
}

/**
 * `/verify/document/{code}`, aligned with the SC "Uniform Verification - Electronically
 * Notarized Document" proposal (QR Verification V3).
 *
 * Uses the SC card frame (ENF navy header + VERIFICATION / VIEW DOCUMENT tabs):
 * - VERIFICATION tab (Screen 1): VERIFIED/VOIDED status panel, DOCUMENT INFORMATION table,
 *   open-by-default Verification details disclosure, Print Verification Details & View Document.
 * - VIEW DOCUMENT tab (Screens 3–5): Tier 2 identity form -> 5-minute OTP -> view-only PDF
 *   with watermark; or full record (Document · Users · Certificate · History) for signed-in
 *   parties/ENP or legacy document password.
 */
export function QsignDocumentVerifyContent({
	code,
	channel,
	scanChannel,
}: QsignDocumentVerifyContentProps) {
	const [phase, setPhase] = React.useState<Phase>({ kind: "checking" })
	const [activeTab, setActiveTab] = React.useState<ScVerifyTab>("verification")
	const [full, setFull] = React.useState<FullRecord>({ kind: "closed" })
	/** Bumped only by the user's "Try again": never retried automatically. */
	const [attempt, setAttempt] = React.useState(0)
	const panelRef = React.useRef<HTMLDivElement>(null)
	/** Set by user-driven panel/tab changes only, so the page never steals focus on load. */
	const moveFocus = React.useRef(false)
	const host = officialHost() || "notario.ph"

	React.useEffect(() => {
		let cancelled = false
		setPhase({ kind: "checking" })
		setActiveTab("verification")
		setFull({ kind: "closed" })
		void fetchPublicVerification(code, scanChannel).then(
			result => {
				if (cancelled) return
				setPhase({ kind: "done", result })
				if (result.status !== "verified") return
				const token = readStoredAccessToken(result.verificationCode)
				if (token) {
					setFull({ kind: "open", token })
					setActiveTab("view")
					return
				}
				// Signed-in ENP/party: open with cookie auth (no password token).
				if (result.fullDocumentView.viewerIsParty) {
					setFull({ kind: "open", token: null })
					setActiveTab("view")
					return
				}
				// ENB without a party session: legacy password gate only when one exists.
				if (channel === "enb" && result.hasDocumentPassword !== false) {
					setFull({ kind: "locked" })
					setActiveTab("view")
				}
			},
			error => {
				if (cancelled) return
				setPhase({
					kind: "error",
					rateLimited: error instanceof DocumentAccessError && error.status === 429,
					message:
						error instanceof Error && error.message
							? error.message
							: "We could not reach the verification service. Try again shortly.",
				})
			}
		)
		return () => {
			cancelled = true
		}
		// One logged verification session per page load and code (and per explicit retry).
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code, attempt])

	const verified = phase.kind === "done" && phase.result.status === "verified" ? phase.result : null
	/** Older backends omit the flag; treat missing as legacy (password path still offered). */
	const hasDocumentPassword = verified?.hasDocumentPassword !== false

	const relock = React.useCallback(() => {
		if (verified) clearAccessToken(verified.verificationCode)
		// Fall back to the password card only for legacy packages that still have one.
		setFull(prev => {
			if (prev.kind !== "open") return prev
			return hasDocumentPassword ? { kind: "locked" } : { kind: "closed" }
		})
	}, [verified, hasDocumentPassword])

	const openPanel = React.useCallback((next: FullRecord) => {
		moveFocus.current = true
		setFull(next)
		setActiveTab(next.kind === "closed" ? "verification" : "view")
	}, [])

	const handleSelectTab = React.useCallback(
		(nextTab: ScVerifyTab) => {
			moveFocus.current = true
			setActiveTab(nextTab)
			if (nextTab === "view" && verified && full.kind === "closed") {
				if (verified.fullDocumentView.allowed) {
					setFull({ kind: "code" })
				} else if (hasDocumentPassword) {
					setFull({ kind: "locked" })
				}
			}
		},
		[full.kind, hasDocumentPassword, verified]
	)

	const handleOpenViewDocument = React.useCallback(() => {
		if (!verified) return
		moveFocus.current = true
		setActiveTab("view")
		if (full.kind === "verifier" || full.kind === "open") return
		if (verified.fullDocumentView.allowed) {
			setFull({ kind: "code" })
		} else if (hasDocumentPassword) {
			setFull({ kind: "locked" })
		}
	}, [full.kind, hasDocumentPassword, verified])

	// A panel or tab just changed by user action: move focus to its heading unless something
	// inside it (e.g. an autofocused input) already has focus.
	React.useEffect(() => {
		if (!moveFocus.current) return
		moveFocus.current = false
		const panel = panelRef.current
		if (!panel || panel.contains(document.activeElement)) return
		;(panel.querySelector<HTMLElement>("[data-panel-heading]") ?? panel).focus()
	}, [activeTab, full.kind])

	if (phase.kind === "checking") {
		return (
			<>
				<ScVerificationFrame activeTab="verification" viewTabDisabled>
					<div aria-busy="true" className="flex flex-col gap-3">
						<p role="status" className="sr-only">
							Checking the document…
						</p>
						<Skeleton className="h-28 w-full rounded-xl" />
						<Skeleton className="h-10 w-full rounded-lg" />
						<Skeleton className="h-44 w-full rounded-xl" />
						<Skeleton className="h-12 w-3/5 rounded-xl" />
					</div>
				</ScVerificationFrame>
				<ScVerificationPageFooter officialHost={host} />
			</>
		)
	}

	if (phase.kind === "error") {
		if (phase.rateLimited) {
			// Its own state inside the SC frame, and no retry button: another attempt now would be refused again.
			return (
				<>
					<ScVerificationFrame activeTab="verification" viewTabDisabled>
						<VerificationStatusHero status="rate_limited" title="TOO MANY CHECKS" centered>
							<p>{phase.message}</p>
							<p>
								This is a temporary limit on your network, not a problem with the document. Wait a
								few minutes, then reload this page.
							</p>
						</VerificationStatusHero>
					</ScVerificationFrame>
					<ScVerificationPageFooter officialHost={host} />
				</>
			)
		}
		return (
			<>
				<ScVerificationFrame activeTab="verification" viewTabDisabled>
					<VerificationStatusHero status="error" title="UNAVAILABLE" centered>
						<p>{phase.message}</p>
						<p>We could not reach the verification service. This does not mean the document is invalid.</p>
						<div className="mt-3 flex justify-center">
							<button
								type="button"
								onClick={() => setAttempt(value => value + 1)}
								className="sc-focus-ring inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-[#0B2A68] bg-white px-6 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6]"
							>
								Try again
							</button>
						</div>
					</VerificationStatusHero>
				</ScVerificationFrame>
				<ScVerificationPageFooter officialHost={host} />
			</>
		)
	}

	if (phase.result.status === "not_found") {
		return <QsignVerificationNotFound result={phase.result} />
	}

	const result = phase.result
	const viewUnlocked = full.kind === "verifier" || full.kind === "open"
	const viewDisabledReason =
		result.fullDocumentView.mode === "off"
			? "Viewing is turned off: the principal has not allowed others to open the full document. The verified record on the VERIFICATION tab does not depend on it."
			: "The viewing window has ended: the principal allowed others to view it for a limited time only. The verified record on the VERIFICATION tab does not depend on it."

	return (
		<>
			<ScVerificationFrame
				activeTab={activeTab}
				onSelectTab={handleSelectTab}
				viewUnlocked={viewUnlocked}
			>
				<div ref={panelRef} tabIndex={-1} className="outline-none">
					{activeTab === "verification" ? (
						<QsignPublicVerification
							result={result}
							matchedByUpload={scanChannel === "upload"}
							onViewDocument={handleOpenViewDocument}
							viewUnlocked={viewUnlocked}
							embedded
						/>
					) : full.kind === "verifier" ? (
						<QsignVerifierDocumentView
							verified={full.verified}
							title={result.document.title}
							channel={channel}
							onClose={() => openPanel({ kind: "closed" })}
						/>
					) : full.kind === "open" ? (
						<QsignDocumentVerification
							key={full.token ?? "party-session"}
							code={result.verificationCode}
							token={full.token}
							password={full.password}
							channel={channel}
							onLocked={relock}
						/>
					) : full.kind === "locked" ? (
						<DocumentPasswordCard
							code={result.verificationCode}
							channel={channel}
							onUnlocked={(token, password) => openPanel({ kind: "open", token, password })}
							onBack={() => openPanel({ kind: "closed" })}
							verificationSessionId={result.verificationSessionId}
							scanChannel={scanChannel}
						/>
					) : result.fullDocumentView.allowed ? (
						<QsignVerifierCodeFlow
							code={result.verificationCode}
							verificationSessionId={result.verificationSessionId}
							channel={scanChannel}
							onVerified={verifiedCode => openPanel({ kind: "verifier", verified: verifiedCode })}
							onCancel={() => openPanel({ kind: "closed" })}
							onUsePassword={hasDocumentPassword ? () => openPanel({ kind: "locked" }) : undefined}
						/>
					) : (
						/* Screen 3 State D: VIEW DOCUMENT tab when viewing is off or window ended */
						<div className="flex flex-col gap-5">
							<div className="rounded-xl bg-[#F3F6FB] px-5 py-5 text-center">
								<h2
									data-panel-heading
									tabIndex={-1}
									className="sc-focus-ring flex items-center justify-center gap-2 text-[22px] font-bold text-[#0B2A68] outline-none"
								>
									<HugeiconsIcon icon={LockIcon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
									Full document not available
								</h2>
								<p className="mt-2 text-sm leading-relaxed text-[#3A3F4B]">{viewDisabledReason}</p>
							</div>
							<div className="flex justify-center">
								<button
									type="button"
									onClick={() => openPanel({ kind: "closed" })}
									className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#0B2A68] bg-white px-6 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] sm:w-auto"
								>
									Back to verification
								</button>
							</div>
							<p className="text-center text-[13px] text-[#5B6170]">
								Party or notary?{" "}
								<Link
									href="/login"
									className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
								>
									Sign in
								</Link>
								{hasDocumentPassword ? (
									<>
										{" "}
										or{" "}
										<button
											type="button"
											onClick={() => openPanel({ kind: "locked" })}
											className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
										>
											use document password
										</button>{" "}
										(legacy)
									</>
								) : null}
								.
							</p>
						</div>
					)}
				</div>
			</ScVerificationFrame>

			{/* Help Card under the SC Card */}
			<div className="mx-auto mt-4 flex w-full max-w-[760px] flex-col gap-4 rounded-2xl border border-[#D6DCE8] bg-white p-5 text-sm shadow-[0_1px_2px_rgba(11,42,104,0.06)] sm:p-6 print:hidden">
				<MismatchHelp notary={result.notary} sessionId={result.verificationSessionId} />
				<div className="border-t border-[#E7EBF2] pt-4">
					<OfficialDomainNotice />
				</div>
			</div>

			<ScVerificationPageFooter officialHost={host} />

			{/* Keep the A4 print sheet available even when printing from the VIEW DOCUMENT tab */}
			{activeTab === "view" ? (
				<VerificationPrintSheet result={result} matchedByUpload={scanChannel === "upload"} />
			) : null}
		</>
	)
}
