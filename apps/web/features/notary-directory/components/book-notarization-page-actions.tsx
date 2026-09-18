"use client"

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
