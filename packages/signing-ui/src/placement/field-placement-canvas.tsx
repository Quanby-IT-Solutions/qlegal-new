"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import {
	Calendar,
	CheckIcon,
	ChevronDown,
	ChevronUp,
	Eye,
	FileStack,
	LayoutTemplate,
	LetterTextIcon,
	Loader2,
	Lock,
	Mail,
	Pen,
	Plus,
	Redo2,
	Save,
	Sparkles,
	Stamp,
	Trash2,
	Type,
	Undo2,
} from "lucide-react"
import { toast } from "sonner"

import {
	applyLayout,
	requiredRecipientCount,
	roundTripPlacement,
	type PageSize,
} from "@repo/qsign-contracts/field-geometry"
import { Document } from "@repo/signing-ui/pdf"

import { clampDocumentZoom, DOCUMENT_ZOOM_MAX, DOCUMENT_ZOOM_MIN } from "../document-zoom.js"
import { nextRotation, rotatedContentStyle } from "../field-rotation.js"
import { AUTO_FIT_MOBILE_BREAKPOINT, computeFitScale, defaultFitScale } from "../fit-scale.js"
import { PdfZoomPageLayers } from "../pdf-zoom-page-layers.js"
import { useDocumentZoomGestures } from "../use-document-zoom-gestures.js"
import { useIsMobile } from "../use-mobile.js"
import { usePdfZoomRaster } from "../use-pdf-zoom-raster.js"
import { ApplyLayoutDialog, type SavedLayout } from "./apply-layout-dialog.js"
import {
	clampFieldToPage,
	resolveFieldDrag,
	targetToOriginOffset,
	type FieldDragTarget,
	type PageBox,
} from "./cross-page-drag.js"
import {
	createLocalFieldId,
	isPlaceableFieldType,
	isPlaceholderEmail,
	isServerOwnedField,
	recipientColorAt,
	signerFieldLabel,
	UNSAVABLE_FIELD_TYPES_NOTICE,
	unsavableLayoutSkipMessage,
	type DocumentField,
	type FieldType,
	type Recipient,
} from "./field-model.js"
import { saveFailureMessage } from "./messages.js"
import {
	CERTIFICATE_PAGE_NOTE,
	CERTIFICATE_PAGE_REFUSAL,
	NOTARY_SIGNED_NOTE,
	NOTARY_SIGNS_LAST_NOTE,
	NotaryRoleChip,
	SIGNERS_FIXED_AT_UPLOAD_NOTE,
} from "./notary-chrome.js"
import { SaveLayoutDialog } from "./save-layout-dialog.js"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	Button,
} from "./ui.js"
import { useUndoRedo } from "./use-undo-redo.js"

/** How the attorney's own slot reads in the recipient list of their editor. */
export const NOTARY_SELF_LABEL = "You (notary)"

/**
 * Prop surface — Phase 6 wiring notes
 *
 * Data in
 * | prop               | type                | wired to                                                      |
 * | ------------------ | ------------------- | ------------------------------------------------------------- |
 * | `documentUrl`      | `string`            | the document's (stable) signed read URL                       |
 * Deliberately absent: `documentId` / `envelopeId`. Every server interaction is
 * a callback prop, so the canvas never composes a URL and does not need to know
 * its own ids. (They were only ever read to build an invite link, which a
 * client cannot do — see the recipients card.)
 * | `documentName`     | `string?`           | the document row's name — mobile shell header only            |
 * | `recipients`       | `Recipient[]`       | the envelope's recipients for this document, in display order |
 * | `existingFields`   | `DocumentField[]`   | the document's saved fields                                   |
 * | `savedLayouts`     | `SavedLayout[]?`    | GET the signed-in user's saved field layouts                  |
 * | `isLoadingLayouts` | `boolean?`          | pending flag of that list query                               |
 * | `isAddingRecipient`| `boolean?`          | pending flag of the add-recipient mutation (sidebar only)     |
 * | `signersFixed`     | `boolean?`          | `certificatePageCount > 0` — the set cannot be changed here   |
 * | `isSaving`         | `boolean?`          | pending flag of the parent's "done" action (mobile shell)     |
 * | `doneLabel`        | `string?`           | copy for the mobile primary action ("Done" / "Send")          |
 *
 * Writes out
 * | prop                    | signature                                                              | wired to                                                 |
 * | ----------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------- |
 * | `onSaveFields`          | `(fields: DocumentField[]) => Promise<void>`                           | PUT the document's full field set (replaces, not merges) |
 * | `onFieldsChange`        | `(fields: DocumentField[]) => void`                                    | parent mirror of the working copy (no server call)       |
 * | `onDeleteRecipient`     | `(recipientId: string) => void`                                        | DELETE a placeholder recipient                           |
 * | `onDocumentUnavailable` | `() => void`                                                           | re-mint the signed read URL and refetch                  |
 * | `onPendingSaveChange`   | `(isPending: boolean) => void`                                         | lets the parent show "Saving…" / block navigation        |
 * | `onSaveLayout`          | `(input: { name; roleLabels; pageSize }) => Promise<void>`              | POST a named layout built from this document             |
 * | `onEnsureRecipients`    | `(labels: string[]) => Promise<Recipient[]>`                           | create the placeholder recipients a layout needs         |
 * | `onDeleteLayout`        | `(templateId: string) => void`                                         | DELETE a saved layout                                    |
 * | `onBack`                | `() => void`                                                           | optional; header no longer shows a back control          |
 * | `onDone`                | `() => void`                                                           | the parent's finish action (mobile shell footer)         |
 *
 * UI slots
 * | prop                 | signature                                                                     | why a slot                                                      |
 * | -------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
 * | `renderAddRecipient` | `(args: { existingEmails: string[]; variant: "prompt" \| "action" }) => node` | the signer picker needs a user-directory search, which is not    |
 * |                      |                                                                               | this component's concern. `"prompt"` is the empty state's        |
 * |                      |                                                                               | primary button, `"action"` the compact one under the list.       |
 * |                      |                                                                               | Omitting it hides both, which is how a read-only caller opts out.|
 *
 * Dropped from the old component: `_hideSaveButton` and `_onPreview` were
 * already dead — nothing in the body read either.
 */
interface FieldPlacementCanvasProps {
	documentUrl: string
	/**
	 * pdf.js worker URL. The host serves the worker that matches this package's
	 * pdfjs-dist. Omitted uses the viewer's default (`/pdf.worker.min.mjs`).
	 */
	workerSrc?: string
	recipients: Recipient[]
	existingFields?: DocumentField[]
	onSaveFields: (fields: DocumentField[]) => Promise<void>
	onFieldsChange?: (fields: DocumentField[]) => void
	renderAddRecipient?: (args: {
		existingEmails: string[]
		variant: "prompt" | "action"
	}) => React.ReactNode
	isAddingRecipient?: boolean
	onDeleteRecipient?: (recipientId: string) => void
	/**
	 * The signer list is read-only: a COMPOSED notarial document, whose
	 * certificate page prints the affiants' names into bytes that were hashed
	 * and CAdES-sealed at registration.
	 *
	 * One flag rather than "just omit `renderAddRecipient` and
	 * `onDeleteRecipient`", which is how a read-only caller opts out elsewhere.
	 * Omission is silent, and silence is the bug being fixed — the initiator
	 * needs to know the list is fixed, not merely find it unclickable. It also
	 * makes the two halves impossible to get half-right.
	 *
	 * Field placement is untouched by this: a composed document is plotted like
	 * any other, and its certificate page accepts fields too.
	 */
	signersFixed?: boolean
	/**
	 * Called when the PDF itself could not be fetched, so the parent can mint a
	 * fresh signed URL. The URL is held fixed for the session (see
	 * useStableDocumentUrl), which makes this the one escape hatch if it
	 * expires before a remount.
	 */
	onDocumentUnavailable?: () => void
	onPendingSaveChange?: (isPending: boolean) => void
	/**
	 * Receives a function that writes a drag that is still inside the 1s debounce.
	 * Done, close, and unmount call it and wait before the parent refetches.
	 */
	onRegisterFlush?: (flush: () => Promise<void>) => void

	/** Saved layouts belonging to the signed-in user. */
	savedLayouts?: SavedLayout[]
	isLoadingLayouts?: boolean
	/**
	 * Capture this document as a shared template, if the viewer may.
	 *
	 * Distinct from `onSaveLayout`: a layout saves WHERE the fields go and is
	 * personal; a template saves the document itself — file, fields and roles —
	 * for the whole organisation. Omitted when the viewer lacks
	 * `templates:manage`, which is how the control stays hidden.
	 */
	onSaveTemplate?: (input: {
		name: string
		roleLabels: string[]
		category?: string
		pageSize: { width: number; height: number }
	}) => Promise<unknown>
	/** Document types already in use, offered when naming a new template. */
	templateCategories?: readonly string[]
	/** Persists the document's current fields as a named, reusable layout. */
	onSaveLayout?: (input: {
		name: string
		roleLabels: string[]
		pageSize: PageSize
	}) => Promise<void>
	/**
	 * Creates the placeholder recipients a layout needs and resolves to the
	 * full recipient list, in order. Without this, applying a layout to a fresh
	 * document would leave most of its fields with nobody to belong to.
	 */
	onEnsureRecipients?: (labels: string[]) => Promise<Recipient[]>
	onDeleteLayout?: (templateId: string) => void
	/**
	 * Below, the full-screen mobile shell replaces the navbar and the parent's
	 * header outright, so the back and done actions have to be reachable from
	 * in here. Optional: the desktop layout keeps using the parent's own header.
	 */
	documentName?: string
	onBack?: () => void
	onDone?: () => void
	/**
	 * Label for the mobile shell's primary action. The update flow saves and
	 * leaves ("Done"); the create flow sends the envelope, which emails the
	 * recipients — so it must not be mislabelled as a save.
	 */
	doneLabel?: string
	/** Host validation for the completion action. */
	doneDisabled?: boolean
	doneDisabledReason?: string
	/**
	 * Opens the host's read-only preview of the placed fields. When set, a Preview
	 * button sits beside the completion action. It is optional and never gates
	 * `onDone`.
	 */
	onPreview?: () => void
	/** Null starts with no field tool selected. */
	initialFieldType?: FieldType | null
	isSaving?: boolean
	/**
	 * How many leading pages accept a field.
	 *
	 * Undefined means every page does — the ordinary document, and now also a
	 * COMPOSED jurat, whose certificate page is in the stored file from upload
	 * and is as plottable as any other. Only a LEGACY jurat passes a limit:
	 * there the editor's backdrop is a rendered preview whose trailing pages
	 * the certificate generates at notarization, so there is nothing real to
	 * plot onto. Pages beyond the limit are view-only; see
	 * {@link isPageFieldable}.
	 */
	fieldablePageCount?: number
}

/**
 * The default for `existingFields`, hoisted so it keeps one identity.
 *
 * A `= []` default parameter mints a fresh array on every render, which the
 * sync effect below reads as "the server sent a new snapshot" — it resets the
 * timeline, that re-renders, and the next render makes another new array. The
 * component spun forever the moment a caller omitted the prop.
 */
const NO_FIELDS: DocumentField[] = []

/**
 * {@link roundTripPlacement}, page by page, each against its own size.
 *
 * The save used to clamp every field against page 1. That was harmless while
 * a field could never leave the page it was placed on, but once a field can be
 * carried onto a larger page (a landscape annex, a legal-size exhibit) the
 * page-1 clamp would pull it back up onto a spot it was never dropped on.
 * Equal page sizes give exactly the old result.
 */
function roundTripEachPage(input: {
	fields: DocumentField[]
	recipients: Parameters<typeof roundTripPlacement>[0]["recipients"]
	pageSizes: Readonly<Record<number, PageSize>>
	fallbackPageSize: PageSize
	pageCount: number
}): DocumentField[] {
	const byId = new Map<string, DocumentField>()
	const pages = new Set(input.fields.map(field => field.position.pageNumber))
	for (const pageNumber of pages) {
		const onPage = input.fields.filter(field => field.position.pageNumber === pageNumber)
		const placed = roundTripPlacement({
			fields: onPage,
			recipients: input.recipients,
			pageSize: input.pageSizes[pageNumber] ?? input.fallbackPageSize,
			pageCount: input.pageCount,
		})
		for (const field of placed) byId.set(field.id, field)
	}
	return input.fields.map(field => byId.get(field.id) ?? field)
}

const FIELD_TYPES = [
	{
		value: "SIGNATURE",
		label: "Signature",
		icon: Pen,
		defaultSize: { width: 200, height: 60 },
	},
	{
		value: "INITIAL",
		label: "Initial",
		icon: LetterTextIcon,
		defaultSize: { width: 60, height: 60 },
	},
	{
		value: "NAME",
		label: "Name",
		icon: Type,
		defaultSize: { width: 200, height: 40 },
	},
	{
		value: "DATE",
		label: "Date",
		icon: Calendar,
		defaultSize: { width: 150, height: 40 },
	},
	{
		value: "TEXT",
		label: "Text",
		icon: Type,
		defaultSize: { width: 200, height: 40 },
	},
	{
		value: "EMAIL",
		label: "Email",
		icon: Mail,
		defaultSize: { width: 200, height: 40 },
	},
] as const

/**
 * What a placed field is called in the panel, tooltips and button names:
 * "Jane Doe — Signature", or "Notary Jane Doe — Certificate" for the locked
 * slot. Falls back to the stored label when the recipient has no name.
 */
function placedFieldLabel(
	field: Pick<DocumentField, "type" | "label" | "purpose">,
	recipient: { name?: string | null } | undefined
): string {
	return signerFieldLabel({
		type: field.type,
		signerName: recipient?.name,
		purpose: field.purpose,
		fallbackLabel: field.label,
	})
}

/**
 * The label plus the recipient's address, as one line for a hover tooltip.
 *
 * The address and not only the name, because the name alone does not identify
 * anyone on the documents this editor is actually used for: two affiants
 * called "Juan Santos" on one family affidavit are ordinary, and the colour
 * swatch only separates them for a reader who has the sidebar in view at the
 * same time as the slot. The address is what the invite was sent to, so it is
 * the thing that settles which Juan a slot is for.
 *
 * A role slot from an applied layout carries a synthesised `@placeholder`
 * address that can never receive anything, so it is left out — printing the
 * synthetic mailbox in a tooltip would read as a real one somebody could chase.
 */
function placedFieldTooltip(
	field: Pick<DocumentField, "type" | "label" | "purpose">,
	recipient: { name?: string | null; email?: string | null } | undefined
): string {
	const label = placedFieldLabel(field, recipient)
	if (!recipient) return `${label} for an unknown recipient`
	const email = recipient.email?.trim()
	return email && !isPlaceholderEmail(email) ? `${label} · ${email}` : label
}

function CompletionTooltip({
	reason,
	className,
	children,
}: {
	reason?: string
	className?: string
	children: ReactNode
}) {
	const id = useId()
	return (
		<span
			className={`group relative inline-flex ${className ?? ""}`}
			tabIndex={reason ? 0 : undefined}
			aria-describedby={reason ? id : undefined}
		>
			{children}
			{reason ? (
				<span
					id={id}
					role="tooltip"
					className="bg-popover text-popover-foreground pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-64 -translate-x-1/2 rounded-md border px-3 py-2 text-center text-xs shadow-md group-hover:block group-focus:block"
				>
					{reason}
				</span>
			) : null}
		</span>
	)
}

export function FieldPlacementCanvas({
	documentUrl,
	workerSrc,
	fieldablePageCount,
	recipients,
	existingFields = NO_FIELDS,
	onSaveFields,
	onFieldsChange,
	renderAddRecipient,
	onDeleteRecipient,
	signersFixed = false,
	onDocumentUnavailable,
	onPendingSaveChange,
	onRegisterFlush,
	savedLayouts = [],
	isLoadingLayouts = false,
	onSaveTemplate,
	templateCategories = [],
	onSaveLayout,
	onEnsureRecipients,
	onDeleteLayout,
	documentName,
	onDone,
	doneLabel = "Done",
	doneDisabled = false,
	doneDisabledReason,
	onPreview,
	initialFieldType = "SIGNATURE",
	isSaving: isSavingProp = false,
}: FieldPlacementCanvasProps) {
	// Refs
	const pdfContainerRef = useRef<HTMLDivElement>(null)
	/**
	 * The rendered page element for each 1-based page number.
	 *
	 * Every page is on screen at once, so "the page" is no longer a single
	 * element whose identity changes as the user pages through. Each geometry
	 * calculation names the page it is about and measures against THAT element,
	 * which is what keeps the coordinate maths — all of it
	 * `(client - rect) / pageScale` — unchanged: the rect it subtracts is still
	 * the rect of the page the field lives on.
	 */
	const pageNodesRef = useRef(new Map<number, HTMLDivElement>())
	const pageNodeFor = (pageNumber: number) => pageNodesRef.current.get(pageNumber) ?? null

	const [numPages, setNumPages] = useState<number>(0)
	/** Intrinsic PDF point size per page — never reuse page 1 for every page. */
	const [pageIntrinsics, setPageIntrinsics] = useState<
		Record<number, { width: number; height: number }>
	>({})
	const [isLoading, setIsLoading] = useState(true)
	const [isSaving, setIsSaving] = useState(false)
	const [isPendingAutoSave, setIsPendingAutoSave] = useState(false)
	/**
	 * 1280, not the default 768.
	 *
	 * The desktop grid below is `xl:grid-cols-4`, so the tools only become an
	 * actual side column at `xl`. Between 768 and 1280 they stacked on top of
	 * the document instead, pushing it off-screen behind a "Show Tools" toggle
	 * that scrolled out of reach — neither the phone layout nor the desktop
	 * one. The full-screen shell is the right answer for that whole range.
	 */
	const isMobile = useIsMobile(AUTO_FIT_MOBILE_BREAKPOINT)
	const {
		visualScale: pageScale,
		liveRatio,
		frontLayer,
		scaleA,
		scaleB,
		setVisualScale,
		commitFit,
		onBackBufferRenderSuccess,
	} = usePdfZoomRaster({
		containerRef: pdfContainerRef,
		pageCount: Math.max(numPages, 1),
	})
	const { isPinchingRef } = useDocumentZoomGestures({
		containerRef: pdfContainerRef,
		scale: pageScale,
		onScaleChange: setVisualScale,
		remountKey: isMobile ? "mobile" : "desktop",
	})

	// Field management
	// Every committed change goes through this, which is what makes undo and
	// redo possible. Gestures still move the DOM directly while in flight and
	// record a single step on mouseup, so a drag is one undo, not hundreds.
	const fieldHistory = useUndoRedo<DocumentField[]>(existingFields)
	const fields = fieldHistory.present
	/** Mirrors the latest committed fields, readable from a gesture handler. */
	const fieldsRef = useRef<DocumentField[]>(existingFields)
	// Read by the signature-keyed sync effect, which must not list the array
	// itself as a dependency.
	const existingFieldsRef = useRef<DocumentField[]>(existingFields)
	existingFieldsRef.current = existingFields
	const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	/** Fields waiting on the drag debounce. Cleared once a save starts. */
	const debouncedFieldsRef = useRef<DocumentField[] | null>(null)
	/** Latest fields waiting to be written; newer calls overwrite older ones. */
	const pendingSaveFieldsRef = useRef<DocumentField[] | null>(null)
	/** Shared in-flight save promise so callers coalesce instead of stacking PUTs. */
	const saveInFlightRef = useRef<Promise<void> | null>(null)
	const [selectedFieldType, setSelectedFieldType] = useState<string>(
		initialFieldType && isPlaceableFieldType(initialFieldType) ? initialFieldType : ""
	)
	/**
	 * The first recipient a field can actually be placed for.
	 *
	 * Not simply `recipients[0]`: on a composed jurat the notary is a real
	 * recipient and may well sort first, and arming the palette on them would
	 * offer the initiator a second notary signature field — the one field the
	 * editor must never create, because the server owns the only legitimate
	 * one and refuses every write that touches it.
	 */
	const [selectedRecipient, setSelectedRecipient] = useState<string>(
		recipients.find(recipient => !recipient.isNotary)?.id ?? ""
	)
	const [draggedField, setDraggedField] = useState<DocumentField | null>(null)
	const [isPlacingField, setIsPlacingField] = useState(false)
	const selectRecipient = (recipientId: string) => {
		setSelectedRecipient(recipientId)
		if (recipientId !== selectedRecipient && initialFieldType === null) {
			// Hosts that require an explicit tool choice require it for each signer.
			// Do not carry the previous signer's highlighted tool or armed placement.
			setSelectedFieldType("")
			setIsPlacingField(false)
		}
	}
	const [isDragging, setIsDragging] = useState(false)
	const [isResizing, setIsResizing] = useState(false)
	/**
	 * The field whose delete button and resize handle are showing.
	 *
	 * These used to be revealed by `group-hover` alone, which a touch screen
	 * never fires — so on a phone both controls were permanently invisible and
	 * a field could be neither resized nor deleted. Selection gives touch an
	 * equivalent of hover, and leaves the mouse behaviour intact on top of it.
	 */
	const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null)
	/**
	 * Mobile tools: one sheet, two heights (peek dock ↔ full palette).
	 * Height animates between them — never dismisses off-screen (no flash).
	 */
	const [toolsExpanded, setToolsExpanded] = useState(false)
	const expandTools = useCallback(() => setToolsExpanded(true), [])
	const collapseTools = useCallback(() => setToolsExpanded(false), [])
	const toolsGrabStartYRef = useRef<number | null>(null)
	const toolsGrabMovedRef = useRef(false)
	const [fieldsListOpen, setFieldsListOpen] = useState(false)
	const [layoutsOpen, setLayoutsOpen] = useState(false)
	/** Intrinsic page size in PDF points, from react-pdf. */
	const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null)
	const pageSizeRef = useRef(pageSize)
	pageSizeRef.current = pageSize
	const recipientsRef = useRef(recipients)
	recipientsRef.current = recipients
	const pageCountRef = useRef(numPages)
	pageCountRef.current = numPages
	/** Every page's own size, for the save: pages can differ (QUA-786). */
	const pageIntrinsicsRef = useRef(pageIntrinsics)
	pageIntrinsicsRef.current = pageIntrinsics

	// Mirrored into a ref so the guard below cannot appear in a dependency
	// array. When it did, finishing an interaction re-ran the sync and replaced
	// the user's just-placed or just-dragged field with the server's older
	// snapshot — the field only reappeared after a reload.
	const isInteractingRef = useRef(false)
	isInteractingRef.current = isDragging || isResizing || isPlacingField

	/**
	 * What the server's snapshot actually says, independent of its identity.
	 *
	 * Keying the sync below on the array itself makes it fire whenever a parent
	 * rebuilds the list — a `.map()` in a render body is enough — and each fire
	 * resets the timeline, which re-renders, which rebuilds the list again. The
	 * signature means an equal snapshot is a no-op no matter how it arrived.
	 */
	const existingFieldsSignature = useMemo(
		() =>
			existingFields
				.map(
					field =>
						`${field.id}:${field.type}:${field.label}:${field.required ? 1 : 0}:${
							field.position.pageNumber
						}:${field.position.x}:${field.position.y}:${field.size.width}:${
							field.size.height
						}:${field.recipientId}:${(field.options ?? []).join("|")}`
				)
				.join(";"),
		[existingFields]
	)

	// Adopt the server's fields only when the server actually sends a new
	// snapshot. Local edits are authoritative until then: they have already
	// been saved, and this component owns the working copy.
	useEffect(() => {
		if (isInteractingRef.current) {
			return
		}

		const snapshot = existingFieldsRef.current
		fieldHistory.reset(snapshot)
		fieldsRef.current = snapshot
		// Keyed on the signature, not the array; `fieldHistory` is stable and
		// depending on it would re-run this on every recorded change and wipe
		// the timeline.
	}, [existingFieldsSignature])

	// Update fieldsRef whenever fields change
	useEffect(() => {
		fieldsRef.current = fields
	}, [fields])

	// A changed source means react-pdf is fetching again. `<Document>` renders
	// `loading={null}`, so without this the viewer area would simply go blank
	// until the new document arrives.
	useEffect(() => {
		setIsLoading(true)
	}, [documentUrl])

	// Notify parent about pending save state changes
	useEffect(() => {
		onPendingSaveChange?.(isPendingAutoSave)
	}, [isPendingAutoSave, onPendingSaveChange])

	/**
	 * Fits the page to the container.
	 *
	 * The previous version assumed every page was 595pt wide and only ran when
	 * the page count or the breakpoint changed, so a rotation, a resize, or a
	 * document that is not A4 all left the zoom wrong. This measures the page
	 * react-pdf actually loaded.
	 *
	 * Mobile fits to width: on a narrow screen the width always binds, so
	 * fitting the whole page shrinks the document to suit a dimension nobody is
	 * short of.
	 */
	const applyAutoFit = useCallback(() => {
		const container = pdfContainerRef.current
		if (!container || !pageSize) {
			// Until the page measures, keep a readable 100% default.
			if (!isMobile) {
				commitFit(1)
			}
			return
		}

		const styles = window.getComputedStyle(container)
		const paddingX = parseFloat(styles.paddingLeft || "0") + parseFloat(styles.paddingRight || "0")
		// Mobile keeps a thin gutter so the page edge never kisses the scroll
		// clip; desktop already has card padding doing that job.
		const gutter = isMobile ? 4 : 0

		const fitScale = computeFitScale({
			fitMode: "width",
			available: {
				width: Math.max(0, container.clientWidth - paddingX - gutter),
				height: container.clientHeight,
			},
			page: pageSize,
		})

		if (fitScale === null) {
			return
		}

		// Mobile always fills width. Desktop fills width too, but never above
		// 100% — large monitors keep the default, smaller panes scale down.
		const next = defaultFitScale(fitScale, isMobile)
		commitFit(next)
	}, [isMobile, pageSize, commitFit])

	// Refit when the page loads, the breakpoint flips, or the container resizes
	// — rotation and the mobile shell opening both show up as the last of these.
	useEffect(() => {
		applyAutoFit()
	}, [applyAutoFit])

	const applyAutoFitRef = useRef(applyAutoFit)
	useEffect(() => {
		applyAutoFitRef.current = applyAutoFit
	}, [applyAutoFit])

	useEffect(() => {
		const container = pdfContainerRef.current
		if (!container || typeof ResizeObserver === "undefined") {
			return
		}

		const observer = new ResizeObserver(() => applyAutoFitRef.current())
		observer.observe(container)
		return () => observer.disconnect()
		// Re-bind when the shell swaps: mobile and desktop use different nodes
		// for `pdfContainerRef`, and a stale observer would keep the wrong size.
	}, [isMobile])

	/**
	 * The rendered element for each field, by field id.
	 *
	 * Dragging writes geometry straight onto these nodes instead of going
	 * through React state. Re-rendering this component on every mouse move
	 * meant rebuilding the sidebar, the field list and every overlay dozens of
	 * times a second, which is what made dragging feel heavy.
	 */
	const fieldNodesRef = useRef(new Map<string, HTMLDivElement>())

	// Assign colors to recipients. Memoized because an unstable array here feeds
	// the effect below, which would otherwise re-run on every single render.
	const recipientsWithColors = useMemo(
		() =>
			recipients.map((recipient, index) => ({
				...recipient,
				color: recipientColorAt(index),
			})),
		[recipients]
	)

	/**
	 * Recipients a hand-placed field can belong to.
	 *
	 * The layout dialogs and `applyLayout` take this rather than the full list:
	 * a layout is a list of ROLES matched to recipients by position, so a notary
	 * in the input would both claim one of the layout's roles and be captured as
	 * a role when this document is saved as a layout — exporting "the notary
	 * signs here" into a template that will be applied to documents with a
	 * different notary, or none.
	 */
	const plottableRecipients = useMemo(
		() => recipients.filter(recipient => !recipient.isNotary),
		[recipients]
	)

	/**
	 * Whether a field may be plotted for this recipient id.
	 *
	 * Any recipient on the document, the notary included: on a real affidavit
	 * the notary may also sign the jurat block on the source page, so the
	 * initiator may place fields for them. What stays off limits is the locked
	 * certificate slot (server-owned) and layout-template ROLES, which keep
	 * excluding the notary — see `plottableRecipients`. ENP body signature is
	 * optional — the locked certificate slot covers notarization.
	 */
	const isPlottableRecipient = useCallback(
		(recipientId: string) => recipientsWithColors.some(recipient => recipient.id === recipientId),
		[recipientsWithColors]
	)

	// Clear selectedRecipient if it can no longer be plotted for — it was
	// removed from the document.
	useEffect(() => {
		if (selectedRecipient && !isPlottableRecipient(selectedRecipient)) {
			setSelectedRecipient("")
			setIsPlacingField(false)
		}
	}, [isPlottableRecipient, selectedRecipient])

	/**
	 * Persist fields, coalescing concurrent writes into one in-flight PUT.
	 *
	 * Place / delete / undo used to each fire `onSaveFields` immediately. A few
	 * rapid edits (or Ctrl+Z repeats) stacked parallel whole-set replaces and
	 * the API answered 429. Callers still `await` this and see their payload
	 * (or a newer superseding one) flushed before the promise settles.
	 */
	const autoSave = useCallback(
		(fieldsToSave: DocumentField[]) => {
			// An empty list is a real change, not a no-op: it is how removing the
			// last field reaches the server, which replaces the whole set.
			if (!onSaveFields) {
				return Promise.resolve()
			}

			pendingSaveFieldsRef.current = fieldsToSave

			if (!saveInFlightRef.current) {
				saveInFlightRef.current = (async () => {
					setIsSaving(true)
					try {
						while (pendingSaveFieldsRef.current) {
							const next = pendingSaveFieldsRef.current
							pendingSaveFieldsRef.current = null
							try {
								// Server-owned fields are dropped on the way out, never from
								// the working copy. The route is a whole-set REPLACE, but its
								// DELETE deliberately spares purposed rows — so the server
								// keeps the notary's locked slot whether or not this payload
								// mentions it, and mentioning it would be worse than
								// redundant: the input schema has no `purpose`, so the row
								// would come back as a second, unlocked, hand-placed copy of
								// the notary's signature box.
								// Radio and Checkbox are dropped the same way: the API
								// rejects them, and silently removing them from the working
								// copy would hide leftover layout data. They stay visible
								// until the user deletes them; only the save payload omits
								// them, so the rest of the set can still be persisted.
								const savable = next.filter(
									field => !isServerOwnedField(field) && isPlaceableFieldType(field.type)
								)
								const measured = pageSizeRef.current
								await onSaveFields(
									measured
										? roundTripEachPage({
												fields: savable,
												recipients: recipientsRef.current,
												pageSizes: pageIntrinsicsRef.current,
												fallbackPageSize: measured,
												pageCount: pageCountRef.current || 1,
											})
										: savable
								)
								// Deliberately no refetch here. Re-reading the document after
								// a save returns the same fields with fresh database ids and,
								// more importantly, a newly signed PDF URL — the storage layer
								// mints a new token on every call. A changed `file` string
								// makes react-pdf discard and re-download the whole document,
								// which is what made the PDF blink on every single plotted
								// field.
							} catch (error) {
								toast.error(saveFailureMessage(error, "Failed to save changes"))
							}
						}
					} finally {
						setIsSaving(false)
						saveInFlightRef.current = null
						// A write may have landed after the while drained but before
						// the gate cleared — kick one more pass so it is not dropped.
						if (pendingSaveFieldsRef.current) {
							await autoSave(pendingSaveFieldsRef.current)
						}
					}
				})()
			}

			return saveInFlightRef.current
		},
		[onSaveFields]
	)

	const flushPendingAutoSave = useCallback(() => {
		const fields = debouncedFieldsRef.current
		if (saveTimeoutRef.current) {
			clearTimeout(saveTimeoutRef.current)
			saveTimeoutRef.current = null
		}
		debouncedFieldsRef.current = null
		if (!fields) {
			setIsPendingAutoSave(false)
			return saveInFlightRef.current ?? Promise.resolve()
		}
		setIsPendingAutoSave(false)
		return autoSave(fields)
	}, [autoSave])
	const flushPendingAutoSaveRef = useRef(flushPendingAutoSave)
	flushPendingAutoSaveRef.current = flushPendingAutoSave

	// Debounced auto-save to prevent excessive saves during drag operations.
	// Done, close, and unmount flush this instead of dropping the timer.
	const debouncedAutoSave = useCallback((fieldsToSave: DocumentField[]) => {
		if (saveTimeoutRef.current) {
			clearTimeout(saveTimeoutRef.current)
		}

		debouncedFieldsRef.current = fieldsToSave
		setIsPendingAutoSave(true)

		// Save after a second of inactivity.
		saveTimeoutRef.current = setTimeout(() => {
			saveTimeoutRef.current = null
			void flushPendingAutoSaveRef.current()
		}, 1000)
	}, [])

	const cancelPendingAutoSave = useCallback(() => {
		if (saveTimeoutRef.current) {
			clearTimeout(saveTimeoutRef.current)
			saveTimeoutRef.current = null
		}
		debouncedFieldsRef.current = null
		setIsPendingAutoSave(false)
	}, [])

	useEffect(() => {
		onRegisterFlush?.(() => flushPendingAutoSaveRef.current())
	}, [onRegisterFlush])

	useEffect(() => {
		return () => {
			void flushPendingAutoSaveRef.current()
		}
	}, [])

	/**
	 * Publishes the result of a completed gesture: once, on mouseup.
	 *
	 * During the gesture the element is moved directly in the DOM, so this is
	 * the point where React's view of the world catches up with what the user
	 * already sees.
	 */
	/**
	 * Whether a 1-based page can carry a field.
	 *
	 * The single answer every placement path consults, so a new interaction
	 * cannot forget the rule. Undefined `fieldablePageCount` means "no limit",
	 * which is every non-notarial document.
	 */
	const isPageFieldable = (pageNumber: number) =>
		fieldablePageCount === undefined || pageNumber <= fieldablePageCount

	/**
	 * Whether this document has any page a field can go on at all.
	 *
	 * Arming the palette used to be refused when the page on screen was the
	 * certificate — a crosshair that then did nothing reads as a broken editor.
	 * With every page in one scroll there is no page "on screen", so the refusal
	 * moved to the click, which knows which page it landed on. This keeps the
	 * other half of that guarantee: a document with no fieldable page at all
	 * cannot arm, because no click on it could ever succeed.
	 */
	const hasFieldablePage = fieldablePageCount === undefined || fieldablePageCount >= 1

	/**
	 * Fields on a page that cannot hold them, dropped.
	 *
	 * The last line of defence rather than the first: every interaction is
	 * already gated, and `applyLayout` is already capped. This sits on the two
	 * choke points both of those funnel into, so no future path can persist a
	 * field on a certificate page — the server writes `page_number` straight
	 * through with no page-count check of its own.
	 */
	const fieldableOnly = (candidates: DocumentField[]) => {
		if (fieldablePageCount === undefined) return candidates
		// A server-owned field is exempt: its page and geometry come from the
		// certificate layout, not from this editor, and it is excluded from the
		// save payload anyway — so judging it by the plotting rule could only
		// drop it from the view and blame the initiator for a refusal.
		const kept = candidates.filter(
			field => isServerOwnedField(field) || isPageFieldable(field.position.pageNumber)
		)
		if (kept.length !== candidates.length) {
			toast.error(CERTIFICATE_PAGE_REFUSAL)
		}
		return kept
	}

	const commitFields = (newFields: DocumentField[]) => {
		const kept = fieldableOnly(newFields)
		fieldHistory.set(kept)
		fieldsRef.current = kept
		onFieldsChange?.(kept)
		debouncedAutoSave(kept)
	}

	// Update fields and notify parent with auto-save (for discrete actions)
	const updateFields = async (newFields: DocumentField[]) => {
		// Cancel any pending auto-save before doing manual save
		cancelPendingAutoSave()

		const kept = fieldableOnly(newFields)
		fieldHistory.set(kept)
		fieldsRef.current = kept
		onFieldsChange?.(kept)

		// Auto-save when fields change (discrete actions only)
		await autoSave(kept)
	}

	const onDocumentLoadSuccess = ({ numPages: loadedPages }: { numPages: number }) => {
		setNumPages(loadedPages)
		setIsLoading(false)
	}

	const onDocumentLoadError = (error: Error) => {
		// Distinguish a network/URL failure from a PDF parsing failure: only the
		// first is recoverable by re-signing the URL.
		if (
			error.message.includes("Failed to fetch") ||
			error.message.includes("404") ||
			error.message.includes("not found")
		) {
			// The signed URL is held fixed for the session, so the one way this
			// happens in normal use is an expiry during a very long edit. Ask the
			// parent for a fresh one rather than making the user reload the page.
			if (onDocumentUnavailable) {
				onDocumentUnavailable()
			} else {
				toast.error("Document file not found. Please check if the file was properly uploaded.")
			}
		} else if (error.message.includes("API version") || error.message.includes("Worker version")) {
			toast.error("PDF viewer error. Please refresh the page.")
		} else {
			toast.error(`Failed to load document: ${error.message}`)
		}
		setIsLoading(false)
	}

	// Validate recipient selection before allowing field placement
	const handleFieldTypeSelect = (fieldTypeValue: string) => {
		// Refused at the point of arming when NO page could accept the field.
		// Per-page refusal belongs to the click now — see `handleCanvasClick`.
		if (!hasFieldablePage) {
			toast.error(CERTIFICATE_PAGE_REFUSAL)
			return
		}

		if (!selectedRecipient || !isPlottableRecipient(selectedRecipient)) {
			toast.error("Please select a recipient first before adding fields")
			return
		}

		const fieldType = FIELD_TYPES.find(ft => ft.value === fieldTypeValue)
		if (!fieldType) {
			return
		}

		setSelectedFieldType(fieldTypeValue)
		setIsPlacingField(true)
		toast.info(`Click on the document to place a ${fieldType.label.toLowerCase()} field`)
	}

	/**
	 * Places a field on the page that was clicked.
	 *
	 * Each page container owns this handler bound to its own number, so the
	 * coordinates are read from the element the click actually landed in and the
	 * new field is stamped with that page — there is no "current page" left to
	 * disagree with where the user pointed.
	 */
	const handleCanvasClick = (pageNumber: number, event: React.MouseEvent<HTMLDivElement>) => {
		// A tap on bare page is the only way to dismiss a field's controls;
		// without this the last-tapped field would keep its delete button and
		// resize handle showing forever.
		if (!isPlacingField && event.target === event.currentTarget) {
			setSelectedFieldId(null)
		}

		// Nothing is placed on a certificate page. The armed crosshair can now
		// reach one — every page is on screen — so this is where the initiator
		// learns why it refused, rather than it failing silently.
		if (!isPageFieldable(pageNumber)) {
			if (isPlacingField) {
				toast.error(CERTIFICATE_PAGE_REFUSAL)
			}
			return
		}

		const canPlot = isPlottableRecipient(selectedRecipient)
		const pageNode = pageNodeFor(pageNumber)

		if (!isPlacingField || !pageNode || !selectedRecipient || !canPlot) {
			if (!selectedRecipient || !canPlot) {
				toast.error("Please select a recipient first")
			}
			return
		}

		const rect = pageNode.getBoundingClientRect()
		const clickX = (event.clientX - rect.left) / pageScale
		const clickY = (event.clientY - rect.top) / pageScale

		const fieldType = FIELD_TYPES.find(ft => ft.value === selectedFieldType)
		if (!fieldType) {
			return
		}

		// Get page dimensions for boundary checking
		const pageWidth = rect.width / pageScale
		const pageHeight = rect.height / pageScale

		// Ensure field fits within page boundaries
		const maxX = Math.max(0, pageWidth - fieldType.defaultSize.width)
		const maxY = Math.max(0, pageHeight - fieldType.defaultSize.height)

		const x = Math.max(0, Math.min(clickX, maxX))
		const y = Math.max(0, Math.min(clickY, maxY))

		const newField: DocumentField = {
			id: createLocalFieldId(),
			type: selectedFieldType as FieldType,
			label: `${fieldType.label} ${fields.length + 1}`,
			placeholder: `Enter ${fieldType.label.toLowerCase()}`,
			required: selectedFieldType === "SIGNATURE" || selectedFieldType === "INITIAL",
			position: {
				x,
				y,
				pageNumber,
			},
			size: fieldType.defaultSize,
			recipientId: selectedRecipient,
		}

		void updateFields([...fields, newField])
		setIsPlacingField(false)
	}

	/** Pages a field can be sent to from the field list: every page but the certificate. */
	const fieldablePageNumbers = useMemo(
		() =>
			Array.from({ length: numPages }, (_, index) => index + 1).filter(
				pageNumber => fieldablePageCount === undefined || pageNumber <= fieldablePageCount
			),
		[numPages, fieldablePageCount]
	)

	/**
	 * "Move to page N" from the field list — the fallback for a long document
	 * or a small screen where dragging across pages is awkward (QUA-786).
	 *
	 * Keeps the same x/y when the field fits on the target page, otherwise
	 * clamps it inside, and records one undo step that the autosave persists.
	 */
	const handleMoveFieldToPage = (fieldId: string, pageNumber: number) => {
		const field = fieldsRef.current.find(candidate => candidate.id === fieldId)
		if (!field || isServerOwnedField(field) || field.position.pageNumber === pageNumber) {
			return
		}
		if (!isPageFieldable(pageNumber)) {
			toast.error(CERTIFICATE_PAGE_REFUSAL)
			return
		}
		const pageNode = pageNodeFor(pageNumber)
		const rect = pageNode?.getBoundingClientRect()
		const targetSize =
			pageIntrinsics[pageNumber] ??
			(rect && rect.width > 0
				? { width: rect.width / pageScale, height: rect.height / pageScale }
				: null)
		const position = targetSize
			? clampFieldToPage(field.position, field.size, targetSize)
			: { x: field.position.x, y: field.position.y }
		commitFields(
			fieldsRef.current.map(candidate =>
				candidate.id === fieldId
					? { ...candidate, position: { ...position, pageNumber } }
					: candidate
			)
		)
		setSelectedFieldId(fieldId)
		pageNode?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
	}

	/**
	 * Pointer events rather than mouse events, because a touch drag never
	 * produces `mousemove`: the browser synthesises a click on tap but pans the
	 * page during the drag itself, so the mouse-only version could not move a
	 * field on a phone or tablet at all.
	 *
	 * `setPointerCapture` replaces the document-level listeners the mouse
	 * version needed to follow the cursor outside the element, and guarantees
	 * the matching `pointerup` even if the finger leaves the page.
	 */
	const handleFieldDragStart = (
		field: DocumentField,
		// Typed to the concrete element: `React.PointerEvent` defaults its
		// target to `Element`, whose event map has no pointer events, so
		// `addEventListener("pointermove", ...)` would not type-check.
		event: React.PointerEvent<HTMLDivElement>
	) => {
		// A second finger on a pinch must not steal the field and drag it.
		if (isPinchingRef.current) {
			return
		}

		event.preventDefault()
		event.stopPropagation()

		// The page the field starts on. The gesture can carry it to any other
		// fieldable page (QUA-786): every move hit-tests the page under the
		// pointer, so the field is stamped with the page it was dropped on —
		// never with "whatever page is on screen".
		const fieldPage = field.position.pageNumber
		const pageNode = pageNodeFor(fieldPage)

		// Defensive: `fieldableOnly` means no field should exist on a locked
		// page, so there is nothing here to grab.
		//
		// A server-owned field has no pointer handler attached at all; the guard
		// is here as well because this function is what would move it.
		if (!pageNode || !isPageFieldable(fieldPage) || isServerOwnedField(field)) {
			return
		}

		const captureTarget = event.currentTarget
		const pointerId = event.pointerId
		captureTarget.setPointerCapture(pointerId)

		setIsDragging(true)
		setDraggedField(field)

		const rect = pageNode.getBoundingClientRect()
		const startX = (event.clientX - rect.left) / pageScale
		const startY = (event.clientY - rect.top) / pageScale

		// Where the pointer holds the field, from its top-left, in PDF points.
		// Kept for the whole gesture so the box stays under the same spot of
		// the pointer on every page it crosses.
		const grabOffset = {
			x: startX - field.position.x,
			y: startY - field.position.y,
		}

		const node = fieldNodesRef.current.get(field.id)
		// The field's element stays a child of its starting page until the
		// drop re-renders it on the target page. The page clips its children
		// and later pages paint over earlier ones, so lift the origin page for
		// the duration of the gesture — otherwise the box would vanish at the
		// page edge while it is being carried across.
		const originOverflow = pageNode.style.overflow
		const originZIndex = pageNode.style.zIndex
		pageNode.style.overflow = "visible"
		pageNode.style.zIndex = "30"

		// Where the gesture ended up, read once on pointerup rather than pushed
		// into state on every move. Only ever a fieldable page: a pointer over
		// the certificate page leaves this at the last page that would take it.
		let latest: FieldDragTarget = {
			pageNumber: fieldPage,
			x: field.position.x,
			y: field.position.y,
		}
		let overLockedPage = false
		let lastPointer = { x: event.clientX, y: event.clientY }
		let autoScrollFrame: number | null = null

		const measurePages = (): PageBox[] => {
			const boxes: PageBox[] = []
			for (const [pageNumber, element] of pageNodesRef.current) {
				const box = element.getBoundingClientRect()
				boxes.push({
					pageNumber,
					left: box.left,
					top: box.top,
					width: box.width,
					height: box.height,
				})
			}
			return boxes
		}

		const track = (clientX: number, clientY: number) => {
			const pages = measurePages()
			const resolved = resolveFieldDrag({
				pages,
				clientX,
				clientY,
				scale: pageScale,
				grabOffset,
				size: field.size,
				isPageFieldable,
			})
			if (!resolved) return
			overLockedPage = resolved.refused
			if (!resolved.refused) {
				latest = { pageNumber: resolved.pageNumber, x: resolved.x, y: resolved.y }
			}

			// Straight to the DOM: no setState, so nothing re-renders mid-drag.
			const origin = pages.find(page => page.pageNumber === fieldPage)
			const target = pages.find(page => page.pageNumber === latest.pageNumber)
			if (node && origin && target) {
				const offset = targetToOriginOffset(origin, target, latest, pageScale)
				node.style.left = `${offset.left}px`
				node.style.top = `${offset.top}px`
			}
		}

		/**
		 * Scroll the document while the pointer rests near its top or bottom
		 * edge, so a page that is off screen can still be reached. A frame loop
		 * rather than per-move: a held pointer fires no further moves.
		 */
		const AUTO_SCROLL_EDGE = 48
		const AUTO_SCROLL_MAX_STEP = 18
		const autoScrollStep = () => {
			autoScrollFrame = null
			const scroller = pdfContainerRef.current
			if (!scroller) return
			const bounds = scroller.getBoundingClientRect()
			let step = 0
			if (lastPointer.y < bounds.top + AUTO_SCROLL_EDGE) {
				step = -Math.ceil(
					((bounds.top + AUTO_SCROLL_EDGE - lastPointer.y) / AUTO_SCROLL_EDGE) *
						AUTO_SCROLL_MAX_STEP
				)
			} else if (lastPointer.y > bounds.bottom - AUTO_SCROLL_EDGE) {
				step = Math.ceil(
					((lastPointer.y - (bounds.bottom - AUTO_SCROLL_EDGE)) / AUTO_SCROLL_EDGE) *
						AUTO_SCROLL_MAX_STEP
				)
			}
			if (step === 0) return
			const before = scroller.scrollTop
			scroller.scrollTop =
				before + Math.max(-AUTO_SCROLL_MAX_STEP, Math.min(step, AUTO_SCROLL_MAX_STEP))
			if (scroller.scrollTop === before) return
			track(lastPointer.x, lastPointer.y)
			autoScrollFrame = window.requestAnimationFrame(autoScrollStep)
		}
		const stopAutoScroll = () => {
			if (autoScrollFrame !== null) {
				window.cancelAnimationFrame(autoScrollFrame)
				autoScrollFrame = null
			}
		}

		const handlePointerMove = (e: PointerEvent) => {
			if (e.pointerId !== pointerId) {
				return
			}
			lastPointer = { x: e.clientX, y: e.clientY }
			track(e.clientX, e.clientY)
			if (autoScrollFrame === null && typeof window.requestAnimationFrame === "function") {
				autoScrollFrame = window.requestAnimationFrame(autoScrollStep)
			}
		}

		const handlePointerUp = (e: PointerEvent) => {
			if (e.pointerId !== pointerId) {
				return
			}

			captureTarget.removeEventListener("pointermove", handlePointerMove)
			captureTarget.removeEventListener("pointerup", handlePointerUp)
			captureTarget.removeEventListener("pointercancel", handlePointerUp)
			if (captureTarget.hasPointerCapture(pointerId)) {
				captureTarget.releasePointerCapture(pointerId)
			}
			stopAutoScroll()
			pageNode.style.overflow = originOverflow
			pageNode.style.zIndex = originZIndex

			setIsDragging(false)
			setDraggedField(null)

			// Released over the certificate page: the field stays at the last
			// position a fieldable page would take, and the initiator is told
			// why, with the same words a click there gets.
			if (overLockedPage) {
				toast.error(CERTIFICATE_PAGE_REFUSAL)
			}

			// A tap with no movement is not a change — recording it would add
			// an undo step and a save that do nothing.
			if (
				latest.pageNumber === field.position.pageNumber &&
				latest.x === field.position.x &&
				latest.y === field.position.y
			) {
				if (node) {
					node.style.left = `${field.position.x * pageScale}px`
					node.style.top = `${field.position.y * pageScale}px`
				}
				return
			}

			// One state update for the whole gesture, from the live list rather
			// than the snapshot captured when the drag began: page and position
			// together, so undo takes the field back to its page in one step.
			const updated = fieldsRef.current.map(f =>
				f.id === field.id
					? {
							...f,
							position: {
								x: latest.x,
								y: latest.y,
								pageNumber: latest.pageNumber,
							},
						}
					: f
			)

			commitFields(updated)
		}

		// On the capture target, not `document`: with the pointer captured,
		// every move for this pointer retargets here regardless of what is
		// under the finger.
		captureTarget.addEventListener("pointermove", handlePointerMove)
		captureTarget.addEventListener("pointerup", handlePointerUp)
		captureTarget.addEventListener("pointercancel", handlePointerUp)
	}

	/**
	 * Applies a restored snapshot and persists it.
	 *
	 * Undo has to save as well as redraw: without it the canvas would show the
	 * reverted layout while the server kept the change, and the next reload
	 * would bring it back. Drop any pending drag debounce first — otherwise the
	 * stale timer fires after the restore and writes the pre-undo layout (and
	 * burns another request toward the rate limit).
	 */
	const applyRestored = useCallback(
		(restored: DocumentField[] | null) => {
			if (!restored) {
				return
			}

			cancelPendingAutoSave()
			fieldsRef.current = restored
			onFieldsChange?.(restored)
			void autoSave(restored)
		},
		[autoSave, cancelPendingAutoSave, onFieldsChange]
	)

	const handleUndo = useCallback(() => {
		applyRestored(fieldHistory.undo())
	}, [applyRestored, fieldHistory])

	const handleRedo = useCallback(() => {
		applyRestored(fieldHistory.redo())
	}, [applyRestored, fieldHistory])

	// Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z, plus Ctrl+Y for Windows habits.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!event.metaKey && !event.ctrlKey) {
				return
			}

			// Never steal the shortcut from a field the user is typing in.
			const target = event.target as HTMLElement | null
			if (
				target?.isContentEditable ||
				(target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
			) {
				return
			}

			const key = event.key.toLowerCase()
			if (key === "z") {
				event.preventDefault()
				if (event.shiftKey) {
					handleRedo()
				} else {
					handleUndo()
				}
				return
			}

			if (key === "y") {
				event.preventDefault()
				handleRedo()
			}
		}

		document.addEventListener("keydown", onKeyDown)
		return () => document.removeEventListener("keydown", onKeyDown)
	}, [handleUndo, handleRedo])

	// --- Removing a recipient ----------------------------------------------

	// Only identity is needed here, so this avoids coupling to the full
	// Recipient shape the sidebar renders.
	const [recipientPendingDelete, setRecipientPendingDelete] = useState<{
		id: string
		name: string
	} | null>(null)

	const fieldsForPendingDelete = recipientPendingDelete
		? fields.filter(field => field.recipientId === recipientPendingDelete.id).length
		: 0

	/**
	 * Removes a recipient along with the fields assigned to them.
	 *
	 * Deleting the recipient alone used to leave those fields pointing at an id
	 * that no longer exists. Auto-save had already written them, so the
	 * document was left permanently failing its own recipient validation with
	 * no way to fix it from this screen.
	 *
	 * The fields go first: if the recipient row were removed first and this
	 * failed, the orphans would be exactly the state being avoided.
	 */
	const confirmDeleteRecipient = async () => {
		const recipient = recipientPendingDelete
		if (!recipient) {
			return
		}

		setRecipientPendingDelete(null)

		const remaining = fieldsRef.current.filter(field => field.recipientId !== recipient.id)
		if (remaining.length !== fieldsRef.current.length) {
			await updateFields(remaining)
		}

		onDeleteRecipient?.(recipient.id)
	}

	// --- Saved layouts -----------------------------------------------------

	const [isSaveLayoutOpen, setIsSaveLayoutOpen] = useState(false)
	const [isApplyLayoutOpen, setIsApplyLayoutOpen] = useState(false)
	const [isSavingLayout, setIsSavingLayout] = useState(false)
	const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false)
	const [isSavingTemplate, setIsSavingTemplate] = useState(false)
	const [isApplyingLayout, setIsApplyingLayout] = useState(false)

	/**
	 * The rendered page's true size in PDF points.
	 *
	 * Only the client knows this — the server would have to download and parse
	 * the PDF — and it is what lets a layout captured on one page size be
	 * placed sensibly on another.
	 */
	const measurePage = (): PageSize | null => {
		// The first page, as before. Every page in these documents is the same
		// size, and a layout is captured against one page size — so measuring
		// them all would produce the same number several times over.
		const pageNode = pageNodeFor(1)
		if (!pageNode) {
			return null
		}

		const rect = pageNode.getBoundingClientRect()
		if (rect.width === 0) {
			return null
		}

		return { width: rect.width / pageScale, height: rect.height / pageScale }
	}

	const handleSaveTemplate = async (input: {
		name: string
		roleLabels: string[]
		category?: string
	}) => {
		const measured = measurePage()
		if (!measured || !onSaveTemplate) {
			toast.error("The document is still loading — try again in a moment")
			return
		}

		setIsSavingTemplate(true)
		try {
			await onSaveTemplate({ ...input, pageSize: measured })
			setIsSaveTemplateOpen(false)
		} catch {
			// Reported by the parent; the dialog stays open so the typed name and
			// role labels survive the failure.
		} finally {
			setIsSavingTemplate(false)
		}
	}

	const handleSaveLayout = async (input: { name: string; roleLabels: string[] }) => {
		const measured = measurePage()
		if (!measured || !onSaveLayout) {
			toast.error("The document is still loading — try again in a moment")
			return
		}

		setIsSavingLayout(true)
		try {
			await onSaveLayout({ ...input, pageSize: measured })
			setIsSaveLayoutOpen(false)
		} catch {
			// The parent reports the failure; keep the dialog open so the typed
			// name is not lost.
		} finally {
			setIsSavingLayout(false)
		}
	}

	const handleApplyLayout = async ({
		layout,
		createMissing,
	}: {
		layout: SavedLayout
		createMissing: boolean
	}) => {
		const measured = measurePage()
		if (!measured) {
			toast.error("The document is still loading — try again in a moment")
			return
		}

		setIsApplyingLayout(true)
		try {
			let targetRecipients = plottableRecipients

			if (createMissing && onEnsureRecipients) {
				const needed = requiredRecipientCount(layout.layout)
				const labels = layout.layout.roles
					.slice(plottableRecipients.length, needed)
					.map((role, index) => role.label || `Recipient ${plottableRecipients.length + index + 1}`)

				// Re-filtered: the callback answers with the document's whole
				// recipient list, the notary included.
				targetRecipients = (await onEnsureRecipients(labels)).filter(
					recipient => !recipient.isNotary
				)
			}

			const result = applyLayout({
				layout: layout.layout,
				recipients: targetRecipients,
				pageSize: measured,
				// numPages is 0 until the PDF reports in; treat that as a single
				// page rather than discarding every field. Capped at the
				// fieldable pages, so a 3-page layout applied to a jurat whose
				// backdrop has a certificate page does not plot onto it — the
				// layout's own PAGE_MISSING accounting then reports the skips.
				pageCount: Math.min(numPages || 1, fieldablePageCount ?? Number.POSITIVE_INFINITY),
			})

			const unsavable = result.fields.filter(field => !isPlaceableFieldType(field.type))
			const placeable = result.fields.filter(field => isPlaceableFieldType(field.type))

			if (placeable.length === 0) {
				toast.error("Nothing could be placed from that layout", {
					description:
						unsavable.length > 0
							? unsavableLayoutSkipMessage(unsavable.length)
							: result.unfilledRoles.length > 0
								? `No recipient for: ${result.unfilledRoles.join(", ")}`
								: undefined,
				})
				return
			}

			// Through the history, so the whole apply is one Ctrl+Z away. The
			// server-owned fields are carried over rather than replaced: applying
			// a layout is a statement about where the hand-placed fields go, and
			// dropping the notary's locked slot from the working copy would make
			// it vanish from the canvas until the next refetch even though the
			// server never lost it.
			// Radio/Checkbox entries are skipped rather than placed, so auto-save
			// of the rest is not blocked. The stored layout itself is not changed.
			commitFields([...fields.filter(isServerOwnedField), ...(placeable as DocumentField[])])
			setIsApplyLayoutOpen(false)

			const pageMissing = result.skipped.find(entry => entry.reason === "PAGE_MISSING")?.count ?? 0
			const details = [
				pageMissing > 0
					? `${pageMissing} skipped — this document has fewer pages than the layout.`
					: null,
				unsavable.length > 0 ? unsavableLayoutSkipMessage(unsavable.length) : null,
			].filter((part): part is string => part !== null)
			toast.success(`Placed ${placeable.length} ${placeable.length === 1 ? "field" : "fields"}`, {
				description: details.length > 0 ? details.join(" ") : "Press Ctrl+Z to undo.",
			})
		} catch (error) {
			toast.error(saveFailureMessage(error, "Could not apply the layout"))
		} finally {
			setIsApplyingLayout(false)
		}
	}

	const handleFieldDelete = (fieldId: string) => {
		// Defensive: no delete control is rendered for a server-owned field, and
		// the server's DELETE refuses one by name. Dropping it from the working
		// copy would still be wrong, because the next whole-set save would then
		// describe a document the server will not agree to.
		const target = fields.find(field => field.id === fieldId)
		if (target && isServerOwnedField(target)) return
		void updateFields(fields.filter(field => field.id !== fieldId))
	}

	/**
	 * Turn a field's content a quarter clockwise (AD4). Goes through the same
	 * `updateFields` path as every other edit, so it is undoable and saved by
	 * the same whole-set auto-save.
	 *
	 * Refuses a server-owned field for the same reason delete does: its geometry
	 * is derived from the certificate layout, so the server rejects a rotation on
	 * it and the local copy would start describing a document nobody can save.
	 * The locked field renders in its own branch with no rotate button, so this
	 * is unreachable from the UI — it is here so the invariant lives with the
	 * handler rather than only in the markup.
	 */
	const handleFieldRotate = (fieldId: string) => {
		const target = fields.find(field => field.id === fieldId)
		if (target && isServerOwnedField(target)) return
		void updateFields(
			fields.map(field =>
				field.id === fieldId ? { ...field, rotation: nextRotation(field.rotation) } : field
			)
		)
	}

	// Pointer events for the same reason as the drag handler above.
	const handleResizeStart = (field: DocumentField, event: React.PointerEvent<HTMLDivElement>) => {
		event.preventDefault()
		event.stopPropagation()

		const fieldPage = field.position.pageNumber
		const pageNode = pageNodeFor(fieldPage)
		if (!pageNode || !isPageFieldable(fieldPage) || isServerOwnedField(field)) return

		setIsResizing(true)
		setDraggedField(field) // Set the field being resized for visual feedback

		const captureTarget = event.currentTarget
		const pointerId = event.pointerId
		captureTarget.setPointerCapture(pointerId)

		const startMouseX = event.clientX
		const startMouseY = event.clientY
		const startWidth = field.size.width
		const startHeight = field.size.height

		const node = fieldNodesRef.current.get(field.id)
		let latest = { width: startWidth, height: startHeight }

		const handlePointerMove = (e: PointerEvent) => {
			if (e.pointerId !== pointerId) {
				return
			}

			const deltaX = (e.clientX - startMouseX) / pageScale
			const deltaY = (e.clientY - startMouseY) / pageScale

			const bounds = pageNode.getBoundingClientRect()
			const pageWidth = bounds.width / pageScale
			const pageHeight = bounds.height / pageScale

			// Minimum size, and never past the edge of the page
			latest = {
				width: Math.min(Math.max(20, startWidth + deltaX), pageWidth - field.position.x),
				height: Math.min(Math.max(20, startHeight + deltaY), pageHeight - field.position.y),
			}

			// Straight to the DOM, for the same reason as dragging.
			if (node) {
				node.style.width = `${latest.width * pageScale}px`
				node.style.height = `${latest.height * pageScale}px`
			}
		}

		const handlePointerUp = (e: PointerEvent) => {
			if (e.pointerId !== pointerId) {
				return
			}

			captureTarget.removeEventListener("pointermove", handlePointerMove)
			captureTarget.removeEventListener("pointerup", handlePointerUp)
			captureTarget.removeEventListener("pointercancel", handlePointerUp)
			if (captureTarget.hasPointerCapture(pointerId)) {
				captureTarget.releasePointerCapture(pointerId)
			}

			setIsResizing(false)
			setDraggedField(null)

			const updated = fieldsRef.current.map(f =>
				f.id === field.id ? { ...f, size: { width: latest.width, height: latest.height } } : f
			)

			commitFields(updated)
		}

		captureTarget.addEventListener("pointermove", handlePointerMove)
		captureTarget.addEventListener("pointerup", handlePointerUp)
		captureTarget.addEventListener("pointercancel", handlePointerUp)
	}

	/** 1-based page numbers to render, before the PDF has reported its count. */
	const pageNumbers = useMemo(
		() => Array.from({ length: Math.max(numPages, 1) }, (_, index) => index + 1),
		[numPages]
	)

	/**
	 * The rendered pages, held stable across field edits.
	 *
	 * They only need to change when the page count or zoom does, so keeping them
	 * out of the normal render path stops every PDF canvas element being rebuilt
	 * whenever a field is added or committed — which matters more now than it did
	 * with one page on screen.
	 */
	const rememberPageIntrinsic = useCallback(
		(
			pageNumber: number,
			page: {
				originalWidth?: number
				originalHeight?: number
				width: number
				height: number
			}
		) => {
			// `width`/`height` are already multiplied by the current scale; the
			// `original*` pair is the intrinsic size in PDF points.
			const width = page.originalWidth ?? page.width
			const height = page.originalHeight ?? page.height
			setPageIntrinsics(prev => {
				const existing = prev[pageNumber]
				if (existing && existing.width === width && existing.height === height) {
					return prev
				}
				return { ...prev, [pageNumber]: { width, height } }
			})
			if (pageNumber === 1) {
				setPageSize(prev =>
					prev && prev.width === width && prev.height === height ? prev : { width, height }
				)
			}
		},
		[]
	)

	/**
	 * Every field, ordered by the page it sits on.
	 *
	 * The list used to be scoped to the page on screen, which was the only way
	 * to keep it from offering a delete for a field the user could not see. With
	 * the whole document in one scroll every field IS visible, so scoping it
	 * would hide most of the work instead of protecting it — each row names its
	 * page rather than the card naming one.
	 */
	const fieldsByPage = useMemo(
		() => [...fields].sort((a, b) => a.position.pageNumber - b.position.pageNumber),
		[fields]
	)

	/**
	 * The fields this editor actually placed.
	 *
	 * Used wherever the question is "has the initiator done any work yet" — the
	 * layout and template capture controls. A composed jurat arrives with the
	 * notary's locked field already on it, so counting that would offer to save
	 * a layout from a document nobody has plotted anything on.
	 */
	const plottedFields = fields.filter(field => !isServerOwnedField(field))

	const selectedRecipientMeta = recipientsWithColors.find(r => r.id === selectedRecipient)

	const placementHint = (() => {
		if (isSaving) return null
		if (recipientsWithColors.length === 0) {
			return "Add recipients first to start positioning fields"
		}
		if (!selectedRecipient) return "Select who you are placing for first"
		if (isPlacingField) {
			const who = selectedRecipientMeta?.isNotary
				? NOTARY_SELF_LABEL
				: (selectedRecipientMeta?.name ?? "recipient")
			return `Tap the document to place ${selectedFieldType.toLowerCase()} for ${who}`
		}
		return "Pick a field type, then tap the document"
	})()

	/** Mobile coach stays up even while a field type is armed (top banner handles that). */
	const showMobileStartCoach = recipientsWithColors.length > 0 && !isSaving

	const layoutActions =
		(onSaveLayout ?? onEnsureRecipients) ? (
			<div className="grid grid-cols-1 gap-2">
				<Button
					variant="outline"
					size="sm"
					className="h-10 w-full justify-start gap-2"
					onClick={() => {
						// Open after this click finishes. A portaled dialog otherwise
						// treats the opening click as an outside press and closes.
						queueMicrotask(() => setIsApplyLayoutOpen(true))
					}}
				>
					<LayoutTemplate className="size-4" />
					Apply a layout
				</Button>
				<Button
					variant="outline"
					size="sm"
					className="h-10 w-full justify-start gap-2"
					onClick={() => {
						queueMicrotask(() => setIsSaveLayoutOpen(true))
					}}
					disabled={plottedFields.length === 0}
				>
					<Save className="size-4" />
					Save this layout
				</Button>
				{onSaveTemplate ? (
					<Button
						variant="outline"
						size="sm"
						className="h-10 w-full justify-start gap-2"
						onClick={() => setIsSaveTemplateOpen(true)}
						disabled={plottedFields.length === 0}
					>
						<FileStack className="size-4" />
						Save as a template
					</Button>
				) : null}
			</div>
		) : null

	/**
	 * Recipients, field types, layouts, and the field list.
	 *
	 * `rail` = compact desktop column. `sheet` = mobile bottom sheet ordered
	 * Who → What → Layouts → List.
	 */
	const unsavablePlottedFields = plottedFields.filter(field => !isPlaceableFieldType(field.type))

	const renderTools = (mode: "rail" | "sheet") => {
		const isRail = mode === "rail"
		return (
			<div className={isRail ? "flex h-full min-h-0 flex-col gap-3" : "space-y-5"}>
				{unsavablePlottedFields.length > 0 ? (
					<p
						role="status"
						data-testid="unsavable-fields-notice"
						className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
					>
						{UNSAVABLE_FIELD_TYPES_NOTICE}
					</p>
				) : null}
				<section className="space-y-2">
					<p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wide">
						Who
					</p>
					{recipientsWithColors.length === 0 ? (
						<div className="py-3 text-center">
							<p className="text-muted-foreground mb-3 text-sm">
								No recipients yet. Add recipients first to start positioning fields.
							</p>
							{signersFixed
								? null
								: renderAddRecipient?.({
										existingEmails: recipientsWithColors.map(r => r.email),
										variant: "prompt",
									})}
						</div>
					) : (
						<>
							<div className={isRail ? "flex flex-wrap gap-1.5" : "space-y-2"}>
								{recipientsWithColors.map((recipient, index) => {
									const selected = selectedRecipient === recipient.id
									const label = recipient.isNotary ? NOTARY_SELF_LABEL : recipient.name
									if (isRail) {
										const subtitle = recipient.isNotary
											? recipient.status === "COMPLETED"
												? NOTARY_SIGNED_NOTE
												: NOTARY_SIGNS_LAST_NOTE
											: isPlaceholderEmail(recipient.email)
												? "Unassigned — add an email to invite"
												: recipient.email
										return (
											<div
												key={`${recipient.id}-${recipient.email}-${index}`}
												data-testid={recipient.isNotary ? "notary-recipient-row" : "recipient-row"}
												role="button"
												tabIndex={0}
												aria-pressed={selected}
												className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors ${
													selected ? "border-2" : "border-border bg-muted/30 hover:bg-muted/60"
												}`}
												style={
													selected
														? {
																borderColor: recipient.color,
																backgroundColor: `${recipient.color}24`,
															}
														: recipient.isNotary
															? {
																	borderColor: recipient.color,
																	borderStyle: "dashed",
																}
															: undefined
												}
												onClick={() => selectRecipient(recipient.id)}
												onKeyDown={event => {
													if (event.key === "Enter" || event.key === " ") {
														event.preventDefault()
														selectRecipient(recipient.id)
													}
												}}
											>
												{recipient.isNotary ? (
													<Stamp
														className="size-3.5 shrink-0"
														style={{ color: recipient.color }}
														aria-hidden
													/>
												) : (
													<span
														className="size-2.5 shrink-0 rounded-full"
														style={{ backgroundColor: recipient.color }}
													/>
												)}
												<div className="min-w-0 flex-1">
													<p className="truncate text-xs font-semibold">{label}</p>
													<p
														className={`truncate text-[10px] ${
															!recipient.isNotary && isPlaceholderEmail(recipient.email)
																? "font-medium text-amber-600"
																: "text-muted-foreground"
														}`}
													>
														{subtitle}
													</p>
												</div>
												{recipient.isNotary ? (
													<NotaryRoleChip className="px-1.5 py-0 text-[9px]" />
												) : null}
												{onDeleteRecipient && !signersFixed && !recipient.userId ? (
													<Button
														size="sm"
														variant="ghost"
														className="size-7 shrink-0 p-0 text-red-500 hover:text-red-700"
														onClick={e => {
															e.stopPropagation()
															queueMicrotask(() =>
																setRecipientPendingDelete({
																	id: recipient.id,
																	name: recipient.name || recipient.email,
																})
															)
														}}
														title="Delete recipient"
													>
														<Trash2 className="size-3" />
													</Button>
												) : null}
											</div>
										)
									}
									return (
										<div
											key={`${recipient.id}-${recipient.email}-${index}`}
											data-testid={recipient.isNotary ? "notary-recipient-row" : "recipient-row"}
											className={`flex items-center gap-2 rounded-xl border p-2.5 transition-colors ${
												selected
													? "cursor-pointer border-2"
													: recipient.isNotary
														? "cursor-pointer border-dashed"
														: "bg-muted hover:bg-accent cursor-pointer border"
											}`}
											style={
												selected
													? {
															borderColor: recipient.color,
															backgroundColor: `${recipient.color}1f`,
														}
													: recipient.isNotary
														? {
																borderColor: recipient.color,
																backgroundColor: `${recipient.color}14`,
															}
														: undefined
											}
											onClick={() => selectRecipient(recipient.id)}
										>
											{recipient.isNotary ? (
												<Stamp
													className="size-3.5 shrink-0"
													style={{ color: recipient.color }}
													aria-hidden
												/>
											) : (
												<div
													className="size-3 flex-shrink-0 rounded-full"
													style={{ backgroundColor: recipient.color }}
												/>
											)}
											<div className="min-w-0 flex-1">
												<p className="truncate text-sm font-medium">{label}</p>
												{recipient.isNotary ? (
													<p className="text-muted-foreground truncate text-xs">
														{recipient.status === "COMPLETED"
															? NOTARY_SIGNED_NOTE
															: NOTARY_SIGNS_LAST_NOTE}
													</p>
												) : isPlaceholderEmail(recipient.email) ? (
													<p className="truncate text-xs font-medium text-amber-600">
														Unassigned — add an email to invite
													</p>
												) : (
													<p className="text-muted-foreground truncate text-xs">
														{recipient.email}
													</p>
												)}
											</div>
											<div className="flex items-center gap-1">
												{recipient.isNotary && (
													<NotaryRoleChip className="px-2 py-0.5 text-[10px]" />
												)}
												{onDeleteRecipient && !signersFixed && !recipient.userId && (
													<Button
														size="sm"
														variant="ghost"
														className="size-10 p-0 text-red-500 hover:text-red-700"
														onClick={e => {
															e.stopPropagation()
															queueMicrotask(() =>
																setRecipientPendingDelete({
																	id: recipient.id,
																	name: recipient.name || recipient.email,
																})
															)
														}}
														title="Delete recipient"
													>
														<Trash2 className="size-3.5" />
													</Button>
												)}
											</div>
										</div>
									)
								})}
							</div>
							{signersFixed ? (
								<p className="text-muted-foreground text-[11px]">{SIGNERS_FIXED_AT_UPLOAD_NOTE}</p>
							) : (
								renderAddRecipient?.({
									existingEmails: recipientsWithColors.map(r => r.email),
									variant: "action",
								})
							)}
						</>
					)}
				</section>

				<section className="space-y-2">
					<p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wide">
						What
					</p>
					{!selectedRecipient ? (
						<p className="text-xs text-amber-600">Select who you are placing for first</p>
					) : (
						<p className="text-muted-foreground text-[11px] leading-snug">
							<span className="text-foreground font-medium">
								{selectedRecipientMeta?.isNotary
									? NOTARY_SELF_LABEL
									: (selectedRecipientMeta?.name ?? "Recipient")}
							</span>
							{" · "}
							{FIELD_TYPES.find(ft => ft.value === selectedFieldType)?.label ?? "Field"}
							{isPlacingField ? " ready · tap the PDF" : " · tap a type, then the PDF"}
						</p>
					)}
					{/* Icon tray: compact 4-up so Who + What fit without scrolling past Layouts. */}
					<div className="grid grid-cols-4 gap-1.5">
						{FIELD_TYPES.map(fieldType => {
							const Icon = fieldType.icon
							const isDisabled = !selectedRecipient
							const isSelected = selectedFieldType === fieldType.value && !isDisabled
							return (
								<button
									key={fieldType.value}
									type="button"
									data-closes-tools-sheet
									aria-label={fieldType.label}
									aria-pressed={isSelected}
									disabled={isDisabled}
									title={fieldType.label}
									className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-center transition-all duration-200 ease-out ${
										isDisabled
											? "border-border bg-muted/20 cursor-not-allowed opacity-50"
											: isSelected
												? "scale-[1.02] border-2 shadow-sm"
												: "border-border bg-muted/30 hover:bg-muted/60 active:scale-95"
									}`}
									style={
										isSelected && selectedRecipientMeta
											? {
													borderColor: selectedRecipientMeta.color,
													backgroundColor: `${selectedRecipientMeta.color}24`,
													color: selectedRecipientMeta.color,
												}
											: undefined
									}
									onClick={() => handleFieldTypeSelect(fieldType.value)}
								>
									<Icon className="size-5 shrink-0" aria-hidden />
									<span className="w-full truncate text-[10px] font-medium leading-none">
										{fieldType.label}
									</span>
								</button>
							)
						})}
					</div>
				</section>

				{layoutActions ? (
					<section className="space-y-2">
						<button
							type="button"
							className="hover:bg-muted/50 flex w-full items-center justify-between rounded-lg px-1 py-1 text-left"
							aria-expanded={layoutsOpen}
							onClick={() => setLayoutsOpen(open => !open)}
						>
							<span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wide">
								Layouts
							</span>
							{layoutsOpen ? (
								<ChevronUp className="text-muted-foreground size-4" aria-hidden />
							) : (
								<ChevronDown className="text-muted-foreground size-4" aria-hidden />
							)}
						</button>
						{layoutsOpen ? layoutActions : null}
					</section>
				) : null}

				<section className={isRail ? "min-h-0 flex-1 space-y-2" : "space-y-2"}>
					<button
						type="button"
						className="hover:bg-muted/50 flex w-full items-center justify-between rounded-lg px-1 py-1 text-left"
						aria-expanded={fieldsListOpen}
						onClick={() => setFieldsListOpen(open => !open)}
					>
						<span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wide">
							Fields ({fieldsByPage.length})
						</span>
						{fieldsListOpen ? (
							<ChevronUp className="text-muted-foreground size-4" aria-hidden />
						) : (
							<ChevronDown className="text-muted-foreground size-4" aria-hidden />
						)}
					</button>
					{fieldsListOpen ? (
						fieldsByPage.length === 0 ? (
							<p className="text-muted-foreground text-sm">No fields on this document</p>
						) : (
							<div
								className={`space-y-2 overflow-y-auto ${isRail ? "max-h-none flex-1" : "max-h-48"}`}
							>
								{fieldsByPage.map(field => {
									const recipient = recipientsWithColors.find(r => r.id === field.recipientId)
									const isLocked = isServerOwnedField(field)
									return (
										<div
											key={field.id}
											data-testid={isLocked ? "locked-field-row" : "field-row"}
											className="flex items-center gap-2 rounded-xl border p-2"
										>
											<div
												className="size-2 flex-shrink-0 rounded-full"
												style={{ backgroundColor: recipient?.color }}
											/>
											<div className="min-w-0 flex-1">
												<p className="truncate text-sm font-medium">
													{placedFieldLabel(field, recipient)}
												</p>
												<p className="text-muted-foreground text-xs">
													{field.type} · Page {field.position.pageNumber}
												</p>
											</div>
											{isLocked ? (
												<Lock
													className="size-3.5 flex-shrink-0"
													style={{ color: recipient?.color }}
													aria-label="Placed by the system — cannot be changed"
												/>
											) : (
												<>
													{fieldablePageNumbers.length > 1 ? (
														<select
															className="border-input bg-background h-10 flex-shrink-0 rounded-md border px-1 text-xs md:h-7"
															aria-label={`Move ${placedFieldLabel(field, recipient)} to page`}
															title="Move to page"
															value={field.position.pageNumber}
															onChange={event =>
																handleMoveFieldToPage(field.id, Number(event.target.value))
															}
														>
															{fieldablePageNumbers.map(pageNumber => (
																<option key={pageNumber} value={pageNumber}>
																	{`Page ${pageNumber}`}
																</option>
															))}
														</select>
													) : null}
													<Button
														variant="ghost"
														size="sm"
														onClick={() => handleFieldDelete(field.id)}
														aria-label={`Delete ${placedFieldLabel(field, recipient)}`}
														className="size-10 flex-shrink-0 p-0 text-red-500 hover:text-red-700 md:size-7"
													>
														×
													</Button>
												</>
											)}
										</div>
									)
								})}
							</div>
						)
					) : null}
				</section>
			</div>
		)
	}

	const toolsContent = renderTools("sheet")
	const railContent = renderTools("rail")

	/**
	 * Every page of the PDF, stacked, each with its own field overlays.
	 *
	 * Shared between the desktop card and the full-screen mobile shell so the
	 * plotting surface itself — fields, drag targets, resize handles — is
	 * defined once.
	 *
	 * Each page container is its own positioning context AND its own event
	 * target: the click that places a field reads its coordinates from the page
	 * it landed in and stamps that page's number, and a field's box is laid out
	 * against the container of the page it belongs to. That is what keeps the
	 * geometry identical to the single-page version — every calculation was
	 * already container-relative; there is simply one container per page now
	 * rather than one that swapped pages underneath the overlays.
	 */
	const documentCanvas = (
		<Document
			file={documentUrl}
			workerSrc={workerSrc}
			onLoadSuccess={onDocumentLoadSuccess}
			onLoadError={onDocumentLoadError}
			loading={null}
			className="flex flex-col items-center gap-4"
		>
			{pageNumbers.map(pageNumber => {
				const pageFields = fields.filter(field => field.position.pageNumber === pageNumber)
				/** This page is a certificate page: readable, but nothing goes on it. */
				const isLockedPage = !isPageFieldable(pageNumber)
				const intrinsic = pageIntrinsics[pageNumber]

				return (
					<PdfZoomPageLayers
						key={pageNumber}
						pageNumber={pageNumber}
						visualScale={pageScale}
						liveRatio={liveRatio}
						frontLayer={frontLayer}
						scaleA={scaleA}
						scaleB={scaleB}
						intrinsic={intrinsic}
						className="bg-card relative inline-block overflow-hidden rounded-lg border shadow-xl"
						style={{
							cursor: isPlacingField && !isLockedPage ? "crosshair" : "default",
						}}
						containerRef={node => {
							if (node) {
								pageNodesRef.current.set(pageNumber, node)
								node.setAttribute("data-testid", `page-container-${pageNumber}`)
							} else {
								pageNodesRef.current.delete(pageNumber)
							}
						}}
						onClick={event => handleCanvasClick(pageNumber, event)}
						onIntrinsic={page => rememberPageIntrinsic(pageNumber, page)}
						onBackBufferRenderSuccess={onBackBufferRenderSuccess}
					>
						{/* The certificate page, which notarization generates. Unobtrusive
						    by design: the initiator should be able to READ it — seeing
						    page 2 is the point of the backdrop — so this names the rule
						    without covering the page. */}
						{isLockedPage && (
							<div
								className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-2"
								role="note"
							>
								<span className="bg-background/90 text-muted-foreground rounded-full border px-3 py-1 text-[11px] shadow-sm backdrop-blur-sm">
									{CERTIFICATE_PAGE_NOTE}
								</span>
							</div>
						)}

						{/* Which page this is. The pager used to answer that; a
						    continuous scroll has to say it on the page itself. */}
						{numPages > 1 && (
							<span className="bg-background/90 text-muted-foreground pointer-events-none absolute bottom-2 right-2 rounded-full border px-2 py-0.5 text-[11px] tabular-nums shadow-sm backdrop-blur-sm">
								Page {pageNumber}
							</span>
						)}

						{/* Render positioned fields */}
						{pageFields.map(field => {
							const recipient = recipientsWithColors.find(r => r.id === field.recipientId)
							const isLocked = isServerOwnedField(field)
							// A server-owned field can never be the selected one, so the
							// controls selection reveals — delete button, resize handle —
							// are not merely hidden for it, they are unreachable.
							const isSelected = !isLocked && selectedFieldId === field.id

							/**
							 * The notary's certificate slot, drawn and nothing else.
							 *
							 * Rendered as its own branch rather than as a pile of
							 * conditionals on the interactive field: every affordance on
							 * that element — the grab cursor, the pointer handler, the
							 * delete button, the resize handle — is one the server would
							 * refuse, and a reader should be able to see at a glance that
							 * none of them is attached here. `pointer-events-none` means a
							 * click lands on the page beneath, so the slot does not even
							 * swallow a placement aimed past it.
							 */
							if (isLocked) {
								// Drawn as a FULL field box, like every other field.
								//
								// It used to be a chip pinned above the slot and nothing
								// else, on the reasoning that the composed page already
								// painted a dashed "SIGNATURE" box underneath and a second
								// box would collide with the artwork. That stopped being
								// true with the prefilled certificate (layout v3), whose
								// signature slot is deliberately blank paper — a real legal
								// form leaves a blank, it does not leave a placeholder. So
								// the chip floated over nothing, and at the slot's x it
								// hung off the right edge of the page with no box to anchor
								// it to.
								//
								// Blue rather than the recipient's colour: the colour wheel
								// answers "whose field is this", and this one is nobody's to
								// assign. The lock inside it answers the question the colour
								// cannot — the server placed it and the server keeps it.
								/**
								 * Whose slot this is, on hover.
								 *
								 * A composed jurat can carry more than one notary over its
								 * life — a document prepared by one office and sealed by
								 * another — and the box itself has room for three words, so
								 * without this the one field nobody may edit is also the one
								 * field that never says who it is waiting for.
								 *
								 * `title` rather than a popover: every other hover affordance
								 * in this editor is a `title` (the delete button, the resize
								 * handle, each interactive field), and a popover would need
								 * its own open state and a focusable trigger — a control, on
								 * the one element that must offer none.
								 */
								const lockedTooltip = placedFieldTooltip(field, recipient)

								return (
									<div
										key={field.id}
										data-testid="locked-field"
										className="pointer-events-none absolute"
										style={{
											left: field.position.x * pageScale,
											top: field.position.y * pageScale,
											width: field.size.width * pageScale,
											height: field.size.height * pageScale,
										}}
										title={lockedTooltip}
									>
										{/* No dark: variant, deliberately. This sits ON the rendered
								    page, which is white paper in either theme — the
								    interactive fields beside it take their colour from an
								    inline recipient colour for the same reason. A dark
								    override here would put pale blue on white. */}
										<div
											// `pointer-events-auto` ONLY while no placement is
											// armed. A browser does not hit-test an element with
											// `pointer-events: none`, so it never hovers and the
											// tooltip above could never appear — the attribute
											// would be decoration. Re-enabling it the rest of the
											// time costs nothing: this div is a child of the page
											// element that owns `handleCanvasClick`, so a click on
											// it still bubbles there with the same coordinates. The
											// moment the crosshair is armed the slot goes back to
											// being invisible to the pointer, so it cannot swallow
											// a placement aimed past it — which is the case the
											// wrapper's `pointer-events-none` exists for.
											//
											// `border-2 border-dashed` over a tinted fill with the
											// type name centred: the same visual language as the
											// interactive field a few lines below, because it IS a
											// signature field — one the server placed. It used to
											// carry its own name in the box, which read as a
											// different KIND of thing and, at 90x28, as a label
											// with a box drawn round it.
											className={`flex size-full select-none items-center justify-center gap-1.5 overflow-hidden rounded-sm border-2 border-dashed px-1 text-xs font-medium ${
												isPlacingField ? "pointer-events-none" : "pointer-events-auto"
											}`}
											// The notary's palette colour, not a hardcoded blue:
											// every mark of one person wears one colour — their
											// panel row, their placed fields, and this slot.
											style={{
												borderColor: recipient?.color,
												backgroundColor: `${recipient?.color}26`,
												color: recipient?.color,
											}}
										>
											{/* The only thing that distinguishes it on the page.
									    Everything else about WHOSE it is and what it is
									    for lives in the tooltip, where there is room for
									    the address — the user's words: "just put a tooltip
									    of the name of the signer there". */}
											<Lock className="size-3 shrink-0" aria-hidden />
											<span aria-hidden>{field.type}</span>
											{/* The full name, for a screen reader: the box itself
									    now says only "SIGNATURE", which is not enough to
									    tell one field from another without sight. */}
											<span className="sr-only">{lockedTooltip}</span>
										</div>
									</div>
								)
							}

							return (
								<div
									key={field.id}
									ref={node => {
										// Registered so a drag or resize can move this
										// element directly, without a React render.
										if (node) {
											fieldNodesRef.current.set(field.id, node)
										} else {
											fieldNodesRef.current.delete(field.id)
										}
									}}
									className={`group absolute transition-shadow duration-100 ${
										isDragging && draggedField?.id === field.id ? "z-50 shadow-lg" : ""
									} ${isResizing && draggedField?.id === field.id ? "z-50" : ""} ${
										isSelected ? "z-40" : ""
									}`}
									style={{
										left: field.position.x * pageScale,
										top: field.position.y * pageScale,
										width: field.size.width * pageScale,
										height: field.size.height * pageScale,
									}}
								>
									{/* Main field area */}
									<div
										className={`relative flex size-full items-center justify-center border-2 border-dashed bg-opacity-20 text-xs font-medium transition-all hover:border-solid hover:bg-opacity-30 ${
											isDragging && draggedField?.id === field.id
												? "cursor-grabbing border-solid bg-opacity-40 shadow-lg"
												: "cursor-grab hover:cursor-grab"
										} ${
											isResizing && draggedField?.id === field.id
												? "border-solid bg-opacity-40"
												: ""
										}`}
										style={{
											borderColor: recipient?.color,
											backgroundColor: `${recipient?.color}20`,
											color: recipient?.color,
											// Without this the browser claims the gesture
											// for panning and no pointermove ever reaches
											// the drag handler on a touch screen.
											touchAction: "none",
										}}
										onPointerDown={e => {
											// Prevent dragging when clicking on delete button or resize handle
											const target = e.target as HTMLElement
											if (
												target.closest("button") ||
												target.classList.contains("cursor-se-resize") ||
												target.closest(".cursor-se-resize")
											) {
												return
											}
											// Selecting on pointerdown rather than click
											// so the controls are already showing by the
											// time a drag begins.
											setSelectedFieldId(field.id)
											handleFieldDragStart(field, e)
										}}
										// The address as well as the name, for the reason given
										// on `placedFieldTooltip`. Free here: the recipient is
										// already resolved above for the field's colour.
										title={placedFieldTooltip(field, recipient)}
									>
										{/* The label turns with the field (AD4); the box does not. */}
										<span
											className="pointer-events-none flex select-none items-center justify-center px-1 text-center"
											data-testid={`field-label-${field.id}`}
											data-rotation={field.rotation ?? 0}
											style={rotatedContentStyle(field.rotation, {
												width: field.size.width * pageScale,
												height: field.size.height * pageScale,
											})}
										>
											{field.type}
										</span>

										{/* Field chrome — DocuSign-style: small constant
										    screen knobs, not size-11 blobs. Hit targets
										    stay ~32px via padding so touch still works. */}
										{(() => {
											const shortSide = Math.min(field.size.width, field.size.height) * pageScale
											// Knob 8–12px; action pills 20–26px. Clamped so
											// tiny fields don't get swallowed, large ones
											// don't grow giant handles.
											const knobPx = Math.round(Math.min(12, Math.max(8, shortSide * 0.2)))
											const actionPx = Math.round(Math.min(26, Math.max(20, shortSide * 0.32)))
											const showChrome = isSelected
											return (
												<>
													{/* Rotate (AD4): 90° clockwise per press. */}
													<button
														type="button"
														className={`absolute flex items-center justify-center rounded-full bg-slate-700 text-white shadow-md transition-opacity hover:bg-slate-800 ${
															showChrome ? "opacity-100" : "opacity-0 group-hover:opacity-100"
														}`}
														style={{
															width: actionPx,
															height: actionPx,
															top: -actionPx / 2,
															left: -actionPx / 2,
															fontSize: Math.max(10, actionPx * 0.45),
														}}
														onClick={e => {
															e.stopPropagation()
															handleFieldRotate(field.id)
														}}
														title={`Rotate field 90° (now ${field.rotation ?? 0}°)`}
														aria-label={`Rotate ${placedFieldLabel(field, recipient)} 90 degrees clockwise`}
													>
														↻
													</button>

													{/* Delete */}
													<button
														type="button"
														className={`absolute flex items-center justify-center rounded-full bg-red-500 text-white shadow-md transition-opacity hover:bg-red-600 ${
															showChrome ? "opacity-100" : "opacity-0 group-hover:opacity-100"
														}`}
														style={{
															width: actionPx,
															height: actionPx,
															top: -actionPx / 2,
															right: -actionPx / 2,
															fontSize: Math.max(11, actionPx * 0.55),
															lineHeight: 1,
														}}
														onClick={e => {
															e.stopPropagation()
															handleFieldDelete(field.id)
														}}
														title="Delete field"
														aria-label={`Delete ${placedFieldLabel(field, recipient)}`}
													>
														×
													</button>

													{/* SE resize knob — fat invisible hit pad, thin visible dot. */}
													<div
														className={`absolute flex cursor-se-resize items-center justify-center transition-opacity ${
															showChrome || (isResizing && draggedField?.id === field.id)
																? "opacity-100"
																: "opacity-0 group-hover:opacity-100"
														}`}
														style={{
															width: 32,
															height: 32,
															right: -16,
															bottom: -16,
															touchAction: "none",
														}}
														onPointerDown={e => {
															e.stopPropagation()
															handleResizeStart(field, e)
														}}
														title="Resize field"
													>
														<span
															className={`rounded-full border-2 bg-white shadow-sm ${
																isResizing && draggedField?.id === field.id ? "scale-110" : ""
															}`}
															style={{
																width: knobPx,
																height: knobPx,
																borderColor: recipient?.color,
															}}
														/>
													</div>
												</>
											)
										})()}
									</div>
								</div>
							)
						})}
					</PdfZoomPageLayers>
				)
			})}
		</Document>
	)

	/**
	 * Dialogs rendered by both layouts.
	 *
	 * These portal to `document.body`, so they are unaffected by the mobile
	 * shell's `fixed` container — but they still have to be mounted, and the
	 * mobile branch returns before the desktop tree is ever reached.
	 */
	const sharedDialogs = (
		<>
			<AlertDialog
				open={recipientPendingDelete !== null}
				onOpenChange={open => {
					if (!open) {
						setRecipientPendingDelete(null)
					}
				}}
			>
				<AlertDialogContent className="z-[120]" overlayClassName="z-[120]">
					<AlertDialogHeader>
						<AlertDialogTitle>Remove {recipientPendingDelete?.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							{fieldsForPendingDelete > 0
								? `This also removes the ${fieldsForPendingDelete} ${
										fieldsForPendingDelete === 1 ? "field" : "fields"
									} placed for them. You can undo it with Ctrl+Z.`
								: "They have no fields on this document."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction onClick={() => void confirmDeleteRecipient()}>
							Remove
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* `plottableRecipients`, not `recipients`: a layout is a list of
			    reusable ROLES, and the notary is not one. Capturing them would
			    export "the notary signs here" into a layout applied to documents
			    with a different notary, or with none at all. Same reasoning for
			    the template dialog and the apply dialog below. */}
			<SaveLayoutDialog
				open={isSaveLayoutOpen}
				onOpenChange={setIsSaveLayoutOpen}
				recipients={plottableRecipients}
				fieldCount={plottedFields.length}
				isSaving={isSavingLayout}
				onSave={input => void handleSaveLayout(input)}
			/>

			{/*
			 * A second instance rather than one with a swapped `variant`: the two
			 * dialogs hold their own typed name and role labels, so sharing one
			 * would carry a half-filled layout name over into a template.
			 */}
			<SaveLayoutDialog
				variant="template"
				open={isSaveTemplateOpen}
				onOpenChange={setIsSaveTemplateOpen}
				recipients={plottableRecipients}
				fieldCount={plottedFields.length}
				isSaving={isSavingTemplate}
				categories={templateCategories}
				onSave={input => void handleSaveTemplate(input)}
			/>

			<ApplyLayoutDialog
				open={isApplyLayoutOpen}
				onOpenChange={setIsApplyLayoutOpen}
				layouts={savedLayouts}
				isLoading={isLoadingLayouts}
				recipients={plottableRecipients}
				isApplying={isApplyingLayout}
				onApply={input => void handleApplyLayout(input)}
				onDelete={templateId => onDeleteLayout?.(templateId)}
			/>
		</>
	)

	// ── Full-screen mobile shell ───────────────────────────────────────────────
	//
	// Rendered instead of the desktop grid rather than alongside it, so there is
	// exactly one `pdfContainerRef` and one set of field nodes on the page.
	//
	// `fixed inset-0` covers the site navbar and the parent's header without
	// either of them having to know this mode exists; `h-dvh` rather than
	// `h-screen` because mobile `vh` resolves against the large viewport and
	// ignores the URL bar, which would push the bottom bar off-screen.
	if (isMobile) {
		return (
			// z-[100] sits above the site sidebar/header chrome so the prepare
			// shell owns the whole phone viewport instead of fighting it.
			<div className="bg-background fixed inset-0 z-[100] flex h-dvh flex-col">
				<header className="bg-card/95 pt-safe supports-[backdrop-filter]:bg-card/80 shrink-0 border-b backdrop-blur-md">
					{/* No back arrow — Done / dock own exit, same as desktop prepare. */}
					<div className="flex items-center gap-1 px-3 py-2.5">
						<div className="min-w-0 flex-1 px-1">
							<p className="truncate text-sm font-semibold leading-tight">
								{documentName ?? "Position fields"}
							</p>
							{/* The count, not a position: the pages run down one scroll, so
							    there is no "page 2 of 5" to be on. */}
							<p className="text-muted-foreground mt-0.5 text-[11px] tabular-nums leading-none">
								{numPages || 1} {(numPages || 1) === 1 ? "page" : "pages"}
								<span className="text-muted-foreground/70"> · {Math.round(pageScale * 100)}%</span>
							</p>
						</div>
						<div className="flex shrink-0 items-center gap-0.5">
							<Button
								variant="ghost"
								size="icon"
								className="size-10"
								onClick={() =>
									setVisualScale(clampDocumentZoom(Number((pageScale - 0.1).toFixed(2))))
								}
								disabled={pageScale <= DOCUMENT_ZOOM_MIN}
								aria-label="Zoom out"
							>
								<span className="text-base font-semibold leading-none">−</span>
							</Button>
							<Button
								variant="ghost"
								size="icon"
								className="size-10"
								onClick={applyAutoFit}
								aria-label="Fit to width"
								title="Fit to width"
							>
								<span className="text-[10px] font-bold tracking-wide">FIT</span>
							</Button>
							<Button
								variant="ghost"
								size="icon"
								className="size-10"
								onClick={() =>
									setVisualScale(clampDocumentZoom(Number((pageScale + 0.1).toFixed(2))))
								}
								disabled={pageScale >= DOCUMENT_ZOOM_MAX}
								aria-label="Zoom in"
							>
								<span className="text-base font-semibold leading-none">+</span>
							</Button>
						</div>
					</div>
					{/* Armed placement cue — under the header so the dock stays clear. */}
					{isPlacingField && placementHint ? (
						<div className="bg-primary text-primary-foreground animate-in fade-in slide-in-from-top-1 px-4 py-2.5 text-center text-xs font-semibold duration-200 ease-out">
							{placementHint}
						</div>
					) : null}
					{unsavablePlottedFields.length > 0 && !toolsExpanded ? (
						<p
							role="status"
							data-testid="unsavable-fields-notice"
							className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-[11px] text-amber-950"
						>
							{UNSAVABLE_FIELD_TYPES_NOTICE}
						</p>
					) : null}
				</header>

				<div
					ref={pdfContainerRef}
					className={
						showMobileStartCoach
							? "bg-muted/15 relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain px-3 py-3 pb-[calc(10.5rem+env(safe-area-inset-bottom))]"
							: "bg-muted/15 relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain px-3 py-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
					}
				>
					<div className="flex min-h-full w-full items-start justify-center">
						{/* A plain wrapper, not a second `<Document>`: `documentCanvas`
						    already owns one, and nesting them made react-pdf fetch and
						    parse the same PDF twice on every mobile visit.
						    No framing of its own either — each page in the stack now
						    carries its own border and shadow, so a box around the whole
						    scroll would draw a second edge nobody asked for. */}
						<div className="w-full max-w-full [&_.react-pdf__Page]:mx-auto">{documentCanvas}</div>
					</div>

					{isLoading && (
						<div className="bg-muted/60 absolute inset-0 flex items-center justify-center">
							<Loader2 className="size-8 animate-spin" />
						</div>
					)}
				</div>

				{toolsExpanded ? (
					<button
						type="button"
						aria-label="Close tools sheet"
						className="animate-in fade-in fixed inset-0 z-[109] bg-black/25 duration-200"
						onClick={collapseTools}
					/>
				) : null}

				{/* Peek hugs dock chrome. Sit above the home-indicator so safe-area
				    is not empty padding inside the sheet. */}
				<div
					role="dialog"
					aria-modal={toolsExpanded}
					aria-label={toolsExpanded ? "Fields & recipients" : "Tools dock"}
					className={
						toolsExpanded
							? "bg-background border-border fixed inset-x-0 bottom-[env(safe-area-inset-bottom,0px)] z-[110] flex max-h-[min(72dvh,85vh)] flex-col overflow-hidden rounded-t-3xl border-t shadow-[0_-12px_40px_rgba(0,0,0,0.28)]"
							: "bg-background border-border fixed inset-x-0 bottom-[env(safe-area-inset-bottom,0px)] z-[110] flex flex-col overflow-hidden rounded-t-3xl border-t shadow-[0_-12px_40px_rgba(0,0,0,0.28)]"
					}
				>
					{/* Grabber always full-bleed + optically centered. */}
					<button
						type="button"
						aria-label={toolsExpanded ? "Collapse tools sheet" : "Open tools sheet"}
						aria-expanded={toolsExpanded}
						className="relative flex h-5 w-full shrink-0 touch-none items-center justify-center"
						onPointerDown={event => {
							if (event.button !== 0) return
							toolsGrabStartYRef.current = event.clientY
							toolsGrabMovedRef.current = false
							event.currentTarget.setPointerCapture(event.pointerId)
						}}
						onPointerMove={event => {
							const startY = toolsGrabStartYRef.current
							if (startY === null) return
							const delta = startY - event.clientY
							if (Math.abs(delta) > 8) toolsGrabMovedRef.current = true
							if (!toolsExpanded && delta > 36) {
								toolsGrabStartYRef.current = null
								expandTools()
							} else if (toolsExpanded && delta < -48) {
								toolsGrabStartYRef.current = null
								collapseTools()
							}
						}}
						onPointerUp={event => {
							const wasDrag = toolsGrabMovedRef.current
							toolsGrabStartYRef.current = null
							toolsGrabMovedRef.current = false
							try {
								event.currentTarget.releasePointerCapture(event.pointerId)
							} catch {
								// Already released when a snap threshold fired.
							}
							if (!wasDrag) {
								if (toolsExpanded) collapseTools()
								else expandTools()
							}
						}}
						onPointerCancel={() => {
							toolsGrabStartYRef.current = null
							toolsGrabMovedRef.current = false
						}}
					>
						<span
							className="bg-muted-foreground/50 absolute left-1/2 top-1/2 h-1.5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full"
							aria-hidden
						/>
					</button>

					{toolsExpanded ? (
						<>
							<div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 pb-2 text-left">
								<p className="min-w-0 truncate text-base font-medium">Fields & recipients</p>
								<Button
									type="button"
									variant="secondary"
									size="sm"
									className="h-11 shrink-0 px-4"
									onClick={collapseTools}
								>
									Done
								</Button>
							</div>
							<div
								className="min-h-0 flex-1 overflow-y-auto p-4 pb-4 [&_[data-slot=card-content]]:px-3 [&_[data-slot=card-header]]:px-3 [&_[data-slot=card]]:gap-3 [&_[data-slot=card]]:py-3"
								onClick={event => {
									const target = event.target as HTMLElement
									if (target.closest("[data-closes-tools-sheet]")) {
										collapseTools()
									}
								}}
							>
								{toolsContent}
							</div>
						</>
					) : (
						<>
							{showMobileStartCoach ? (
								<button
									type="button"
									onClick={expandTools}
									className="hover:bg-muted/40 border-border/60 flex w-full shrink-0 items-start gap-3 border-b px-4 py-2.5 text-left transition-colors"
								>
									<span className="bg-primary/15 text-primary mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full">
										<Sparkles className="size-4" aria-hidden />
									</span>
									<span className="min-w-0 flex-1">
										<span className="block text-sm font-semibold">
											{plottedFields.length === 0 ? "Start by adding fields" : "Add or edit fields"}
										</span>
										<span className="text-muted-foreground mt-0.5 block text-[11px] leading-snug">
											Tap <span className="text-foreground font-medium">Fields</span> (or drag up) →
											choose who → pick Signature → tap the PDF
										</span>
									</span>
									<ChevronUp className="text-muted-foreground mt-1 size-4 shrink-0" aria-hidden />
								</button>
							) : null}
							<div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-0.5">
								<div className="flex shrink-0 items-center gap-0.5">
									<Button
										variant="ghost"
										size="icon"
										className="size-10"
										onClick={handleUndo}
										disabled={!fieldHistory.canUndo}
										aria-label="Undo"
									>
										<Undo2 className="size-5" />
									</Button>
									<Button
										variant="ghost"
										size="icon"
										className="size-10"
										onClick={handleRedo}
										disabled={!fieldHistory.canRedo}
										aria-label="Redo"
									>
										<Redo2 className="size-5" />
									</Button>
								</div>
								<Button
									type="button"
									variant={showMobileStartCoach ? "secondary" : "outline"}
									className="h-11 min-w-0 flex-1 gap-1.5 rounded-full"
									aria-expanded={false}
									onClick={expandTools}
								>
									<Plus className="size-4 shrink-0" />
									<span className="truncate">
										{showMobileStartCoach && plottedFields.length === 0 ? "Add fields" : "Fields"}
									</span>
									<ChevronUp className="size-3.5 shrink-0 opacity-70" aria-hidden />
								</Button>
								{onPreview ? (
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-11 shrink-0 rounded-full"
										onClick={onPreview}
										aria-label="Preview"
										title="Preview where the fields sit on the document"
									>
										<Eye className="size-4" />
									</Button>
								) : null}
								{onDone && (
									<CompletionTooltip
										reason={doneDisabled ? doneDisabledReason : undefined}
										className="min-w-0 flex-[1.35]"
									>
										<Button
											className="h-11 w-full min-w-[7.5rem] gap-1.5 rounded-full"
											onClick={() => {
												void flushPendingAutoSave().then(() => onDone())
											}}
											disabled={isSavingProp || doneDisabled}
										>
											{isSavingProp ? (
												<Loader2 className="size-4 shrink-0 animate-spin" />
											) : (
												<CheckIcon className="size-4 shrink-0" />
											)}
											<span className="truncate">{doneLabel}</span>
										</Button>
									</CompletionTooltip>
								)}
							</div>
						</>
					)}
				</div>

				{sharedDialogs}
			</div>
		)
	}

	return (
		<div className="bg-background flex h-full min-h-0 flex-1">
			{/* Document stage — owns most of the viewport */}
			<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
				{isLoading && (
					<div className="bg-muted/80 absolute inset-0 z-10 flex items-center justify-center">
						<div className="text-center">
							<Loader2 className="mx-auto mb-2 size-8 animate-spin" />
							<span className="text-muted-foreground text-sm">Loading document...</span>
						</div>
					</div>
				)}

				<div
					ref={pdfContainerRef}
					className="bg-muted/15 relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto"
				>
					<div className="flex min-h-full w-full items-start justify-center p-4 pb-24 md:p-6 md:pb-28">
						{documentCanvas}
					</div>
				</div>

				{/* Floating dock over the PDF — kept inside the stage so it
				    never sits under a parent overflow clip. */}
				<div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-4 pt-3 md:px-4 md:pb-5">
					<div className="bg-card/95 border-border animate-in fade-in slide-in-from-bottom-3 pointer-events-auto flex max-w-full flex-col gap-2 rounded-2xl border px-3 py-2 shadow-lg backdrop-blur-md duration-300 ease-out sm:flex-row sm:items-center sm:gap-3">
						<div className="flex flex-wrap items-center justify-center gap-1.5">
							<Button
								variant="ghost"
								size="icon"
								className="size-9"
								onClick={handleUndo}
								disabled={!fieldHistory.canUndo}
								title="Undo (Ctrl+Z)"
								aria-label="Undo"
							>
								<Undo2 className="size-4" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								className="size-9"
								onClick={handleRedo}
								disabled={!fieldHistory.canRedo}
								title="Redo (Ctrl+Shift+Z)"
								aria-label="Redo"
							>
								<Redo2 className="size-4" />
							</Button>
							<div className="bg-border mx-1 hidden h-5 w-px sm:block" aria-hidden />
							<Button
								variant="ghost"
								size="icon"
								className="size-9"
								onClick={() =>
									setVisualScale(clampDocumentZoom(Number((pageScale - 0.1).toFixed(2))))
								}
								disabled={pageScale <= DOCUMENT_ZOOM_MIN}
								aria-label="Zoom out"
							>
								-
							</Button>
							<span className="min-w-[3rem] text-center text-xs font-semibold tabular-nums">
								{Math.round(pageScale * 100)}%
							</span>
							<Button
								variant="ghost"
								size="icon"
								className="size-9"
								onClick={() =>
									setVisualScale(clampDocumentZoom(Number((pageScale + 0.1).toFixed(2))))
								}
								disabled={pageScale >= DOCUMENT_ZOOM_MAX}
								aria-label="Zoom in"
							>
								+
							</Button>
							<Button
								variant="outline"
								size="sm"
								onClick={applyAutoFit}
								className="h-8 rounded-full px-2.5 text-[11px]"
								title="Fit the document to the available width (max 100% on desktop)"
							>
								FIT
							</Button>
							{numPages > 1 ? (
								<span className="text-muted-foreground text-xs font-medium tabular-nums">
									{numPages} pages
								</span>
							) : null}
						</div>
						{placementHint ? (
							<p
								className={`max-w-[22rem] truncate text-center text-xs sm:border-l sm:pl-3 sm:text-left ${
									isPlacingField || !selectedRecipient
										? "text-primary font-medium"
										: "text-muted-foreground"
								}`}
							>
								{placementHint}
							</p>
						) : null}
						{onPreview ? (
							<Button
								type="button"
								variant="outline"
								className="h-9 w-full gap-1.5 rounded-full px-4 sm:w-auto sm:shrink-0"
								onClick={onPreview}
								title="Preview where the fields sit on the document"
							>
								<Eye className="size-4 shrink-0" />
								<span className="truncate">Preview</span>
							</Button>
						) : null}
						{onDone ? (
							<CompletionTooltip
								reason={doneDisabled ? doneDisabledReason : undefined}
								className="w-full sm:w-auto sm:shrink-0"
							>
								<Button
									type="button"
									className="h-9 w-full gap-1.5 rounded-full px-4 sm:w-auto sm:shrink-0"
									disabled={isSavingProp || doneDisabled}
									onClick={() => {
										void flushPendingAutoSave().then(() => onDone())
									}}
								>
									{isSavingProp ? (
										<Loader2 className="size-4 shrink-0 animate-spin" />
									) : (
										<CheckIcon className="size-4 shrink-0" />
									)}
									<span className="truncate">{doneLabel}</span>
								</Button>
							</CompletionTooltip>
						) : null}
					</div>
				</div>
			</div>

			{/* Right tool rail */}
			<aside className="border-border bg-card/40 flex w-[min(100%,20rem)] shrink-0 flex-col border-l">
				<div className="min-h-0 flex-1 overflow-y-auto p-3">{railContent}</div>
			</aside>

			{sharedDialogs}
		</div>
	)
}
