"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	notarialActRequiresUnsigned,
	type DocumentNotarizationMode,
	type PhNotarialDocumentType,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"

import {
	copyDocumentDetailsFrom,
	copySourceOptions,
	restoreDocumentEntry,
} from "../lib/copy-document-details"
import { deriveGuidedSteps } from "../lib/guided-upload-steps"
import {
	autofillPlansMatch,
	copyEligibleNotarizationDetails,
	createInitialNotarizationDocumentDetails,
	isUntouchedNotarizationDetails,
	noteNewlyAddedUploadIds,
	planNotarizationDetailsAutofill,
	propagateAutofillDetailsWhileEnabled,
	resolveNotarizationDocumentDetails,
	resolvePersistedNotarizationDocumentType,
	seedNewlyAddedDocumentDetails,
	validateNotarizationDocumentDetails,
	type NotarizationAutofillPlan,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
import { revealAndFocusFirstInvalidField } from "../lib/scroll-form-error"
import {
	canShowNextQuoteDocument,
	canShowPreviousQuoteDocument,
	clampQuoteDocumentPage,
	quoteDocumentPositionLabel,
	shouldPaginateQuoteDocuments,
} from "../lib/send-quote-document-pages"
import {
	copyEligibleUploadDocumentDraft,
	createUploadDocumentDraft,
	describeUploadDocumentDraftErrors,
	documentUploadLabel,
	isUntouchedUploadDocumentDraft,
	planUploadDraftAutofill,
	propagateUploadDraftAutofillWhileEnabled,
	resolveUploadDocumentDraft,
	seedNewlyAddedUploadDrafts,
	summarizeUploadDocumentDraftErrors,
	syncUploaderIdentity,
	uploadDraftAutofillPlansMatch,
	uploadDraftToSigningDetails,
	validateUploadDocumentDraft,
	type UploadDocumentDraft,
	type UploadDraftAutofillPlan,
	type UploaderIdentity,
} from "../lib/upload-document-draft"
import { useUploadGuide } from "../lib/use-upload-guide"
import type { UploadedDocument } from "./documents-upload-step"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"
import { UploadGuideBar, UploadGuideOverlay } from "./upload-guide-ui"

export type OnBehalfUploadDocumentPayload = {
	fileObjectId: string
	displayName?: string
	documentType?: string
	phDocumentType?: PhNotarialDocumentType
	documentTypeOther?: string
	purposeOfNotarization: string
	notarizationType: NonNullable<NotarizationDocumentDetails["notarizationType"]>
	signingDetails: ReturnType<typeof uploadDraftToSigningDetails>
}

export type OnBehalfUploadDocumentDetailsStepHandle = {
	validate: () => boolean
	buildDocuments: () => OnBehalfUploadDocumentPayload[]
	collectErrors: () => string[]
}

type AutofillOverwriteRow = {
	fileObjectId: string
	documentName: string
	field: string
	label: string
	fromLabel: string
	toLabel: string
}

type AutofillPreviewState = {
	details: NotarizationAutofillPlan
	drafts: UploadDraftAutofillPlan
}

function groupAutofillOverwrites(overwrites: readonly AutofillOverwriteRow[]) {
	const groups: {
		fileObjectId: string
		documentName: string
		rows: AutofillOverwriteRow[]
	}[] = []
	for (const row of overwrites) {
		const last = groups[groups.length - 1]
		if (last && last.fileObjectId === row.fileObjectId) last.rows.push(row)
		else
			groups.push({ fileObjectId: row.fileObjectId, documentName: row.documentName, rows: [row] })
	}
	return groups
}

function pruneNotarizationDetails(
	current: Record<string, NotarizationDocumentDetails>,
	ids: readonly string[]
): Record<string, NotarizationDocumentDetails> {
	const idSet = new Set(ids)
	const stale = Object.keys(current).filter(id => !idSet.has(id))
	if (stale.length === 0) return current
	const next = { ...current }
	for (const id of stale) delete next[id]
	return next
}

function destinationIdsFromPlan(orderedIds: readonly string[], sourceId: string): Set<string> {
	return new Set(orderedIds.filter(id => id !== sourceId))
}

export const OnBehalfUploadDocumentDetailsStep = React.forwardRef<
	OnBehalfUploadDocumentDetailsStepHandle,
	{
		documents: UploadedDocument[]
		uploader: UploaderIdentity
		/** Locks meeting mode to the request-level session mode chosen on step 1. */
		lockedMode?: DocumentNotarizationMode | null
		enpName?: string | null
		disabled?: boolean
		/** Guided upload layer only — same fields when false/omitted. */
		pageLayout?: boolean
		guided?: boolean
		className?: string
		/** Secretary upload for a client: hide "I'm not a signer" and never save it as set. */
		hideUploaderNotSigner?: boolean
	}
>(function OnBehalfUploadDocumentDetailsStep(
	{
		documents,
		uploader,
		lockedMode = null,
		enpName = null,
		disabled = false,
		guided = false,
		pageLayout = false,
		className,
		hideUploaderNotSigner = false,
	},
	ref
) {
	const [notarizationByFile, setNotarizationByFile] = React.useState<
		Record<string, NotarizationDocumentDetails>
	>({})
	const [draftByFile, setDraftByFile] = React.useState<Record<string, UploadDocumentDraft>>({})
	const [detailsAttempted, setDetailsAttempted] = React.useState(false)
	const [detailsErrorAttempt, setDetailsErrorAttempt] = React.useState(0)
	const [documentPageIndex, setDocumentPageIndex] = React.useState(0)
	const [autofillAllDocuments, setAutofillAllDocuments] = React.useState(false)
	const [autofillPreview, setAutofillPreview] = React.useState<AutofillPreviewState | null>(null)
	const seenUploadIdsRef = React.useRef<Set<string>>(new Set())
	const autofillPinnedDetailsIdsRef = React.useRef<Set<string>>(new Set())
	const autofillPinnedDraftIdsRef = React.useRef<Set<string>>(new Set())
	const autofillMirroredSourceRef = React.useRef<NotarizationDocumentDetails | null>(null)
	const autofillMirroredDraftRef = React.useRef<UploadDocumentDraft | null>(null)
	const detailsSectionRef = React.useRef<HTMLElement | null>(null)
	const guideScrollRef = React.useRef<HTMLDivElement>(null)
	const guideRootRef = React.useRef<HTMLDivElement>(null)

	React.useEffect(() => {
		setDraftByFile(current => {
			let changed = false
			const next: Record<string, UploadDocumentDraft> = {}
			for (const doc of documents) {
				const existing = current[doc.fileObjectId]
				const synced = existing
					? syncUploaderIdentity(existing, uploader)
					: createUploadDocumentDraft(uploader, lockedMode)
				if (synced !== existing) changed = true
				next[doc.fileObjectId] = synced
			}
			if (Object.keys(current).some(id => !(id in next))) changed = true
			return changed ? next : current
		})
	}, [documents, lockedMode, uploader])

	React.useEffect(() => {
		const currentIds = documents.map(doc => doc.fileObjectId)
		const noted = noteNewlyAddedUploadIds(seenUploadIdsRef.current, currentIds)
		seenUploadIdsRef.current = noted.seen
		const sourceId = currentIds[0]
		const currentIdSet = new Set(currentIds)
		for (const id of [...autofillPinnedDetailsIdsRef.current]) {
			if (!currentIdSet.has(id)) autofillPinnedDetailsIdsRef.current.delete(id)
		}
		for (const id of [...autofillPinnedDraftIdsRef.current]) {
			if (!currentIdSet.has(id)) autofillPinnedDraftIdsRef.current.delete(id)
		}
		setNotarizationByFile(current => {
			const pruned = pruneNotarizationDetails(current, currentIds)
			let next = pruned
			if (autofillAllDocuments && sourceId && currentIds.length >= 2 && noted.addedIds.length > 0) {
				const source = resolveNotarizationDocumentDetails(pruned, sourceId)
				next = seedNewlyAddedDocumentDetails({
					autofillEnabled: true,
					sourceId,
					source,
					addedIds: noted.addedIds,
					detailsByFile: pruned,
				})
				for (const id of noted.addedIds) {
					if (id !== sourceId) autofillPinnedDetailsIdsRef.current.add(id)
				}
			}
			const propagated = propagateAutofillDetailsWhileEnabled({
				autofillEnabled: autofillAllDocuments,
				documents,
				detailsByFile: next,
				pinnedIds: autofillPinnedDetailsIdsRef.current,
				lastMirroredSource: autofillMirroredSourceRef.current,
			})
			autofillMirroredSourceRef.current = propagated.lastMirroredSource
			return propagated.detailsByFile
		})
		setDraftByFile(current => {
			const pruned: Record<string, UploadDocumentDraft> = {}
			for (const id of currentIds) {
				if (current[id]) pruned[id] = current[id]!
			}
			let next = pruned
			if (autofillAllDocuments && sourceId && currentIds.length >= 2 && noted.addedIds.length > 0) {
				const source = resolveUploadDocumentDraft(pruned, sourceId, uploader, lockedMode)
				next = seedNewlyAddedUploadDrafts({
					autofillEnabled: true,
					sourceId,
					source,
					addedIds: noted.addedIds,
					draftsByFile: pruned,
					uploader,
					lockedMode,
				})
				for (const id of noted.addedIds) {
					if (id !== sourceId) autofillPinnedDraftIdsRef.current.add(id)
				}
			}
			const propagated = propagateUploadDraftAutofillWhileEnabled({
				autofillEnabled: autofillAllDocuments,
				documents,
				draftsByFile: next,
				uploader,
				lockedMode,
				pinnedIds: autofillPinnedDraftIdsRef.current,
				lastMirroredSource: autofillMirroredDraftRef.current,
			})
			autofillMirroredDraftRef.current = propagated.lastMirroredSource
			return propagated.draftsByFile
		})
	}, [autofillAllDocuments, documents, lockedMode, uploader])

	React.useEffect(() => {
		if (!autofillPreview) return
		const freshDetails = planNotarizationDetailsAutofill(documents, notarizationByFile)
		const freshDrafts = planUploadDraftAutofill(documents, draftByFile, {
			uploader,
			lockedMode,
		})
		if (
			!freshDetails ||
			!freshDrafts ||
			!autofillPlansMatch(autofillPreview.details, freshDetails) ||
			!uploadDraftAutofillPlansMatch(autofillPreview.drafts, freshDrafts)
		) {
			setAutofillPreview(null)
		}
	}, [autofillPreview, draftByFile, documents, lockedMode, notarizationByFile, uploader])

	function notarizationDetailsFor(fileObjectId: string): NotarizationDocumentDetails {
		return notarizationByFile[fileObjectId] ?? createInitialNotarizationDocumentDetails()
	}

	/** "Copy details from document X": one-shot copy into one document, with an undo toast. */
	function copyDetailsInto(targetId: string, sourceId: string) {
		const result = copyDocumentDetailsFrom({
			sourceId,
			targetId,
			detailsByFile: notarizationByFile,
			draftsByFile: draftByFile,
			uploader,
			lockedMode,
		})
		setNotarizationByFile(result.detailsByFile)
		setDraftByFile(result.draftsByFile)
		// Keep "Autofill all documents" from overwriting the copied document.
		autofillPinnedDetailsIdsRef.current.add(targetId)
		autofillPinnedDraftIdsRef.current.add(targetId)
		const sourceIndex = documents.findIndex(doc => doc.fileObjectId === sourceId)
		const sourceName = documents[sourceIndex]?.displayName?.trim() || `Document ${sourceIndex + 1}`
		toast.success(`Copied details from ${sourceName}.`, {
			action: {
				label: "Undo",
				onClick: () => {
					setNotarizationByFile(current =>
						restoreDocumentEntry(current, targetId, result.snapshot.details)
					)
					setDraftByFile(current => restoreDocumentEntry(current, targetId, result.snapshot.draft))
				},
			},
		})
	}

	function draftFor(fileObjectId: string): UploadDocumentDraft {
		const draft = draftByFile[fileObjectId] ?? createUploadDocumentDraft(uploader, lockedMode)
		// Secretary upload: "I'm not a signer" is never offered, so it stays at its default (false).
		return hideUploaderNotSigner && draft.uploaderNotSigner
			? { ...draft, uploaderNotSigner: false }
			: draft
	}

	const draftErrorsByFile: Record<string, ReturnType<typeof validateUploadDocumentDraft>> = {}
	for (const doc of documents) {
		const details = notarizationDetailsFor(doc.fileObjectId)
		draftErrorsByFile[doc.fileObjectId] = validateUploadDocumentDraft(draftFor(doc.fileObjectId), {
			uploaderEmail: uploader.email,
			requireUnsigned: notarialActRequiresUnsigned(details.notarizationType),
		})
	}

	function collectErrors(): string[] {
		const errors: string[] = []
		documents.forEach((doc, index) => {
			const label = documentUploadLabel(index, doc.displayName)
			const notarization = validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId)
			)
			if (!notarization.valid) {
				errors.push(...notarization.errors.map(error => `${label}: ${error}`))
			}
			errors.push(
				...summarizeUploadDocumentDraftErrors(
					index,
					doc.displayName,
					draftFor(doc.fileObjectId),
					draftErrorsByFile[doc.fileObjectId] ?? {}
				)
			)
		})
		return errors
	}

	function firstInvalidDocumentIndex(): number | null {
		for (let index = 0; index < documents.length; index++) {
			const doc = documents[index]!
			const notarization = validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId)
			)
			if (!notarization.valid) return index
			const draftMessages = describeUploadDocumentDraftErrors(
				draftFor(doc.fileObjectId),
				draftErrorsByFile[doc.fileObjectId] ?? {}
			)
			if (draftMessages.length > 0) return index
		}
		return null
	}

	function buildDocuments(): OnBehalfUploadDocumentPayload[] {
		return documents.map(doc => {
			const details = notarizationDetailsFor(doc.fileObjectId)
			const persisted = resolvePersistedNotarizationDocumentType(details)
			return {
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName,
				...(persisted
					? {
							documentType: persisted.documentType,
							phDocumentType: persisted.phDocumentType,
							...(persisted.documentTypeOther
								? { documentTypeOther: persisted.documentTypeOther }
								: {}),
						}
					: {}),
				purposeOfNotarization: details.purposeOfNotarization.trim(),
				notarizationType: details.notarizationType,
				signingDetails: uploadDraftToSigningDetails(draftFor(doc.fileObjectId), uploader),
			}
		})
	}

	React.useImperativeHandle(
		ref,
		() => ({
			validate: () => {
				setDetailsAttempted(true)
				const invalidIndex = firstInvalidDocumentIndex()
				if (invalidIndex !== null) {
					setDocumentPageIndex(clampQuoteDocumentPage(invalidIndex, documents.length))
					setDetailsErrorAttempt(attempt => attempt + 1)
					return false
				}
				return collectErrors().length === 0
			},
			buildDocuments,
			collectErrors,
		}),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- mirror principal form; validate closes over latest state
		[documents, draftByFile, lockedMode, notarizationByFile, uploader]
	)

	function clearAutofillLiveState() {
		autofillPinnedDetailsIdsRef.current = new Set()
		autofillPinnedDraftIdsRef.current = new Set()
		autofillMirroredSourceRef.current = null
		autofillMirroredDraftRef.current = null
	}

	function applyAutofillPlan(preview: AutofillPreviewState) {
		const { details, drafts } = preview
		setNotarizationByFile(details.nextDetails)
		setDraftByFile(drafts.nextDrafts)
		setAutofillAllDocuments(true)
		setAutofillPreview(null)
		const detailsLive = isUntouchedNotarizationDetails(details.source)
		const draftsLive = isUntouchedUploadDocumentDraft(drafts.source, uploader, lockedMode)
		autofillPinnedDetailsIdsRef.current = detailsLive
			? new Set()
			: destinationIdsFromPlan(details.orderedIds, details.sourceId)
		autofillPinnedDraftIdsRef.current = draftsLive
			? new Set()
			: destinationIdsFromPlan(drafts.orderedIds, drafts.sourceId)
		autofillMirroredSourceRef.current = copyEligibleNotarizationDetails(details.source)
		autofillMirroredDraftRef.current = copyEligibleUploadDocumentDraft(drafts.source, {
			uploader,
			lockedMode,
		})
	}

	function requestAutofill(checked: boolean) {
		if (!checked) {
			setAutofillAllDocuments(false)
			setAutofillPreview(null)
			clearAutofillLiveState()
			return
		}
		const details = planNotarizationDetailsAutofill(documents, notarizationByFile)
		const drafts = planUploadDraftAutofill(documents, draftByFile, {
			uploader,
			lockedMode,
		})
		if (!details || !drafts) return
		const preview = { details, drafts }
		if (details.overwrites.length > 0 || drafts.overwrites.length > 0) {
			setAutofillPreview(preview)
			return
		}
		applyAutofillPlan(preview)
	}

	function confirmAutofill() {
		if (!autofillPreview) return
		const freshDetails = planNotarizationDetailsAutofill(documents, notarizationByFile)
		const freshDrafts = planUploadDraftAutofill(documents, draftByFile, {
			uploader,
			lockedMode,
		})
		if (
			!freshDetails ||
			!freshDrafts ||
			!autofillPlansMatch(autofillPreview.details, freshDetails) ||
			!uploadDraftAutofillPlansMatch(autofillPreview.drafts, freshDrafts)
		) {
			setAutofillPreview(null)
			return
		}
		applyAutofillPlan({ details: freshDetails, drafts: freshDrafts })
	}

	const paginateDocuments = shouldPaginateQuoteDocuments(documents.length)
	const safeDocumentPage = clampQuoteDocumentPage(documentPageIndex, documents.length)
	const renderedDocs = documents.map((doc, index) => ({ doc, index }))

	const guideSteps = guided
		? deriveGuidedSteps({
				needsPhone: false,
				needsNotary: false,
				notaryPicked: false,
				fileCount: documents.length,
				uploading: false,
				needsOfflineSlot: false,
				offlineSlotPicked: false,
				docs: documents.map(doc => ({
					fileObjectId: doc.fileObjectId,
					info: notarizationDetailsFor(doc.fileObjectId),
					draft: draftFor(doc.fileObjectId),
				})),
				lockedMode,
				uploaderEmail: uploader.email,
				autofillAllDocuments,
				scheduledAt: "",
				includeLimit: false,
				includeAppointment: false,
			})
		: []
	const guide = useUploadGuide({
		enabled: guided,
		wizard: "details",
		steps: guideSteps,
		scrollRef: guideScrollRef,
		rootRef: guideRootRef,
		documentPage: safeDocumentPage,
		showDocumentPage: index =>
			setDocumentPageIndex(clampQuoteDocumentPage(index, documents.length)),
	})

	function goToDocument(nextIndex: number) {
		setDocumentPageIndex(clampQuoteDocumentPage(nextIndex, documents.length))
		requestAnimationFrame(() => {
			detailsSectionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
		})
	}

	React.useLayoutEffect(() => {
		if (detailsErrorAttempt === 0) return
		const root = detailsSectionRef.current
		if (!root) return
		const field = revealAndFocusFirstInvalidField(root)
		if (pageLayout && field)
			field.scrollIntoView({
				block: "center",
				behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
			})
	}, [detailsErrorAttempt, pageLayout])

	const detailsBody = (
		<section ref={detailsSectionRef} className="space-y-4">
			<h3 className="text-sm font-semibold">Document details</h3>
			{detailsAttempted && collectErrors().length > 0 ? (
				<ul className="text-destructive list-disc space-y-1 pl-5 text-sm" role="alert">
					{collectErrors().map((error, index) => (
						<li key={`${index}-${error}`}>{error}</li>
					))}
				</ul>
			) : null}
			{documents.length >= 2 ? (
				<div className="border-border/80 bg-muted/20 flex items-start gap-3 rounded-xl border px-3.5 py-3">
					<Checkbox
						checked={autofillAllDocuments}
						disabled={disabled}
						onCheckedChange={value => requestAutofill(value === true)}
						aria-labelledby="on-behalf-autofill-all-documents-label"
						aria-describedby="on-behalf-autofill-all-documents-help"
						className="mt-0.5"
					/>
					<div className="min-w-0 space-y-1">
						<span
							id="on-behalf-autofill-all-documents-label"
							className="text-sm leading-none font-medium"
						>
							Autofill all documents
						</span>
						<p
							id="on-behalf-autofill-all-documents-help"
							className="text-muted-foreground text-xs leading-relaxed"
						>
							Automatically copies the document type, name, notarial act, purpose, who signs,
							meeting mode, and signer details from the first document to all other documents. You
							can still edit each document afterward.
						</p>
					</div>
				</div>
			) : null}
			{paginateDocuments ? (
				<nav
					aria-label="Uploaded documents"
					className="flex w-full flex-wrap items-center justify-between gap-2"
				>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="shrink-0"
						disabled={!canShowPreviousQuoteDocument(safeDocumentPage) || disabled}
						onClick={() => goToDocument(safeDocumentPage - 1)}
						aria-label="Show previous document"
					>
						Previous
					</Button>
					<p
						aria-live="polite"
						aria-atomic="true"
						className="text-muted-foreground min-w-0 flex-1 text-center text-xs sm:text-sm"
					>
						{quoteDocumentPositionLabel(safeDocumentPage, documents.length)}
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="shrink-0"
						disabled={!canShowNextQuoteDocument(safeDocumentPage, documents.length) || disabled}
						onClick={() => goToDocument(safeDocumentPage + 1)}
						aria-label="Show next document"
					>
						Next
					</Button>
				</nav>
			) : null}
			{renderedDocs.map(({ doc, index }) => {
				const isActive = !paginateDocuments || index === safeDocumentPage
				return (
					<div
						key={doc.fileObjectId}
						className={isActive ? undefined : "hidden"}
						aria-hidden={isActive ? undefined : true}
					>
						<UploadDocumentDetailsCard
							index={index}
							documentName={doc.displayName?.trim() || `Document ${index + 1}`}
							copySources={copySourceOptions(documents, doc.fileObjectId)}
							onCopyFrom={sourceId => copyDetailsInto(doc.fileObjectId, sourceId)}
							info={notarizationDetailsFor(doc.fileObjectId)}
							onInfoChange={value =>
								setNotarizationByFile(current => {
									const withUpdate = {
										...current,
										[doc.fileObjectId]: value,
									}
									const sourceId = documents[0]?.fileObjectId
									if (!autofillAllDocuments || !sourceId || doc.fileObjectId !== sourceId) {
										return withUpdate
									}
									const propagated = propagateAutofillDetailsWhileEnabled({
										autofillEnabled: true,
										documents,
										detailsByFile: withUpdate,
										pinnedIds: autofillPinnedDetailsIdsRef.current,
										lastMirroredSource: autofillMirroredSourceRef.current,
									})
									autofillMirroredSourceRef.current = propagated.lastMirroredSource
									return propagated.detailsByFile
								})
							}
							draft={draftFor(doc.fileObjectId)}
							onDraftChange={next =>
								setDraftByFile(current => {
									const withUpdate = {
										...current,
										[doc.fileObjectId]: next,
									}
									const sourceId = documents[0]?.fileObjectId
									if (!autofillAllDocuments || !sourceId || doc.fileObjectId !== sourceId) {
										return withUpdate
									}
									const propagated = propagateUploadDraftAutofillWhileEnabled({
										autofillEnabled: true,
										documents,
										draftsByFile: withUpdate,
										uploader,
										lockedMode,
										pinnedIds: autofillPinnedDraftIdsRef.current,
										lastMirroredSource: autofillMirroredDraftRef.current,
									})
									autofillMirroredDraftRef.current = propagated.lastMirroredSource
									return propagated.draftsByFile
								})
							}
							uploader={uploader}
							notarizationType="acknowledgment"
							lockedMode={lockedMode}
							errors={draftErrorsByFile[doc.fileObjectId] ?? {}}
							showErrors={detailsAttempted}
							disabled={disabled}
							enpName={enpName}
							onBehalfUploader
							accountEmailSearch
							guided={guided}
							holdPurposeError={guide.active}
							hideUploaderNotSigner={hideUploaderNotSigner}
						/>
					</div>
				)
			})}
		</section>
	)

	const autofillDialog = (
		<AlertDialog
			open={autofillPreview !== null}
			onOpenChange={open => {
				if (!open) setAutofillPreview(null)
			}}
		>
			<AlertDialogContent className="data-[size=default]:max-w-lg data-[size=default]:sm:max-w-lg">
				<AlertDialogHeader>
					<AlertDialogTitle>Overwrite document details?</AlertDialogTitle>
					<AlertDialogDescription>
						Some documents already have details that differ from the first document. Autofill
						replaces only the fields listed here.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<ul className="max-h-64 space-y-3 overflow-y-auto text-left text-sm">
					{groupAutofillOverwrites([
						...(autofillPreview?.details.overwrites ?? []),
						...(autofillPreview?.drafts.overwrites ?? []),
					]).map(group => (
						<li key={group.fileObjectId}>
							<p className="font-medium">{group.documentName}</p>
							<ul className="text-muted-foreground mt-1 list-disc space-y-1 pl-5">
								{group.rows.map(row => (
									<li key={`${row.field}-${row.label}`}>
										{row.label}: {row.fromLabel} → {row.toLabel}
									</li>
								))}
							</ul>
						</li>
					))}
				</ul>
				<AlertDialogFooter>
					<AlertDialogCancel type="button">Cancel</AlertDialogCancel>
					<AlertDialogAction type="button" onClick={confirmAutofill}>
						Autofill and overwrite
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)

	// Unguided callers (e.g. secretary) keep the original section-only layout.
	if (!guided) {
		return (
			<>
				{detailsBody}
				{autofillDialog}
			</>
		)
	}

	return (
		<div ref={guideRootRef} className={cn("flex min-h-0 flex-col", className)} {...guide.handlers}>
			<div
				ref={guideScrollRef}
				className="relative min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-1 sm:px-6"
			>
				<UploadGuideOverlay guide={guide} />
				{detailsBody}
			</div>
			<UploadGuideBar guide={guide} wizard="details" />
			{autofillDialog}
		</div>
	)
})
