"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"

import { openCtcLetterPdf } from "../api/document-review.hooks"

/** Opens a Certified True Copy request's official Approval or Denial letter (RON-125). */
export function CtcLetterButton({ requestId, label }: { requestId: string; label: string }) {
	const [busy, setBusy] = React.useState(false)
	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			disabled={busy}
			onClick={async () => {
				setBusy(true)
				try {
					await openCtcLetterPdf({ id: requestId })
				} catch (e) {
					toast.error(e instanceof Error ? e.message : "Could not open the letter")
				} finally {
					setBusy(false)
				}
			}}
		>
			{label}
		</Button>
	)
}
