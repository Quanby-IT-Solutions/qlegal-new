"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"

/** Shared across providers despite the name — DocuSign's return page and AdobeSignEmbeddedReturnClient both post this. */
export const DOCUSIGN_EMBEDDED_RETURN_MESSAGE = "qlegal-docusign-embedded-return" as const

export type DocusignEmbeddedReturnMessage = {
	type: typeof DOCUSIGN_EMBEDDED_RETURN_MESSAGE
	kind: "plot" | "sign"
	projectId: string | null
	meetingId: string | null
	documentId: string | null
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
	const [closed, setClosed] = React.useState(false)

	React.useEffect(() => {
		const payload: DocusignEmbeddedReturnMessage = {
			type: DOCUSIGN_EMBEDDED_RETURN_MESSAGE,
			kind,
			projectId,
			meetingId,
			documentId,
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
	}, [documentId, kind, meetingId, projectId])

	return (
		<main className="bg-background text-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
			{!closed ? <Spinner className="size-6" /> : null}
			<p className="text-sm" role="status">
				{kind === "plot"
					? "Plotting finished in DocuSign. Returning to IEN Session..."
					: "Signing finished in DocuSign. Returning to IEN Session..."}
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
