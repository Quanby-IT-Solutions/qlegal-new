"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { IenAttestationRole } from "@repo/contracts"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { isDocusignEmbeddedReturnPath } from "@/features/appointments/lib/docusign-return-path"
import {
	extractLiveSigningProvider,
	extractMeetingSignLink,
	isDoconchainPlotWorkspaceLink,
} from "@/features/appointments/lib/extract-doconchain-link"
import {
	closeDoconchainTab,
	openDoconchainTab,
} from "@/features/appointments/lib/open-doconchain-plot-window"
import {
	DOCUSIGN_EMBEDDED_RETURN_MESSAGE,
	type DocusignEmbeddedReturnMessage,
} from "@/features/quicksign/components/docusign-embedded-return-client"

import { useAppointmentAttachmentsQuery } from "./meeting.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500

function isDoconchainDeclinedMessage(message: string): boolean {
	return /declined this document/i.test(message)
}

function popupReturnedToQlegal(win: Window): boolean {
	try {
		const href = win.location.href
		return (
			isDocusignEmbeddedReturnPath(href) ||
			href.includes("/quicksign/adobe-sign-return") ||
			(href.includes("/appointments") && !href.includes("/appointments/"))
		)
	} catch {
		return false
	}
}

export function useDocumentSigning(meetingId: string) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(meetingId)

	const [signConfirmDocumentId, setSignConfirmDocumentId] = React.useState<string | null>(null)
	const [isConfirmingSign, setIsConfirmingSign] = React.useState(false)
	const [signingDocumentId, setSigningDocumentId] = React.useState<string | null>(null)
	const [adobeSignLink, setAdobeSignLink] = React.useState<{
		documentId: string
		link: string
	} | null>(null)
	const [localSignedDocumentIds, setLocalSignedDocumentIds] = React.useState(
		() => new Set<string>()
	)

	const signPopupDocumentIdRef = React.useRef<string | null>(null)
	const signMarkTriggeredRef = React.useRef(false)
	const signListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const signPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const signPopupWindowRef = React.useRef<Window | null>(null)
	const signPopupOpenedAtRef = React.useRef(0)
	const autoConfirmInFlightRef = React.useRef(false)

	const documents = React.useMemo(() => {
		return (
			(attachmentsQ.data as { fileObjectId: string; documentName?: string | null }[] | undefined) ??
			[]
		).map(att => ({
			fileObjectId: att.fileObjectId,
			documentName: att.documentName?.trim() || null,
		}))
	}, [attachmentsQ.data])

	const signConfirmDocumentName = React.useMemo(() => {
		if (!signConfirmDocumentId) return null
		return documents.find(d => d.fileObjectId === signConfirmDocumentId)?.documentName ?? null
	}, [signConfirmDocumentId, documents])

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

	const refetchDocumentSigners = React.useCallback(
		async (documentId: string) => {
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
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
		[meetingId, queryClient]
	)

	const recordLocalSigned = React.useCallback((documentId: string) => {
		setLocalSignedDocumentIds(prev => {
			const next = new Set(prev)
			next.add(documentId)
			return next
		})
	}, [])

	const clearLocalSigned = React.useCallback((documentId: string) => {
		setLocalSignedDocumentIds(prev => {
			if (!prev.has(documentId)) return prev
			const next = new Set(prev)
			next.delete(documentId)
			return next
		})
	}, [])

	const checkSigningProgressAfterReturn = React.useCallback(
		async (documentId: string): Promise<"signed" | "declined" | "pending"> => {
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
					clearLocalSigned(documentId)
					await refetchDocumentSigners(documentId)
					toast.error(
						"A recipient declined this document in DocOnChain. It is not signed, and the notarized PDF cannot be generated."
					)
					signPopupDocumentIdRef.current = null
					return "declined"
				}

				const notarySigned = result?.signers?.some(
					s => s.role === "notary" && s.status === "signed"
				)

				if (result?.completed || notarySigned) {
					recordLocalSigned(documentId)
					await refetchDocumentSigners(documentId)
					toast.success("Notarial seal recorded.")
					signPopupDocumentIdRef.current = null
					return "signed"
				}
			} catch {
				// Fall through to manual confirm if sync fetch fails.
			}
			return "pending"
		},
		[clearLocalSigned, meetingId, queryClient, recordLocalSigned, refetchDocumentSigners]
	)

	const finishSignAfterDocuSignReturn = React.useCallback(
		async (documentId: string) => {
			if (signMarkTriggeredRef.current || autoConfirmInFlightRef.current) return
			if (signPopupDocumentIdRef.current && signPopupDocumentIdRef.current !== documentId) return
			signMarkTriggeredRef.current = true
			autoConfirmInFlightRef.current = true
			clearSignWatchers()
			signPopupDocumentIdRef.current = null
			try {
				await (orpcClient as any).session.markSignedForCurrentUser({
					meetingId,
					documentId,
				})
				recordLocalSigned(documentId)
				await refetchDocumentSigners(documentId)
				toast.success("Your signature was recorded. The next signer can proceed.")
			} catch {
				const synced = await checkSigningProgressAfterReturn(documentId)
				if (synced === "pending") {
					setSignConfirmDocumentId(documentId)
					signMarkTriggeredRef.current = false
				}
			} finally {
				autoConfirmInFlightRef.current = false
			}
		},
		[
			checkSigningProgressAfterReturn,
			clearSignWatchers,
			meetingId,
			recordLocalSigned,
			refetchDocumentSigners,
		]
	)

	const tryOpenSignConfirmDialog = React.useCallback(
		async (documentId: string) => {
			if (signMarkTriggeredRef.current) return
			if (signPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - signPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = signPopupWindowRef.current
			if (win && !win.closed && popupReturnedToQlegal(win)) {
				closeDoconchainTab(win)
				await finishSignAfterDocuSignReturn(documentId)
				return
			}

			if (win && !win.closed) return

			signMarkTriggeredRef.current = true
			clearSignWatchers()

			const progress = await checkSigningProgressAfterReturn(documentId)
			if (progress === "signed" || progress === "declined") return

			try {
				await (orpcClient as any).session.markSignedForCurrentUser({
					meetingId,
					documentId,
				})
				recordLocalSigned(documentId)
				await refetchDocumentSigners(documentId)
				toast.success("Your signature was recorded. The next signer can proceed.")
				signPopupDocumentIdRef.current = null
				return
			} catch (e) {
				const msg = getOrpcMutationErrorMessage(e, "")
				if (isDoconchainDeclinedMessage(msg)) {
					clearLocalSigned(documentId)
					await refetchDocumentSigners(documentId)
					toast.error(msg)
					signPopupDocumentIdRef.current = null
					return
				}
			}

			setSignConfirmDocumentId(documentId)
			signPopupDocumentIdRef.current = null
		},
		[
			checkSigningProgressAfterReturn,
			clearLocalSigned,
			clearSignWatchers,
			finishSignAfterDocuSignReturn,
			meetingId,
			recordLocalSigned,
			refetchDocumentSigners,
		]
	)

	React.useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			if (event.origin !== window.location.origin) return
			const data = event.data as DocusignEmbeddedReturnMessage | null
			if (!data || data.type !== DOCUSIGN_EMBEDDED_RETURN_MESSAGE) return
			if (data.kind !== "sign") return
			if (data.meetingId && data.meetingId !== meetingId) return
			const documentId = data.documentId ?? signPopupDocumentIdRef.current
			if (!documentId) return
			void finishSignAfterDocuSignReturn(documentId)
		}
		window.addEventListener("message", onMessage)
		return () => window.removeEventListener("message", onMessage)
	}, [finishSignAfterDocuSignReturn, meetingId])

	const openDoconchainSigning = React.useCallback(
		async (email: string, documentId: string) => {
			clearSignWatchers()
			signMarkTriggeredRef.current = false
			setSigningDocumentId(documentId)

			try {
				const data = (await (orpcClient as any).session.initiateMeetingSigning({
					meetingId,
					documentId,
					email,
				})) as unknown

				let link = extractMeetingSignLink(data)
				let provider = extractLiveSigningProvider(data)
				if (!link) {
					const fallback = (await (orpcClient as any).session.generateMeetingDocumentSignLink({
						meetingId,
						documentId,
						signerEmail: email,
					})) as { signLink: string; provider: string }
					link = fallback.signLink
					provider = fallback.provider
				}

				if (!link?.startsWith("http") || isDoconchainPlotWorkspaceLink(link)) {
					toast.error(
						"Could not open a signer link. Confirm plotting with Send, then try Sign Document again."
					)
					return
				}

				const signTab = openDoconchainTab(link)
				if (!signTab) {
					toast.error(
						"Could not open signing. Allow pop-ups for this site, then try Sign Document again."
					)
					return
				}

				// Adobe Sign only: if another signer already used Adobe Sign in this same
				// browser, the tab we just opened will show Adobe's identity-cookie
				// collision page ("log in as authorized signer") instead of the signing
				// view. Keep the link on hand so the toast below can offer a copy-link
				// fallback the user can open in a private window — but don't force that
				// flow by default, since most sessions have each signer on their own
				// device and never hit the collision.
				if (provider === "adobe_sign") {
					toast.message("Signing opened in a new tab", {
						description: "Adobe asking you to log in there? Use \"Copy link\" to sign elsewhere.",
						duration: 15_000,
						action: {
							label: "Copy link",
							onClick: () => setAdobeSignLink({ documentId, link }),
						},
					})
				} else {
					toast.message("Signing opened in a new tab", {
						description:
							"If DocOnChain asks you to log in, close that tab and click Sign document again — or open the link on your phone.",
						duration: 10_000,
					})
				}

				signPopupWindowRef.current = signTab
				signPopupDocumentIdRef.current = documentId
				signPopupOpenedAtRef.current = Date.now()

				const onSignTabMaybeClosed = () => {
					void tryOpenSignConfirmDialog(documentId)
				}

				signPollIntervalRef.current = setInterval(onSignTabMaybeClosed, POLL_MS)

				const onFocus = () => {
					onSignTabMaybeClosed()
				}
				const onVisibility = () => {
					if (document.visibilityState === "visible") onSignTabMaybeClosed()
				}
				window.addEventListener("focus", onFocus)
				document.addEventListener("visibilitychange", onVisibility)
				signListenersCleanupRef.current = () => {
					window.removeEventListener("focus", onFocus)
					document.removeEventListener("visibilitychange", onVisibility)
				}
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not open document signing."))
			} finally {
				setSigningDocumentId(null)
			}
		},
		[clearSignWatchers, meetingId, tryOpenSignConfirmDialog]
	)

	const handleSignClick = React.useCallback(
		async (email: string, documentId: string, _role?: IenAttestationRole) => {
			const signerEmail = email?.trim()
			if (!signerEmail) {
				toast.error("Missing signer email.")
				return
			}

			try {
				await openDoconchainSigning(signerEmail, documentId)
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not start document signing."))
			}
		},
		[openDoconchainSigning]
	)

	const markSignedAndRefresh = React.useCallback(
		async (documentId: string) => {
			setIsConfirmingSign(true)
			try {
				await (orpcClient as any).session.markSignedForCurrentUser({
					meetingId,
					documentId,
				})
				recordLocalSigned(documentId)
				await refetchDocumentSigners(documentId)
				toast.success("Your signature was recorded. The next signer can proceed.")
			} catch (e) {
				const msg = getOrpcMutationErrorMessage(e, "")
				if (isDoconchainDeclinedMessage(msg)) {
					clearLocalSigned(documentId)
					await refetchDocumentSigners(documentId)
					toast.error(msg)
				} else if (!/not found|forbidden/i.test(msg) && msg.length > 0) {
					toast.error(getOrpcMutationErrorMessage(e, "Could not update your signature status."))
				}
				signMarkTriggeredRef.current = false
			} finally {
				setIsConfirmingSign(false)
			}
		},
		[clearLocalSigned, meetingId, recordLocalSigned, refetchDocumentSigners]
	)

	const handleConfirmSignDone = React.useCallback(async () => {
		const documentId = signConfirmDocumentId
		if (!documentId || !meetingId) {
			setSignConfirmDocumentId(null)
			return
		}
		await markSignedAndRefresh(documentId)
		setSignConfirmDocumentId(null)
	}, [markSignedAndRefresh, meetingId, signConfirmDocumentId])

	const handleConfirmAdobeSignDone = React.useCallback(async () => {
		const documentId = adobeSignLink?.documentId
		if (!documentId || !meetingId) {
			setAdobeSignLink(null)
			return
		}
		await markSignedAndRefresh(documentId)
		setAdobeSignLink(null)
	}, [adobeSignLink, markSignedAndRefresh, meetingId])

	const isSigningPending = Boolean(signingDocumentId)

	const isLocallySigned = React.useCallback(
		(documentId: string) => localSignedDocumentIds.has(documentId),
		[localSignedDocumentIds]
	)

	return {
		signConfirmDocumentId,
		setSignConfirmDocumentId,
		signConfirmDocumentName,
		isConfirmingSign,
		signingDocumentId,
		isSigningPending,
		handleSignClick,
		handleConfirmSignDone,
		isLocallySigned,
		adobeSignLink,
		setAdobeSignLink,
		handleConfirmAdobeSignDone,
	}
}
