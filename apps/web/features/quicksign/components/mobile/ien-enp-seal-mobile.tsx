"use client"

import * as React from "react"
import {
	BubbleChatIcon,
	CheckmarkCircle02Icon,
	Copy01Icon,
	Download04Icon,
	EyeIcon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import { downloadFile } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { MobileFullscreenDocumentViewer } from "@/features/document-review/components/mobile/mobile-fullscreen-document-viewer"
import { useEdstDocumentsQuery } from "@/features/edst/api/edst.hooks"
import { EdstStatusChip } from "@/features/edst/components/edst-details-card"
import { EnpConfirmedEdstSheet } from "@/features/edst/components/enp-confirmed-edst-sheet"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"

import { useQuicksignNotarizedPdf } from "../quicksign-notarized-pdf-actions"
import {
	IEN_SHEET_BUTTON,
	IenPeekSheet,
	IenSheetActionPair,
	IenSheetChip,
	IenSheetDocumentRow,
	IenSheetFab,
} from "./ien-peek-sheet"

/**
 * ENP seal on phones: flat rows with separators. Principal with Copy link (the ENP signing
 * link, as before), then eDST details with its Saved chip and Edit (opens the eDST sheet).
 */
export function IenEnpSealRows({
	principalLabel,
	signUrl,
	copyDisabled,
	edstReviewRequestId,
}: {
	principalLabel: string
	signUrl: string | null
	copyDisabled: boolean
	/** eDST belongs to the review (first document only); null hides the row. */
	edstReviewRequestId: string | null
}) {
	const [edstOpen, setEdstOpen] = React.useState(false)
	const edstQ = useEdstDocumentsQuery("documentReviewRequest", edstReviewRequestId ?? "", {
		enabled: Boolean(edstReviewRequestId),
	})
	const edstDocuments = edstQ.data?.documents ?? []
	const showEdst = Boolean(edstReviewRequestId) && edstDocuments.length > 0
	const edstSaved = edstDocuments.length > 0 && edstDocuments.every(edstReceiptIsSaved)

	return (
		<div data-testid="ien-enp-seal-rows" className="flex flex-col">
			<div className="flex min-h-15 items-center gap-3 border-t py-2 last:border-b">
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-xs leading-snug font-semibold">Principal</p>
					<p className="truncate text-[15px] leading-snug font-semibold tracking-tight">
						{principalLabel || "—"}
					</p>
				</div>
				{signUrl ? (
					<button
						type="button"
						disabled={copyDisabled}
						className="text-primary inline-flex h-11 shrink-0 items-center gap-1.5 px-1 text-sm font-semibold whitespace-nowrap disabled:opacity-50"
						aria-label="Copy ENP signing link"
						onClick={() => {
							navigator.clipboard
								.writeText(signUrl)
								.then(() => toast.success("ENP signing link copied."))
								.catch(() => toast.error("Could not copy the ENP signing link."))
						}}
					>
						<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" aria-hidden />
						Copy link
					</button>
				) : null}
			</div>
			{showEdst && edstReviewRequestId ? (
				<div
					data-testid="ien-enp-seal-edst-row"
					className="flex min-h-15 items-center gap-3 border-t py-2 last:border-b"
				>
					<p className="min-w-0 flex-1 text-[15px] leading-snug font-semibold tracking-tight">
						eDST details
					</p>
					<EdstStatusChip saved={edstSaved} />
					<button
						type="button"
						className="text-primary inline-flex h-11 shrink-0 items-center px-1 text-sm font-semibold"
						aria-label="Edit eDST details"
						onClick={() => setEdstOpen(true)}
					>
						Edit
					</button>
					<EnpConfirmedEdstSheet
						source="documentReviewRequest"
						id={edstReviewRequestId}
						open={edstOpen}
						onOpenChange={setEdstOpen}
					/>
				</div>
			) : null}
		</div>
	)
}

/** QChat with the session client: the FAB on the peek sheet and its chat sheet. */
export function useIenSessionChat(peer: {
	userId: string | null | undefined
	name: string | null | undefined
	contextLabel: string
}) {
	const [open, setOpen] = React.useState(false)
	const peerUserId = peer.userId?.trim() || null
	const fab = peerUserId ? (
		<IenSheetFab
			label="Open QChat"
			data-testid="ien-session-qchat-fab"
			icon={<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />}
			onClick={() => setOpen(true)}
		>
			<DmPeerUnreadBadge peerUserId={peerUserId} />
		</IenSheetFab>
	) : null
	const sheet = peerUserId ? (
		<DmPeerChatSheet
			open={open}
			onOpenChange={setOpen}
			peerUserId={peerUserId}
			peerName={peer.name?.trim() || "Client"}
			contextLabel={peer.contextLabel}
		/>
	) : null
	return { fab, sheet }
}

/**
 * ENP seal Documents sheet: peeks as "Documents · 1 document · name"; open shows the
 * document row with its chips and Preview / Download. Preview opens the full-screen viewer.
 */
export function IenSealDocumentsSheet({
	documentTitle,
	principalLabel,
	chips,
	documentFileId,
	footer,
	placement,
	floatingAction,
}: {
	documentTitle: string
	principalLabel: string
	chips: React.ReactNode
	documentFileId: string | null
	footer?: React.ReactNode
	placement: "fixed" | "inline"
	floatingAction?: React.ReactNode
}) {
	const [viewerOpen, setViewerOpen] = React.useState(false)
	const [downloading, setDownloading] = React.useState(false)
	const fileObjectId = documentFileId?.trim() || ""

	async function handleDownload() {
		if (!fileObjectId) return
		setDownloading(true)
		try {
			await downloadFile(fileObjectId, documentTitle)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setDownloading(false)
		}
	}

	return (
		<>
			<IenPeekSheet
				title="Documents"
				meta={placement === "fixed" ? `1 document · ${documentTitle}` : documentTitle}
				label="Documents"
				placement={placement}
				footer={footer}
				floatingAction={floatingAction}
				data-testid="ien-seal-documents-sheet"
			>
				<IenSheetDocumentRow
					title={documentTitle}
					sub={`Principal: ${principalLabel || "—"}`}
					chips={chips}
				/>
				<IenSheetActionPair>
					<Button
						type="button"
						variant="outline"
						className="h-12 rounded-xl text-[15px] font-semibold"
						disabled={!fileObjectId}
						onClick={() => setViewerOpen(true)}
					>
						<HugeiconsIcon icon={EyeIcon} strokeWidth={2} className="size-5" aria-hidden />
						Preview
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-12 rounded-xl text-[15px] font-semibold"
						disabled={!fileObjectId || downloading}
						onClick={() => void handleDownload()}
					>
						{downloading ? (
							<Spinner className="size-4" />
						) : (
							<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" aria-hidden />
						)}
						Download
					</Button>
				</IenSheetActionPair>
			</IenPeekSheet>
			<MobileFullscreenDocumentViewer
				open={viewerOpen && Boolean(fileObjectId)}
				onOpenChange={setViewerOpen}
				fileObjectId={fileObjectId}
				displayName={documentTitle}
			/>
		</>
	)
}

/** The chips on a seal / notarized document row. */
export function IenSealDocumentChips({
	documentIndex,
	plotted,
	linksSent,
	linksLabel,
}: {
	documentIndex: number
	plotted: boolean
	linksSent: boolean
	linksLabel: string
}) {
	return (
		<>
			<IenSheetChip>Document {documentIndex}</IenSheetChip>
			{plotted ? <IenSheetChip>Plotted</IenSheetChip> : null}
			{linksSent ? (
				<IenSheetChip
					tone="ok"
					icon={<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-3" />}
				>
					{linksLabel}
				</IenSheetChip>
			) : null}
		</>
	)
}

/**
 * Notarized (sealed) document sheet for the ENP: peeks with the file name; open shows the
 * document with a Notarized chip and the password with Copy. The footer is Download + View
 * unless the caller supplies its own (e.g. Finish session while the book is not updated).
 */
export function IenNotarizedDocumentSheet({
	quicksignProjectId,
	appointmentId,
	documentFileId,
	documentTitle,
	principalLabel,
	isPreSigned,
	documentPassword,
	footer,
	placement,
	floatingAction,
}: {
	quicksignProjectId: string
	appointmentId: string
	documentFileId: string
	documentTitle: string
	principalLabel: string
	isPreSigned: boolean
	documentPassword: string | null
	/** Replaces the Download + View footer; Download and View then sit in the open sheet. */
	footer?: React.ReactNode
	placement: "fixed" | "inline"
	floatingAction?: React.ReactNode
}) {
	const notarized = useQuicksignNotarizedPdf({
		quicksignProjectId,
		appointmentId,
		documentFileId,
		documentTitle,
		isPreSigned,
		documentPassword,
	})
	const actions = (
		<>
			<Button
				type="button"
				variant="outline"
				className={cn(IEN_SHEET_BUTTON, "bg-card")}
				disabled={notarized.actionsBusy}
				onClick={() => void notarized.download()}
			>
				{notarized.downloading ? (
					<Spinner className="size-4" />
				) : (
					<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" aria-hidden />
				)}
				Download
			</Button>
			<Button
				type="button"
				className={IEN_SHEET_BUTTON}
				disabled={notarized.actionsBusy}
				onClick={() => void notarized.view()}
			>
				{notarized.viewPending ? (
					<Spinner className="size-4" />
				) : (
					<HugeiconsIcon icon={EyeIcon} strokeWidth={2} className="size-5" aria-hidden />
				)}
				View
			</Button>
		</>
	)

	return (
		<>
			<IenPeekSheet
				title="Notarized document"
				meta={documentTitle}
				tone="notarized"
				label="Notarized document"
				placement={placement}
				floatingAction={floatingAction}
				data-testid="ien-notarized-document-sheet"
				footer={footer ?? <div className="grid grid-cols-2 gap-2.5">{actions}</div>}
			>
				<IenSheetDocumentRow
					title={documentTitle}
					sub={`Principal: ${principalLabel || "—"}`}
					tone="notarized"
					chips={
						<IenSheetChip
							tone="ok"
							icon={
								<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-3" />
							}
						>
							Notarized
						</IenSheetChip>
					}
				/>
				<DocumentPasswordCopy password={notarized.documentPassword} variant="row" />
				{footer ? <IenSheetActionPair>{actions}</IenSheetActionPair> : null}
			</IenPeekSheet>
			{notarized.previewDialog}
		</>
	)
}
