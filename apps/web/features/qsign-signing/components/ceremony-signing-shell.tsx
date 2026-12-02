"use client"

import * as React from "react"
import {
	ArrowRight01Icon,
	Loading03Icon,
	Pen01Icon,
	RotateClockwiseIcon,
	Tick02Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { PdfViewerWithOverlay, type FieldOverlay, type SigningUiField } from "@repo/signing-ui"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import { canRotateCeremonyField, nextUnsignedFieldId } from "../lib/ceremony-fields"
import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"

export type CeremonyShellApi = {
	signField: (
		fieldId: string,
		signature: {
			dataUrl: string
			type: "drawn" | "typed" | "uploaded" | "default"
			clientTimezone?: string
		}
	) => Promise<void>
	complete: () => Promise<unknown>
	acceptedVersionId: string | null
	/**
	 * IEN ENP: the signing terms are accepted in the card pinned to the first tapped field, so
	 * fields are tappable before assent and the rail hides its checkbox (until every field is
	 * signed and the terms are still not on record, so Complete is never stranded).
	 */
	assentInGate?: boolean
	/** Previous / Next cursor over the signer's fields. */
	focusedFieldId?: string | null
	focusField?: (fieldId: string) => void
	acceptAssent: (versionId: string) => void
	waitingForSigners: boolean
	/**
	 * Optional status under the waiting-for-signers banner (e.g. pending party attestation).
	 * Falls back to "Waiting for signers".
	 */
	waitingNotice?: string
	/**
	 * Set when it is not this signer's turn (QUA-627). The shell hides every Sign button and shows
	 * this copy, for example "Waiting for Maria Santos to sign.", instead of disabled controls.
	 */
	turnNotice?: string
	fields: SigningUiField[]
	/**
	 * AD4: turn one of the signer's own marks 90° clockwise. Absent hides every
	 * rotate control. The locked notary certificate slot never offers one.
	 */
	rotateField?: (fieldId: string) => void
	/** The field whose rotation is being saved, so its control can show it is busy. */
	rotatingFieldId?: string | null
	/**
	 * Per-field redo: opens the mark dialog for one signed field. Only that field
	 * changes; the signer's other fields keep their marks.
	 */
	redoField?: (fieldId: string) => void
	/**
	 * Opens a read-only preview of the document with the marks applied so far drawn in place.
	 * Optional for the signer: Complete never waits on it.
	 */
	previewDocument?: () => void
}

/** Page, then top to bottom, then left to right: the order a reader meets the fields. */
function inDocumentOrder(fields: readonly SigningUiField[]): SigningUiField[] {
	return [...fields].sort((a, b) => a.pageNumber - b.pageNumber || a.y - b.y || a.x - b.x)
}

function toOverlayFields(
	fields: readonly SigningUiField[],
	interactive: boolean,
	rotatable = false,
	/** Other parties' fields: unsigned ones are drawn as gray placeholders. */
	peer = false
): FieldOverlay[] {
	return fields.map(field => ({
		id: field.id,
		type: field.type,
		label: field.label,
		position: { x: field.x, y: field.y, pageNumber: field.pageNumber },
		size: { width: field.width, height: field.height },
		signed: field.signed,
		signatureValue: field.signatureValue,
		rotation: field.rotation,
		interactive: interactive && !field.signed,
		rotatable: rotatable && canRotateCeremonyField(field),
		muted: peer && !field.signed,
	}))
}

/** Whether the signer can rotate right now: their turn, nothing else in flight. */
function rotationOpen(api: CeremonyShellApi, signing: boolean, completing: boolean): boolean {
	return Boolean(api.rotateField) && !api.waitingForSigners && !signing && !completing
}

export function CeremonySigningRail({
	signerHeading,
	documentUrl,
	api,
	signing,
	completing,
	compact = false,
	hideReturn = false,
	onClose,
	closeLabel = "Return to session",
	onSignField,
	onComplete,
	onRecordAssent,
}: {
	signerHeading: string
	documentUrl: string | null
	api: CeremonyShellApi
	signing: boolean
	completing: boolean
	compact?: boolean
	hideReturn?: boolean
	onClose?: () => void
	/** Text of the onClose button (default "Return to session"). */
	closeLabel?: string
	onSignField: (fieldId: string) => void
	onComplete: () => void
	/** Persists consent before any signature. Resolves only after the audit row exists. */
	onRecordAssent: () => Promise<void>
}) {
	const assentChecked = api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID
	const allFieldsSigned = api.fields.length > 0 && api.fields.every(field => field.signed)
	const canComplete = !api.waitingForSigners && assentChecked && allFieldsSigned && !completing
	const signedCount = api.fields.filter(field => field.signed).length
	const totalFields = api.fields.length
	const dense = compact || api.fields.length >= 3
	const canRotate = rotationOpen(api, signing, completing)
	const [recordingAssent, setRecordingAssent] = React.useState(false)
	const consentReady = assentChecked || Boolean(api.assentInGate)
	const canSign = consentReady && !api.waitingForSigners && !signing && !completing
	// Once the terms are on record the checkbox gives way to a confirmation line. IEN ENP: the
	// terms are accepted in the card at the field, so the checkbox shows only if every field
	// got signed without them (Complete is never stranded).
	const showAssentCheckbox = !assentChecked && (!api.assentInGate || allFieldsSigned)
	// Previous / Next walk the fields in document order; Sign next field goes to the next
	// unsigned one after the current field (signed and auto-filled fields are skipped).
	const ordered = inDocumentOrder(api.fields)
	const focusedIndex = ordered.findIndex(field => field.id === api.focusedFieldId)
	const focused = focusedIndex >= 0 ? ordered[focusedIndex] : undefined
	const nextUnsignedId = nextUnsignedFieldId(ordered, api.focusedFieldId)
	const nextUnsigned = ordered.find(field => field.id === nextUnsignedId)
	const primaryTarget = focused && !focused.signed ? focused : nextUnsigned
	function moveFocus(step: 1 | -1) {
		if (!api.focusField || ordered.length === 0) return
		const from = focusedIndex >= 0 ? focusedIndex : step === 1 ? -1 : 0
		const next = (from + step + ordered.length) % ordered.length
		const target = ordered[next]
		if (target) api.focusField(target.id)
	}

	function recordAssent(checked: boolean) {
		if (!checked || assentChecked || recordingAssent) return
		setRecordingAssent(true)
		void onRecordAssent()
			.then(() => {
				api.acceptAssent(QSIGN_ASSENT_VERSION_ID)
			})
			.catch(error => {
				toast.error(getOrpcMutationErrorMessage(error, "Could not record signing consent."))
			})
			.finally(() => {
				setRecordingAssent(false)
			})
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div
				className={cn(
					"min-h-0 flex-1 overflow-y-auto overscroll-contain",
					dense ? "space-y-2 pr-0.5" : "space-y-3 pr-1"
				)}
			>
				<div>
					<div className="flex items-start justify-between gap-2">
						<h2 className={cn("font-semibold", compact ? "text-sm" : "text-base")}>
							{signerHeading}
						</h2>
						{totalFields > 0 ? (
							<span className="text-muted-foreground shrink-0 text-xs tabular-nums">
								{signedCount}/{totalFields}
							</span>
						) : null}
					</div>
					{documentUrl ? (
						<a
							href={documentUrl}
							target="_blank"
							rel="noreferrer"
							className="text-muted-foreground text-xs underline-offset-2 hover:underline"
						>
							Open document
						</a>
					) : null}
					<p className="text-muted-foreground mt-1 text-xs">
						{api.assentInGate
							? "Tap a field on the PDF or use Sign below. The first time, you accept the signing terms and confirm the notarial certification right at that field."
							: "Accept the terms first. Then click a field on the PDF or Sign below."}{" "}
						Your first signature fills your other signature fields, and your first initials fill
						your other initials. Use Redo to change one field.
					</p>
				</div>

				{showAssentCheckbox ? (
					<>
						<label className="flex items-start gap-2 text-sm leading-snug">
							<input
								type="checkbox"
								className="mt-0.5 size-4 shrink-0"
								checked={assentChecked}
								disabled={completing || recordingAssent || assentChecked}
								onChange={event => {
									recordAssent(event.target.checked)
								}}
							/>
							<span>{QSIGN_ASSENT_WORDING}</span>
						</label>
						<p className="text-muted-foreground text-xs">
							Assent version {QSIGN_ASSENT_VERSION_ID}
						</p>
						{!assentChecked ? (
							<p className="text-center text-xs text-amber-700 dark:text-amber-400">
								Accept the terms before you sign.
							</p>
						) : null}
					</>
				) : assentChecked ? (
					<p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
						<HugeiconsIcon icon={Tick02Icon} className="size-3.5 shrink-0" strokeWidth={2} />
						Signing terms accepted (version {QSIGN_ASSENT_VERSION_ID})
					</p>
				) : null}

				{totalFields > 0 && !api.turnNotice ? (
					<div className="space-y-2 rounded-lg border p-2.5">
						<div className="flex items-center justify-between gap-2 text-xs">
							<span className="font-medium">
								{signedCount} of {totalFields} field{totalFields === 1 ? "" : "s"} signed
							</span>
						</div>
						<Progress
							value={Math.round((signedCount / totalFields) * 100)}
							aria-label="Signing progress"
							className="gap-0 [&_[data-slot=progress-track]]:h-1.5"
						/>
						{api.focusField && totalFields > 1 ? (
							<div className="flex items-center gap-1.5">
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="h-7 px-2 text-xs"
									aria-label="Previous field"
									onClick={() => moveFocus(-1)}
								>
									Previous
								</Button>
								<p className="text-muted-foreground min-w-0 flex-1 truncate text-center text-xs">
									{focused
										? `Field ${focusedIndex + 1} of ${totalFields}: ${focused.label}`
										: `${totalFields} fields`}
								</p>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="h-7 px-2 text-xs"
									aria-label="Next field"
									onClick={() => moveFocus(1)}
								>
									Next
								</Button>
							</div>
						) : null}
						{primaryTarget ? (
							<Button
								type="button"
								size="sm"
								className="w-full gap-1.5"
								disabled={!canSign}
								onClick={() => onSignField(primaryTarget.id)}
							>
								<HugeiconsIcon icon={Pen01Icon} className="size-3.5" strokeWidth={2} />
								{primaryTarget === focused ? "Sign this field" : "Sign next field"}
								<HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" strokeWidth={2} />
							</Button>
						) : focused && api.redoField && !api.waitingForSigners ? (
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="w-full"
								disabled={signing || completing}
								onClick={() => api.redoField?.(focused.id)}
							>
								Redo this field
							</Button>
						) : null}
					</div>
				) : null}

				{api.turnNotice ? (
					<Alert>
						<AlertTitle>Not your turn yet</AlertTitle>
						<AlertDescription>
							<p role="status">{api.turnNotice}</p>
							You can review the document, but signing stays off until it is your turn.
						</AlertDescription>
					</Alert>
				) : api.waitingForSigners ? (
					<Alert>
						<AlertTitle>Waiting for parties</AlertTitle>
						<AlertDescription>
							<p role="status">{api.waitingNotice ?? "Waiting for signers"}</p>
							You can review the document, but signing stays off until they finish.
						</AlertDescription>
					</Alert>
				) : null}

				<section className="space-y-2">
					<div className="flex items-baseline justify-between gap-2 px-0.5">
						<h3 className="text-sm font-semibold">Your fields</h3>
					</div>
					<ul className="divide-border border-border overflow-hidden rounded-lg border">
						{api.fields.map(field => (
							<li
								key={field.id}
								className={cn(
									"hover:bg-accent/50 border-border border-b last:border-b-0",
									dense ? "px-2 py-1.5" : "px-3 py-2.5"
								)}
							>
								<div className={cn("flex items-center", dense ? "gap-2" : "gap-2.5")}>
									<span
										className={cn(
											"flex shrink-0 items-center justify-center rounded-full",
											dense ? "size-6" : "size-8",
											field.signed
												? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
												: "bg-muted text-muted-foreground"
										)}
										aria-hidden
									>
										{field.signed ? (
											<HugeiconsIcon
												icon={Tick02Icon}
												className={dense ? "size-3.5" : "size-4"}
												strokeWidth={2}
											/>
										) : (
											<HugeiconsIcon
												icon={Pen01Icon}
												className={dense ? "size-3" : "size-3.5"}
												strokeWidth={2}
											/>
										)}
									</span>
									<div className="min-w-0 flex-1">
										<p
											className={cn(
												"truncate leading-tight font-medium",
												dense ? "text-xs" : "text-sm"
											)}
										>
											{field.label}
										</p>
									</div>
									{api.rotateField && !api.turnNotice && canRotateCeremonyField(field) ? (
										<Button
											type="button"
											size="sm"
											variant="ghost"
											className={cn("shrink-0", dense ? "size-7 p-0" : "size-8 p-0")}
											disabled={!canRotate || api.rotatingFieldId === field.id}
											title={`Rotate 90° (now ${field.rotation ?? 0}°)`}
											aria-label={`Rotate ${field.label} 90 degrees clockwise`}
											onClick={() => api.rotateField?.(field.id)}
										>
											<HugeiconsIcon
												icon={
													api.rotatingFieldId === field.id ? Loading03Icon : RotateClockwiseIcon
												}
												className={cn(
													dense ? "size-3.5" : "size-4",
													api.rotatingFieldId === field.id && "animate-spin"
												)}
												strokeWidth={2}
											/>
										</Button>
									) : null}
									{field.signed ? (
										<>
											<Badge variant="secondary" className="shrink-0">
												Signed
											</Badge>
											{api.redoField && !api.turnNotice && !api.waitingForSigners ? (
												<Button
													type="button"
													size="sm"
													variant="ghost"
													className={dense ? "h-7 px-2 text-xs" : undefined}
													disabled={signing || completing}
													aria-label={`Redo ${field.label}`}
													onClick={() => api.redoField?.(field.id)}
												>
													Redo
												</Button>
											) : null}
										</>
									) : api.turnNotice ? null : (
										<Button
											type="button"
											size="sm"
											variant="secondary"
											className={dense ? "h-7 px-2 text-xs" : undefined}
											disabled={!canSign}
											aria-label={`Sign ${field.label}`}
											onClick={() => onSignField(field.id)}
										>
											Sign
										</Button>
									)}
								</div>
							</li>
						))}
					</ul>
				</section>
			</div>

			<div className={cn("bg-card shrink-0 space-y-3 border-t", compact ? "pt-3" : "pt-4")}>
				{api.previewDocument && signedCount > 0 ? (
					<Button
						type="button"
						variant="outline"
						className="w-full gap-2"
						disabled={completing}
						onClick={api.previewDocument}
					>
						<HugeiconsIcon icon={ViewIcon} className="size-4" strokeWidth={2} />
						Preview signed document
					</Button>
				) : null}
				<Button
					type="button"
					className={cn("w-full gap-2 font-semibold", compact ? "h-11 text-sm" : "h-12 text-base")}
					disabled={!canComplete}
					onClick={onComplete}
				>
					{completing ? (
						<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" strokeWidth={2} />
					) : null}
					{completing ? "Signing…" : "Complete signature"}
				</Button>

				{!allFieldsSigned ? (
					<p className="text-center text-xs text-amber-700 dark:text-amber-400">
						Sign every field above to enable Complete signature.
					</p>
				) : !assentChecked ? (
					<p className="text-center text-xs text-amber-700 dark:text-amber-400">
						Accept the terms to enable Complete signature.
					</p>
				) : api.waitingForSigners ? (
					<p className="text-center text-xs text-amber-700 dark:text-amber-400">
						{api.waitingNotice ?? "Waiting for earlier signers before you can complete."}
					</p>
				) : null}

				{onClose && !hideReturn ? (
					<Button
						type="button"
						variant="outline"
						className="w-full"
						disabled={completing}
						onClick={onClose}
					>
						{closeLabel}
					</Button>
				) : null}
			</div>
		</div>
	)
}

function CeremonyPdfPane({
	documentUrl,
	fields,
	peerFields,
	fieldsInteractive,
	className,
	highlightFieldId,
	onFieldClick,
	onFieldRotate,
}: {
	documentUrl: string | null
	fields: SigningUiField[]
	peerFields: SigningUiField[]
	fieldsInteractive: boolean
	className?: string
	/** Pulses and scrolls to this field (the one being signed or confirmed). */
	highlightFieldId?: string
	onFieldClick: (fieldId: string) => void
	/** Set only while the signer may rotate; other signers' ink never gets a control. */
	onFieldRotate?: (fieldId: string) => void
}) {
	if (!documentUrl) {
		return (
			<div
				className={cn(
					"text-muted-foreground flex items-center justify-center p-6 text-sm",
					className
				)}
			>
				Loading document…
			</div>
		)
	}
	return (
		<PdfViewerWithOverlay
			fileUrl={documentUrl}
			workerSrc={QSIGN_PDF_WORKER_SRC}
			fields={[
				...toOverlayFields(fields, fieldsInteractive, Boolean(onFieldRotate)),
				...toOverlayFields(peerFields, false, false, true),
			]}
			fitMode="width"
			bare
			currentFieldId={highlightFieldId}
			className={className}
			onFieldClick={onFieldClick}
			onFieldRotate={onFieldRotate}
		/>
	)
}

export function CeremonyDesktopShell({
	signerHeading,
	documentUrl,
	api,
	peerFields,
	signing,
	completing,
	fill,
	onClose,
	closeLabel,
	onSignField,
	onComplete,
	onRecordAssent,
	highlightFieldId,
}: {
	signerHeading: string
	documentUrl: string | null
	api: CeremonyShellApi
	peerFields: SigningUiField[]
	signing: boolean
	completing: boolean
	fill?: boolean
	onClose?: () => void
	closeLabel?: string
	onSignField: (fieldId: string) => void
	onComplete: () => void
	onRecordAssent: () => Promise<void>
	/** The field being signed or confirmed: pulsed and scrolled into view on the PDF. */
	highlightFieldId?: string
}) {
	const fieldsInteractive =
		!api.waitingForSigners &&
		(api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID || Boolean(api.assentInGate))

	return (
		<div
			className={cn(
				"hidden min-h-0 w-full lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:items-stretch lg:gap-5",
				fill ? "h-full min-h-0 flex-1" : "min-h-[320px]"
			)}
		>
			{/* Bounded height + overflow-hidden so bare PdfViewer’s overflow-auto can scroll. */}
			<div
				className={cn(
					"bg-muted/20 relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border",
					fill ? "h-full" : "min-h-[320px]"
				)}
			>
				<CeremonyPdfPane
					documentUrl={documentUrl}
					fields={api.fields}
					peerFields={peerFields}
					fieldsInteractive={fieldsInteractive}
					highlightFieldId={highlightFieldId}
					className="h-full min-h-0 flex-1"
					onFieldClick={fieldId => {
						if (api.waitingForSigners || !fieldsInteractive) return
						const target = api.fields.find(field => field.id === fieldId)
						if (!target || target.signed) return
						onSignField(fieldId)
					}}
					onFieldRotate={rotationOpen(api, signing, completing) ? api.rotateField : undefined}
				/>
			</div>
			<aside
				className={cn(
					"border-border bg-card flex min-h-0 flex-col overflow-hidden rounded-2xl border p-4 shadow-sm",
					fill ? "h-full" : "sticky top-4 max-h-[calc(100dvh-2rem)] lg:max-h-[calc(100dvh-3rem)]"
				)}
			>
				<CeremonySigningRail
					signerHeading={signerHeading}
					documentUrl={documentUrl}
					api={api}
					signing={signing}
					completing={completing}
					onClose={onClose}
					closeLabel={closeLabel}
					onSignField={onSignField}
					onComplete={onComplete}
					onRecordAssent={onRecordAssent}
				/>
			</aside>
		</div>
	)
}

/**
 * Phone signing shell — qsign MobileSigningView parity:
 * slim header + full-bleed PDF + peek/expand bottom dock.
 *
 * `fill` (meeting work-tab): fixed viewport shell + fixed dock (like qsign).
 * Dialog embed: relative shell + absolute dock so chrome stays inside the dialog.
 */
export function CeremonyMobileShell({
	signerHeading,
	documentUrl,
	api,
	peerFields,
	signing,
	completing,
	fill = false,
	onClose,
	closeLabel,
	onSignField,
	onComplete,
	onRecordAssent,
	highlightFieldId,
}: {
	signerHeading: string
	documentUrl: string | null
	api: CeremonyShellApi
	peerFields: SigningUiField[]
	signing: boolean
	completing: boolean
	fill?: boolean
	onClose?: () => void
	closeLabel?: string
	onSignField: (fieldId: string) => void
	onComplete: () => void
	onRecordAssent: () => Promise<void>
	/** The field being signed or confirmed: pulsed and scrolled into view on the PDF. */
	highlightFieldId?: string
}) {
	const [dockExpanded, setDockExpanded] = React.useState(false)
	const grabStartYRef = React.useRef<number | null>(null)
	const grabMovedRef = React.useRef(false)
	const consentRecorded =
		api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID || Boolean(api.assentInGate)
	const fieldsInteractive = !api.waitingForSigners && consentRecorded
	// Auto-filled fields come back signed from the server, so they count as done here.
	const signedCount = api.fields.filter(field => field.signed).length
	const allSigned = api.fields.length > 0 && api.fields.every(field => field.signed)
	const focused = api.fields.find(field => field.id === api.focusedFieldId) ?? null
	const focusedUnsigned = focused && !focused.signed ? focused : null
	function jumpToNextField() {
		const next = nextUnsignedFieldId(api.fields, api.focusedFieldId)
		if (next) api.focusField?.(next)
	}
	const progressValue =
		api.fields.length > 0 ? Math.round((signedCount / api.fields.length) * 100) : 0

	// A field was picked (or its before-sign card opened): get the dock out of the way.
	React.useEffect(() => {
		if (highlightFieldId) setDockExpanded(false)
	}, [highlightFieldId])

	function expandDock() {
		setDockExpanded(true)
	}
	function collapseDock() {
		setDockExpanded(false)
	}

	// Fixed for full-page fill (viewport); absolute inside dialogs.
	const layer = fill ? "fixed" : "absolute"

	return (
		<div
			className={cn(
				"bg-background flex flex-col overflow-hidden lg:hidden",
				fill ? "fixed inset-0 z-[100] h-dvh" : "relative min-h-0 flex-1"
			)}
		>
			<header className="bg-card/95 supports-[backdrop-filter]:bg-card/80 shrink-0 border-b backdrop-blur-md">
				<div className="flex items-center gap-2 px-3 py-2">
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm leading-tight font-semibold">{signerHeading}</p>
						<p className="text-muted-foreground mt-0.5 text-[11px] leading-none tabular-nums">
							{signedCount}/{api.fields.length} signed
						</p>
					</div>
					{onClose ? (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="text-muted-foreground h-8 shrink-0 px-2 text-xs"
							disabled={completing}
							onClick={onClose}
						>
							Return
						</Button>
					) : null}
				</div>
			</header>

			<div
				className={cn(
					// Muted well owns the clip. Sheet is overlay — do NOT shrink this
					// box when expanded (old 72dvh pb reflowed the PDF into a short strip).
					// The collapsed dock is a slim progress bar; reserve exactly its height so
					// it never covers the document.
					"bg-muted/15 relative min-h-0 flex-1 overflow-hidden",
					"pb-[calc(4.5rem+env(safe-area-inset-bottom))]"
				)}
			>
				<CeremonyPdfPane
					documentUrl={documentUrl}
					fields={api.fields}
					peerFields={peerFields}
					fieldsInteractive={fieldsInteractive}
					highlightFieldId={highlightFieldId}
					className="size-full min-h-0"
					onFieldClick={fieldId => {
						if (api.waitingForSigners || !consentRecorded) return
						const target = api.fields.find(field => field.id === fieldId)
						if (!target || target.signed) return
						onSignField(fieldId)
					}}
					onFieldRotate={rotationOpen(api, signing, completing) ? api.rotateField : undefined}
				/>
			</div>

			{dockExpanded ? (
				<button
					type="button"
					aria-label="Close signing sheet"
					className={cn("animate-in fade-in inset-0 z-[109] bg-black/25 duration-200", layer)}
					onClick={collapseDock}
				/>
			) : null}

			<div
				role="dialog"
				aria-modal={dockExpanded}
				aria-label={dockExpanded ? "Signing tools" : "Signing dock"}
				className={cn(
					"bg-background border-border inset-x-0 z-[110] flex flex-col overflow-hidden rounded-t-3xl border-t shadow-[0_-12px_40px_rgba(0,0,0,0.28)]",
					layer,
					fill
						? "bottom-[env(safe-area-inset-bottom,0px)]"
						: "bottom-0 pb-[env(safe-area-inset-bottom,0px)]",
					dockExpanded && "max-h-[min(72dvh,85vh)]"
				)}
			>
				<button
					type="button"
					aria-label={dockExpanded ? "Collapse signing sheet" : "Open signing sheet"}
					aria-expanded={dockExpanded}
					className="relative flex h-5 w-full shrink-0 touch-none items-center justify-center"
					onPointerDown={event => {
						if (event.button !== 0) return
						grabStartYRef.current = event.clientY
						grabMovedRef.current = false
						if (typeof event.currentTarget.setPointerCapture === "function") {
							event.currentTarget.setPointerCapture(event.pointerId)
						}
					}}
					onPointerMove={event => {
						const startY = grabStartYRef.current
						if (startY === null) return
						const delta = startY - event.clientY
						if (Math.abs(delta) > 8) grabMovedRef.current = true
						if (!dockExpanded && delta > 36) {
							grabStartYRef.current = null
							expandDock()
						} else if (dockExpanded && delta < -48) {
							grabStartYRef.current = null
							collapseDock()
						}
					}}
					onPointerUp={event => {
						const wasDrag = grabMovedRef.current
						grabStartYRef.current = null
						grabMovedRef.current = false
						if (typeof event.currentTarget.releasePointerCapture === "function") {
							try {
								event.currentTarget.releasePointerCapture(event.pointerId)
							} catch {
								// Already released when a snap threshold fired.
							}
						}
						if (!wasDrag) {
							if (dockExpanded) collapseDock()
							else expandDock()
						}
					}}
					onPointerCancel={() => {
						grabStartYRef.current = null
						grabMovedRef.current = false
					}}
				>
					<span
						className="bg-muted-foreground/50 absolute top-1/2 left-1/2 h-1.5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full"
						aria-hidden
					/>
				</button>

				{dockExpanded ? (
					<div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4">
						<CeremonySigningRail
							compact
							signerHeading={signerHeading}
							documentUrl={documentUrl}
							api={api}
							signing={signing}
							completing={completing}
							onClose={onClose}
							closeLabel={closeLabel}
							onSignField={fieldId => {
								collapseDock()
								onSignField(fieldId)
							}}
							onComplete={onComplete}
							onRecordAssent={onRecordAssent}
						/>
					</div>
				) : (
					<div className="shrink-0 px-3 pb-2.5">
						{/* Collapsed: a slim progress bar (tap or swipe up for the full sheet) plus
						    the Next field / Sign this field controls. Never covers the document. */}
						<div className="flex items-center gap-2">
							<button
								type="button"
								className="min-w-0 flex-1 rounded-md py-1 text-left"
								onClick={expandDock}
								aria-label="Open fields and options"
							>
								<span className="flex items-baseline justify-between gap-2 text-xs">
									<span className="font-medium tabular-nums">
										{signedCount} of {api.fields.length} fields
									</span>
									<span className="text-muted-foreground shrink-0 text-[11px]">Details</span>
								</span>
								<Progress
									value={progressValue}
									aria-label="Signing progress"
									className="mt-1 gap-0 [&_[data-slot=progress-track]]:h-1.5"
								/>
							</button>
							{allSigned ? (
								<Button
									type="button"
									className="h-10 shrink-0 gap-2 rounded-full px-4 text-sm font-semibold"
									disabled={completing}
									onClick={expandDock}
								>
									{completing ? (
										<HugeiconsIcon
											icon={Loading03Icon}
											className="size-4 shrink-0 animate-spin"
											strokeWidth={2}
										/>
									) : null}
									Review & complete
								</Button>
							) : api.turnNotice ? (
								<p
									role="status"
									className="text-muted-foreground line-clamp-2 min-w-0 flex-1 text-right text-xs font-medium"
								>
									{api.turnNotice}
								</p>
							) : !consentRecorded && !api.waitingForSigners ? (
								// Terms are accepted in the sheet (non-IEN signers): open it rather than
								// offering a Sign button that cannot work yet.
								<Button
									type="button"
									className="h-10 shrink-0 gap-1.5 rounded-full px-3 text-sm font-semibold"
									onClick={expandDock}
								>
									Accept terms
								</Button>
							) : (
								<>
									<Button
										type="button"
										variant={focusedUnsigned ? "outline" : "default"}
										className="h-10 shrink-0 gap-1 rounded-full px-3 text-sm font-semibold"
										disabled={!api.focusField}
										onClick={jumpToNextField}
									>
										<span>Next field</span>
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											className="size-4 shrink-0 opacity-80"
											strokeWidth={2}
										/>
									</Button>
									{focusedUnsigned ? (
										<Button
											type="button"
											className="h-10 shrink-0 gap-1.5 rounded-full px-3 text-sm font-semibold"
											disabled={api.waitingForSigners || signing}
											onClick={() => onSignField(focusedUnsigned.id)}
										>
											<HugeiconsIcon icon={Pen01Icon} className="size-4 shrink-0" strokeWidth={2} />
											Sign this field
										</Button>
									) : null}
								</>
							)}
						</div>
					</div>
				)}
			</div>
		</div>
	)
}
