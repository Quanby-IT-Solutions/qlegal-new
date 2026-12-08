"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Message01FreeIcons, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { GatedUploadDocumentDialog } from "@/features/document-review/components/gated-upload-document-dialog"
import {
	clearEnpClientInviteTarget,
	resolveLockedEnpFromSearchParams,
	writeEnpClientInviteTarget,
	type ResolvedLockedEnp,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { registerUploadDocumentTourHandlers } from "@/features/guided-tours/lib/upload-document-tour-bridge"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"

/** Runs the same action as the page button, for a caller that shows its own trigger. */
export type BookNotarizationPageActionsHandle = { activate: () => void }

export function BookNotarizationPageActions({
	purpose = "notarization",
	label,
	icon,
	lockNotarizationRen: lockRen = false,
	listenForInvite = true,
	tourAnchor = true,
	block = false,
	className,
	showButton = true,
	actionRef,
}: {
	/**
	 * The service the tab is showing.
	 *
	 * The action is the tab's own verb — "Upload a Document" under Notarizations, "Book a
	 * Consultation" under Consultations. Upload opens the dialog with the service already
	 * settled; Book a Consultation opens the professional directory instead, because a
	 * consultation is always booked directly with a chosen lawyer — never sent to the shared
	 * pool the way an unassigned upload is. The dialog here only opens for a consultation via
	 * the directory handoff (`upload=1` with a locked lawyer).
	 */
	purpose?: "notarization" | "consultation"
	label?: string
	icon?: typeof Upload04Icon
	/** Open the dialog already locked to a remote notarization. */
	lockNotarizationRen?: boolean
	/** Header action owns invite links and the upload tour. Extra buttons on the page stay quiet. */
	listenForInvite?: boolean
	tourAnchor?: boolean
	/** Stretch the button to the width of its card. */
	block?: boolean
	className?: string
	/** Keep the upload dialog mounted for a directory handoff without a second button. */
	showButton?: boolean
	/** Lets a caller with its own trigger (the ENP mobile upload sheet) run this action. */
	actionRef?: React.Ref<BookNotarizationPageActionsHandle>
}) {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [open, setOpen] = React.useState(false)
	const [lockedEnp, setLockedEnp] = React.useState<ResolvedLockedEnp | null>(null)
	const autoOpenedRef = React.useRef(false)

	React.useEffect(() => {
		if (!listenForInvite) return
		return registerUploadDocumentTourHandlers({
			open: () => setOpen(true),
			close: () => setOpen(false),
		})
	}, [listenForInvite])

	React.useEffect(() => {
		if (!listenForInvite) return

		// `autoOpenedRef` only guards Strict Mode double-firing for one `upload=1` URL.
		// Once that flag is gone (after open or after dismiss), the next Find a Notary /
		// Find a Lawyer continue must be allowed to open again without a full page refresh.
		const shouldAutoOpen = searchParams.get("upload") === "1"
		if (!shouldAutoOpen) {
			autoOpenedRef.current = false
		}

		const target = resolveLockedEnpFromSearchParams(searchParams)
		if (!target) return

		setLockedEnp(target)
		writeEnpClientInviteTarget(target)

		if (shouldAutoOpen && !autoOpenedRef.current) {
			autoOpenedRef.current = true
			// `upload=1` and the ENP params stay until the gate passes or the user dismisses, so a
			// reload during the location check re-runs the gate with the notary still locked.
			setOpen(true)
		}
	}, [listenForInvite, searchParams])

	// The upload dialog is now actually open (the location gate passed, or none applied).
	// From here `upload=1` is spent; the ENP params stay for the dialog.
	const handleDialogOpened = React.useCallback(() => {
		const params = new URLSearchParams(searchParams.toString())
		if (pathname === "/transactions") {
			params.delete("upload")
			params.set(
				"purpose",
				searchParams.get("purpose") === "consultation" ? "consultation" : purpose
			)
			if (lockRen) params.set("mode", "remote")
			router.push(`/transactions/create?${params.toString()}`)
			return
		}
		if (!params.has("upload")) return
		params.delete("upload")
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}, [pathname, router, searchParams, purpose, lockRen])

	// Navigate first; only the create page owns location verification.
	React.useEffect(() => {
		if (open && pathname === "/transactions") {
			setOpen(false)
			handleDialogOpened()
		}
	}, [open, pathname, handleDialogOpened])

	function handleOpenChange(next: boolean) {
		setOpen(next)
		if (!next) {
			autoOpenedRef.current = false
			clearEnpClientInviteTarget()
			setLockedEnp(null)
			const params = new URLSearchParams(searchParams.toString())
			if (
				params.has("enpId") ||
				params.has("enpName") ||
				params.has("enpInviteToken") ||
				params.has("upload") ||
				params.has("scheduledAt") ||
				params.has("purpose") ||
				params.has("mode") ||
				params.has("durationMinutes")
			) {
				params.delete("enpId")
				params.delete("enpName")
				params.delete("enpInviteToken")
				params.delete("upload")
				params.delete("scheduledAt")
				params.delete("purpose")
				params.delete("mode")
				params.delete("durationMinutes")
				const qs = params.toString()
				router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
			}
		}
	}

	const urlPurpose = searchParams.get("purpose")
	const handoffPurpose =
		listenForInvite && (urlPurpose === "consultation" || urlPurpose === "notarization")
			? urlPurpose
			: purpose
	const isConsultation = purpose === "consultation"
	const lockConsultationRen =
		searchParams.get("purpose") === "consultation" && searchParams.get("mode") === "remote"
	const lockNotarizationRen =
		lockRen ||
		(searchParams.get("purpose") === "notarization" && searchParams.get("mode") === "remote")
	const durationParam = Number(searchParams.get("durationMinutes"))
	const initialDurationMinutes = Number.isFinite(durationParam) ? durationParam : null

	function activate() {
		if (isConsultation) {
			router.replace(bookAppointmentHref("find-lawyer"), { scroll: false })
			return
		}
		// Plain Upload must not reuse a leftover invite/directory lock.
		const hasUrlLock = Boolean(
			searchParams.get("enpId")?.trim() && searchParams.get("enpName")?.trim()
		)
		if (!hasUrlLock) {
			clearEnpClientInviteTarget()
			setLockedEnp(null)
		}
		if (pathname === "/transactions") handleDialogOpened()
		else setOpen(true)
	}

	React.useImperativeHandle(actionRef, () => ({ activate }))

	return (
		<span className={cn("inline-flex flex-wrap items-center gap-2", block && "w-full")}>
			<span
				id={tourAnchor ? tourAnchors.uploadDocument : undefined}
				className={cn("inline-flex", block && "w-full")}
			>
				{showButton ? (
					<Button onClick={activate} className={cn(block && "w-full", className)}>
						<HugeiconsIcon
							icon={icon ?? (isConsultation ? Message01FreeIcons : Upload04Icon)}
							className="size-4"
						/>
						{label ?? (isConsultation ? "Book a Consultation" : "Upload a Document")}
					</Button>
				) : null}
				{pathname !== "/transactions" && (
					<GatedUploadDocumentDialog
						open={open}
						onOpenChange={handleOpenChange}
						onDialogOpened={handleDialogOpened}
						lockedEnp={
							lockedEnp
								? {
										id: lockedEnp.enpId,
										displayName: lockedEnp.enpDisplayName,
										inviteToken: lockedEnp.inviteToken,
										source: lockedEnp.source,
									}
								: null
						}
						initialScheduledAtIso={searchParams.get("scheduledAt")}
						lockConsultationRen={lockConsultationRen}
						lockedPurpose={handoffPurpose}
						lockNotarizationRen={lockNotarizationRen}
						initialDurationMinutes={initialDurationMinutes}
					/>
				)}
			</span>
		</span>
	)
}
