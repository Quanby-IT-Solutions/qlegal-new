"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Message01FreeIcons, Search01Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { UploadDocumentDialog } from "@/features/document-review/components/upload-document-dialog"
import {
	clearEnpClientInviteTarget,
	resolveLockedEnpFromSearchParams,
	writeEnpClientInviteTarget,
	type ResolvedLockedEnp,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { registerUploadDocumentTourHandlers } from "@/features/guided-tours/lib/upload-document-tour-bridge"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"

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
}: {
	/**
	 * The service the tab is showing.
	 *
	 * The action is the tab's own verb — "Upload a Document" under Notarizations, "Book a
	 * Consultation" under Consultations — and the dialog opens with that service already
	 * settled. Asking again inside the dialog is what made the page read as two different
	 * questions about the same thing.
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
			setOpen(true)
			const params = new URLSearchParams(searchParams.toString())
			params.delete("upload")
			const qs = params.toString()
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
		}
	}, [listenForInvite, pathname, router, searchParams])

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

	return (
		<span className={cn("inline-flex flex-wrap items-center gap-2", block && "w-full")}>
			<span
				id={tourAnchor ? tourAnchors.uploadDocument : undefined}
				className={cn("inline-flex", block && "w-full")}
			>
				{showButton ? (
					<Button onClick={() => setOpen(true)} className={cn(block && "w-full", className)}>
						<HugeiconsIcon
							icon={icon ?? (isConsultation ? Message01FreeIcons : Upload04Icon)}
							className="size-4"
						/>
						{label ?? (isConsultation ? "Book a Consultation" : "Upload a Document")}
					</Button>
				) : null}
				<UploadDocumentDialog
					open={open}
					onOpenChange={handleOpenChange}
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
			</span>
			{/*
			 * Consultations only, and a browse rather than a second "Book": the button beside it
			 * already opens the booking dialog, while this one opens the directory of
			 * professionals — lawyers *and* ENPs — to pick one first. On the notarization tab it
			 * sent people looking for a notary into the consultation list.
			 */}
			{isConsultation ? (
				<Button
					type="button"
					variant="outline"
					onClick={() => router.replace(bookAppointmentHref("find-lawyer"), { scroll: false })}
				>
					<HugeiconsIcon icon={Search01Icon} className="size-4" aria-hidden />
					Browse Professionals
				</Button>
			) : null}
		</span>
	)
}
