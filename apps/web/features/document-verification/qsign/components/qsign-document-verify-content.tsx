"use client"

import * as React from "react"

import type { DocumentVerificationResult, VerifierCodeVerifyResult } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import { QsignViewDocumentOptions, type ViewDocumentOption } from "./qsign-view-document-options"
import { VerificationStatusHero } from "./verification-ui"

type Phase =
	| { kind: "checking" }
	| { kind: "error"; message: string; rateLimited: boolean }
	| { kind: "done"; result: DocumentVerificationResult }

/**
 * The gated record under the public card: signed-in party cookie / legacy password (full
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
 * Tier 1: scanning or typing the code shows VERIFIED and the public notarial record with
 * no password, and logs a verification session. Below it, while the principal's view
 * setting allows it, Tier 2 lets a verifier open the sealed PDF with an email one-time
 * code. Signed-in parties and the ENP (`?via=enb`) open the full record via session cookie.
 * Legacy packages that still have a verification-page password keep that unlock path.
 */
export function QsignDocumentVerifyContent({
	code,
	channel,
	scanChannel,
}: QsignDocumentVerifyContentProps) {
	const [phase, setPhase] = React.useState<Phase>({ kind: "checking" })
	const [full, setFull] = React.useState<FullRecord>({ kind: "closed" })
	/** Bumped only by the user's "Try again": never retried automatically. */
	const [attempt, setAttempt] = React.useState(0)
	/** The option a closed panel came from, so focus returns to its button. */
	const [returnFocusTo, setReturnFocusTo] = React.useState<ViewDocumentOption | null>(null)
	const panelRef = React.useRef<HTMLDivElement>(null)
	/** Set by user-driven panel changes only, so the page never steals focus on load. */
	const moveFocus = React.useRef(false)

	React.useEffect(() => {
		let cancelled = false
		setPhase({ kind: "checking" })
		setFull({ kind: "closed" })
		void fetchPublicVerification(code, scanChannel).then(
			result => {
				if (cancelled) return
				setPhase({ kind: "done", result })
				if (result.status !== "verified") return
				const token = readStoredAccessToken(result.verificationCode)
				if (token) {
					setFull({ kind: "open", token })
					return
				}
				// Signed-in ENP/party: open with cookie auth (no password token).
				if (result.fullDocumentView.viewerIsParty) {
					setFull({ kind: "open", token: null })
					return
				}
				// ENB without a party session: legacy password gate only when one exists.
				if (channel === "enb" && result.hasDocumentPassword !== false) {
					setFull({ kind: "locked" })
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
	}, [])

	const backToOptions = React.useCallback((from: ViewDocumentOption) => {
		setReturnFocusTo(from)
		setFull({ kind: "closed" })
	}, [])

	// A panel just opened: move focus into it (its heading), unless something inside it
	// (e.g. an autofocused input) already has focus.
	React.useEffect(() => {
		if (!moveFocus.current || full.kind === "closed") return
		moveFocus.current = false
		const panel = panelRef.current
		if (!panel || panel.contains(document.activeElement)) return
		;(panel.querySelector<HTMLElement>("[data-panel-heading]") ?? panel).focus()
	}, [full.kind])

	if (phase.kind === "checking") {
		return (
			<div className="mx-auto w-full max-w-3xl" aria-busy="true">
				<p role="status" className="sr-only">
					Checking the document…
				</p>
				<Skeleton className="h-96 w-full rounded-xl" />
			</div>
		)
	}
	if (phase.kind === "error") {
		if (phase.rateLimited) {
			// Its own state, and no retry button: another attempt now would be refused again.
			return (
				<VerificationStatusHero
					status="rate_limited"
					title="Too many verification attempts"
					className="mx-auto w-full max-w-2xl"
				>
					<p>{phase.message}</p>
					<p>
						This is a temporary limit on your network, not a problem with the document. Wait a few
						minutes, then reload this page.
					</p>
				</VerificationStatusHero>
			)
		}
		return (
			<VerificationStatusHero
				status="error"
				title="Verification is unavailable"
				className="mx-auto w-full max-w-2xl"
			>
				<p>{phase.message}</p>
				<p>This does not mean the document is invalid. We could not complete the check.</p>
				<div>
					<Button
						type="button"
						variant="outline"
						className="w-full sm:w-auto"
						onClick={() => setAttempt(value => value + 1)}
					>
						Try again
					</Button>
				</div>
			</VerificationStatusHero>
		)
	}
	if (phase.result.status === "not_found") {
		return <QsignVerificationNotFound result={phase.result} />
	}

	const result = phase.result
	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
			<div className="mx-auto w-full max-w-3xl">
				<QsignPublicVerification result={result} matchedByUpload={scanChannel === "upload"} />
			</div>
			<div ref={panelRef} tabIndex={-1} className="outline-none print:hidden">
				{full.kind === "closed" ? (
					<div className="mx-auto w-full max-w-3xl">
						<QsignViewDocumentOptions
							view={result.fullDocumentView}
							hasDocumentPassword={result.hasDocumentPassword !== false}
							onRequestCode={() => openPanel({ kind: "code" })}
							onUsePassword={() => openPanel({ kind: "locked" })}
							returnFocusTo={returnFocusTo}
						/>
					</div>
				) : full.kind === "code" ? (
					<QsignVerifierCodeFlow
						code={result.verificationCode}
						verificationSessionId={result.verificationSessionId}
						channel={scanChannel}
						onVerified={verifiedCode => openPanel({ kind: "verifier", verified: verifiedCode })}
						onCancel={() => backToOptions("code")}
						onUsePassword={
							result.hasDocumentPassword !== false
								? () => openPanel({ kind: "locked" })
								: undefined
						}
					/>
				) : full.kind === "verifier" ? (
					<QsignVerifierDocumentView
						verified={full.verified}
						title={result.document.title}
						channel={channel}
						onClose={() => backToOptions("code")}
					/>
				) : full.kind === "locked" ? (
					<DocumentPasswordCard
						code={result.verificationCode}
						channel={channel}
						onUnlocked={(token, password) => openPanel({ kind: "open", token, password })}
						onBack={() => backToOptions("password")}
						verificationSessionId={result.verificationSessionId}
						scanChannel={scanChannel}
					/>
				) : (
					<QsignDocumentVerification
						key={full.token ?? "party-session"}
						code={result.verificationCode}
						token={full.token}
						password={full.password}
						channel={channel}
						onLocked={relock}
					/>
				)}
			</div>
		</div>
	)
}
