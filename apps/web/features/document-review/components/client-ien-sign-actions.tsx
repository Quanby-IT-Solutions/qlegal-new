"use client"

import type { Route } from "next"
import Link from "next/link"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export interface ClientIenSignDocument {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	sortOrder: number
	versionFileIds?: string[]
}

export interface ClientIenActiveSigning {
	appointmentId: string
	documentFileId: string
}

export type ClientIenSignTurn = "ready" | "done" | "waiting-link" | "later"

export interface ClientIenSignItem {
	key: string
	label: string
	turn: ClientIenSignTurn
	href: Route | null
}

function documentFileIds(document: ClientIenSignDocument): string[] {
	return [document.fileObjectId, ...(document.versionFileIds ?? [])]
}

export function documentMatchesActiveSigning(
	document: ClientIenSignDocument,
	documentFileId: string
): boolean {
	return documentFileIds(document).includes(documentFileId)
}

function signHref(appointmentId: string, documentFileId: string): Route {
	const params = new URLSearchParams({
		documentFileId,
		role: "principal",
	})
	return `/appointments/${appointmentId}/ien-sign?${params.toString()}` as Route
}

function documentLabel(document: ClientIenSignDocument, index: number): string {
	return document.displayName?.trim() || document.documentType?.trim() || `Document ${index + 1}`
}

/**
 * Decide which `activeIenSigning` should drive the Sign IEN button.
 *
 * NEXT STEP / QChat uses the raw `activeIenSigning` (including pre-signed attestation).
 * Sign IEN only covers live / UNSIGNED documents. When the quicksign project file id was
 * rewritten (ENP-tenant meeting copy) it may not appear on any review file — still pass the
 * active target through so {@link buildClientIenSignItems} can unlock the current live doc
 * and match the QChat NEXT STEP. Suppress only when the active target is explicitly a
 * pre-signed review file.
 */
export function resolveActiveIenSigningForLiveSign(input: {
	activeIenSigning: ClientIenActiveSigning | null
	liveDocuments: ClientIenSignDocument[]
	reviewFiles: Array<{
		fileObjectId: string
		removedAt?: string | null
		clientSigningMode?: string | null
		signingMode?: string | null
		versions?: Array<{ fileObjectId: string }> | null
	}>
	requestSigningMode?: string | null
}): ClientIenActiveSigning | null {
	const active = input.activeIenSigning
	if (!active) return null
	if (input.liveDocuments.length === 0) return null

	const matchesLive = input.liveDocuments.some(document =>
		documentMatchesActiveSigning(document, active.documentFileId)
	)
	if (matchesLive) return active

	const matchesPreSignedFile = input.reviewFiles.some(file => {
		if (file.removedAt) return false
		const mode = file.clientSigningMode ?? file.signingMode ?? input.requestSigningMode ?? "live"
		if (mode !== "pre_signed") return false
		const ids = [file.fileObjectId, ...(file.versions ?? []).map(version => version.fileObjectId)]
		return ids.includes(active.documentFileId)
	})
	if (matchesPreSignedFile) return null

	return active
}

export function buildClientIenSignItems(input: {
	documents: ClientIenSignDocument[]
	activeIenSigning: ClientIenActiveSigning | null
	currentIndex: number
}): ClientIenSignItem[] {
	const ordered = [...input.documents].sort((a, b) => a.sortOrder - b.sortOrder || 0)
	const currentIndex = Math.max(1, input.currentIndex)

	if (ordered.length === 0) {
		if (!input.activeIenSigning) {
			return [
				{
					key: "pending",
					label: "Document",
					turn: "waiting-link",
					href: null,
				},
			]
		}
		return [
			{
				key: input.activeIenSigning.documentFileId,
				label: "Document",
				turn: "ready",
				href: signHref(input.activeIenSigning.appointmentId, input.activeIenSigning.documentFileId),
			},
		]
	}

	const active = input.activeIenSigning
	// Prefer an exact review-file / version match. If the QuickSign project file id was rewritten
	// (e.g. ENP-tenant meeting copy), that id may not appear on any review file — still unlock the
	// current queue document once links were sent so Sign IEN matches the QChat NEXT STEP.
	const matchedIndex = active
		? ordered.findIndex(document => documentMatchesActiveSigning(document, active.documentFileId))
		: -1

	return ordered.map((document, index) => {
		const position = index + 1
		const matchesActive = matchedIndex === index
		const unlockCurrentWithoutMatch = Boolean(active) && matchedIndex < 0 && position === currentIndex
		const isReady = matchesActive || unlockCurrentWithoutMatch
		const turn: ClientIenSignTurn = isReady
			? "ready"
			: position < currentIndex
				? "done"
				: position === currentIndex
					? "waiting-link"
					: "later"
		return {
			key: document.fileObjectId,
			label: documentLabel(document, index),
			turn,
			href: isReady && active ? signHref(active.appointmentId, active.documentFileId) : null,
		}
	})
}

export const WAITING_SIGNING_LINK_HINT = "Available once your notary sends the signing link."

function turnHint(turn: ClientIenSignTurn): string {
	if (turn === "ready") return "Your turn to sign this document."
	if (turn === "done") return "This document is already signed."
	if (turn === "waiting-link") return WAITING_SIGNING_LINK_HINT
	return "Available when it is this document's turn to sign."
}

export const ENP_LOCATION_REQUIRED_HINT =
	"Available after your notary verifies the signing location."
const PRESENCE_BEFORE_SIGNING_HINT = "We’ll verify your presence before opening the signing ceremony."

function actionHint(item: ClientIenSignItem, actionDisabled: boolean): string {
	if (item.turn === "ready") {
		return actionDisabled ? ENP_LOCATION_REQUIRED_HINT : PRESENCE_BEFORE_SIGNING_HINT
	}
	return turnHint(item.turn)
}

/** Sign IEN in the mobile sticky footer: enabled with a link, or disabled with its own hint. */
export type ClientIenFooterSignState =
	| { enabled: true; href: Route }
	| { enabled: false; reason: "waiting-link" | "location"; hint: string }

/**
 * Whether the phone footer's Sign IEN can open the signing link. Enabled only on the
 * document whose turn it is once the ENP has sent the links and verified the location.
 */
export function clientIenFooterSignState(input: {
	documents: ClientIenSignDocument[]
	activeIenSigning: ClientIenActiveSigning | null
	currentIndex: number
	actionDisabled: boolean
}): ClientIenFooterSignState {
	const ready = buildClientIenSignItems(input).find(item => item.turn === "ready" && item.href)
	if (!ready?.href) {
		return { enabled: false, reason: "waiting-link", hint: WAITING_SIGNING_LINK_HINT }
	}
	if (input.actionDisabled) {
		return { enabled: false, reason: "location", hint: ENP_LOCATION_REQUIRED_HINT }
	}
	return { enabled: true, href: ready.href }
}

function SignIenButton({
	item,
	actionDisabled,
}: {
	item: ClientIenSignItem
	actionDisabled: boolean
}) {
	if (item.turn === "ready" && item.href && !actionDisabled) {
		return (
			<Link href={item.href} className={buttonVariants()}>
				Sign IEN
			</Link>
		)
	}
	return (
		<Button
			type="button"
			variant="outline"
			disabled
			title={actionHint(item, actionDisabled)}
		>
			Sign IEN
		</Button>
	)
}

export function ClientIenSignActions({
	documents,
	activeIenSigning,
	currentIndex,
	layout,
	actionDisabled = false,
}: {
	documents: ClientIenSignDocument[]
	activeIenSigning: ClientIenActiveSigning | null
	currentIndex: number
	layout: "single" | "list"
	actionDisabled?: boolean
}) {
	const items = buildClientIenSignItems({ documents, activeIenSigning, currentIndex })

	if (layout === "single") {
		const item = items[0]
		if (!item) return null
		return (
			<>
				<SignIenButton item={item} actionDisabled={actionDisabled} />
				<span className="text-muted-foreground text-xs">{actionHint(item, actionDisabled)}</span>
			</>
		)
	}

	return (
		<section aria-label="Sign IEN" className="bg-card rounded-xl border p-4 shadow-xs">
			<div className="mb-3 space-y-1">
				<h2 className="text-sm font-semibold">Sign IEN</h2>
				<p className="text-muted-foreground text-sm leading-relaxed">
					{items.length} documents need your signature. Sign the one that is your turn. The others
					stay locked until then.
				</p>
			</div>
			<ul className="grid gap-3 sm:grid-cols-2">
				{items.map((item, index) => (
					<li
						key={item.key}
						className={cn(
							"flex min-w-0 flex-col gap-3 rounded-lg border px-3 py-3",
							item.turn === "ready" ? "border-primary/40 bg-primary/5" : "bg-muted/20"
						)}
					>
						<div className="flex min-w-0 items-start gap-3">
							<span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium">
								{index + 1}
							</span>
							<div className="min-w-0">
								<p className="truncate text-sm font-medium">{item.label}</p>
								<p className="text-muted-foreground text-xs leading-relaxed">
									{actionHint(item, actionDisabled)}
								</p>
							</div>
						</div>
						<div className="mt-auto">
							{item.turn === "ready" && item.href && !actionDisabled ? (
								<Link href={item.href} className={cn(buttonVariants({ size: "sm" }), "w-full")}>
									Sign IEN
								</Link>
							) : (
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled
									title={actionHint(item, actionDisabled)}
									className="w-full"
								>
									Sign IEN
								</Button>
							)}
						</div>
					</li>
				))}
			</ul>
		</section>
	)
}
