"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { showPopupBlockedBanner } from "@/core/lib/mobile-banner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
const SIGN_VERIFY_ATTEMPTS = 3
const SIGN_VERIFY_RETRY_MS = 1500
const SIGN_NOT_FINISHED_MSG =
	"Signing not finished — Blockchain still shows AWAITING SIGNATURE for you. Finish the notary seal in the signing pad (Password unlock alone is not signing), then click Sign as notary again."

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function isDoconchainDeclinedMessage(message: string): boolean {
	return /declined this document/i.test(message)
}

export function ienEnpSignPendingStorageKey(meetingId: string, documentId: string) {
	return `qlegal:ien-enp-sign-pending:${meetingId}:${documentId}`
}

export function clearEnpSignPending(meetingId: string, documentId: string) {
	if (typeof sessionStorage === "undefined") return
	sessionStorage.removeItem(ienEnpSignPendingStorageKey(meetingId, documentId))
}

function isIenSignPageUrl(url: string): boolean {
	try {
		const parsed = new URL(url, typeof window !== "undefined" ? window.location.origin : undefined)
		return /\/appointments\/[^/]+\/ien-sign\/?$/.test(parsed.pathname)
	} catch {
		return url.includes("/ien-sign")
	}
}

export function useIenEnpSignCompletion(
	meetingId: string | null | undefined,
	documentId: string | null | undefined
) {
	const queryClient = useQueryClient()

	const [signConfirmOpen, setSignConfirmOpenState] = React.useState(false)
	const setSignConfirmOpen = React.useCallback(
		(open: boolean) => {
			setSignConfirmOpenState(open)
			if (!open) {
				signMarkTriggeredRef.current = false
				if (meetingId && documentId) {
					clearEnpSignPending(meetingId, documentId)
				}
			}
		},
		[documentId, meetingId]
	)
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
		await Promise.all([
			queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			}),
			queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({
					input: { meetingId, documentId },
				}),
			}),
			queryClient.invalidateQueries({ queryKey: api.quicksign.key() }),
			queryClient.invalidateQueries({ queryKey: api.quicksign.listInPersonSessions.key() }),
			queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: meetingId } }),
			}),
			queryClient.invalidateQueries({ queryKey: api.appointment.list.key() }),
		])
	}, [documentId, meetingId, queryClient])

	const tryOpenSignConfirmDialog = React.useCallback(async () => {
		if (signMarkTriggeredRef.current) return
		if (!meetingId || !documentId) return

		const elapsed = Date.now() - signPopupOpenedAtRef.current
		if (elapsed < POPUP_MIN_OPEN_MS) return

		const win = signPopupWindowRef.current
		if (win && !win.closed) return

		signMarkTriggeredRef.current = true
		clearSignWatchers()

		try {
			const result = (await queryClient.fetchQuery(
				api.session.listMeetingDocumentSigners.queryOptions({
					input: { meetingId, documentId, awaitDoconchainSync: true },
				})
			)) as
				| {
						completed?: boolean
						doconchainDeclined?: boolean
						signers?: Array<{ role?: string; status?: string }>
				  }
				| undefined

			if (result?.doconchainDeclined) {
				clearEnpSignPending(meetingId, documentId)
				setLocalEnpSigned(false)
				await refetchDocumentSigners()
				toast.error(
					"A recipient declined this document in Blockchain. It is not signed, and the notarized PDF cannot be generated."
				)
				return
			}

			const notarySigned = result?.signers?.some(s => s.role === "notary" && s.status === "signed")

			if (result?.completed || notarySigned) {
				clearEnpSignPending(meetingId, documentId)
				setLocalEnpSigned(true)
				await refetchDocumentSigners()
				toast.success("Notary signature recorded — preparing the sealed document.")
				return
			}

			for (let attempt = 0; attempt < SIGN_VERIFY_ATTEMPTS; attempt++) {
				if (attempt > 0) await sleep(SIGN_VERIFY_RETRY_MS)
				try {
					await (orpcClient as any).session.markSignedForCurrentUser({
						meetingId,
						documentId,
					})
					clearEnpSignPending(meetingId, documentId)
					setLocalEnpSigned(true)
					await refetchDocumentSigners()
					toast.success("Notary signature recorded — preparing the sealed document.")
					return
				} catch (e) {
					const msg = getOrpcMutationErrorMessage(e, "")
					if (isDoconchainDeclinedMessage(msg)) {
						clearEnpSignPending(meetingId, documentId)
						setLocalEnpSigned(false)
						await refetchDocumentSigners()
						toast.error(msg)
						return
					}
				}
			}
		} catch {
			// Fall through to sign-not-finished if sync fetch fails.
		}

		toast.info(SIGN_NOT_FINISHED_MSG)
		signMarkTriggeredRef.current = false
	}, [clearSignWatchers, documentId, meetingId, queryClient, refetchDocumentSigners])

	const trackEnpSignTab = React.useCallback(
		(tab: Window, signUrl: string) => {
			if (!meetingId || !documentId) return

			sessionStorage.setItem(ienEnpSignPendingStorageKey(meetingId, documentId), String(Date.now()))
			signPopupWindowRef.current = tab
			signPopupOpenedAtRef.current = Date.now()

			if (!isIenSignPageUrl(signUrl)) {
				toast.message("Signing opened in a new tab", {
					description:
						"If Blockchain asks you to log in, close that tab and click Sign again — or open the link on your phone.",
					duration: 10_000,
				})
			}

			const onSignTabMaybeClosed = () => void tryOpenSignConfirmDialog()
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
		[documentId, meetingId, tryOpenSignConfirmDialog]
	)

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
				// Phones hide the toast: "Open" retries from a tap.
				showPopupBlockedBanner(() => {
					const retryTab = openDoconchainTab(signUrl)
					if (!retryTab) return false
					clearSignWatchers()
					signMarkTriggeredRef.current = false
					trackEnpSignTab(retryTab, signUrl)
				})
				return
			}

			trackEnpSignTab(tab, signUrl)
		},
		[clearSignWatchers, documentId, meetingId, trackEnpSignTab]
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
			clearEnpSignPending(meetingId, documentId)
			setLocalEnpSigned(true)
			await refetchDocumentSigners()
			toast.success("Notary signature recorded — preparing the sealed document.")
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(e, "")
			if (isDoconchainDeclinedMessage(msg)) {
				clearEnpSignPending(meetingId, documentId)
				setLocalEnpSigned(false)
				await refetchDocumentSigners()
				toast.error(msg)
			} else if (/does not show your signature yet|not finished/i.test(msg)) {
				clearEnpSignPending(meetingId, documentId)
				toast.info(SIGN_NOT_FINISHED_MSG)
			} else if (!/not found|forbidden/i.test(msg) && msg.length > 0) {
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
			if (signConfirmOpen || signMarkTriggeredRef.current) return
			const pendingKey = ienEnpSignPendingStorageKey(meetingId, documentId)
			if (!sessionStorage.getItem(pendingKey)) return

			const win = signPopupWindowRef.current
			if (win && !win.closed) return

			void tryOpenSignConfirmDialog()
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
	}, [documentId, localEnpSigned, meetingId, signConfirmOpen, tryOpenSignConfirmDialog])

	const handleCancelSign = React.useCallback(() => {
		if (meetingId && documentId) {
			clearEnpSignPending(meetingId, documentId)
		}
		signMarkTriggeredRef.current = false
		setSignConfirmOpen(false)
		toast.info(SIGN_NOT_FINISHED_MSG)
	}, [documentId, meetingId, setSignConfirmOpen])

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
		handleCancelSign,
		localEnpSigned,
	}
}
