"use client"

import * as React from "react"
import Link from "next/link"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { buttonVariants } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"

import {
	clearAccessToken,
	DocumentAccessError,
	lookupDocumentAccess,
	readStoredAccessToken,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { DocumentPasswordCard } from "./document-password-card"
import { QsignDocumentVerification } from "./qsign-document-verification"

type Phase =
	| { kind: "checking" }
	| { kind: "missing" }
	| { kind: "error"; message: string }
	| { kind: "locked"; code: string }
	| { kind: "open"; code: string; token: string; password?: string }

interface QsignDocumentVerifyContentProps {
	code: string
	channel: DocumentAccessChannel
}

/**
 * `/verify/document/{code}`: password first, then our verification page. Reached from
 * the QR / link on the sealed PDF (guests) and from ENB View (`?via=enb`).
 */
export function QsignDocumentVerifyContent({ code, channel }: QsignDocumentVerifyContentProps) {
	const [phase, setPhase] = React.useState<Phase>({ kind: "checking" })

	React.useEffect(() => {
		let cancelled = false
		setPhase({ kind: "checking" })
		void lookupDocumentAccess(code).then(
			result => {
				if (cancelled) return
				const display = result.verificationCode
				const token = readStoredAccessToken(display)
				setPhase(token ? { kind: "open", code: display, token } : { kind: "locked", code: display })
			},
			error => {
				if (cancelled) return
				if (error instanceof DocumentAccessError && error.status === 404) {
					setPhase({ kind: "missing" })
					return
				}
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
	}, [code])

	const relock = React.useCallback(() => {
		setPhase(prev => {
			if (prev.kind !== "open") return prev
			clearAccessToken(prev.code)
			return { kind: "locked", code: prev.code }
		})
	}, [])

	switch (phase.kind) {
		case "checking":
			return <Skeleton className="mx-auto h-72 w-full max-w-md rounded-xl" />
		case "missing":
			return (
				<Alert className="mx-auto max-w-xl">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>No sealed document for this code</AlertTitle>
					<AlertDescription>
						<p>
							Check the code on the QR label of the notarized document (it looks like{" "}
							<span className="font-mono">QS-XXXXX-XXXXX</span>) and try again.
						</p>
						<Link
							href="/verify/document"
							className={buttonVariants({ variant: "outline", size: "sm", className: "mt-3" })}
						>
							Verify another document
						</Link>
					</AlertDescription>
				</Alert>
			)
		case "error":
			return (
				<Alert variant="destructive" className="mx-auto max-w-xl">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Verification is unavailable</AlertTitle>
					<AlertDescription>{phase.message}</AlertDescription>
				</Alert>
			)
		case "locked":
			return (
				<DocumentPasswordCard
					code={phase.code}
					channel={channel}
					onUnlocked={(token, password) =>
						setPhase({ kind: "open", code: phase.code, token, password })
					}
				/>
			)
		case "open":
			return (
				<QsignDocumentVerification
					key={phase.token}
					code={phase.code}
					token={phase.token}
					password={phase.password}
					channel={channel}
					onLocked={relock}
				/>
			)
	}
}
