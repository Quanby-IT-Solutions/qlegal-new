"use client"

import type { Route } from "next"
import Link from "next/link"
import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { AppointmentAttachment } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { toast } from "sonner"

import {
	burstRefetchMeetingDocumentSigners,
	meetingDocumentSignersQueryKey,
	type MeetingDocumentSignersPayload,
	reconcileMeetingSignersCompletedFlag,
	useAppointmentAttachmentsQuery,
	useGenerateMeetingDocumentPlotLinkMutation,
	useGenerateMeetingDocumentSignLinkMutation,
	useMarkDocumentPlottedMutation,
	useMarkSignedForCurrentUserMutation,
	useMeetingDocumentSignersQuery,
} from "../../api/meeting.hooks"
import { MeetingDocumentSignerDialog } from "./meeting-document-signer-dialog"
import { MeetingNotarizedPdfPreviewDialog } from "./meeting-notarized-pdf-preview-dialog"
import { type MeetingDocumentUploadResult, UploadDocumentModal } from "./upload-document-modal"

type SignerStatus = "signed" | "current" | "waiting"
type LocalSignerRole = "principal" | "witness" | "notary"

type MeetingSignerListRow = {
	email: string
	displayName: string
	sequence: number
	role: "notary" | "principal" | "witness"
	signedAt: string | null
	status: SignerStatus
}

/** Prefer notary row when ENP email matches a DocOnChain principal signer row (same inbox tests both roles). */
function applyOptimisticSignerSigned(
	prev: MeetingDocumentSignersPayload,
	signerEmail: string,
): MeetingDocumentSignersPayload {
	const emailLower = signerEmail.trim().toLowerCase()
	const signers = prev.signers.map(s => {
		if (s.email.trim().toLowerCase() !== emailLower) return s
		return { ...s, status: "signed" as const, signedAt: s.signedAt ?? new Date().toISOString() }
	})
	const firstWaitingIdx = signers.findIndex(s => s.status !== "signed")
	const nextSigners =
		firstWaitingIdx === -1
			? signers
			: signers.map((s, idx) => {
					if (s.status === "signed") return s
					return idx === firstWaitingIdx ? { ...s, status: "current" as const } : { ...s, status: "waiting" as const }
				})
	const signedCount = nextSigners.filter(s => s.status === "signed").length
	const completed = nextSigners.length > 0 && nextSigners.every(s => s.status === "signed")
	return {
		...prev,
		signers: nextSigners,
		signedCount,
		totalCount: nextSigners.length,
		completed,
	}
}

function resolveMySigner(signers: MeetingSignerListRow[], rawEmail: string, myRole: string): MeetingSignerListRow | undefined {
	const my = rawEmail.trim().toLowerCase()
	if (!my) return undefined
	const matches = signers.filter(s => s.email.trim().toLowerCase() === my)
	if (matches.length === 0) return undefined
	if (matches.length === 1) return matches[0]
	return myRole === "enp"
		? (matches.find(s => s.role === "notary") ?? matches[0])
		: (matches.find(s => s.role !== "notary") ?? matches[0])
}

function fallbackFileLabel(att: AppointmentAttachment, index: number): string {
	if (att.mimeType.includes("pdf")) return `Document ${index + 1}.pdf`
	if (att.mimeType.startsWith("image/")) return `Image ${index + 1}`
	return `Attachment ${index + 1}`
}

function notarizedPdfDownloadName(displayTitle: string): string {
	const t = displayTitle.trim()
	if (/\.pdf$/i.test(t)) return t.replace(/\.pdf$/i, "-notarized.pdf")
	return `${t || "document"}-notarized.pdf`
}

function formatBytes(bytes: number | undefined): string {
	if (!bytes || bytes <= 0) return "Unknown size"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function statusBadgeVariant(status: SignerStatus): "default" | "secondary" | "outline" {
	if (status === "signed") return "default"
	if (status === "current") return "secondary"
	return "outline"
}

function rowStateClass(status: SignerStatus): string {
	if (status === "signed") return "bg-green-500/10"
	if (status === "current") return "bg-blue-500/10"
	return "bg-muted/40"
}

function indicatorClass(tone: "green" | "blue" | "amber"): string {
	if (tone === "green") return "bg-green-500/10 text-green-700 dark:text-green-300"
	if (tone === "blue") return "bg-blue-500/10 text-blue-700 dark:text-blue-300"
	return "bg-amber-500/10 text-amber-700 dark:text-amber-300"
}

/** Local cache for the in-meeting DocOnChain flow (appointment → lobby → meeting). Not the standalone QuickSign product. */
type ProjectMeta = {
	docoChainUuid: string | null
	/** Same value as API `quicksignProjectId` — internal id for this meeting’s signing project row. */
	meetingSigningProjectId: string | null
	documentName?: string
	notarizationType?: MeetingDocumentUploadResult["notarizationType"]
	fees?: number
	sizeBytes?: number
}

function DocumentInstrumentCard({
	appointmentId,
	attachment,
	index,
	apiBaseWithoutSlash,
	meta,
	signerRoleByEmail,
	onSavedSignerRoles,
	myRole,
	myEmail,
}: {
	appointmentId: string
	attachment: AppointmentAttachment | null
	index: number
	apiBaseWithoutSlash: string
	meta: ProjectMeta | undefined
	signerRoleByEmail: Record<string, LocalSignerRole>
	onSavedSignerRoles: (fileObjectId: string, signers: Array<{ email: string; role: "principal" | "witness" }>) => void
	myRole: string
	myEmail: string
}) {
	const att = attachment
	const href = att ? `${apiBaseWithoutSlash}/v1/files/${att.fileObjectId}` : ""
	const dcUuid = meta?.docoChainUuid ?? att?.doconchainProjectUuid ?? null
	const meetingSigningProjectId = meta?.meetingSigningProjectId ?? att?.quicksignProjectId ?? null
	const projectHint = dcUuid ?? meetingSigningProjectId
	const docoReady = Boolean(projectHint)
	const docName =
		meta?.documentName?.trim() ||
		att?.documentName?.trim() ||
		(att ? fallbackFileLabel(att, index) : "No instrument yet")
	const sizeText = formatBytes(meta?.sizeBytes)
	const feesText = meta?.fees ? `PHP ${meta.fees.toFixed(2)}` : null
	const notarizationText = meta?.notarizationType
		? meta.notarizationType
				.toLowerCase()
				.replace(/_/g, " ")
				.replace(/^\w/, ch => ch.toUpperCase())
		: null
	const queryClient = useQueryClient()
	const signLinkMutation = useGenerateMeetingDocumentSignLinkMutation()
	const plotLinkMutation = useGenerateMeetingDocumentPlotLinkMutation()
	const markPlottedMutation = useMarkDocumentPlottedMutation()
	const markSignedMutation = useMarkSignedForCurrentUserMutation()
	const [signFlowActive, setSignFlowActive] = React.useState(false)
	const [notarizedPreviewOpen, setNotarizedPreviewOpen] = React.useState(false)

	const signersQ = useMeetingDocumentSignersQuery(appointmentId, att?.fileObjectId, {
		signFlowActive,
	})
	const signerProgress = signersQ.data
		? reconcileMeetingSignersCompletedFlag(signersQ.data)
		: undefined
	const notarizedUrl = signerProgress?.notarizedDocumentUrl?.trim() || null
	const hasNotarizedPdf = Boolean(notarizedUrl)
	/** Source + sealed actions only once we have a vault-backed URL browser clients can open (avoids exposing uploads as “done” prematurely). */
	const artifactsUnlocked = Boolean(signerProgress?.completed && notarizedUrl)

	React.useEffect(() => {
		if (!notarizedUrl) setNotarizedPreviewOpen(false)
	}, [notarizedUrl])

	const signers: MeetingSignerListRow[] = (signerProgress?.signers ?? []) as MeetingSignerListRow[]
	const persistedSignerCount = signerProgress?.persistedSignerCount ?? 0
	const signersInitialLoad = signersQ.isPending && !signerProgress
	const signingProjectLinked = Boolean(projectHint)
	const signersKnownPending = signersInitialLoad && signingProjectLinked
	const hasPersistedSigners = persistedSignerCount > 0
	const plotComplete = Boolean(signerProgress?.plotCompletedAt)
	const mySigner = resolveMySigner(signers, myEmail, myRole)

	const lastVaultUiLogFingerprintRef = React.useRef("")
	React.useEffect(() => {
		if (typeof window === "undefined" || !att?.fileObjectId) return
		const fp = JSON.stringify({
			appointmentId,
			documentId: att.fileObjectId,
			dcUuid,
			meetingSigningProjectId,
			artifactsUnlocked,
			completed: signerProgress?.completed ?? null,
			hasNotarizedUrl: Boolean(notarizedUrl),
			plotComplete,
			q: signersQ.status,
		})
		if (fp === lastVaultUiLogFingerprintRef.current) return
		lastVaultUiLogFingerprintRef.current = fp
		// eslint-disable-next-line no-console -- operator-visible vault / UI correlation (filter: qlegal:meeting-vault-ui)
		console.info("[qlegal:meeting-vault-ui] instrument card (in-meeting DocOnChain)", {
			appointmentId,
			documentId: att.fileObjectId,
			docoChainProjectUuid: dcUuid,
			meetingSigningProjectId,
			artifactsUnlocked,
			completed: signerProgress?.completed ?? null,
			hasNotarizedUrl: Boolean(notarizedUrl),
			plotComplete,
			signersQueryStatus: signersQ.status,
			isFetching: signersQ.isFetching,
			fetchError: signersQ.isError ? signersQ.error?.message : undefined,
			hint:
				signerProgress?.completed && !notarizedUrl
					? "Signed PDF URL comes from DocOnChain project API when available. Use Check now to refresh."
					: undefined,
		})
	}, [
		appointmentId,
		att?.fileObjectId,
		dcUuid,
		meetingSigningProjectId,
		artifactsUnlocked,
		signerProgress?.completed,
		notarizedUrl,
		plotComplete,
		signersQ.status,
		signersQ.isFetching,
		signersQ.isError,
		signersQ.error,
	])

	const allSignedInUi =
		Boolean(signerProgress) &&
		signerProgress.totalCount > 0 &&
		signerProgress.signedCount >= signerProgress.totalCount

	React.useEffect(() => {
		if (!signFlowActive) return
		if (mySigner?.status !== "signed") return
		// Keep fast polling until the chain (and vault URL if last signer) catches up — do not drop to slow poll on a stale `completed: false`.
		if (signerProgress?.completed || allSignedInUi) {
			if (notarizedUrl) setSignFlowActive(false)
			return
		}
		setSignFlowActive(false)
	}, [signFlowActive, mySigner?.status, signerProgress?.completed, allSignedInUi, notarizedUrl])
	const busyAction =
		signLinkMutation.isPending ||
		plotLinkMutation.isPending ||
		markPlottedMutation.isPending ||
		markSignedMutation.isPending
	// ENP can add signers even before DocOnChain UUID is in local meta; the signer dialog calls createDocoChainProject on save when needed.
	const canAddSigners = myRole === "enp" && !hasPersistedSigners && Boolean(att) && !signersKnownPending
	const canPlot = docoReady && myRole === "enp" && hasPersistedSigners && !plotComplete
	// Do not gate on `docoReady` (local upload meta). Signer/plot state comes from the API; the ENP may have
	// a DocOnChain project while this tab never merged `docoChainUuid` into `projectMetaByFileId` (refresh, etc.).
	const canSignThisDocument =
		hasPersistedSigners &&
		plotComplete &&
		Boolean(myEmail) &&
		mySigner !== undefined &&
		mySigner.status === "current"
	const [plotConfirmOpen, setPlotConfirmOpen] = React.useState(false)
	const popupPollRef = React.useRef<number | null>(null)
	const signPopupPollRef = React.useRef<number | null>(null)
	const signPopupCloseTimerRef = React.useRef<number | null>(null)

	React.useEffect(() => {
		return () => {
			if (popupPollRef.current !== null) {
				window.clearInterval(popupPollRef.current)
			}
			if (signPopupPollRef.current !== null) {
				window.clearInterval(signPopupPollRef.current)
			}
			if (signPopupCloseTimerRef.current !== null) {
				window.clearTimeout(signPopupCloseTimerRef.current)
			}
		}
	}, [])

	async function onPlot() {
		if (!att) return
		try {
			const res = await plotLinkMutation.mutateAsync({
				meetingId: appointmentId,
				documentId: att.fileObjectId,
			})
			// Unique name per document avoids reusing another card’s popup handle.
			const popup = window.open(
				res.plotLink,
				`docOnChainPlot_${att.fileObjectId}`,
				"width=1280,height=860"
			)
			if (!popup) {
				toast.error("Popup blocked. Please allow popups and try again.")
				return
			}
			if (popupPollRef.current !== null) {
				window.clearInterval(popupPollRef.current)
			}
			popupPollRef.current = window.setInterval(() => {
				if (!popup.closed) return
				if (popupPollRef.current !== null) {
					window.clearInterval(popupPollRef.current)
					popupPollRef.current = null
				}
				setPlotConfirmOpen(true)
			}, 400)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not open plot link."))
		}
	}

	async function onConfirmPlotted() {
		if (!att) return
		try {
			await markPlottedMutation.mutateAsync({
				meetingId: appointmentId,
				documentId: att.fileObjectId,
			})
			setPlotConfirmOpen(false)
			toast.success("Plotting marked as completed.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not mark plotting as completed."))
		}
	}

	async function onSign() {
		if (!att || !myEmail || !canSignThisDocument) return
		setSignFlowActive(true)
		try {
			const res = await signLinkMutation.mutateAsync({
				meetingId: appointmentId,
				documentId: att.fileObjectId,
				signerEmail: myEmail,
			})
			const popup = window.open(
				res.signLink,
				`docOnChainSign_${att.fileObjectId}`,
				"width=1280,height=860"
			)
			if (!popup) {
				toast.error("Popup blocked. Please allow popups and try again.")
				setSignFlowActive(false)
				return
			}
			if (signPopupPollRef.current !== null) {
				window.clearInterval(signPopupPollRef.current)
			}
			signPopupPollRef.current = window.setInterval(() => {
				if (!popup.closed) return
				if (signPopupPollRef.current !== null) {
					window.clearInterval(signPopupPollRef.current)
					signPopupPollRef.current = null
				}
				if (signPopupCloseTimerRef.current !== null) {
					window.clearTimeout(signPopupCloseTimerRef.current)
				}
				signPopupCloseTimerRef.current = window.setTimeout(() => {
					signPopupCloseTimerRef.current = null
					void (async () => {
						const signersKey = meetingDocumentSignersQueryKey(appointmentId, att.fileObjectId)
						const prev = queryClient.getQueryData<MeetingDocumentSignersPayload>(signersKey)
						if (prev && myEmail) {
							queryClient.setQueryData(signersKey, applyOptimisticSignerSigned(prev, myEmail))
						}
						let lastErr: unknown
						for (let attempt = 0; attempt < 4; attempt++) {
							try {
								await markSignedMutation.mutateAsync({
									meetingId: appointmentId,
									documentId: att.fileObjectId,
								})
								lastErr = undefined
								break
							} catch (e) {
								lastErr = e
								if (attempt < 3) {
									await new Promise<void>(resolve => window.setTimeout(resolve, 200 + attempt * 250))
								}
							}
						}
						if (lastErr !== undefined) {
							if (prev) queryClient.setQueryData(signersKey, prev)
							toast.error(
								getOrpcMutationErrorMessage(
									lastErr,
									"Could not record your signature in the app. Refresh the page or try again."
								)
							)
							setSignFlowActive(false)
							return
						}
						const fresh = await burstRefetchMeetingDocumentSigners(
							() => signersQ.refetch(),
							d => d.completed || Boolean(d.notarizedDocumentUrl?.trim()),
						)
						if (fresh) {
							queryClient.setQueryData(signersKey, fresh)
						}
					})()
				}, 350)
			}, 400)
		} catch (e) {
			setSignFlowActive(false)
			toast.error(getOrpcMutationErrorMessage(e, "Could not open sign link."))
		}
	}

	let indicator: { text: string; tone: "green" | "blue" | "amber" } | null = null
	if (signersKnownPending && att) {
		indicator = { text: "Loading signing status…", tone: "blue" }
	}
	if (!hasPersistedSigners && att && myRole !== "enp" && !signersKnownPending) {
		indicator = { text: "The notary still needs to register signers on this document in DocOnChain.", tone: "amber" }
	}
	if (!hasPersistedSigners && att && myRole === "enp" && !signersKnownPending) {
		indicator = { text: "Add signers below to sync DocOnChain before plotting or signatures.", tone: "amber" }
	}
	if (hasPersistedSigners && att && mySigner) {
		if (mySigner.status === "current") {
			indicator = {
				text:
					mySigner.role === "notary"
						? "It's your turn to apply your notary seal in DocOnChain."
						: "It's your turn to sign.",
				tone: "blue",
			}
		} else if (mySigner.status === "signed" && mySigner.role !== "notary") {
			indicator = { text: "You already signed this document.", tone: "green" }
		} else if (mySigner.status === "waiting" && mySigner.role !== "notary") {
			indicator = !plotComplete
				? { text: "Signing unlocks after the notary confirms plotting is finished.", tone: "amber" }
				: { text: "Wait for earlier signers in order before it is your turn.", tone: "amber" }
		} else if (
			mySigner.role === "notary" &&
			mySigner.status === "waiting" &&
			myRole === "enp" &&
			plotComplete
		) {
			indicator = {
				text: "Waiting for all signers to complete their signatures before your DocOnChain seal.",
				tone: "amber",
			}
		}
	}

	return (
		<>
			<Card className="flex min-h-0 flex-col overflow-visible shadow-sm">
				<CardHeader className="space-y-2 px-3 pb-3 pt-4">
					<CardTitle className="flex flex-col gap-2 text-sm font-semibold leading-snug sm:flex-row sm:items-start">
						<div className="flex shrink-0 items-start gap-2">
							<span className="text-muted-foreground mt-0.5 text-xs">≡</span>
							<span className="bg-muted inline-flex size-7 shrink-0 items-center justify-center rounded-md text-sm">
								📄
							</span>
						</div>
						<div className="min-w-0 flex-1 space-y-1.5">
							<p className="break-words text-sm font-medium leading-snug">{docName}</p>
							{(feesText || notarizationText) && (
								<div className="text-muted-foreground flex flex-wrap items-baseline gap-x-3 gap-y-1.5 text-xs">
									{feesText ? <span>{feesText}</span> : null}
									{notarizationText ? <span>{notarizationText}</span> : null}
								</div>
							)}
							{notarizedUrl ? (
								<div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
									<Badge className="w-fit text-xs font-normal">Notarized</Badge>
									<div className="flex flex-wrap gap-2">
										<Button
											type="button"
											variant="default"
											size="sm"
											onClick={() => setNotarizedPreviewOpen(true)}
										>
											View
										</Button>
										<a
											href={notarizedUrl}
											download={notarizedPdfDownloadName(docName)}
											target="_blank"
											rel="noopener noreferrer"
											className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
										>
											Download
										</a>
									</div>
								</div>
							) : null}
						</div>
					</CardTitle>
					<CardDescription className="text-muted-foreground text-xs leading-relaxed">
						{att
							? hasNotarizedPdf
								? "Notarized copy is ready — View opens a preview in this meeting; Download saves the sealed DocOnChain PDF. Source PDF below is the pre‑seal upload."
								: signerProgress?.completed
									? "Signing is complete. When DocOnChain exposes the sealed PDF in the vault, View and Download appear next to the title."
									: "Notarized View and Download appear next to the title once DocOnChain returns the sealed file."
							: "Upload a PDF below to attach the first instrument to this appointment."}
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-1 flex-col gap-3 px-3 pb-4 pt-0">
					{att ? (
						<>
							<p className="text-muted-foreground text-xs">{sizeText} • PDF</p>
							<div className="space-y-3">
								{att ? (
									<div className="space-y-2">
										<p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
											Source PDF
										</p>
										<p className="text-muted-foreground text-[11px] leading-snug">
											Pre‑signature upload in Quanby (same bytes as sent to DocOnChain).
										</p>
										<div className="flex flex-wrap gap-2">
											<a
												href={href}
												target="_blank"
												rel="noopener noreferrer"
												title="Requires sign-in cookies"
												className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
											>
												View
											</a>
											<a
												href={href}
												download={docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`}
												title="Requires sign-in cookies"
												className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
											>
												Download
											</a>
										</div>
									</div>
								) : null}
								{projectHint ? (
									<p className="text-muted-foreground text-xs leading-relaxed">
										Project:{" "}
										<span className="font-mono text-[11px] tracking-tight sm:text-xs">{projectHint}</span>
									</p>
								) : null}
								{indicator ? (
									<div className={cn("rounded-md px-3 py-1.5 text-xs leading-snug", indicatorClass(indicator.tone))}>
										{indicator.text}
									</div>
								) : null}
							</div>

							{hasPersistedSigners || signersKnownPending ? (
								<div className="space-y-3 border-border/60 border-t pt-3">
									<div className="flex flex-wrap items-center gap-2">
										<Badge variant="outline" className="text-xs font-normal">
											Signers ({signerProgress?.signedCount ?? 0}/{signerProgress?.totalCount ?? 0})
										</Badge>
										{signerProgress?.completed ? (
											<Badge className="text-xs font-normal">Completed</Badge>
										) : null}
									</div>
									{signerProgress?.completed || hasNotarizedPdf ? (
										<div className="bg-blue-500/10 border-blue-500/25 space-y-2 rounded-md border px-2.5 py-2.5">
											<p className="text-blue-800 text-xs font-semibold dark:text-blue-200">Notarized document</p>
											{hasNotarizedPdf ? (
												<p className="text-muted-foreground text-[11px] leading-snug">
													Final sealed copy from DocOnChain — use{" "}
													<span className="text-foreground font-medium">View</span> and{" "}
													<span className="text-foreground font-medium">Download</span> next to the document title
													above. Registry after the session is optional.
												</p>
											) : signerProgress?.completed ? (
												<div className="space-y-2">
													<p className="text-muted-foreground text-xs leading-snug">
														The signed PDF link is not available from DocOnChain yet. Use Check now to try again.
													</p>
													{signerProgress?.completed && !notarizedUrl && signersQ.isFetching ? (
														<p className="text-muted-foreground text-[11px] italic">Checking vault…</p>
													) : null}
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={signersQ.isFetching}
														onClick={() => void signersQ.refetch()}
													>
														{signersQ.isFetching ? "Checking…" : "Check now"}
													</Button>
												</div>
											) : null}
										</div>
									) : null}
									<div className="flex flex-col gap-3">
										{signersKnownPending && signers.length === 0 ? (
											<p className="text-muted-foreground text-xs italic">Loading signers…</p>
										) : null}
										{signers.map(signer => {
											const roleLabel: LocalSignerRole =
												(signer.role as LocalSignerRole) ??
												signerRoleByEmail[signer.email.toLowerCase()] ??
												(signer.email.toLowerCase() === myEmail && myRole === "enp" ? "notary" : "principal")
											return (
												<div
													key={`${signer.email}-${signer.sequence}`}
													className={cn(
														"flex items-start justify-between gap-2 rounded-md px-3 py-2 leading-snug",
														rowStateClass(signer.status)
													)}
												>
													<p className="min-w-0 flex-1 text-xs leading-snug sm:text-sm">
														<span className="font-medium">{signer.sequence}.</span> {signer.displayName}{" "}
														<span className="text-muted-foreground font-normal">({roleLabel})</span>
													</p>
													<Badge variant={statusBadgeVariant(signer.status)} className="mt-0.5 shrink-0 self-start text-xs">
														{signer.status === "signed"
															? "✓ Signed"
															: signer.status === "current"
																? "! Current"
																: "⏱ Waiting"}
													</Badge>
												</div>
											)
										})}
									</div>
								</div>
							) : null}

							<div className="space-y-3 border-border/60 border-t pt-3">
								{canAddSigners ? (
									<MeetingDocumentSignerDialog
										meetingId={appointmentId}
										documentId={att.fileObjectId}
										docoReady={docoReady}
										projectHint={projectHint ?? undefined}
										onSavedSigners={signers => onSavedSignerRoles(att.fileObjectId, signers)}
									/>
								) : null}
								{myRole === "enp" && hasPersistedSigners && !plotComplete ? (
									<Button
										type="button"
										variant="outline"
										size="sm"
										className="w-full"
										onClick={onPlot}
										disabled={!canPlot || busyAction}
									>
										Plot Signature
									</Button>
								) : null}
								{hasPersistedSigners && plotComplete ? (
									<>
										<Button
											type="button"
											variant="default"
											size="sm"
											className="w-full"
											onClick={onSign}
											disabled={!canSignThisDocument || busyAction}
										>
											Sign Document
										</Button>
										{!canSignThisDocument ? (
											<p className="text-muted-foreground text-xs leading-relaxed sm:text-sm">
												{!myEmail
													? "Sign in to request a DocOnChain signing link."
													: !mySigner
														? "Your login email must match a row in the signers list above."
														: mySigner.status === "signed" && mySigner.role !== "notary"
															? "You have already signed this document."
															: "This button is enabled only on your turn, in the order signers were added."}
											</p>
										) : null}
									</>
								) : null}
								{hasPersistedSigners && !plotComplete && myRole !== "enp" ? (
									<p className="text-muted-foreground text-xs">
										Signing links open after the notary confirms plotting is complete.
									</p>
								) : null}
								{myRole === "enp" && !hasPersistedSigners ? (
									<p className="text-muted-foreground text-xs">
										{docoReady
											? "Add at least one signer to DocOnChain (required before plotting or in-room signatures)."
											: "Add signer registers participants and creates the DocOnChain project for this PDF if it is not linked yet."}
									</p>
								) : null}
							</div>
						</>
					) : (
						<p className="text-muted-foreground mb-2 text-xs">
							Add signer unlocks once a document has an active Doconchain project UUID.
						</p>
					)}
				</CardContent>
			</Card>
			{notarizedUrl ? (
				<MeetingNotarizedPdfPreviewDialog
					open={notarizedPreviewOpen}
					onOpenChange={setNotarizedPreviewOpen}
					notarizedPdfUrl={notarizedUrl}
					documentLabel={docName}
				/>
			) : null}
			<Dialog open={plotConfirmOpen} onOpenChange={setPlotConfirmOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Finished plotting signatures?</DialogTitle>
						<DialogDescription>
							Have you finished plotting the signatures for <span className="font-medium">{docName}</span> in DocOnChain?
						</DialogDescription>
					</DialogHeader>
					<DialogFooter className="grid grid-cols-1 gap-2 sm:grid-cols-2">
						<Button type="button" onClick={onConfirmPlotted} disabled={markPlottedMutation.isPending}>
							{markPlottedMutation.isPending ? "Saving..." : "Yes, I plotted"}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => setPlotConfirmOpen(false)}
							disabled={markPlottedMutation.isPending}
						>
							Not yet
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}

export function SessionDocumentsPanel({ appointmentId }: { appointmentId: string }) {
	const q = useAppointmentAttachmentsQuery(appointmentId)
	const items = React.useMemo(() => {
		const raw = (q.data as AppointmentAttachment[] | undefined) ?? []
		return [...raw].sort((a, b) => new Date(b.linkedAt).getTime() - new Date(a.linkedAt).getTime())
	}, [q.data])
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as { role?: string; email?: string } | undefined
	const myRole = profile?.role ?? "none"
	const myEmail = profile?.email?.toLowerCase() ?? ""
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	/** Separate QuickSign workspace (optional); in-meeting signing does not require this route. */
	const uploadHref = `/quicksign?appointmentId=${appointmentId}` as Route

	const [projectMetaByFileId, setProjectMetaByFileId] = React.useState<Record<string, ProjectMeta>>({})
	const [signerRoleByFileId, setSignerRoleByFileId] = React.useState<Record<string, Record<string, LocalSignerRole>>>({})

	React.useEffect(() => {
		if (items.length === 0) return
		setProjectMetaByFileId(prev => {
			const next = { ...prev }
			for (const att of items) {
				const hasServerSigning =
					typeof att.quicksignProjectId === "string" ||
					typeof att.doconchainProjectUuid === "string" ||
					Boolean(att.documentName?.trim()) ||
					typeof att.sizeBytes === "number"
				const cur = next[att.fileObjectId]
				if (!hasServerSigning && !cur) continue
				next[att.fileObjectId] = {
					docoChainUuid: att.doconchainProjectUuid ?? cur?.docoChainUuid ?? null,
					meetingSigningProjectId: att.quicksignProjectId ?? cur?.meetingSigningProjectId ?? null,
					documentName: att.documentName?.trim() || cur?.documentName,
					notarizationType: cur?.notarizationType,
					fees: cur?.fees,
					sizeBytes: typeof att.sizeBytes === "number" ? att.sizeBytes : cur?.sizeBytes,
				}
			}
			return next
		})
	}, [items])

	const mergeUploadResult = React.useCallback((result: MeetingDocumentUploadResult) => {
		setProjectMetaByFileId(prev => ({
			...prev,
			[result.fileObjectId]: {
				docoChainUuid: result.docoChainProjectUuid,
				meetingSigningProjectId: result.quicksignProjectId,
				documentName: result.documentName,
				notarizationType: result.notarizationType,
				fees: result.fees,
				sizeBytes: result.sizeBytes,
			},
		}))
	}, [])

	const mergeSavedSignerRoles = React.useCallback(
		(fileObjectId: string, signers: Array<{ email: string; role: "principal" | "witness" }>) => {
			setSignerRoleByFileId(prev => {
				const current = prev[fileObjectId] ?? {}
				const next: Record<string, LocalSignerRole> = { ...current }
				for (const signer of signers) {
					next[signer.email.toLowerCase()] = signer.role
				}
				return {
					...prev,
					[fileObjectId]: next,
				}
			})
		},
		[]
	)

	return (
		<div className="space-y-4 pb-1">
			<div className="space-y-2">
				<h3 className="text-sm font-semibold tracking-tight">Instruments</h3>
				<p className="text-muted-foreground max-w-prose text-xs leading-relaxed">
					Each uploaded PDF gets one document card. Newest upload appears first, then signer setup and signing status update per card.
				</p>
				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
					<Link
						href={uploadHref}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"inline-flex w-full justify-center sm:w-auto"
						)}
						title="Optional: separate QuickSign workspace for this appointment (in-meeting signing uses the cards below)"
					>
						QuickSign workspace (optional)
					</Link>
					<UploadDocumentModal appointmentId={appointmentId} onCreated={mergeUploadResult} triggerLabel="Upload document" />
				</div>
			</div>

			{q.isError ? (
				<p className="text-destructive text-xs leading-relaxed" role="alert">
					Could not load instruments ({q.error instanceof Error ? q.error.message : "request failed"}). The list may be
					out of date until this succeeds — try refreshing the page.
				</p>
			) : null}
			{q.isLoading && <p className="text-muted-foreground text-xs">Loading attachments…</p>}
			{!q.isLoading && items.length === 0 ? (
				<DocumentInstrumentCard
					appointmentId={appointmentId}
					attachment={null}
					index={0}
					apiBaseWithoutSlash={base}
					meta={undefined}
					signerRoleByEmail={{}}
					onSavedSignerRoles={mergeSavedSignerRoles}
					myRole={myRole}
					myEmail={myEmail}
				/>
			) : null}
			<div className="flex flex-col gap-4">
				{items.map((att, idx) => (
					<DocumentInstrumentCard
						key={att.id}
						appointmentId={appointmentId}
						attachment={att}
						index={idx}
						apiBaseWithoutSlash={base}
						meta={projectMetaByFileId[att.fileObjectId]}
						signerRoleByEmail={signerRoleByFileId[att.fileObjectId] ?? {}}
						onSavedSignerRoles={mergeSavedSignerRoles}
						myRole={myRole}
						myEmail={myEmail}
					/>
				))}
			</div>
		</div>
	)
}
