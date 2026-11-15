"use client"

import * as React from "react"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationResult, VerifierCodeVerifyResult } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Skeleton } from "@/core/components/ui/skeleton"

import {
	clearAccessToken,
	readStoredAccessToken,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import {
	fetchPublicVerification,
	type VerificationScanChannel,
} from "../lib/document-verification-client"
import { DocumentPasswordCard } from "./document-password-card"
import { QsignDocumentVerification } from "./qsign-document-verification"
import { QsignVerifierCodeFlow } from "./qsign-verifier-code-flow"
import { QsignVerifierDocumentView } from "./qsign-verifier-document-view"
import {
	QsignFullRecordPrompt,
	QsignPublicVerification,
	QsignVerificationNotFound,
} from "./qsign-public-verification"

type Phase =
	| { kind: "checking" }
	| { kind: "error"; message: string }
	| { kind: "done"; result: DocumentVerificationResult }

/**
 * The gated record under the public card: the document password (full record) or the
 * Tier 2 email code (sealed PDF only, labelled with the verified email and session).
 */
type FullRecord =
	| { kind: "closed" }
	| { kind: "locked" }
	| { kind: "open"; token: string; password?: string }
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
 * code. The parties (and the ENP from the notarial book, `?via=enb`) keep opening the full
 * document, history, signers and certificate with the document password, whatever the setting.
 */
export function QsignDocumentVerifyContent({
	code,
	channel,
	scanChannel,
}: QsignDocumentVerifyContentProps) {
	const [phase, setPhase] = React.useState<Phase>({ kind: "checking" })
	const [full, setFull] = React.useState<FullRecord>({ kind: "closed" })

	React.useEffect(() => {
		let cancelled = false
		setPhase({ kind: "checking" })
		setFull({ kind: "closed" })
		void fetchPublicVerification(code, scanChannel).then(
			result => {
				if (cancelled) return
				setPhase({ kind: "done", result })
				if (result.status !== "verified") return
				// The password path (and a stored unlock token) works whatever the view setting.
				const token = readStoredAccessToken(result.verificationCode)
				if (token) setFull({ kind: "open", token })
				else if (channel === "enb") setFull({ kind: "locked" })
			},
			error => {
				if (cancelled) return
				setPhase({
					kind: "error",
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
		// One logged verification session per page load and code.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code])

	const verified = phase.kind === "done" && phase.result.status === "verified" ? phase.result : null

	const relock = React.useCallback(() => {
		if (verified) clearAccessToken(verified.verificationCode)
		setFull(prev => (prev.kind === "open" ? { kind: "locked" } : prev))
	}, [verified])

	if (phase.kind === "checking") {
		return <Skeleton className="mx-auto h-96 w-full max-w-3xl rounded-xl" />
	}
	if (phase.kind === "error") {
		return (
			<Alert variant="destructive" className="mx-auto max-w-xl">
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
				<AlertTitle>Verification is unavailable</AlertTitle>
				<AlertDescription>{phase.message}</AlertDescription>
			</Alert>
		)
	}
	if (phase.result.status === "not_found") {
		return <QsignVerificationNotFound result={phase.result} />
	}

	const result = phase.result
	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
			<div className="mx-auto w-full max-w-3xl">
				<QsignPublicVerification result={result} />
			</div>
			<div className="print:hidden">
				{full.kind === "closed" ? (
					<div className="mx-auto w-full max-w-3xl">
						<QsignFullRecordPrompt
							view={result.fullDocumentView}
							onOpen={() => setFull({ kind: "locked" })}
							onRequestCode={() => setFull({ kind: "code" })}
						/>
					</div>
				) : full.kind === "code" ? (
					<QsignVerifierCodeFlow
						code={result.verificationCode}
						verificationSessionId={result.verificationSessionId}
						channel={scanChannel}
						onVerified={verified => setFull({ kind: "verifier", verified })}
						onCancel={() => setFull({ kind: "closed" })}
						onUsePassword={() => setFull({ kind: "locked" })}
					/>
				) : full.kind === "verifier" ? (
					<QsignVerifierDocumentView
						verified={full.verified}
						title={result.document.title}
						channel={channel}
						onClose={() => setFull({ kind: "closed" })}
					/>
				) : full.kind === "locked" ? (
					<DocumentPasswordCard
						code={result.verificationCode}
						channel={channel}
						onUnlocked={(token, password) => setFull({ kind: "open", token, password })}
					/>
				) : (
					<QsignDocumentVerification
						key={full.token}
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
