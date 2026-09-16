"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import {
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeGatewayTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import {
	useUploadLimitPaymentRealtimeSync,
	useUploadLimitPaymentStatusQuery,
} from "@/features/document-review/api/document-review.hooks"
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
	const upgradeToastRef = React.useRef<string | null>(null)

	const isUploadLimitReturn =
		searchParams.get("uploadLimit") === "1" ||
		(searchParams.get("payment") === "return" && Boolean(searchParams.get("paymentIntentId")))

	const uploadLimitStatusQ = useUploadLimitPaymentStatusQuery({
		enabled: isUploadLimitReturn || open,
		pollWhileUnpaid: isUploadLimitReturn || open,
	})
	useUploadLimitPaymentRealtimeSync(isUploadLimitReturn || open)

	const syncUploadLimitPayment = React.useCallback(() => {
		const intentId = searchParams.get("paymentIntentId")?.trim()
		const gatewayId = readTlpeTransactionIdFromReturnUrl(
			typeof window !== "undefined" ? window.location.search : `?${searchParams.toString()}`
		)
		if (intentId && gatewayId) {
			storeTlpeGatewayTransactionId(intentId, gatewayId)
		}
		return uploadLimitStatusQ.syncFromRemote()
	}, [searchParams, uploadLimitStatusQ])

	useRefetchOnPaymentReturn(syncUploadLimitPayment, isUploadLimitReturn)
	useTlpePaymentReturnRefetch(syncUploadLimitPayment, "/book-appointments")

	React.useEffect(() => {
		if (!isUploadLimitReturn) return
		setOpen(true)
	}, [isUploadLimitReturn])

	React.useEffect(() => {
		const status = uploadLimitStatusQ.data
		if (!status?.paid || !status.paymentIntentId) return
		if (upgradeToastRef.current === status.paymentIntentId) return
		const limitMb = Math.max(status.currentLimitMb, status.targetLimitMb ?? 0)
		if (limitMb <= 15) return
		upgradeToastRef.current = status.paymentIntentId
		toast.success(`Upload limit raised to ${limitMb}MB`)
	}, [uploadLimitStatusQ.data])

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
		</span>
	)
}
