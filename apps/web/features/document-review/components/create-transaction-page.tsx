"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { resolveLockedEnpFromSearchParams } from "@/features/enp-client-invite/lib/enp-client-invite-target"

import { GatedUploadDocumentDialog } from "./gated-upload-document-dialog"
import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

export function CreateTransactionPage() {
	const router = useRouter()
	const params = useSearchParams()
	const target = resolveLockedEnpFromSearchParams(params)
	const purpose = params.get("purpose") === "consultation" ? "consultation" : "notarization"
	const [hasFiles, setHasFiles] = React.useState(false)
	React.useEffect(() => {
		if (!hasFiles) return
		const warn = (event: BeforeUnloadEvent) => {
			event.preventDefault()
			event.returnValue = ""
		}
		window.addEventListener("beforeunload", warn)
		return () => window.removeEventListener("beforeunload", warn)
	}, [hasFiles])
	const cancel = () => {
		if (!hasFiles || window.confirm("Leave this upload? Your request has not been submitted."))
			router.push("/transactions")
	}
	return (
		<main className="mx-auto w-full max-w-[1900px] space-y-6">
			<header>
				<h1 className="text-2xl font-semibold">Create transaction</h1>
				<p className="text-muted-foreground mt-1">
					Upload your documents, review the preview and complete your request details.
				</p>
			</header>
			<GatedUploadDocumentDialog
				open
				onOpenChange={open => {
					if (!open) cancel()
				}}
				lockedPurpose={purpose}
				renderUpload={reverify => (
					<PrincipalUploadDocumentForm
						pageLayout
						lockedPurpose={purpose}
						lockedEnp={
							target
								? {
										id: target.enpId,
										displayName: target.enpDisplayName,
										inviteToken: target.inviteToken,
										source: target.source,
									}
								: null
						}
						initialScheduledAtIso={params.get("scheduledAt")}
						initialDurationMinutes={
							params.has("durationMinutes") ? Number(params.get("durationMinutes")) : null
						}
						lockConsultationRen={purpose === "consultation" && params.get("mode") === "remote"}
						lockNotarizationRen={purpose === "notarization" && params.get("mode") === "remote"}
						onHasSelectedFiles={setHasFiles}
						onCancel={cancel}
						onUploadLocationVerificationRequired={reverify}
					/>
				)}
			/>
		</main>
	)
}
