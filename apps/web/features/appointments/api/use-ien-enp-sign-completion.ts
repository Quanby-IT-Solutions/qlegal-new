"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500

export function ienEnpSignPendingStorageKey(meetingId: string, documentId: string) {
	return `qlegal:ien-enp-sign-pending:${meetingId}:${documentId}`
}

export function useIenEnpSignCompletion(
	meetingId: string | null | undefined,
	documentId: string | null | undefined
) {
	const queryClient = useQueryClient()

	const [signConfirmOpen, setSignConfirmOpenState] = React.useState(false)
	const setSignConfirmOpen = React.useCallback((open: boolean) => {
		setSignConfirmOpenState(open)
		if (!open) signMarkTriggeredRef.current = false
	}, [])
	const [isConfirmingSign, setIsConfirmingSign] = React.useState(false)
	const [localEnpSigned, setLocalEnpSigned] = React.useState(false)

	const signMarkTriggeredRef = React.useRef(false)
	const signListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const signPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const signPopupWindowRef = React.useRef<Window | null>(null)
	const signPopupOpenedAtRef = React.useRef(0)

	const clearSignWatchers = React.useCallback(() => {
		if (signPollIntervalRef.current) {
			clearInterval(signPollIntervalRef.current)
			signPollIntervalRef.current = null
		}
		signListenersCleanupRef.current?.()
		signListenersCleanupRef.current = null
		signPopupWindowRef.current = null
	}, [])

	React.useEffect(() => {
		return () => clearSignWatchers()
	}, [clearSignWatchers])

	const refetchDocumentSigners = React.useCallback(async () => {
		if (!meetingId || !documentId) return
		await queryClient.invalidateQueries({
			queryKey: api.session.listMeetingDocumentSigners.key({
				input: { meetingId, documentId },
			}),
		})
		await queryClient.invalidateQueries({
			queryKey: api.session.listMeetingDocumentSignerAssignments.key({
				input: { meetingId, documentId },
			}),
		})
	}, [documentId, meetingId, queryClient])

	const tryOpenSignConfirmDialog = React.useCallback(() => {
		if (signMarkTriggeredRef.current) return
		if (!meetingId || !documentId) return

		const elapsed = Date.now() - signPopupOpenedAtRef.current
		if (elapsed < POPUP_MIN_OPEN_MS) return

		const win = signPopupWindowRef.current
		if (win && !win.closed) return

		signMarkTriggeredRef.current = true
		clearSignWatchers()
		setSignConfirmOpen(true)
	}, [clearSignWatchers, documentId, meetingId])

	const openEnpSigningTab = React.useCallback(
		(signUrl: string) => {
			if (!meetingId || !documentId || !signUrl.trim()) return

			clearSignWatchers()
			signMarkTriggeredRef.current = false

			const tab = openDoconchainTab(signUrl)
			if (!tab) {
				toast.error(
					"Could not open signing. Allow pop-ups for this site, then try Sign as notary again."
				)
				return
			}

			sessionStorage.setItem(ienEnpSignPendingStorageKey(meetingId, documentId), String(Date.now()))

			signPopupWindowRef.current = tab
			signPopupOpenedAtRef.current = Date.now()

			const onSignTabMaybeClosed = () => tryOpenSignConfirmDialog()
			signPollIntervalRef.current = setInterval(onSignTabMaybeClosed, POLL_MS)

			const onFocus = () => onSignTabMaybeClosed()
			const onVisibility = () => {
				if (document.visibilityState === "visible") onSignTabMaybeClosed()
			}
			window.addEventListener("focus", onFocus)
			document.addEventListener("visibilitychange", onVisibility)
			signListenersCleanupRef.current = () => {
				window.removeEventListener("focus", onFocus)
				document.removeEventListener("visibilitychange", onVisibility)
			}
		},
		[clearSignWatchers, documentId, meetingId, tryOpenSignConfirmDialog]
	)

	const handleConfirmSignDone = React.useCallback(async () => {
		if (!meetingId || !documentId) {
			setSignConfirmOpen(false)
			return
		}

		setIsConfirmingSign(true)
		try {
			await (orpcClient as any).session.markSignedForCurrentUser({
				meetingId,
				documentId,
			})
			sessionStorage.removeItem(ienEnpSignPendingStorageKey(meetingId, documentId))
			setLocalEnpSigned(true)
			await refetchDocumentSigners()
			toast.success("Notary signature recorded — preparing the sealed document.")
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(e, "")
			if (!/not found|forbidden/i.test(msg) && msg.length > 0) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not update your signature status."))
			}
			signMarkTriggeredRef.current = false
		} finally {
			setIsConfirmingSign(false)
			setSignConfirmOpen(false)
		}
	}, [documentId, meetingId, refetchDocumentSigners, setSignConfirmOpen])

	React.useEffect(() => {
		if (!meetingId || !documentId || localEnpSigned) return

		const checkPendingConfirm = () => {
			if (signMarkTriggeredRef.current) return
			const pendingKey = ienEnpSignPendingStorageKey(meetingId, documentId)
			if (!sessionStorage.getItem(pendingKey)) return

			const win = signPopupWindowRef.current
			if (win && !win.closed) return

			signMarkTriggeredRef.current = true
			setSignConfirmOpen(true)
		}

		checkPendingConfirm()
		const onFocus = () => checkPendingConfirm()
		const onVisibility = () => {
			if (document.visibilityState === "visible") checkPendingConfirm()
		}
		window.addEventListener("focus", onFocus)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", onFocus)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [documentId, localEnpSigned, meetingId, setSignConfirmOpen])

	const promptSignConfirm = React.useCallback(() => {
		signMarkTriggeredRef.current = true
		setSignConfirmOpen(true)
	}, [setSignConfirmOpen])

	return {
		openEnpSigningTab,
		promptSignConfirm,
		signConfirmOpen,
		setSignConfirmOpen,
		isConfirmingSign,
		handleConfirmSignDone,
		localEnpSigned,
	}
}
