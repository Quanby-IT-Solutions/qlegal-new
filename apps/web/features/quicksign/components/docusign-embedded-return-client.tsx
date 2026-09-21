"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"

export const DOCUSIGN_EMBEDDED_RETURN_MESSAGE = "qlegal-docusign-embedded-return" as const

export type DocusignEmbeddedReturnMessage = {
	type: typeof DOCUSIGN_EMBEDDED_RETURN_MESSAGE
	kind: "plot" | "sign"
	projectId: string | null
	meetingId: string | null
	documentId: string | null
	/**
	 * DocuSign's own outcome. It uses the same return URL for every ending, so
	 * without this a `ttl_expired` or `decline` is indistinguishable from success.
	 */
	event: string | null
	/** True only for the events that mean the work was actually completed. */
	succeeded: boolean
}

/** Sender View: only "Send" means the envelope went out. Save/Cancel/Discard did not. */
const PLOT_SUCCESS_EVENTS = new Set(["send"])
/** Signing: only signing_complete means a signature exists. */
const SIGN_SUCCESS_EVENTS = new Set(["signing_complete"])

export function docusignReturnSucceeded(kind: "plot" | "sign", event: string | null): boolean {
	const normalized = (event ?? "").trim().toLowerCase()
	// No event at all is treated as success for backwards compatibility: the
	// configured return URL has not always carried one.
	if (!normalized) return true
	return kind === "plot" ? PLOT_SUCCESS_EVENTS.has(normalized) : SIGN_SUCCESS_EVENTS.has(normalized)
}

/**
 * Landing page after DocuSign embedded Send / Finish.
 * Posts a same-origin message to the opener IEN session tab, then tries to close.
 */
export function DocusignEmbeddedReturnClient() {
	const searchParams = useSearchParams()
	const kind = searchParams.get("kind") === "sign" ? "sign" : "plot"
	const projectId = searchParams.get("projectId")
	const meetingId = searchParams.get("meetingId")
	const documentId = searchParams.get("documentId")
	const event = searchParams.get("event")
	const succeeded = docusignReturnSucceeded(kind, event)
	const [closed, setClosed] = React.useState(false)

	React.useEffect(() => {
		const payload: DocusignEmbeddedReturnMessage = {
			type: DOCUSIGN_EMBEDDED_RETURN_MESSAGE,
			kind,
			projectId,
			meetingId,
			documentId,
			event,
			succeeded,
		}

		try {
			if (window.opener && !window.opener.closed) {
				window.opener.postMessage(payload, window.location.origin)
			}
		} catch {
			/* opener may be inaccessible */
		}

		const timer = window.setTimeout(() => {
			try {
				window.close()
				setClosed(true)
			} catch {
				setClosed(true)
			}
		}, 400)

		return () => window.clearTimeout(timer)
	}, [documentId, event, kind, meetingId, projectId, succeeded])

	return (
		<main className="bg-background text-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
			{!closed ? <Spinner className="size-6" /> : null}
			<p className="text-sm" role="status">
				{succeeded
					? kind === "plot"
						? "Plotting finished in DocuSign. Returning to IEN Session..."
						: "Signing finished in DocuSign. Returning to IEN Session..."
					: kind === "plot"
						? "DocuSign closed without sending the document. Returning to IEN Session..."
						: "DocuSign closed without recording a signature. You can try signing again. Returning..."}
			</p>
			<p className="text-muted-foreground text-xs">
				If this tab does not close,{" "}
				<Link href="/ien-session" className="text-primary underline underline-offset-2">
					go back to IEN Session
				</Link>
				.
			</p>
		</main>
	)
}
