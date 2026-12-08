"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	PageNoticeButton,
	showPhNoticeOnFirstCreateVisit,
} from "@/core/components/enotarization-ph-notice"
import { Button } from "@/core/components/ui/button"
import { useIsMobile } from "@/core/hooks/use-mobile"
import {
	clearEnpClientInviteTarget,
	resolveLockedEnpFromSearchParams,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"

import { CreatePageGuide } from "./create-page-guide"
import { EnpUploadForClientDialog } from "./enp-upload-for-client-dialog"
import { GatedUploadDocumentDialog } from "./gated-upload-document-dialog"
import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

export function CreateTransactionPage() {
	const params = useSearchParams()
	if (params.get("uploadFor") === "client") {
		return (
			<main className="mx-auto flex min-h-0 w-full max-w-[1900px] flex-1 flex-col gap-6">
				<header className="flex items-start justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-xl font-semibold sm:text-2xl">Upload for client</h1>
						<p className="text-muted-foreground mt-1 text-sm leading-relaxed sm:text-base">
							Upload your client’s documents, complete the document details and send the quote.
						</p>
					</div>
					<PageNoticeButton />
				</header>
				<EnpUploadForClientDialog
					rmsHandoffToken={params.get("rmsHandoff") || undefined}
					pageLayout
					returnTo="/transactions"
				/>
			</main>
		)
	}
	return <CreatePersonalTransactionPage />
}

function CreatePersonalTransactionPage() {
	const router = useRouter()
	const params = useSearchParams()
	const target = resolveLockedEnpFromSearchParams(params)
	const handoffToken = params.get("rmsHandoff")
	const rmsHandoffToken =
		handoffToken && /^qlh_[A-Za-z0-9_-]{43}$/.test(handoffToken) ? handoffToken : undefined
	const purpose =
		!rmsHandoffToken && params.get("purpose") === "consultation" ? "consultation" : "notarization"
	const [hasFiles, setHasFiles] = React.useState(false)
	const isMobile = useIsMobile()
	/** Set while on Document details: the back icon returns to upload documents instead. */
	const [backToUpload, setBackToUpload] = React.useState<(() => void) | null>(null)
	const handleBackToUploadChange = React.useCallback(
		(back: (() => void) | null) => setBackToUpload(() => back),
		[]
	)
	React.useEffect(() => {
		showPhNoticeOnFirstCreateVisit()
	}, [])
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
		if (!hasFiles || window.confirm("Leave this upload? Your request has not been submitted.")) {
			clearEnpClientInviteTarget()
			router.push("/transactions")
		}
	}
	return (
		<main className="mx-auto w-full max-w-[1900px] space-y-6">
			<header className="flex items-start justify-between gap-3 max-md:items-center">
				<div className="min-w-0 max-md:flex max-md:items-center max-md:gap-1">
					{/*
					 * Mobile: Cancel is a back icon beside the title (the bottom row only has Next).
					 * On Document details it goes back to the upload documents step instead.
					 */}
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="-ml-2.5 size-11 shrink-0 md:hidden"
						aria-label={backToUpload ? "Back to upload documents" : "Cancel"}
						onClick={backToUpload ?? cancel}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" aria-hidden />
					</Button>
					<h1
						id="create-transaction-heading"
						tabIndex={-1}
						className="scroll-mt-24 text-xl font-semibold outline-none sm:text-2xl"
					>
						Create transaction
					</h1>
					<p className="text-muted-foreground mt-1 text-sm leading-relaxed max-md:hidden sm:text-base">
						Upload your documents, review the preview and complete your request details.
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-2 max-md:[&_button]:size-11">
					<PageNoticeButton />
					{/* Mobile: the start guide sits in the header; desktop keeps it beside Cancel and Next. */}
					{isMobile ? <CreatePageGuide kind="transaction" placement="header" /> : null}
				</div>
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
						rmsHandoffToken={rmsHandoffToken}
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
						onBackToUploadChange={handleBackToUploadChange}
					/>
				)}
			/>
		</main>
	)
}
