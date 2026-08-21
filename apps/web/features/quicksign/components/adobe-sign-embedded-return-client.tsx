"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"

import {
	DOCUSIGN_EMBEDDED_RETURN_MESSAGE,
	type DocusignEmbeddedReturnMessage,
} from "./docusign-embedded-return-client"

/**
 * Landing page after Adobe Sign's postSignOption redirect (sign step only —
 * the Authoring/plot view has no redirect mechanism, see AdobeSignService.
 * createEmbeddedAuthoringView). Posts the same message shape DocuSign's
 * return page uses, so the existing opener-side listeners handle both.
 */
export function AdobeSignEmbeddedReturnClient() {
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
				Signing finished in Adobe Sign. Returning to QuickSign…
			</p>
			<p className="text-muted-foreground text-xs">
				If this tab does not close,{" "}
				<Link href="/quicksign" className="text-primary underline underline-offset-2">
					go back to QuickSign
				</Link>
				.
			</p>
		</main>
	)
}
