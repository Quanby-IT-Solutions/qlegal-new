"use client"

import * as React from "react"
import { Copy01Icon, File01Icon, SquareLock02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { isFutureManilaDateTime, manilaNowDateTimeLocal } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"
import {
	useEdstDocumentsQuery,
	useUpdateEdstDocumentMutation,
	type EdstDocumentsSource,
} from "@/features/edst/api/edst.hooks"
import { EdstCertificatePreview } from "@/features/edst/components/edst-receipt-editor"
import { EdstStatusChip } from "@/features/edst/components/edst-details-card"
import {
	dateTimeLocalToPaidAtParts,
	EDST_PAID_AT_REQUIRED_ERROR,
	EDST_TXN_REQUIRED_ERROR,
	paidAtPartsToDateTimeLocal,
} from "@/features/edst/lib/edst-paid-at-datetime"
import {
	atcCodeFromDocument,
	atcDisplay,
	documentLabel,
	draftFromDocument,
	EDST_EMPTY_PLACEHOLDER,
	isDraftDirty,
	paidAtIso,
	quotedAmountPhp,
	type EdstReceiptDraft,
} from "@/features/edst/lib/edst-receipt-draft"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"


/** Smallest gap between the layout and visual viewport bottoms that counts as the keyboard being open. */
const KEYBOARD_OPEN_MIN_INSET_PX = 120
/** Gap kept above the sheet while the keyboard is open. */
const KEYBOARD_TOP_GAP_PX = 8
/** Delay before a blur counts as leaving every field, so moving between fields doesn't flicker. */
const FIELD_BLUR_DEBOUNCE_MS = 150

/**
 * Bounds a bottom sheet to the visual viewport. With the iOS keyboard open the layout viewport
 * keeps its full height (and the page may be panned), so a `bottom`-anchored `fixed` sheet can
 * end up partly off-screen. While the keyboard is open the sheet is pinned to the visual
 * viewport's top with an explicit height, so its header, scrolling body and footer all fit.
 */
function useViewportCappedSheetStyle(open: boolean): React.CSSProperties | undefined {
	const [style, setStyle] = React.useState<React.CSSProperties>()

	React.useEffect(() => {
		if (!open) {
			setStyle(undefined)
			return
		}
		const viewport = window.visualViewport
		if (!viewport) return

		const update = () => {
			const keyboardInset = Math.max(
				0,
				Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
			)
			if (keyboardInset >= KEYBOARD_OPEN_MIN_INSET_PX) {
				const height = Math.max(0, Math.round(viewport.height - KEYBOARD_TOP_GAP_PX))
				setStyle({
					top: Math.round(viewport.offsetTop) + KEYBOARD_TOP_GAP_PX,
					bottom: "auto",
					height,
					maxHeight: height,
				})
				return
			}
			setStyle({
				maxHeight: Math.round(Math.min(viewport.height, window.innerHeight * 0.9)),
			})
		}
		update()
		viewport.addEventListener("resize", update)
		viewport.addEventListener("scroll", update)
		window.addEventListener("resize", update)
		return () => {
			viewport.removeEventListener("resize", update)
			viewport.removeEventListener("scroll", update)
			window.removeEventListener("resize", update)
		}
	}, [open])

	return style
}

function isTextEntryElement(element: HTMLElement): boolean {
	return element instanceof HTMLInputElement
		? !element.readOnly
		: element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement
}

/**
 * Mobile confirmed-appointment eDST editor: a bottom sheet with no inner cards,
 * sections split by separators, a single datetime-local payment field, and a
 * sticky Save button. Saving uses the same mutation and payload as the existing card.
 */
export function EnpConfirmedEdstSheet({
	source,
	id,
	open,
	onOpenChange,
}: {
	source: EdstDocumentsSource
	id: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const edstQ = useEdstDocumentsQuery(source, id)
	const documents = React.useMemo(() => edstQ.data?.documents ?? [], [edstQ.data?.documents])
	const editable = edstQ.data?.editable ?? false
	const allSaved = documents.length > 0 && documents.every(edstReceiptIsSaved)
	const updateMut = useUpdateEdstDocumentMutation(source)
	const [activeId, setActiveId] = React.useState("")
	const [drafts, setDrafts] = React.useState<Record<string, EdstReceiptDraft>>({})
	const [savingId, setSavingId] = React.useState<string | null>(null)
	const [fieldErrors, setFieldErrors] = React.useState<{
		transactionNo?: string
		paidAt?: string
	}>({})
	const txnRef = React.useRef<HTMLInputElement>(null)
	const paidAtRef = React.useRef<HTMLInputElement>(null)
	const focusScrollTimeoutRef = React.useRef<number>(undefined)
	const fieldBlurTimeoutRef = React.useRef<number>(undefined)
	const [fieldFocused, setFieldFocused] = React.useState(false)
	const sheetStyle = useViewportCappedSheetStyle(open)

	React.useEffect(() => {
		return () => {
			window.clearTimeout(focusScrollTimeoutRef.current)
			window.clearTimeout(fieldBlurTimeoutRef.current)
		}
	}, [])

	React.useEffect(() => {
		if (!open) setFieldFocused(false)
	}, [open])

	function onSheetFieldFocus(event: React.FocusEvent<HTMLDivElement>) {
		const target = event.target
		if (!(target instanceof HTMLElement)) return
		window.clearTimeout(fieldBlurTimeoutRef.current)
		if (isTextEntryElement(target)) setFieldFocused(true)
		window.clearTimeout(focusScrollTimeoutRef.current)
		focusScrollTimeoutRef.current = window.setTimeout(() => {
			target.scrollIntoView({ block: "center" })
		}, 300)
	}

	function onSheetFieldBlur() {
		window.clearTimeout(fieldBlurTimeoutRef.current)
		fieldBlurTimeoutRef.current = window.setTimeout(
			() => setFieldFocused(false),
			FIELD_BLUR_DEBOUNCE_MS
		)
	}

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
		if (!documents.length) {
			setActiveId("")
			return
		}
		if (!documents.some(doc => doc.fileObjectId === activeId)) {
			setActiveId(documents[0]!.fileObjectId)
		}
	}, [documents, activeId])

	const activeIndex = documents.findIndex(doc => doc.fileObjectId === activeId)
	const activeDoc = activeIndex >= 0 ? documents[activeIndex] : documents[0]
	const activeDraft = activeDoc
		? (drafts[activeDoc.fileObjectId] ?? draftFromDocument(activeDoc))
		: null
	const isPending = Boolean(activeDoc && savingId === activeDoc.fileObjectId)
	const paidAtMax = manilaNowDateTimeLocal()

	function setDraft(fileObjectId: string, draft: EdstReceiptDraft) {
		setDrafts(previous => ({ ...previous, [fileObjectId]: draft }))
	}

	function focusFirstMissing(nextErrors: { transactionNo?: string; paidAt?: string }) {
		const first = nextErrors.transactionNo ? txnRef.current : paidAtRef.current
		first?.scrollIntoView({ behavior: "smooth", block: "center" })
		first?.focus()
	}

	async function saveActive() {
		if (!activeDoc || !activeDraft || !editable) return
		const txnMissing = !activeDraft.transactionNo.trim()
		const paidAtMissing = !paidAtPartsToDateTimeLocal(activeDraft.paidAt)
		const nextErrors = {
			transactionNo: txnMissing ? EDST_TXN_REQUIRED_ERROR : undefined,
			paidAt: paidAtMissing ? EDST_PAID_AT_REQUIRED_ERROR : undefined,
		}
		setFieldErrors(nextErrors)
		if (txnMissing || paidAtMissing) {
			focusFirstMissing(nextErrors)
			return
		}
		if (isFutureManilaDateTime(activeDraft.paidAt.date, activeDraft.paidAt.time)) {
			setFieldErrors({ paidAt: "The payment date and time can't be in the future." })
			paidAtRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
			paidAtRef.current?.focus()
			return
		}
		const amountPhp = quotedAmountPhp(activeDoc)
		if (amountPhp === null || amountPhp <= 0 || !atcCodeFromDocument(activeDoc)) {
			setDraft(activeDoc.fileObjectId, {
				...activeDraft,
				saveError: "Amount paid and ATC code are required before saving.",
			})
			return
		}
		setSavingId(activeDoc.fileObjectId)
		try {
			const stamps =
				activeDoc.stamps?.length === activeDoc.edstCount && activeDoc.edstCount > 0
					? activeDoc.stamps
					: [{ amountPhp, atcCode: atcCodeFromDocument(activeDoc) }]
			const savedDoc = await updateMut.mutateAsync({
				id,
				fileObjectId: activeDoc.fileObjectId,
				transactionNo: activeDraft.transactionNo.trim(),
				paidAt: paidAtIso(activeDraft.paidAt),
				stamps,
				amountPhp,
				atcCode: atcCodeFromDocument(activeDoc),
			})
			setDraft(activeDoc.fileObjectId, { ...draftFromDocument(savedDoc), saveError: null })
			toast.success("eDST details saved.")
			onOpenChange(false)
		} catch (e) {
			const message = getOrpcMutationErrorMessage(e, "Could not save eDST details.")
			setDraft(activeDoc.fileObjectId, { ...activeDraft, saveError: message })
		} finally {
			setSavingId(null)
		}
	}

	const entryNumber = activeDoc?.entryNumber?.trim() ?? ""
	const entryNote = activeDoc?.entryNumberLocked
		? editable
			? "Locked for this document. Saving again keeps this entry number."
			: "Locked for this document."
		: editable
			? "Next entry in your notarial book. Locks when you save eDST details."
			: "Next entry in your notarial book."

	async function copyEntryNumber() {
		if (!entryNumber) return
		try {
			await navigator.clipboard.writeText(entryNumber)
			toast.success("Entry no. copied.")
		} catch {
			toast.error("Could not copy the entry number.")
		}
	}

	const paidAtValue = activeDraft ? paidAtPartsToDateTimeLocal(activeDraft.paidAt) : ""
	const amountPhp = activeDoc ? quotedAmountPhp(activeDoc) : null

	return (
		<Sheet open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
			<SheetContent
				side="bottom"
				className="max-h-[90dvh] gap-0 overflow-hidden rounded-t-2xl p-0 sm:max-w-none"
				style={sheetStyle}
				data-testid="enp-confirmed-edst-sheet"
			>
				<SheetHeader className="shrink-0 border-b px-4 pt-3 pb-3">
					<SheetTitle className="pr-10 text-lg font-semibold">BIR eDST receipt details</SheetTitle>
					<SheetDescription className="sr-only">
						Enter the BIR eDST receipt payment details, then save.
					</SheetDescription>
					<div className="pt-1">
						<EdstStatusChip saved={allSaved} />
					</div>
				</SheetHeader>
				{activeDoc && activeDraft ? (
					<div
						data-testid="enp-confirmed-edst-sheet-body"
						className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain"
						onFocus={onSheetFieldFocus}
						onBlur={onSheetFieldBlur}
					>
						{documents.length > 1 ? (
							<div className="border-b px-4 py-3">
								<label className="block space-y-1.5">
									<span className="sr-only">Document</span>
									<select
										aria-label="Document"
										value={activeDoc.fileObjectId}
										onChange={event => {
											setActiveId(event.target.value)
											setFieldErrors({})
										}}
										className="border-input bg-background focus-visible:ring-ring h-11 w-full rounded-lg border px-3 text-sm font-semibold outline-none focus-visible:ring-2"
									>
										{documents.map((doc, index) => (
											<option key={doc.fileObjectId} value={doc.fileObjectId}>
												{`${index + 1}. ${documentLabel(doc, index)}${edstReceiptIsSaved(doc) ? " (saved)" : ""}`}
											</option>
										))}
									</select>
								</label>
							</div>
						) : (
							<div className="flex items-center gap-3 border-b px-4 py-3">
								<span
									aria-hidden
									className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg"
								>
									<HugeiconsIcon icon={File01Icon} className="size-5" />
								</span>
								<p className="min-w-0 truncate text-sm font-semibold" title={documentLabel(activeDoc, 0)}>
									{`1 ${documentLabel(activeDoc, 0)}`}
								</p>
							</div>
						)}
						<div className="grid grid-cols-2 gap-3 border-b px-4 py-3">
							<div className="min-w-0 space-y-1.5">
								<Label htmlFor={`edst-${activeDoc.fileObjectId}-amount`}>Amount paid (PHP)</Label>
								<Input
									id={`edst-${activeDoc.fileObjectId}-amount`}
									readOnly
									className="bg-muted h-11"
									value={
										amountPhp !== null && amountPhp > 0
											? String(amountPhp)
											: EDST_EMPTY_PLACEHOLDER
									}
								/>
							</div>
							<div className="min-w-0 space-y-1.5">
								<Label htmlFor={`edst-${activeDoc.fileObjectId}-atc`}>ATC code</Label>
								<Input
									id={`edst-${activeDoc.fileObjectId}-atc`}
									readOnly
									className="bg-muted h-11"
									value={atcDisplay(activeDoc)}
								/>
							</div>
						</div>
						<div className="space-y-1.5 border-b px-4 py-3">
							<Label htmlFor={`edst-${activeDoc.fileObjectId}-txn`}>eDST transaction no.</Label>
							<Input
								ref={txnRef}
								id={`edst-${activeDoc.fileObjectId}-txn`}
								placeholder="25-0000184-0000417"
								className="h-11"
								value={activeDraft.transactionNo}
								aria-invalid={Boolean(fieldErrors.transactionNo) || undefined}
								aria-describedby={
									fieldErrors.transactionNo
										? `edst-${activeDoc.fileObjectId}-txn-error`
										: undefined
								}
								onChange={e => {
									setFieldErrors(current => ({ ...current, transactionNo: undefined }))
									setDraft(activeDoc.fileObjectId, {
										...activeDraft,
										transactionNo: e.target.value,
										saveError: null,
									})
								}}
								maxLength={64}
								disabled={!editable}
							/>
							{fieldErrors.transactionNo ? (
								<p
									id={`edst-${activeDoc.fileObjectId}-txn-error`}
									className="text-destructive text-sm"
									role="alert"
								>
									{fieldErrors.transactionNo}
								</p>
							) : null}
							<div className="text-muted-foreground flex items-start gap-1.5 text-xs">
								<HugeiconsIcon
									icon={SquareLock02Icon}
									strokeWidth={1.8}
									className="mt-0.5 size-3.5 shrink-0"
									aria-hidden
								/>
								<p className="min-w-0 flex-1 leading-relaxed">
									{entryNumber ? (
										<span className="text-foreground font-medium">Entry no. {entryNumber}. </span>
									) : null}
									{entryNote}
								</p>
								{entryNumber ? (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="-my-1 size-7 shrink-0"
										aria-label="Copy entry number"
										onClick={() => void copyEntryNumber()}
									>
										<HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
									</Button>
								) : null}
							</div>
						</div>
						<div className="space-y-1.5 border-b px-4 py-3">
							<Label htmlFor={`edst-${activeDoc.fileObjectId}-paid-at`}>
								BIR payment date &amp; time (PHT)
							</Label>
							<Input
								ref={paidAtRef}
								id={`edst-${activeDoc.fileObjectId}-paid-at`}
								type="datetime-local"
								className="h-11"
								value={paidAtValue}
								max={paidAtMax}
								aria-invalid={Boolean(fieldErrors.paidAt) || undefined}
								aria-describedby={
									fieldErrors.paidAt ? `edst-${activeDoc.fileObjectId}-paid-at-error` : undefined
								}
								onChange={e => {
									setFieldErrors(current => ({ ...current, paidAt: undefined }))
									const parts = dateTimeLocalToPaidAtParts(e.target.value) ?? {
										date: "",
										time: "",
									}
									setDraft(activeDoc.fileObjectId, {
										...activeDraft,
										paidAt: parts,
										saveError: null,
									})
								}}
								disabled={!editable}
							/>
							{fieldErrors.paidAt ? (
								<p
									id={`edst-${activeDoc.fileObjectId}-paid-at-error`}
									className="text-destructive text-sm"
									role="alert"
								>
									{fieldErrors.paidAt}
								</p>
							) : null}
						</div>
						<div className="px-4 py-3">
							{fieldFocused ? (
								<Button
									type="button"
									variant="outline"
									className="h-10 w-full rounded-lg text-sm"
									onClick={() => {
										if (document.activeElement instanceof HTMLElement) {
											document.activeElement.blur()
										}
										setFieldFocused(false)
									}}
								>
									Show preview
								</Button>
							) : (
								<EdstCertificatePreview
									doc={activeDoc}
									label={documentLabel(activeDoc, activeIndex >= 0 ? activeIndex : 0)}
									draft={activeDraft}
								/>
							)}
							{activeDraft.saveError ? (
								<p className="text-destructive mt-2 text-sm" role="alert">
									{activeDraft.saveError}
								</p>
							) : null}
						</div>
					</div>
				) : (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						No documents need eDST details on this appointment.
					</p>
				)}
				<SheetFooter className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
					<Button
						type="button"
						className={cn("h-12 w-full rounded-xl text-base font-semibold")}
						onClick={() => void saveActive()}
						disabled={!editable || isPending || !activeDoc}
					>
						{isPending ? "Saving..." : "Save eDST details"}
					</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	)
}
