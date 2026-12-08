"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	InformationCircleIcon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AppointmentEdstDocument } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useEdstDocumentsQuery,
	useUpdateEdstDocumentMutation,
	type EdstDocumentsSource,
} from "@/features/edst/api/edst.hooks"
import {
	EdstBatchToolbar,
	type EdstDocumentViewMode,
} from "@/features/edst/components/edst-batch-toolbar"
import { EdstDocumentList } from "@/features/edst/components/edst-document-list"
import { EdstDocumentTiles } from "@/features/edst/components/edst-document-tiles"
import { EdstReceiptEditor } from "@/features/edst/components/edst-receipt-editor"
import { EdstSelectedStrip } from "@/features/edst/components/edst-selected-strip"
import { EdstSharedDetails } from "@/features/edst/components/edst-shared-details"
import {
	applySharedReceiptFields,
	atcCodeFromDocument,
	documentCategory,
	documentLabel,
	documentOrdinalLabel,
	draftFromDocument,
	edstTileStatus,
	emptySharedReceiptFields,
	formatCertificatePaidAt,
	formatPhp,
	isDraftCompleteForSave,
	isDraftDirty,
	isDraftReadyToSave,
	paidAtIso,
	quotedAmountPhp,
	toManilaParts,
	type EdstReceiptDraft,
	type EdstSharedReceiptFields,
} from "@/features/edst/lib/edst-receipt-draft"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"
import { useEdstDesktopLayout } from "@/features/edst/lib/use-edst-desktop-layout"

function labeledDocumentsFrom(documents: AppointmentEdstDocument[]) {
	return documents.map((doc, index) => ({ doc, label: documentLabel(doc, index), index }))
}

/** "Saved" (green) or "Needs details" (amber): the ENP mobile card and page checklist chip. */
export function EdstStatusChip({ saved, className }: { saved: boolean; className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
				saved
					? "border-emerald-600/25 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
					: "border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
				className
			)}
		>
			{saved ? (
				<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-3" aria-hidden />
			) : null}
			{saved ? "Saved" : "Needs details"}
		</span>
	)
}

/** One-line receipt summary for the collapsed mobile card: PHP amount, ATC code, No. */
export function edstReceiptSummaryParts(doc: AppointmentEdstDocument): string[] {
	if (!edstReceiptIsSaved(doc)) return []
	const amountPhp = quotedAmountPhp(doc)
	const atc = doc.atcCode?.trim().toUpperCase() || doc.stamps?.[0]?.atcCode?.trim().toUpperCase()
	return [
		amountPhp !== null && amountPhp > 0 ? formatPhp(amountPhp) : null,
		atc ? `ATC ${atc}` : null,
		doc.transactionNo?.trim() ? `No. ${doc.transactionNo.trim()}` : null,
	].filter((part): part is string => Boolean(part))
}

export function EdstDetailsCard({
	source,
	id,
	collapseWhenSaved = false,
	variant = "default",
	expanded: expandedProp,
	onExpandedChange,
	anchorId,
	alwaysExpanded = false,
}: {
	source: EdstDocumentsSource
	id: string
	/**
	 * IEN session: after receipts are saved, show a compact summary so plot / send-links
	 * stay primary. Expand to edit BIR corrections.
	 */
	collapseWhenSaved?: boolean
	/**
	 * `mobile`: the ENP phone card — a collapsible header with a Saved / Needs details chip,
	 * a one-line summary when collapsed, and a document picker plus the compact editor
	 * when expanded. Saving works exactly as in the default card.
	 */
	variant?: "default" | "mobile"
	/** Mobile only: controlled open state (the page checklist opens the card). */
	expanded?: boolean
	onExpandedChange?: (expanded: boolean) => void
	/** Anchor id, so the page checklist can scroll to this card. */
	anchorId?: string
	/**
	 * Desktop ENP appointment page: keep the mobile card always open as a plain
	 * card (no accordion trigger, no chevron). The collapsed summary stays in the header.
	 */
	alwaysExpanded?: boolean
}) {
	const edstQ = useEdstDocumentsQuery(source, id)
	const documents = React.useMemo(() => edstQ.data?.documents ?? [], [edstQ.data?.documents])
	const allSaved = documents.length > 0 && documents.every(edstReceiptIsSaved)
	const [expanded, setExpanded] = React.useState(!collapseWhenSaved)
	const [activeId, setActiveId] = React.useState("")
	const [view, setView] = React.useState<EdstDocumentViewMode>("squares")
	const [shared, setShared] = React.useState<EdstSharedReceiptFields>(emptySharedReceiptFields)
	const [drafts, setDrafts] = React.useState<Record<string, EdstReceiptDraft>>({})
	const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set())
	const [sheetOpen, setSheetOpen] = React.useState(false)
	const [savingId, setSavingId] = React.useState<string | null>(null)
	const [savingAll, setSavingAll] = React.useState(false)
	const isDesktop = useEdstDesktopLayout()
	const updateMut = useUpdateEdstDocumentMutation(source)
	const showCompact = collapseWhenSaved && allSaved && !expanded
	const [mobileOpenState, setMobileOpenState] = React.useState(false)
	const mobileOpen = expandedProp ?? mobileOpenState
	function setMobileOpen(next: boolean) {
		setMobileOpenState(next)
		onExpandedChange?.(next)
	}
	const labeledDocuments = React.useMemo(() => labeledDocumentsFrom(documents), [documents])
	const multi = labeledDocuments.length > 1

	React.useEffect(() => {
		if (!collapseWhenSaved) {
			setExpanded(true)
			return
		}
		if (!allSaved) setExpanded(true)
	}, [allSaved, collapseWhenSaved])

	React.useEffect(() => {
		setDrafts(previous => {
			const next: Record<string, EdstReceiptDraft> = {}
			for (const doc of documents) {
				const existing = previous[doc.fileObjectId]
				next[doc.fileObjectId] =
					existing && isDraftDirty(doc, existing)
						? existing
						: { ...draftFromDocument(doc), saveError: existing?.saveError ?? null }
			}
			return next
		})
	}, [documents])

	React.useEffect(() => {
		if (!labeledDocuments.length) {
			setActiveId("")
			return
		}
		if (!labeledDocuments.some(d => d.doc.fileObjectId === activeId)) {
			setActiveId(labeledDocuments[0]!.doc.fileObjectId)
		}
	}, [labeledDocuments, activeId])

	function setDraft(fileObjectId: string, draft: EdstReceiptDraft) {
		setDrafts(previous => ({ ...previous, [fileObjectId]: draft }))
	}

	function activate(fileObjectId: string, options?: { openSheet?: boolean }) {
		setActiveId(fileObjectId)
		if (options?.openSheet && !isDesktop && multi) setSheetOpen(true)
	}

	function toggleSelect(fileObjectId: string, selected: boolean) {
		setSelectedIds(previous => {
			const next = new Set(previous)
			if (selected) next.add(fileObjectId)
			else next.delete(fileObjectId)
			return next
		})
	}

	function applyToIds(ids: string[]) {
		setDrafts(previous => {
			const next = { ...previous }
			for (const fileObjectId of ids) {
				const current =
					next[fileObjectId] ??
					draftFromDocument(documents.find(doc => doc.fileObjectId === fileObjectId)!)
				next[fileObjectId] = applySharedReceiptFields(current, shared)
			}
			return next
		})
		toast.success(
			ids.length === documents.length
				? `Shared eDST details applied to all ${ids.length} documents.`
				: `Shared eDST details applied to ${ids.length} selected document${ids.length === 1 ? "" : "s"}.`
		)
	}

	function goToOffset(offset: number) {
		const index = labeledDocuments.findIndex(item => item.doc.fileObjectId === activeId)
		const next = labeledDocuments[index + offset]
		if (!next) return
		activate(next.doc.fileObjectId, { openSheet: !isDesktop })
	}

	function goToNextIncomplete() {
		if (!labeledDocuments.length) return
		const currentIndex = labeledDocuments.findIndex(item => item.doc.fileObjectId === activeId)
		const start = currentIndex < 0 ? 0 : currentIndex + 1
		const ordered = [...labeledDocuments.slice(start), ...labeledDocuments.slice(0, start)]
		const next = ordered.find(item => {
			const draft = drafts[item.doc.fileObjectId] ?? draftFromDocument(item.doc)
			const status = edstTileStatus(item.doc, draft)
			return status !== "complete" && status !== "ready"
		})
		if (next) activate(next.doc.fileObjectId, { openSheet: !isDesktop })
		else toast.success("Every document is complete.")
	}

	async function saveDocument(doc: AppointmentEdstDocument, draft: EdstReceiptDraft) {
		const amountPhp = quotedAmountPhp(doc)
		if (!isDraftCompleteForSave(doc, draft) || amountPhp === null) return false
		setSavingId(doc.fileObjectId)
		try {
			// One shared BIR amount/ATC for the instrument, even when the quote affixed N stamps.
			const stamps = [{ amountPhp, atcCode: atcCodeFromDocument(doc) }]
			const savedDoc = await updateMut.mutateAsync({
				id,
				fileObjectId: doc.fileObjectId,
				transactionNo: draft.transactionNo.trim(),
				paidAt: paidAtIso(draft.paidAt),
				stamps,
				amountPhp,
				atcCode: atcCodeFromDocument(doc),
			})
			setDraft(doc.fileObjectId, { ...draftFromDocument(savedDoc), saveError: null })
			const label = documentLabel(
				doc,
				documents.findIndex(row => row.fileObjectId === doc.fileObjectId)
			)
			toast.success(
				savedDoc.entryNumber
					? `eDST details saved for ${label}. Entry no. ${savedDoc.entryNumber}.`
					: `eDST details saved for ${label}.`
			)
			return true
		} catch (e) {
			const message = getOrpcMutationErrorMessage(e, "Could not save eDST details.")
			setDraft(doc.fileObjectId, { ...draft, saveError: message })
			toast.error(message)
			return false
		} finally {
			setSavingId(null)
		}
	}

	async function saveAllComplete() {
		const queue = labeledDocuments.filter(({ doc }) => {
			const draft = drafts[doc.fileObjectId] ?? draftFromDocument(doc)
			return isDraftReadyToSave(doc, draft)
		})
		if (queue.length === 0) {
			toast.error("No complete documents are ready to save.")
			return
		}
		setSavingAll(true)
		let succeeded = 0
		let failed = 0
		try {
			for (const { doc } of queue) {
				const draft = drafts[doc.fileObjectId] ?? draftFromDocument(doc)
				const amountPhp = quotedAmountPhp(doc)
				if (amountPhp === null) continue
				setSavingId(doc.fileObjectId)
				try {
					const stamps =
						doc.stamps?.length === doc.edstCount && doc.edstCount > 0
							? doc.stamps
							: [{ amountPhp, atcCode: atcCodeFromDocument(doc) }]
					const savedDoc = await updateMut.mutateAsync({
						id,
						fileObjectId: doc.fileObjectId,
						transactionNo: draft.transactionNo.trim(),
						paidAt: paidAtIso(draft.paidAt),
						stamps,
						amountPhp,
						atcCode: atcCodeFromDocument(doc),
					})
					setDraft(doc.fileObjectId, { ...draftFromDocument(savedDoc), saveError: null })
					succeeded += 1
				} catch (e) {
					const message = getOrpcMutationErrorMessage(e, "Could not save eDST details.")
					setDraft(doc.fileObjectId, { ...draft, saveError: message })
					failed += 1
				}
			}
			if (failed === 0) {
				toast.success(`eDST details saved for ${succeeded} document${succeeded === 1 ? "" : "s"}.`)
			} else if (succeeded > 0) {
				toast.error(`${succeeded} of ${queue.length} documents saved. Check tiles marked Error.`)
			} else {
				toast.error("Could not save eDST details. Check tiles marked Error.")
			}
		} finally {
			setSavingId(null)
			setSavingAll(false)
		}
	}

	if (!documents.length) return null

	const editable = edstQ.data?.editable ?? false
	const missing = documents.filter(doc => !edstReceiptIsSaved(doc)).length
	const completeCount = labeledDocuments.filter(({ doc }) => {
		const draft = drafts[doc.fileObjectId] ?? draftFromDocument(doc)
		return edstTileStatus(doc, draft) === "complete"
	}).length
	const readyCount = labeledDocuments.filter(({ doc }) => {
		const draft = drafts[doc.fileObjectId] ?? draftFromDocument(doc)
		return isDraftReadyToSave(doc, draft)
	}).length
	const activeIndex = labeledDocuments.findIndex(item => item.doc.fileObjectId === activeId)
	const activeItem = activeIndex >= 0 ? labeledDocuments[activeIndex] : labeledDocuments[0]
	const activeDraft = activeItem
		? (drafts[activeItem.doc.fileObjectId] ?? draftFromDocument(activeItem.doc))
		: null
	const isPending = savingAll || Boolean(activeItem && savingId === activeItem.doc.fileObjectId)

	if (variant === "mobile") {
		const panelId = `${anchorId ?? `edst-${id}`}-panel`
		const open = alwaysExpanded || mobileOpen
		const header = (
			<>
				<span className="min-w-0 flex-1">
					<span className="block text-base leading-snug font-semibold">
						BIR eDST receipt details
					</span>
					<span className="text-muted-foreground block text-sm">Required before signing</span>
				</span>
				<EdstStatusChip saved={allSaved} className="mt-0.5" />
				{alwaysExpanded ? null : (
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						strokeWidth={2}
						aria-hidden
						className={cn(
							"text-muted-foreground mt-1 size-5 shrink-0 transition-transform",
							mobileOpen && "rotate-180"
						)}
					/>
				)}
			</>
		)
		return (
			<Card id={anchorId} className="min-w-0 scroll-mt-4 gap-0 py-0">
				{alwaysExpanded ? (
					<div className="flex min-h-11 w-full items-start gap-3 p-4 text-left">{header}</div>
				) : (
					<button
						type="button"
						aria-expanded={mobileOpen}
						aria-controls={panelId}
						onClick={() => setMobileOpen(!mobileOpen)}
						className="focus-visible:ring-ring flex min-h-11 w-full items-start gap-3 p-4 text-left outline-none focus-visible:ring-2"
					>
						{header}
					</button>
				)}
				{alwaysExpanded || !mobileOpen ? (
					<div
						className={cn("space-y-1.5 px-4", alwaysExpanded ? "pb-3" : "pb-4")}
						data-testid="edst-mobile-summary"
					>
						{labeledDocuments.map(({ doc, label, index }) => {
							const parts = edstReceiptSummaryParts(doc)
							return (
								<div key={doc.fileObjectId} className="flex min-w-0 flex-wrap items-center gap-1.5">
									{multi ? (
										<span className="text-muted-foreground w-full truncate text-xs" title={label}>
											#{index + 1} {label}
										</span>
									) : null}
									{parts.length > 0 ? (
										parts.map(part => (
											<span
												key={part}
												className="bg-muted text-foreground rounded-md px-2 py-1 text-xs font-medium tabular-nums"
											>
												{part}
											</span>
										))
									) : (
										<span className="text-muted-foreground text-xs">Receipt details not saved yet</span>
									)}
								</div>
							)
						})}
					</div>
				) : null}
				{open ? (
					<div id={panelId} className="min-w-0 space-y-4 border-t p-4">
						<div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-50 px-3 py-2.5 text-sm text-blue-900 dark:bg-blue-500/10 dark:text-blue-200">
							<HugeiconsIcon
								icon={InformationCircleIcon}
								strokeWidth={1.8}
								className="mt-0.5 size-4 shrink-0"
								aria-hidden
							/>
							<p className="leading-relaxed">
								{editable
									? "Before signing and notarization, enter the BIR eDST receipt payment details for each document type."
									: "BIR eDST receipt details printed on the notarial certificate."}
								{editable && missing > 0 && multi
									? ` ${missing} documents still need details.`
									: ""}
							</p>
						</div>
						{multi ? (
							<label className="block space-y-1.5">
								<span className="sr-only">Document</span>
								<select
									aria-label="Document"
									value={activeItem?.doc.fileObjectId ?? ""}
									onChange={event => setActiveId(event.target.value)}
									className="border-primary/20 bg-primary/5 focus-visible:ring-ring h-12 w-full rounded-lg border px-3 text-sm font-semibold outline-none focus-visible:ring-2"
								>
									{labeledDocuments.map(({ doc, label, index }) => (
										<option key={doc.fileObjectId} value={doc.fileObjectId}>
											{`${index + 1}. ${label}${edstReceiptIsSaved(doc) ? " (saved)" : ""}`}
										</option>
									))}
								</select>
							</label>
						) : activeItem ? (
							<div className="border-primary/20 bg-primary/5 flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2">
								<span
									aria-hidden
									className="bg-background text-primary flex size-8 shrink-0 items-center justify-center rounded-md border text-[0.625rem] font-bold"
								>
									PDF
								</span>
								<span className="min-w-0 truncate text-sm font-semibold" title={activeItem.label}>
									{activeItem.label}
								</span>
							</div>
						) : null}
						{multi && editable ? (
							<EdstSharedDetails
								value={shared}
								onChange={setShared}
								editable={editable}
								documentCount={labeledDocuments.length}
								selectedCount={selectedIds.size}
								onApplyToAll={() => applyToIds(documents.map(doc => doc.fileObjectId))}
								onApplyToSelected={() => applyToIds([...selectedIds])}
								onClearSelection={() => setSelectedIds(new Set())}
							/>
						) : null}
						{activeItem && activeDraft ? (
							<EdstReceiptEditor
								layout="compact"
								doc={activeItem.doc}
								index={activeItem.index}
								total={labeledDocuments.length}
								label={activeItem.label}
								draft={activeDraft}
								editable={editable}
								isPending={isPending}
								onDraftChange={draft => setDraft(activeItem.doc.fileObjectId, draft)}
								onSave={() => void saveDocument(activeItem.doc, activeDraft)}
								showNavigation={false}
							/>
						) : null}
						{multi && editable && readyCount > 0 ? (
							<Button
								type="button"
								variant="outline"
								className="h-11 w-full text-sm"
								onClick={() => void saveAllComplete()}
								disabled={savingAll}
							>
								{savingAll ? "Saving..." : `Save all (${readyCount})`}
							</Button>
						) : null}
					</div>
				) : null}
			</Card>
		)
	}

	if (showCompact) {
		return (
			<Card>
				<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
					<div className="space-y-1.5">
						<CardTitle>eDST details</CardTitle>
						<CardDescription>
							Receipts are saved. Continue plotting and sending signing links — expand only if BIR
							details need a correction.
						</CardDescription>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="default">Saved</Badge>
						{editable ? (
							<Button type="button" variant="outline" size="sm" onClick={() => setExpanded(true)}>
								Edit eDST details
							</Button>
						) : null}
					</div>
				</CardHeader>
				<CardContent className="space-y-2">
					{documents.map((doc, index) => {
						const label = documentLabel(doc, index)
						const paid = toManilaParts(doc.paidAt)
						const amountPhp = quotedAmountPhp(doc)
						return (
							<div
								key={doc.fileObjectId}
								className="text-muted-foreground flex flex-wrap items-baseline justify-between gap-2 rounded-md border px-3 py-2 text-xs"
							>
								<span className="text-foreground min-w-0 truncate font-medium" title={label}>
									#{index + 1} {label}
								</span>
								<span className="font-mono">
									{[
										amountPhp !== null && amountPhp > 0 ? formatPhp(amountPhp) : null,
										doc.transactionNo?.trim() || null,
										formatCertificatePaidAt(paid.date, paid.time),
										doc.atcCode?.trim().toUpperCase() || null,
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</div>
						)
					})}
				</CardContent>
			</Card>
		)
	}

	const editor =
		activeItem && activeDraft ? (
			<EdstReceiptEditor
				doc={activeItem.doc}
				index={activeItem.index}
				total={labeledDocuments.length}
				label={activeItem.label}
				draft={activeDraft}
				editable={editable}
				isPending={isPending}
				onDraftChange={draft => setDraft(activeItem.doc.fileObjectId, draft)}
				onSave={() => void saveDocument(activeItem.doc, activeDraft)}
				onPrev={() => goToOffset(-1)}
				onNext={() => goToOffset(1)}
				showNavigation={multi}
			/>
		) : null

	const tileItems = labeledDocuments.map(({ doc, label, index }) => {
		const draft = drafts[doc.fileObjectId] ?? draftFromDocument(doc)
		return {
			fileObjectId: doc.fileObjectId,
			index,
			label,
			category: documentCategory(doc),
			stampCount: doc.edstCount,
			status: edstTileStatus(doc, draft),
			selected: selectedIds.has(doc.fileObjectId),
			active: doc.fileObjectId === activeId,
		}
	})

	return (
		<Card className="min-w-0 overflow-x-hidden">
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
				<div className="min-w-0 space-y-1.5">
					<CardTitle>{editable ? "Please fill up the BIR eDST Receipt Details" : "eDST details"}</CardTitle>
					<CardDescription>
						{editable
							? "Before signing and notarization enter the BIR eDST receipt payment details for each document type."
							: "BIR eDST receipt details printed on the notarial certificate."}
						{editable && missing > 0
							? ` ${missing} document${missing === 1 ? "" : "s"} still need${missing === 1 ? "s" : ""} details.`
							: ""}
					</CardDescription>
				</div>
				{collapseWhenSaved && allSaved && editable ? (
					<Button type="button" variant="ghost" size="sm" onClick={() => setExpanded(false)}>
						Collapse
					</Button>
				) : null}
			</CardHeader>
			<CardContent className="min-w-0 space-y-6 overflow-x-hidden">
				<section className="min-w-0 space-y-4" aria-label="eDST receipts">
					{multi ? (
						<p className="text-muted-foreground text-xs">
							{labeledDocuments.length} stamped documents — finish every receipt above.
						</p>
					) : null}

					{multi ? (
						<div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:items-start">
							<div className="min-w-0 space-y-4">
								<EdstSharedDetails
									value={shared}
									onChange={setShared}
									editable={editable}
									documentCount={labeledDocuments.length}
									selectedCount={selectedIds.size}
									onApplyToAll={() => applyToIds(documents.map(doc => doc.fileObjectId))}
									onApplyToSelected={() => applyToIds([...selectedIds])}
									onClearSelection={() => setSelectedIds(new Set())}
								/>
								<EdstBatchToolbar
									completeCount={completeCount}
									totalCount={labeledDocuments.length}
									view={view}
									onViewChange={setView}
									onNextIncomplete={goToNextIncomplete}
								/>
								{view === "squares" ? (
									<EdstDocumentTiles
										items={tileItems}
										total={labeledDocuments.length}
										onActivate={fileObjectId => activate(fileObjectId, { openSheet: true })}
										onToggleSelect={toggleSelect}
									/>
								) : (
									<EdstDocumentList
										items={tileItems}
										total={labeledDocuments.length}
										onActivate={fileObjectId => activate(fileObjectId, { openSheet: true })}
										onToggleSelect={toggleSelect}
									/>
								)}
								{activeItem && activeDraft ? (
									<EdstSelectedStrip
										index={activeItem.index}
										total={labeledDocuments.length}
										label={activeItem.label}
										category={documentCategory(activeItem.doc)}
										stampCount={activeItem.doc.edstCount}
										status={edstTileStatus(activeItem.doc, activeDraft)}
										showEditButton={!isDesktop}
										onEdit={() => setSheetOpen(true)}
									/>
								) : null}
								{editable ? (
									<div className="space-y-2">
										{readyCount > 0 ? (
											<p className="text-muted-foreground text-xs" role="status">
												{readyCount} document{readyCount === 1 ? "" : "s"} filled — press Save all
												to save them
											</p>
										) : null}
										<div className="flex justify-end">
											<Button
												type="button"
												onClick={() => void saveAllComplete()}
												disabled={savingAll || readyCount === 0}
											>
												{savingAll ? "Saving..." : `Save all (${readyCount})`}
											</Button>
										</div>
									</div>
								) : null}
							</div>
							{isDesktop ? (
								<div className="min-w-0 rounded-lg border p-4 lg:sticky lg:top-4">{editor}</div>
							) : (
								<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
									<SheetContent
										side="bottom"
										className="flex max-h-[min(92dvh,52rem)] min-w-0 flex-col overflow-x-hidden overflow-y-auto p-4"
									>
										<SheetHeader className="sr-only">
											<SheetTitle>
												{activeItem
													? documentOrdinalLabel(activeItem.index, labeledDocuments.length)
													: "eDST details"}
											</SheetTitle>
											<SheetDescription>
												Fill individual eDST details for the selected document, including amount
												paid, ATC code, entry number, payment date, and payment time.
											</SheetDescription>
										</SheetHeader>
										{editor}
									</SheetContent>
								</Sheet>
							)}
						</div>
					) : (
						<div className="min-w-0 rounded-lg border p-4">{editor}</div>
					)}
				</section>

			</CardContent>
		</Card>
	)
}
