"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerifierCodeVerifyResult } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"

import { DocumentAccessError, type DocumentAccessChannel } from "../lib/document-access-client"
import { formatManilaDateTime } from "../lib/format"
import { QsignDocumentTab } from "./qsign-document-tab"

interface QsignVerifierDocumentViewProps {
	verified: VerifierCodeVerifyResult
	title: string
	channel: DocumentAccessChannel
	onClose: () => void
}

const WATERMARK_TILES = 24

/**
 * The sealed PDF for a verifier who passed the email code, labelled on screen with the
 * verified email and the verification session id (a banner plus a faint watermark over the
 * viewer; the PDF bytes themselves are never changed).
 */
export function QsignVerifierDocumentView({
	verified,
	title,
	channel,
	onClose,
}: QsignVerifierDocumentViewProps) {
	const label = `${verified.verifierEmail} · ${verified.verificationSessionId}`
	const [ended, setEnded] = React.useState<string | null>(null)

	const onAccessError = React.useCallback((error: unknown) => {
		if (error instanceof DocumentAccessError) {
			if (error.code === "VERIFIER_VIEW_DISABLED") {
				setEnded(error.message)
				return error.message
			}
			if (error.status === 401 || error.status === 403) {
				const message =
					"This view has ended. Enter your code again (it stays valid for 72 hours) to reopen the document."
				setEnded(message)
				return message
			}
		}
		return error instanceof Error && error.message
			? error.message
			: "We could not load the sealed PDF."
	}, [])

	return (
		<div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
			<Alert>
				<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />
				<AlertDescription className="flex flex-wrap items-center justify-between gap-2">
					<span>
						Viewing as <strong className="text-foreground">{verified.verifierEmail}</strong> ·
						Verification session{" "}
						<span className="text-foreground font-mono">{verified.verificationSessionId}</span> ·
						until {formatManilaDateTime(verified.expiresAt)}
					</span>
					<Button type="button" size="sm" variant="ghost" onClick={onClose}>
						Close
					</Button>
				</AlertDescription>
			</Alert>
			{ended ? null : (
				<div className="relative">
					<QsignDocumentTab
						code={verified.verificationCode}
						token={verified.token}
						channel={channel}
						summary={{ title, verificationCode: verified.verificationCode }}
						onAccessError={onAccessError}
						viewOnly
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute inset-x-0 bottom-0 top-10 grid select-none grid-cols-2 content-around overflow-hidden rounded-xl sm:grid-cols-3"
					>
						{Array.from({ length: WATERMARK_TILES }, (_, index) => (
							<span
								key={index}
								className="text-foreground/10 -rotate-[24deg] truncate py-6 text-center font-mono text-xs"
							>
								{label}
							</span>
						))}
					</div>
				</div>
			)}
			{ended ? (
				<Alert variant="destructive">
					<AlertDescription>{ended}</AlertDescription>
				</Alert>
			) : null}
		</div>
	)
}
