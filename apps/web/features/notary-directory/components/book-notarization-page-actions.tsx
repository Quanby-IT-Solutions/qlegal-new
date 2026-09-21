"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { UploadDocumentDialog } from "@/features/document-review/components/upload-document-dialog"
import {
	clearEnpClientInviteTarget,
	resolveLockedEnpFromSearchParams,
	writeEnpClientInviteTarget,
	type EnpClientInviteTarget,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { registerUploadDocumentTourHandlers } from "@/features/guided-tours/lib/upload-document-tour-bridge"

export function BookNotarizationPageActions() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [open, setOpen] = React.useState(false)
	const [lockedEnp, setLockedEnp] = React.useState<EnpClientInviteTarget | null>(null)
	const autoOpenedRef = React.useRef(false)

	React.useEffect(() => {
		return registerUploadDocumentTourHandlers({
			open: () => setOpen(true),
			close: () => setOpen(false),
		})
	}, [])

	React.useEffect(() => {
		const target = resolveLockedEnpFromSearchParams(searchParams)
		if (!target) return

		setLockedEnp(target)
		writeEnpClientInviteTarget(target)

		if (searchParams.get("upload") === "1" && !autoOpenedRef.current) {
			autoOpenedRef.current = true
			setOpen(true)
			const params = new URLSearchParams(searchParams.toString())
			params.delete("upload")
			const qs = params.toString()
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
		}
	}, [pathname, router, searchParams])

	function handleOpenChange(next: boolean) {
		setOpen(next)
		if (!next) {
			clearEnpClientInviteTarget()
			setLockedEnp(null)
			const params = new URLSearchParams(searchParams.toString())
			if (params.has("enpId") || params.has("enpName") || params.has("upload")) {
				params.delete("enpId")
				params.delete("enpName")
				params.delete("upload")
				const qs = params.toString()
				router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
			}
		}
	}

	return (
		<span id={tourAnchors.uploadDocument} className="inline-flex">
			<Button onClick={() => setOpen(true)}>
				<HugeiconsIcon icon={Upload04Icon} className="size-4" />
				Upload a Document
			</Button>
			<UploadDocumentDialog
				open={open}
				onOpenChange={handleOpenChange}
				lockedEnp={
					lockedEnp ? { id: lockedEnp.enpId, displayName: lockedEnp.enpDisplayName } : null
				}
			/>
import { useRouter } from "next/navigation"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { UploadDocumentDialogTrigger } from "@/features/document-review/components/upload-document-dialog"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"

export function BookNotarizationPageActions() {
	const router = useRouter()

	return (
		<span className="inline-flex flex-wrap items-center gap-2">
			<span id={tourAnchors.uploadDocument} className="inline-flex">
				<UploadDocumentDialogTrigger />
			</span>
			<Button
				type="button"
				variant="outline"
				onClick={() => router.replace(bookAppointmentHref("find-notary"), { scroll: false })}
			>
				<HugeiconsIcon icon={Search01Icon} className="size-4" aria-hidden />
				Find a Notary
			</Button>
		</span>
	)
}
