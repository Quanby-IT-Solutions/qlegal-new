"use client"

import * as React from "react"

import type { FrameSkip, SigningScope } from "@repo/contracts"
import {
	FieldPlacementEditor,
	isServerOwnedField,
	recipientColorAt,
	type DocumentField,
	type Recipient,
	type SigningUiField,
} from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Toaster } from "@/core/components/ui/sonner"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	describeBackdropFailure,
	rawPdfBlocked,
	type QsignBackdropFailure,
} from "../lib/backdrop-failure"
import {
	certificateTextFieldsPlotted,
	certificateTextFieldsReminder,
} from "../lib/certificate-text-fields"
import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"
import {
	PLACEMENT_SYNC_MS,
	PLACEMENT_SYNC_QUIET_MS,
	placementFrozen,
	samePlacement,
} from "../lib/placement-sync"
import { placementPreviewLegend, placementPreviewOverlays } from "../lib/preview-overlays"
import {
	createQsignSigningUiDataSource,
	loadQsignNotarialBackdropOutcome,
	PLACEMENT_FROZEN_MESSAGE,
	type PlacementSigner,
	type QsignNotarialBackdrop,
	type ReplaceSigningFieldsResult,
} from "../lib/signing-ui-data-source"
import {
	QsignBackdropFailureNotice,
	QsignDocumentUnavailable,
} from "./qsign-backdrop-failure-notice"
import { QsignDocumentPreviewDialog } from "./qsign-document-preview-dialog"
import { QsignFrameSkipNotice } from "./qsign-frame-skip-notice"

type QsignFieldPlacementProps = {
	scope: SigningScope
	signers: readonly PlacementSigner[]
	documentName: string
	onSaved?: (result: ReplaceSigningFieldsResult) => void
	/** Meeting and review dialogs close after a successful replace. */
	closeOnSave?: boolean
	onClose?: () => void
	className?: string
	fill?: boolean
	/** Writes a drag that is still inside the placement debounce. */
	onRegisterFlush?: (flush: () => Promise<void>) => void
	/** Finish action for the mobile dock / desktop floating bar (flush then leave). */
	onDone?: () => void
	onComplete?: () => Promise<boolean> | boolean
	doneLabel?: string
	isSaving?: boolean
	requireSignaturesToComplete?: boolean
}

export function QsignFieldPlacement({
	scope,
	signers,
	documentName,
	onSaved,
	closeOnSave = false,
	onClose,
	className,
	fill = false,
	onRegisterFlush,
	onDone,
	doneLabel = "Done",
	isSaving = false,
	requireSignaturesToComplete = false,
}: QsignFieldPlacementProps) {
	const documentId =
		scope.kind === "quicksign" ? scope.quicksignProjectId : scope.documentFileObjectId
	const [url, setUrl] = React.useState<string | null>(null)
	const [backdrop, setBackdrop] = React.useState<QsignNotarialBackdrop | null>(null)
	const backdropRef = React.useRef<QsignNotarialBackdrop | null>(null)
	const [backdropFailure, setBackdropFailure] = React.useState<QsignBackdropFailure | null>(null)
	// Kept apart from the backdrop: a dropped preview does not change what sealing leaves off.
	const [frameSkips, setFrameSkips] = React.useState<FrameSkip[]>([])
	const [fields, setFields] = React.useState<SigningUiField[]>([])
	const [fieldsReady, setFieldsReady] = React.useState(false)
	const [workingFields, setWorkingFields] = React.useState<DocumentField[] | null>(null)
	const [frozen, setFrozen] = React.useState(false)
	const [previewOpen, setPreviewOpen] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [loading, setLoading] = React.useState(true)
	const fieldsDocumentKeyRef = React.useRef<string | null>(null)
	// Bumped by every applied field list, so an older read that lands later is dropped.
	const fieldsListSeqRef = React.useRef(0)
	const listenersRef = React.useRef({ onSaved, closeOnSave, onClose })
	listenersRef.current = { onSaved, closeOnSave, onClose }
	const currentSignersRef = React.useRef(signers)
	currentSignersRef.current = signers

	// The ENP is keyed by role and email, so replacing a synthetic notary id with the stored id
	// does not trigger an unnecessary field refresh.
	const signerKey = signers
		.map(signer =>
			signer.role === "notary"
				? `notary:${signer.email.trim().toLowerCase()}`
				: `${signer.id}:${signer.role}`
		)
		.sort()
		.join("|")
	const scopeKey = React.useMemo(() => JSON.stringify(scope), [scope])

	const dataSource = React.useMemo(
		() =>
			createQsignSigningUiDataSource({
				scope,
				signers,
				getSigners: () => currentSignersRef.current,
				onReplaced: result => {
					listenersRef.current.onSaved?.(result)
					if (listenersRef.current.closeOnSave) listenersRef.current.onClose?.()
				},
				onFrozen: () => setFrozen(true),
			}),
		// Signers and scope are read through stable keys so fresh array identities do not refetch fields.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by scopeKey and signerKey
		[scopeKey, signerKey]
	)

	React.useEffect(() => {
		let cancelled = false
		setLoading(true)
		setError(null)
		// The PDF and certificate backdrop are scoped to the document, not its signer roster.
		void (async () => {
			try {
				const [document, outcome] = await Promise.all([
					dataSource.loadDocument(documentId),
					loadQsignNotarialBackdropOutcome(scope),
				])
				const loadedBackdrop = outcome.backdrop
				// Contract Affecting Land: the backdrop just placed the certificate's fields. Read the
				// list again before the editor opens, so its first save cannot drop them.
				const placedList = loadedBackdrop?.certificateFieldsPlaced
					? await dataSource.listFields(documentId).catch(() => null)
					: null
				if (cancelled) {
					loadedBackdrop?.release()
					return
				}
				if (placedList) {
					fieldsListSeqRef.current += 1
					setFields(placedList)
					setWorkingFields(null)
				}
				backdropRef.current?.release()
				backdropRef.current = loadedBackdrop
				setBackdrop(loadedBackdrop)
				setBackdropFailure(outcome.failure)
				setFrameSkips(loadedBackdrop?.frameSkips ?? [])
				setUrl(document.url)
			} catch (loadError: unknown) {
				if (cancelled) return
				setError(getOrpcMutationErrorMessage(loadError, "Could not open this document."))
			} finally {
				if (!cancelled) setLoading(false)
			}
		})()
		return () => {
			cancelled = true
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- scope is read through scopeKey
	}, [scopeKey, documentId])

	React.useEffect(() => {
		let cancelled = false
		const fieldsDocumentKey = JSON.stringify([scopeKey, documentId])
		if (fieldsDocumentKeyRef.current !== fieldsDocumentKey) {
			fieldsDocumentKeyRef.current = fieldsDocumentKey
			setFieldsReady(false)
			setFields([])
			setWorkingFields(null)
		}
		const seq = ++fieldsListSeqRef.current
		void dataSource
			.listFields(documentId)
			.then(listed => {
				if (cancelled) return
				// A newer list (the land fields the backdrop placed) already arrived.
				if (seq === fieldsListSeqRef.current) setFields(listed)
				setFrozen(listed.some(field => field.signed))
				setFieldsReady(true)
			})
			.catch(loadError => {
				if (cancelled) return
				setError(getOrpcMutationErrorMessage(loadError, "Could not open this document."))
				setFieldsReady(true)
			})
		return () => {
			cancelled = true
		}
	}, [dataSource, documentId, scopeKey])

	// Light refresh (QUA-786): another open plot view may have moved a field —
	// onto another page, say — and the save emits no realtime event. Re-read
	// the list on the ceremony's 3-second beat and adopt it only when the
	// placement really differs from this editor's working copy, and never
	// while this editor's own edit may still be on its way to the server.
	const lastLocalEditAtRef = React.useRef(0)
	const workingFieldsRef = React.useRef<DocumentField[] | null>(null)
	workingFieldsRef.current = workingFields
	const listedFieldsRef = React.useRef<SigningUiField[]>(fields)
	listedFieldsRef.current = fields
	/** The server's list as of the last poll; null until the first one. */
	const lastSeenFieldsRef = React.useRef<SigningUiField[] | null>(null)
	const handleWorkingFieldsChange = React.useCallback((next: DocumentField[]) => {
		lastLocalEditAtRef.current = Date.now()
		setWorkingFields(next)
	}, [])
	React.useEffect(() => {
		if (!fieldsReady || frozen) return
		lastSeenFieldsRef.current = null
		let cancelled = false
		let inFlight = false
		const quiet = () => Date.now() - lastLocalEditAtRef.current < PLACEMENT_SYNC_QUIET_MS
		const id = window.setInterval(() => {
			if (inFlight || quiet()) return
			if (typeof document !== "undefined" && document.visibilityState === "hidden") return
			inFlight = true
			void dataSource
				.listFields(documentId)
				.then(listed => {
					if (cancelled || quiet()) return
					// Nothing new on the server since the last look: leave the working
					// copy alone, even when it differs (a save that failed is still the
					// user's work, not something to overwrite).
					const lastSeen = lastSeenFieldsRef.current ?? listedFieldsRef.current
					if (samePlacement(toExistingFields(lastSeen), listed)) return
					lastSeenFieldsRef.current = listed
					const local = workingFieldsRef.current ?? toExistingFields(listedFieldsRef.current)
					// The server caught up with this editor's own save.
					if (samePlacement(local, listed)) return
					setFields(listed)
					setWorkingFields(null)
					if (placementFrozen(listed)) setFrozen(true)
				})
				.catch(() => {
					// Keep the working copy; the next beat tries again.
				})
				.finally(() => {
					inFlight = false
				})
		}, PLACEMENT_SYNC_MS)
		return () => {
			cancelled = true
			window.clearInterval(id)
		}
	}, [dataSource, documentId, fieldsReady, frozen])

	React.useEffect(
		() => () => {
			backdropRef.current?.release()
			backdropRef.current = null
		},
		[]
	)

	const unviewable = rawPdfBlocked(backdropFailure)
	// Parties who signed the pre-signed upload take no fields. Keep one only if a field is
	// already bound to them, so a frozen set never shows an orphaned field.
	const placeableSigners = React.useMemo(
		() =>
			signers.filter(
				signer => !signer.signedOnUpload || fields.some(field => field.recipientId === signer.id)
			),
		[signers, fields]
	)
	const signedOnUploadNames = React.useMemo(
		() =>
			signers
				.filter(signer => !placeableSigners.includes(signer))
				.map(signer => signer.name.trim() || signer.email.trim() || "Signer"),
		[signers, placeableSigners]
	)
	const recipients = React.useMemo(() => toRecipients(placeableSigners), [placeableSigners])
	const existingFields = React.useMemo(() => toExistingFields(fields), [fields])
	// ENP body signature is optional — locked certificate slot covers notarization.
	// Non-notary parties who still sign each need a hand-placed signature.
	const requiredSigners = placeableSigners.filter(signer => signer.role !== "notary")
	const signaturesComplete =
		placeableSigners.length > 0 &&
		requiredSigners.every(signer =>
			(workingFields ?? existingFields).some(
				field =>
					field.type === "SIGNATURE" &&
					field.recipientId === signer.id &&
					!isServerOwnedField(field)
			)
		)
	// Contract Affecting Land: the ENP's own text fields on the certificate's empty blanks.
	const certificateTextFieldsRequired = backdrop?.certificateTextFieldsRequired ?? 0
	const notaryRecipientIds = React.useMemo(
		() =>
			new Set(placeableSigners.filter(signer => signer.role === "notary").map(signer => signer.id)),
		[placeableSigners]
	)
	const certificateTextFieldsMissing = certificateTextFieldsReminder(
		certificateTextFieldsRequired,
		certificateTextFieldsRequired > 0 && backdrop
			? certificateTextFieldsPlotted(
					workingFields ?? existingFields,
					notaryRecipientIds,
					backdrop.contentPageCount
				)
			: 0
	)
	const completionDisabled =
		requireSignaturesToComplete && (!signaturesComplete || certificateTextFieldsMissing !== null)
	// The preview shows the working copy, so a field placed a moment ago is already in it.
	// Built only while the preview is open; it never feeds completionDisabled.
	const previewFields = React.useMemo(
		() =>
			previewOpen ? placementPreviewOverlays(workingFields ?? existingFields, recipients) : [],
		[previewOpen, workingFields, existingFields, recipients]
	)
	const previewLegend = React.useMemo(
		() => (previewOpen ? placementPreviewLegend(workingFields ?? existingFields, recipients) : []),
		[previewOpen, workingFields, existingFields, recipients]
	)

	return (
		<div
			className={cn(
				"flex flex-col gap-3",
				fill ? "h-full min-h-0 flex-1" : "h-[min(72vh,820px)] min-h-[28rem]",
				className
			)}
		>
			<Toaster />
			{frozen ? (
				<p
					role="status"
					className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100"
				>
					{PLACEMENT_FROZEN_MESSAGE}
				</p>
			) : null}
			{!loading ? <QsignBackdropFailureNotice failure={backdropFailure} /> : null}
			{signedOnUploadNames.length > 0 ? (
				<p role="note" className="text-muted-foreground text-xs">
					Already signed the uploaded document, no fields needed: {signedOnUploadNames.join(", ")}
				</p>
			) : null}
			<QsignFrameSkipNotice skips={frameSkips} />
			{certificateTextFieldsMissing ? (
				<p role="note" className="text-muted-foreground text-xs">
					{certificateTextFieldsMissing}
				</p>
			) : null}
			{error ? (
				<p className="text-destructive text-sm" role="alert">
					{error}
				</p>
			) : null}
			{loading || (!fieldsReady && !error) ? (
				<div className="text-muted-foreground flex flex-1 items-center justify-center gap-2 text-sm">
					<Spinner className="size-4" />
					Loading the document…
				</div>
			) : unviewable ? (
				// The original cannot be drawn (encrypted, unreadable, no pages, missing from storage),
				// and handing it to the viewer would only trade this alert for a password prompt loop
				// or an error panel. No editor means no way to place a field on it.
				<QsignDocumentUnavailable
					message="Signature fields can't be placed on this document until it is replaced with a copy that can be opened."
					onClose={onClose}
				/>
			) : url ? (
				<div
					className="flex min-h-0 flex-1 flex-col"
					data-testid="placement-editor-frame"
					aria-disabled={frozen}
					inert={frozen ? true : undefined}
				>
					<FieldPlacementEditor
						documentId={documentId}
						documentUrl={backdrop?.url ?? url}
						documentName={documentName}
						workerSrc={QSIGN_PDF_WORKER_SRC}
						recipients={recipients}
						existingFields={existingFields}
						initialFieldType={null}
						onFieldsChange={handleWorkingFieldsChange}
						doneDisabled={completionDisabled}
						doneDisabledReason={
							signaturesComplete && certificateTextFieldsMissing
								? certificateTextFieldsMissing
								: "Finish plotting signature fields for every client who still needs to sign."
						}
						onPreview={() => setPreviewOpen(true)}
						signersFixed
						fieldablePageCount={
							// Contract Affecting Land: the certificate page is plotted like any page.
							backdrop?.certificateFieldable ? undefined : backdrop?.contentPageCount
						}
						dataSource={dataSource}
						onRegisterFlush={onRegisterFlush}
						onDone={onDone}
						doneLabel={doneLabel}
						isSaving={isSaving}
						onDocumentUnavailable={() => {
							// A dead blob URL or an expired signed URL: drop the backdrop
							// and fall back to a fresh plain document URL.
							backdropRef.current?.release()
							backdropRef.current = null
							setBackdrop(null)
							// Keep a specific reason already on screen (for example
							// BACKDROP_ORIGINAL_UNAVAILABLE) rather than replacing it with the generic one.
							setBackdropFailure(current => current ?? describeBackdropFailure(null))
							void dataSource.loadDocument(documentId).then(document => setUrl(document.url))
						}}
					/>
				</div>
			) : null}
			<QsignDocumentPreviewDialog
				open={previewOpen}
				onOpenChange={setPreviewOpen}
				title="Preview: where the fields sit"
				description="A read-only view of the document with each signer's fields where you placed them. Signature and initials fields show a sample mark, fitted the same way a real signature is drawn and clipped to the box, so you can check position and whether the mark would overflow. The sample is not saved, and you can complete plotting without opening this."
				documentUrl={backdrop?.url ?? url}
				fields={previewFields}
				legend={previewLegend}
			/>
		</div>
	)
}

export function QsignPlacementDialog({
	open,
	onOpenChange,
	onSaved,
	onComplete,
	...rest
}: QsignFieldPlacementProps & {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const flushRef = React.useRef<(() => Promise<void>) | null>(null)
	const closingRef = React.useRef(false)
	const [isCompleting, setIsCompleting] = React.useState(false)

	React.useEffect(() => {
		if (open) closingRef.current = false
	}, [open])

	async function closeAfterFlush() {
		if (closingRef.current) return
		closingRef.current = true
		try {
			await flushRef.current?.()
		} finally {
			onOpenChange(false)
		}
	}

	async function completeAfterFlush() {
		if (isCompleting) return
		setIsCompleting(true)
		try {
			await flushRef.current?.()
			const completed = (await onComplete?.()) ?? true
			if (completed) onOpenChange(false)
		} finally {
			setIsCompleting(false)
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (next) onOpenChange(true)
				else void closeAfterFlush()
			}}
		>
			<DialogContent className="flex h-[min(92dvh,960px)] w-[min(96vw,1200px)] max-w-none flex-col gap-3 overflow-hidden p-4 sm:max-w-none">
				<DialogHeader className="pr-8">
					<DialogTitle>Place signature fields</DialogTitle>
					<DialogDescription>
						Place fields for each signer. They save as you work. Choose Done when you finish.
					</DialogDescription>
				</DialogHeader>
				{open ? (
					<QsignFieldPlacement
						{...rest}
						fill
						onSaved={onSaved}
						onRegisterFlush={flush => {
							flushRef.current = flush
						}}
					/>
				) : null}
				<DialogFooter>
					{onComplete ? (
						<Button type="button" onClick={() => void completeAfterFlush()} disabled={isCompleting}>
							{isCompleting ? "Completing plotting…" : "Complete plotting"}
						</Button>
					) : null}
					<Button type="button" variant="outline" onClick={() => void closeAfterFlush()}>
						Done
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function toRecipients(signers: readonly PlacementSigner[]): Recipient[] {
	return signers.map((signer, index) => ({
		id: signer.id,
		email: signer.email.trim() || `${signer.id}@placeholder.invalid`,
		name: signer.name.trim() || "Signer",
		role: "SIGNER",
		color: recipientColorAt(index),
		userId: signer.id,
		isNotary: signer.role === "notary",
	}))
}

function toExistingFields(fields: readonly SigningUiField[]): DocumentField[] {
	return fields.map(field => ({
		id: field.id,
		type: field.type as DocumentField["type"],
		label: field.label,
		required: field.required ?? true,
		options: field.options ?? [],
		position: { x: field.x, y: field.y, pageNumber: field.pageNumber },
		size: { width: field.width, height: field.height },
		rotation: field.rotation,
		recipientId: field.recipientId ?? "",
		placeholder: field.placeholder,
		purpose:
			field.purpose === "notary_certificate_signature" ? "notary_certificate_signature" : null,
	}))
}
