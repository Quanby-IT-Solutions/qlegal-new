"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { BubbleChatIcon, EyeIcon, RepeatIcon, SquareLock02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	documentNotarizationModeLabel,
	partySigningStatusLabel,
	signingPartyDisplayName,
	signingPartyRoleLabel,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import {
	IEN_SHEET_BUTTON,
	IenPeekSheet,
	ienPeekSheetSpacerClass,
	IenSheetChip,
	IenSheetFab,
	IenSheetTile,
} from "@/features/quicksign/components/mobile/ien-peek-sheet"
import type { NextStep } from "@/features/session-flow/lib/next-step-guidance"

import { sessionModeLabel } from "../../lib/constants"
import {
	clientIenFooterSignState,
	type ClientIenActiveSigning,
	type ClientIenFooterSignState,
	type ClientIenSignDocument,
} from "../client-ien-sign-actions"
import { ReplaceReviewFileVersionButton } from "../replace-review-file-version-button"
import { MobileFullscreenDocumentViewer } from "./mobile-fullscreen-document-viewer"

/** One version of one document in the mobile Documents sheet. */
export interface ClientIenApprovedDocumentRow {
	fileObjectId: string
	documentKey: string
	displayName: string | null
	latest: boolean
	sizeLabel: string | null
	removedReason: string | null
}

export interface ClientIenApprovedPartyRow {
	key: string
	name: string
	role: string
	/** "Unsigned" / "Pre-signed" when the document records a per-party status. */
	statusLabel: string | null
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	return (
		(parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
	).toUpperCase()
}

/**
 * Notary first, then the signing parties of the first live document (Principal, then any
 * witnesses), separated by rules. Without stored parties the booking client is the Principal.
 */
export function clientIenApprovedPartyRows(
	request: Pick<DocumentReviewRequest, "enpName" | "clientName" | "files">
): ClientIenApprovedPartyRow[] {
	const rows: ClientIenApprovedPartyRow[] = []
	if (request.enpName?.trim()) {
		rows.push({ key: "notary", name: request.enpName.trim(), role: "Notary", statusLabel: null })
	}
	const file = request.files.find(
		item => !item.removedReason?.trim() && (item.clientSigningDetails?.parties.length ?? 0) > 0
	)
	const parties = file?.clientSigningDetails?.parties ?? []
	if (parties.length === 0) {
		rows.push({
			key: "principal",
			name: request.clientName,
			role: "Principal",
			statusLabel: null,
		})
		return rows
	}
	parties.forEach((party, index) => {
		rows.push({
			key: `party-${index}`,
			name: signingPartyDisplayName(party) || (index === 0 ? request.clientName : "Party"),
			role: signingPartyRoleLabel(party.role, index),
			statusLabel: partySigningStatusLabel(party.signingStatus),
		})
	})
	return rows
}

/** Collapsed: "1 document · name.pdf". Open: "1 document". Several: "N documents". */
export function clientIenApprovedSheetMeta(
	rows: readonly ClientIenApprovedDocumentRow[],
	expanded: boolean
): string {
	const documents = rows.filter(row => row.latest && !row.removedReason)
	const count = documents.length
	const label = `${count} document${count === 1 ? "" : "s"}`
	const only = count === 1 ? documents[0] : null
	if (!expanded && only) return `${label} · ${only.displayName?.trim() || "Document"}`
	return label
}

function documentSubLine(row: ClientIenApprovedDocumentRow): string | null {
	if (row.removedReason) return `Removed — ${row.removedReason}`
	const parts = [row.sizeLabel, row.latest ? "Latest version" : null].filter(Boolean)
	return parts.length > 0 ? parts.join(" · ") : null
}

const FOOTER_BUTTON = "h-12 w-full rounded-xl text-base font-semibold"

/**
 * Mobile (< md) client upload-request page for an approved IEN request: one status card
 * (IEN + In-Person, Approved, Notary and Principal rows), the Waiting / Next step box, and
 * the documents in a peeking sheet whose sticky footer holds Cancel and Sign IEN. Each
 * document row carries its own compact Replace and View at the row end (approved change
 * to mockup 02). Desktop keeps the existing page.
 */
export function ClientIenApprovedMobile({
	request,
	statusLabel,
	nextStep,
	documents,
	replace,
	sign,
	cancel,
	showChat,
	onOpenChat,
	hideSign = false,
}: {
	request: DocumentReviewRequest
	statusLabel: string
	nextStep: NextStep | null
	documents: ClientIenApprovedDocumentRow[]
	/** Per-document Replace (new version); null when the viewer cannot upload versions. */
	replace: {
		viewer: "client" | "assigned-enp"
		canUploadVersions: boolean
		closedReason: string | null
	} | null
	sign: {
		documents: ClientIenSignDocument[]
		activeIenSigning: ClientIenActiveSigning | null
		currentIndex: number
		/** The ENP's signing-location check is not fresh yet. */
		locationPending: boolean
	}
	/** Cancel in the sticky footer (the existing client cancel control). */
	cancel: React.ReactNode
	showChat: boolean
	onOpenChat: () => void
	/** The client ticked "I'm not a signer" on every document: no Sign IEN for them. */
	hideSign?: boolean
}) {
	const [expanded, setExpanded] = React.useState(false)
	const [viewTarget, setViewTarget] = React.useState<{
		fileObjectId: string
		displayName: string
	} | null>(null)
	const modeLabel =
		documentNotarizationModeLabel(
			request.files.find(
				file => !file.removedReason?.trim() && file.clientSigningDetails?.notarizationMode
			)?.clientSigningDetails?.notarizationMode
		) ??
		documentNotarizationModeLabel(request.sessionMode) ??
		"IEN"
	const sessionLabel = sessionModeLabel(request.sessionMode)
	const parties = clientIenApprovedPartyRows(request)
	const signState = clientIenFooterSignState({
		documents: sign.documents,
		activeIenSigning: sign.activeIenSigning,
		currentIndex: sign.currentIndex,
		actionDisabled: sign.locationPending,
	})

	const chatFab =
		showChat && request.enpId ? (
			<IenSheetFab
				label="Open QChat"
				data-testid="client-ien-approved-qchat-fab"
				icon={<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />}
				onClick={onOpenChat}
			>
				<DmPeerUnreadBadge peerUserId={request.enpId} />
			</IenSheetFab>
		) : null

	const footer = (
		<div data-testid="client-ien-approved-footer">
			<div className="grid grid-cols-2 gap-2.5">
				{cancel ? (
					<div className="[&>button]:border-destructive/55 [&>button]:text-destructive [&>button]:hover:text-destructive min-w-0 [&>button]:h-12 [&>button]:w-full [&>button]:rounded-xl [&>button]:text-base [&>button]:font-semibold">
						{cancel}
					</div>
				) : (
					<span aria-hidden />
				)}
				{hideSign ? <span aria-hidden /> : <SignIenFooterButton state={signState} />}
			</div>
			{signState.enabled || hideSign ? null : (
				<p
					data-testid="client-ien-approved-sign-hint"
					className="text-muted-foreground mt-1.5 text-right text-[11.5px] leading-snug font-medium"
				>
					{signState.hint}
				</p>
			)}
		</div>
	)

	return (
		<div className="space-y-3" data-testid="client-ien-approved-mobile">
			<section
				aria-label="Request summary"
				data-testid="client-ien-approved-status-card"
				className="bg-card min-w-0 overflow-hidden rounded-xl border px-4 pt-4 pb-3 text-sm shadow-xs"
			>
				<div className="flex items-center justify-between gap-3">
					<div className="flex min-w-0 items-center gap-2">
						<span className="text-[17px] leading-tight font-bold tracking-tight">{modeLabel}</span>
						<span className="bg-secondary text-secondary-foreground inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap">
							{sessionLabel}
						</span>
					</div>
					<span
						data-testid="client-ien-approved-status-chip"
						className="bg-primary text-primary-foreground inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold whitespace-nowrap"
					>
						{statusLabel}
					</span>
				</div>
				<div className="mt-3.5 flex flex-col">
					{parties.map(party => (
						<div
							key={party.key}
							data-testid="client-ien-approved-party-row"
							className="flex items-center gap-2.5 border-t py-2.5 last:pb-0"
						>
							<span
								aria-hidden
								className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
							>
								{initials(party.name)}
							</span>
							<div className="min-w-0 flex-1">
								<p className="truncate text-sm font-semibold">{party.name}</p>
								<p className="text-muted-foreground text-xs">{party.role}</p>
							</div>
							{party.statusLabel ? (
								<span className="bg-background text-muted-foreground inline-flex h-[22px] shrink-0 items-center rounded-full border px-2 text-[11px] font-semibold whitespace-nowrap">
									{party.statusLabel}
								</span>
							) : null}
						</div>
					))}
				</div>
			</section>

			{nextStep ? (
				<div
					role="status"
					data-testid="client-ien-approved-next-step"
					className="border-primary/25 bg-primary/5 min-w-0 rounded-xl border px-3.5 py-3 text-sm"
				>
					<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
						{nextStep.waitingOnOthers ? "Waiting" : "Next step"}
					</p>
					<p className="mt-0.5 leading-relaxed">{nextStep.instruction}</p>
				</div>
			) : null}

			{/* Room for the collapsed sheet, the footer and (while disabled) the hint under it. */}
			<div
				aria-hidden
				className={
					signState.enabled
						? ienPeekSheetSpacerClass(true)
						: "h-[calc(12rem+max(1.5rem,env(safe-area-inset-bottom)))]"
				}
			/>
			<IenPeekSheet
				title="Documents"
				meta={clientIenApprovedSheetMeta(documents, expanded)}
				expanded={expanded}
				onExpandedChange={setExpanded}
				floatingAction={chatFab}
				footer={footer}
				label="Documents"
				data-testid="client-ien-approved-documents-sheet"
			>
				<ul>
					{documents.map(row => (
						<li key={row.fileObjectId}>
							<ClientIenApprovedDocumentItem
								row={row}
								request={request}
								replace={replace}
								onView={() =>
									setViewTarget({
										fileObjectId: row.fileObjectId,
										displayName: row.displayName?.trim() || "Document",
									})
								}
							/>
						</li>
					))}
				</ul>
			</IenPeekSheet>
			{viewTarget ? (
				<MobileFullscreenDocumentViewer
					open
					onOpenChange={open => {
						if (!open) setViewTarget(null)
					}}
					fileObjectId={viewTarget.fileObjectId}
					displayName={viewTarget.displayName}
				/>
			) : null}
		</div>
	)
}

const ROW_ACTION =
	"bg-card h-9 shrink-0 gap-1.5 rounded-[10px] border px-2.5 text-[13px] font-semibold [&_svg:not([class*='size-'])]:size-4"

/** One document: tile, name, size · Latest version, chips — Replace and View inline at the end. */
function ClientIenApprovedDocumentItem({
	row,
	request,
	replace,
	onView,
}: {
	row: ClientIenApprovedDocumentRow
	request: DocumentReviewRequest
	replace: {
		viewer: "client" | "assigned-enp"
		canUploadVersions: boolean
		closedReason: string | null
	} | null
	onView: () => void
}) {
	const name = row.displayName?.trim() || "Document"
	const sub = documentSubLine(row)
	const showReplace = Boolean(replace) && row.latest && !row.removedReason
	return (
		<div
			data-testid="client-ien-approved-document-row"
			className={cn(
				"flex items-center gap-3 border-t py-3",
				row.removedReason && "text-muted-foreground opacity-70"
			)}
		>
			<IenSheetTile />
			<div className="min-w-0 flex-1">
				<p
					className={cn(
						"text-[15px] leading-snug font-semibold tracking-tight break-all",
						row.removedReason && "line-through"
					)}
				>
					{name}
				</p>
				{sub ? (
					<p className="text-muted-foreground mt-0.5 text-[12.5px] leading-snug">{sub}</p>
				) : null}
				{row.latest && !row.removedReason ? (
					<div className="mt-2 flex flex-wrap gap-1.5">
						<IenSheetChip tone="primary">Used for signing</IenSheetChip>
					</div>
				) : null}
			</div>
			<div className="flex shrink-0 items-center gap-1.5">
				{showReplace && replace ? (
					<ReplaceReviewFileVersionButton
						request={request}
						documentKey={row.documentKey}
						displayName={row.displayName}
						viewer={replace.viewer}
						className={ROW_ACTION}
						icon={<HugeiconsIcon icon={RepeatIcon} aria-hidden />}
						disabled={!replace.canUploadVersions}
						disabledReason={
							replace.canUploadVersions
								? (replace.closedReason ?? undefined)
								: "Available after the client has paid the quote"
						}
					/>
				) : null}
				<Button
					type="button"
					variant="outline"
					aria-label={`View ${name}`}
					className={ROW_ACTION}
					onClick={onView}
				>
					<HugeiconsIcon icon={EyeIcon} strokeWidth={2} aria-hidden />
					View
				</Button>
			</div>
		</div>
	)
}

function SignIenFooterButton({ state }: { state: ClientIenFooterSignState }) {
	if (state.enabled) {
		return (
			<Link
				href={state.href as Route}
				className={cn(buttonVariants(), FOOTER_BUTTON, IEN_SHEET_BUTTON)}
				data-testid="client-ien-approved-sign"
			>
				Sign IEN
			</Link>
		)
	}
	return (
		<Button
			type="button"
			disabled
			title={state.hint}
			data-testid="client-ien-approved-sign"
			data-reason={state.reason}
			className={cn(FOOTER_BUTTON, "disabled:opacity-50")}
		>
			<HugeiconsIcon icon={SquareLock02Icon} strokeWidth={2} className="size-[18px]" aria-hidden />
			Sign IEN
		</Button>
	)
}
