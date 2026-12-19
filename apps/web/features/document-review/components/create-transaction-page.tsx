"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { consumePendingTemplatePdf } from "@/features/legal-templates/lib/template-pdf-handoff"
import {
	clearEnpClientInviteTarget,
	resolveLockedEnpFromSearchParams,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"

import { CreatePageGuide } from "./create-page-guide"
import { GatedUploadDocumentDialog } from "./gated-upload-document-dialog"
import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

export function CreateTransactionPage({ embedded = false }: { embedded?: boolean } = {}) {
	const router = useRouter()
	const params = useSearchParams()
	const target = resolveLockedEnpFromSearchParams(params)
	const handoffToken = params.get("rmsHandoff")
	const rmsHandoffToken =
		handoffToken && /^qlh_[A-Za-z0-9_-]{43}$/.test(handoffToken) ? handoffToken : undefined
	const fromCancelledRaw = params.get("fromCancelled")?.trim() || ""
	const seedFromCancelledId = fromCancelledRaw && !rmsHandoffToken ? fromCancelledRaw : undefined
	const purpose =
		!embedded && !rmsHandoffToken && params.get("purpose") === "consultation"
			? "consultation"
			: "notarization"
	const [initialTemplateFile] = React.useState<File | null>(() =>
		!embedded && params.get("from") === "template" ? consumePendingTemplatePdf() : null
	)
	const [hasFiles, setHasFiles] = React.useState(false)
	const isMobile = useIsMobile()
	/** Set while on Document details: the back icon returns to upload documents instead. */
	const [backToUpload, setBackToUpload] = React.useState<(() => void) | null>(null)
	const handleBackToUploadChange = React.useCallback(
		(back: (() => void) | null) => setBackToUpload(() => back),
		[]
	)
	React.useEffect(() => {
		if (!hasFiles) return
		const warn = (event: BeforeUnloadEvent) => {
			event.preventDefault()
			event.returnValue = ""
		}
		window.addEventListener("beforeunload", warn)
		return () => window.removeEventListener("beforeunload", warn)
	}, [hasFiles])
	/** Embedded on the client dashboard: bumped to remount a fresh form instead of leaving. */
	const [formKey, setFormKey] = React.useState(0)
	const cancel = () => {
		if (!hasFiles || window.confirm("Leave this upload? Your request has not been submitted.")) {
			clearEnpClientInviteTarget()
			if (embedded) {
				setHasFiles(false)
				setBackToUpload(null)
				setFormKey(key => key + 1)
				return
			}
			router.push("/transactions")
		}
	}
	const gate = (
		<GatedUploadDocumentDialog
			key={formKey}
			open
			onOpenChange={open => {
				if (!open) cancel()
			}}
			lockedPurpose={purpose}
			renderUpload={(reverify, ensureLocationVerified) => (
				<PrincipalUploadDocumentForm
					pageLayout
					rmsHandoffToken={embedded ? undefined : rmsHandoffToken}
					seedFromCancelledId={embedded ? undefined : seedFromCancelledId}
					initialTemplateFile={embedded ? null : initialTemplateFile}
					lockedPurpose={purpose}
					lockedEnp={
						!embedded && target
							? {
									id: target.enpId,
									displayName: target.enpDisplayName,
									inviteToken: target.inviteToken,
									source: target.source,
								}
							: null
					}
					initialScheduledAtIso={embedded ? null : params.get("scheduledAt")}
					initialDurationMinutes={
						!embedded && params.has("durationMinutes")
							? Number(params.get("durationMinutes"))
							: null
					}
					lockConsultationRen={
						!embedded && purpose === "consultation" && params.get("mode") === "remote"
					}
					lockNotarizationRen={
						!embedded && purpose === "notarization" && params.get("mode") === "remote"
					}
					onHasSelectedFiles={setHasFiles}
					onCancel={cancel}
					onUploadLocationVerificationRequired={reverify}
					ensureLocationVerified={ensureLocationVerified}
					onBackToUploadChange={handleBackToUploadChange}
					onCancelledSeedApplied={
						embedded
							? undefined
							: () => {
									const next = new URLSearchParams(params.toString())
									next.delete("fromCancelled")
									const qs = next.toString()
									router.replace(
										(qs ? `/transactions/create?${qs}` : "/transactions/create") as never
									)
								}
					}
				/>
			)}
		/>
	)

	if (embedded) {
		return (
			<div className="min-w-0 [&_form>div.rounded-2xl]:rounded-xl [&_form>div.rounded-2xl]:border-0">
				{backToUpload ? (
					<div className="flex justify-end px-1 pb-1 md:hidden">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="min-h-9"
							onClick={backToUpload}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
							Back to upload documents
						</Button>
					</div>
				) : null}
				{gate}
			</div>
		)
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
						Start a notarization
					</h1>
				</div>
				<div className="flex shrink-0 items-center gap-2 max-md:[&_button]:size-11">
					{/* Mobile: the start guide sits in the header; desktop keeps it beside Cancel and Next. */}
					{isMobile ? <CreatePageGuide kind="transaction" placement="header" /> : null}
				</div>
			</header>
			{gate}
		</main>
	)
}
