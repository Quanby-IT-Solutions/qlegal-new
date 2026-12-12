"use client"

import * as React from "react"
import {
	Alert02Icon,
	AlertCircleIcon,
	ArrowDown01Icon,
	ArrowRight01Icon,
	LockIcon,
	Notification03Icon,
	PencilEdit02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	CLAUSE_TEXT_MAX,
	CLAUSE_TOKEN_DATE,
	CLAUSE_TOKEN_PAGES,
	type CertificateActType,
	type CertificateEditorField,
	type CertificateEditorState,
	type RevisionAffiant,
	type RevisionOverrides,
	type RevisionWarning,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"

import {
	actLabel,
	attentionItems,
	CERTIFICATE_SECTIONS,
	certificateFields,
	certificateSummary,
	certificateValue,
	confirmSentence,
	differsFromRecord,
	displayCertificateValue,
	effectiveActType,
	isBlockingFinding,
	isFitFinding,
	lockedFieldCount,
	markClauseReviewed,
	needsConfirmation,
	RECORD_LABELS,
	restoreAllCertificate,
	sectionSummary,
	setAcknowledged,
	setCertificateValue,
	switchActType,
	type AttentionItem,
	type CertificateSectionKey,
} from "../lib/certificate"
import { AFFIANT_FIELDS, affiantValue, type AffiantField } from "../lib/overrides"
import { AFFIANT_FIELD_LABELS } from "../lib/revision-labels"
import { ActSwitchDialog } from "./act-switch-dialog"
import { AffiantForm, affiantInputId, signerKey } from "./affiant-form"

const ERROR_TEXT = "text-red-700 dark:text-red-300"

type FocusTarget = { key: string; target?: "confirm" | "field"; at: number }

/** T-015b "Certificate details" tab (design §2-§6; sidebar UX option A + click-on-page). */
export function CertificateDetailsPanel({
	state,
	overrides,
	affiants,
	originalAffiants,
	warnings,
	disabled,
	onChange,
	onHighlight,
	focusKey,
}: {
	state: CertificateEditorState
	overrides: RevisionOverrides
	affiants: RevisionAffiant[]
	/** Signer rows on the original sealed copy (Restore original). */
	originalAffiants?: RevisionAffiant[]
	warnings: RevisionWarning[]
	disabled: boolean
	onChange: (next: RevisionOverrides) => void
	/** Hover/focus a row: highlight its printed region (never moves focus). */
	onHighlight?: (key: string | null) => void
	/** Set by the header counter or a page region: open, scroll to and focus this row. */
	focusKey?: { key: string; at: number } | null
}) {
	const [query, setQuery] = React.useState("")
	const [changedOnly, setChangedOnly] = React.useState(false)
	const [restoreOpen, setRestoreOpen] = React.useState(false)
	const [switchTo, setSwitchTo] = React.useState<CertificateActType | null>(null)
	// Sections, rows and the locked disclosure follow their default (open when there is a change
	// or a finding) until the user toggles them.
	const [sectionOpen, setSectionOpen] = React.useState<Record<string, boolean>>({})
	const [rowOpen, setRowOpen] = React.useState<Record<string, boolean>>({})
	const [showUnchanged, setShowUnchanged] = React.useState<Record<string, boolean>>({})
	const [lockedOpen, setLockedOpen] = React.useState<boolean | null>(null)
	const [selectedKey, setSelectedKey] = React.useState<string | null>(null)
	const [pendingFocus, setPendingFocus] = React.useState<FocusTarget | null>(null)
	const restoreRef = React.useRef<HTMLButtonElement>(null)
	const actRef = React.useRef<HTMLSelectElement>(null)
	const fields = certificateFields(overrides)
	const summary = certificateSummary(state, overrides, warnings)
	const attention = attentionItems(state, overrides, warnings)
	const act = effectiveActType(overrides, state)
	const clauseField = state.fields.find(field => field.key === "clause.text")
	const dateField = state.fields.find(field => field.key === "locked.date")
	const lockedRows = state.fields.filter(field => field.tier === "locked")
	const lockedCount = lockedFieldCount(state)
	const filtering = changedOnly || query.trim() !== ""
	const signerChanged = summary.signers ?? []

	const matches = (field: CertificateEditorField) => {
		if (changedOnly && !(field.key in fields)) return false
		const q = query.trim().toLowerCase()
		if (!q) return true
		return (
			field.label.toLowerCase().includes(q) ||
			certificateValue(overrides, field).toLowerCase().includes(q)
		)
	}
	const signerMatches = (affiant: RevisionAffiant, field: AffiantField) => {
		if (changedOnly && !signerChanged.includes(signerKey(affiant.index, field))) return false
		const q = query.trim().toLowerCase()
		if (!q) return true
		return (
			(AFFIANT_FIELD_LABELS[field] ?? field).toLowerCase().includes(q) ||
			affiantValue(overrides, affiant, field).toLowerCase().includes(q)
		)
	}
	const warningFor = (key: string) => warnings.filter(warning => warning.fieldKey === key)
	const hasFinding = (key: string) => warningFor(key).some(isFitFinding)
	const needsAttention = (key: string) =>
		key in fields || hasFinding(key) || attention.some(item => item.key === key)
	const set = (field: CertificateEditorField, value: string) =>
		onChange(setCertificateValue(overrides, state, field, value))

	// Open whatever holds the row, then focus it once it is on screen (effect below).
	const reveal = React.useCallback(
		(key: string, target?: FocusTarget["target"]) => {
			setSelectedKey(key)
			if (key.startsWith("signer.")) {
				setSectionOpen(current => ({ ...current, signers: true }))
				setRowOpen(current => ({ ...current, [key]: true }))
			} else {
				const field = state.fields.find(item => item.key === key)
				if (!field) return
				if (field.tier === "locked") setLockedOpen(true)
				else {
					setSectionOpen(current => ({ ...current, [field.section]: true }))
					setShowUnchanged(current => ({ ...current, [field.section]: true }))
					setRowOpen(current => ({ ...current, [key]: true }))
				}
			}
			setQuery("")
			setChangedOnly(false)
			setPendingFocus({ key, target, at: Date.now() })
		},
		[state.fields]
	)

	React.useEffect(() => {
		if (focusKey) reveal(focusKey.key)
	}, [focusKey, reveal])

	React.useEffect(() => {
		if (!pendingFocus) return
		const { key, target: prefer } = pendingFocus
		const [, index, signerField] = key.split(".")
		const target = key.startsWith("signer.")
			? document.getElementById(affiantInputId(Number(index), signerField as AffiantField))
			: prefer === "field"
				? (document.getElementById(fieldId(key)) ?? firstControl(key))
				: (document.getElementById(confirmId(key)) ??
					document.getElementById(fieldId(key)) ??
					document.getElementById(lockedId(key.startsWith("enb.") ? "enb" : key)) ??
					firstControl(key))
		target?.scrollIntoView?.({ block: "center", behavior: scrollBehavior() })
		target?.focus({ preventScroll: true })
		setPendingFocus(null)
	}, [pendingFocus])

	const resetDisclosure = () => {
		setSectionOpen({})
		setLockedOpen(null)
	}
	const openRow = (key: string, open: boolean) =>
		setRowOpen(current => ({ ...current, [key]: open }))
	const collapseRow = (key: string) => {
		openRow(key, false)
		window.requestAnimationFrame(() => document.getElementById(rowId(key))?.focus())
	}

	const edstConfirm = summary.unconfirmed.filter(key => key.startsWith("edst."))
	const edstTickKeys = Object.keys(fields).filter(key => {
		const field = state.fields.find(item => item.key === key)
		return (
			field?.tier === "record" &&
			key.startsWith("edst.") &&
			differsFromRecord(state, field, fields[key]!)
		)
	})
	const visibleLocked = changedOnly ? [] : lockedRows.filter(matches)
	const lockedExpanded = lockedOpen ?? (query.trim() !== "" && visibleLocked.length > 0)

	const renderRow = (field: CertificateEditorField) => {
		const expanded = rowOpen[field.key] ?? needsAttention(field.key)
		if (!expanded) {
			return (
				<CompactRow
					key={field.key}
					field={field}
					value={certificateValue(overrides, field)}
					tags={rowTags(field.key)}
					onOpen={() => {
						openRow(field.key, true)
						setPendingFocus({ key: field.key, target: "field", at: Date.now() })
					}}
					onHighlight={onHighlight}
				/>
			)
		}
		return field.key === "clause.text" ? (
			<ClauseRow
				key={field.key}
				state={state}
				field={field}
				overrides={overrides}
				act={act}
				dateText={dateField?.current ?? ""}
				warnings={warningFor(field.key)}
				disabled={disabled}
				selected={selectedKey === field.key}
				onChange={onChange}
				onCollapse={() => collapseRow(field.key)}
				onHighlight={onHighlight}
			/>
		) : (
			<FieldRow
				key={field.key}
				state={state}
				field={field}
				overrides={overrides}
				warnings={warningFor(field.key)}
				disabled={disabled}
				selected={selectedKey === field.key}
				selectRef={field.key === "actType" ? actRef : undefined}
				onValue={value => {
					if (field.key === "actType") {
						if (value !== act) setSwitchTo(value as CertificateActType)
						return
					}
					set(field, value)
				}}
				onAck={on => onChange(setAcknowledged(overrides, state, [field.key], on))}
				groupTick={field.key.startsWith("edst.")}
				onCollapse={() => collapseRow(field.key)}
				onHighlight={onHighlight}
			/>
		)
	}

	// Tags on a compact row: text, never colour alone.
	const rowTags = (key: string): RowTag[] => {
		const tags: RowTag[] = []
		const items = attention.filter(item => item.key === key)
		if (items.some(item => item.kind === "blocking")) tags.push("Blocks publishing")
		else if (items.some(item => item.kind === "advisory")) tags.push("Advisory")
		if (
			items.some(item => item.kind === "confirm") ||
			(key.startsWith("edst.") && edstConfirm.includes(key))
		)
			tags.push("Confirm")
		if (key in fields) tags.push("Changed")
		return tags
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3" aria-label="Certificate details">
			<div className="space-y-2">
				<Input
					type="search"
					aria-label="Find a field"
					placeholder="Find a field"
					value={query}
					onChange={event => {
						setQuery(event.target.value)
						resetDisclosure()
					}}
				/>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<Checkbox
							id="certificate-changed-only"
							checked={changedOnly}
							onCheckedChange={value => {
								setChangedOnly(value === true)
								resetDisclosure()
							}}
						/>
						<Label htmlFor="certificate-changed-only" className="font-normal">
							Show changed only
						</Label>
					</div>
					<Button
						ref={restoreRef}
						type="button"
						size="sm"
						variant="ghost"
						disabled={disabled || summary.changed.length === 0}
						onClick={() => setRestoreOpen(true)}
					>
						Restore all to original
					</Button>
				</div>
				{restoreOpen ? (
					<div
						role="dialog"
						aria-label="Restore all to original"
						className="bg-muted/50 space-y-2 rounded-md p-3 text-sm"
					>
						<p>
							This restores every certificate field to the value on the original sealed copy.
							Page-layout changes are kept.
						</p>
						<div className="flex gap-2">
							<Button
								type="button"
								size="sm"
								onClick={() => {
									onChange(restoreAllCertificate(overrides))
									setRestoreOpen(false)
									restoreRef.current?.focus()
								}}
							>
								Confirm
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={() => {
									setRestoreOpen(false)
									restoreRef.current?.focus()
								}}
							>
								Cancel
							</Button>
						</div>
					</div>
				) : null}
			</div>

			<div
				role="region"
				aria-label="Certificate details fields"
				tabIndex={0}
				className="focus-visible:ring-ring min-h-0 flex-1 scroll-pt-2 space-y-3 overflow-y-auto rounded-md outline-none focus-visible:ring-2 xl:pr-1"
			>
				<AttentionList items={attention} onGo={item => reveal(item.key, itemTarget(item))} />

				{CERTIFICATE_SECTIONS.map(section => {
					const rows = state.fields.filter(
						field => field.section === section.key && field.tier !== "locked"
					)
					const isSigners = section.key === "signers"
					const visible = rows.filter(matches)
					const signerRows = isSigners
						? affiants.flatMap(affiant =>
								AFFIANT_FIELDS.filter(field => signerMatches(affiant, field)).map(field =>
									signerKey(affiant.index, field)
								)
							)
						: []
					if (!visible.length && !signerRows.length) return null
					const sectionSigners = isSigners ? signerChanged : []
					const changed = rows.filter(field => field.key in fields).length + sectionSigners.length
					const items = attention.filter(item => rows.some(field => field.key === item.key))
					const counts = {
						blocking: items.filter(item => item.kind === "blocking").length,
						confirm: items.filter(item => item.kind === "confirm").length,
						advisory: items.filter(item => item.kind === "advisory").length,
					}
					const status = [
						counts.blocking ? `${counts.blocking} blocking` : "",
						counts.confirm ? `${counts.confirm} to confirm` : "",
						counts.advisory ? `${counts.advisory} advisory` : "",
					]
						.filter(Boolean)
						.join(" · ")
					const hasAttention = changed > 0 || rows.some(field => needsAttention(field.key))
					const expanded = sectionOpen[section.key] ?? (filtering || hasAttention)
					const line = isSigners
						? `${affiants.length} signer${affiants.length === 1 ? "" : "s"} · ${affiants
								.map(affiant => affiantValue(overrides, affiant, "fullName"))
								.join(", ")}`
						: sectionSummary(state, overrides, section.key)
					const busy = visible.filter(field => needsAttention(field.key))
					const quiet = visible.filter(field => !needsAttention(field.key))
					const collapseQuiet =
						!filtering && busy.length > 0 && quiet.length > 0 && !showUnchanged[section.key]
					const bodyId = `cert-section-body-${section.key}`
					return (
						<section
							key={section.key}
							className="bg-card rounded-lg border"
							aria-labelledby={`cert-section-${section.key}`}
						>
							<h3 className="m-0">
								<button
									id={`cert-section-${section.key}`}
									type="button"
									aria-expanded={expanded}
									aria-controls={bodyId}
									className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
									onClick={() =>
										setSectionOpen(current => ({ ...current, [section.key]: !expanded }))
									}
								>
									<HugeiconsIcon
										icon={expanded ? ArrowDown01Icon : ArrowRight01Icon}
										strokeWidth={2}
										className="size-4 shrink-0"
										aria-hidden
									/>
									<span className="shrink-0 font-semibold">{section.title}</span>{" "}
									<span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
										{status || line}
									</span>
									{counts.blocking ? (
										<span className="bg-destructive size-2 shrink-0 rounded-full" aria-hidden />
									) : counts.confirm ? (
										<span className="size-2 shrink-0 rounded-full bg-amber-700" aria-hidden />
									) : null}
									{changed ? (
										<Badge variant="secondary" className="shrink-0">
											{changed} changed
										</Badge>
									) : null}
								</button>
							</h3>
							{expanded ? (
								<div id={bodyId} className="space-y-2 border-t p-3">
									{isSigners && signerRows.length ? (
										<AffiantForm
											affiants={affiants}
											originalAffiants={originalAffiants}
											overrides={overrides}
											disabled={disabled}
											onChange={onChange}
											compact
											isOpen={key => rowOpen[key]}
											onOpenChange={openRow}
											visible={signerMatches}
										/>
									) : null}
									{(collapseQuiet ? busy : visible).map(renderRow)}
									{collapseQuiet ? (
										<button
											type="button"
											className="text-foreground flex items-center gap-1 text-xs underline underline-offset-2"
											onClick={() =>
												setShowUnchanged(current => ({ ...current, [section.key]: true }))
											}
										>
											<HugeiconsIcon
												icon={ArrowDown01Icon}
												strokeWidth={2}
												className="size-3"
												aria-hidden
											/>
											Show {quiet.length} unchanged field{quiet.length === 1 ? "" : "s"}
										</button>
									) : null}
									{section.key === "edst" && edstTickKeys.length ? (
										<ConfirmTick
											id={confirmId(edstTickKeys[0]!)}
											sentence={confirmSentence("edst.status")}
											checked={edstConfirm.length === 0}
											disabled={disabled}
											onChange={on => onChange(setAcknowledged(overrides, state, edstTickKeys, on))}
										/>
									) : null}
								</div>
							) : null}
						</section>
					)
				})}

				{lockedCount > 0 && (visibleLocked.length > 0 || !filtering) ? (
					<section className="bg-card rounded-lg border" aria-labelledby="cert-locked">
						<h3 className="m-0">
							<button
								id="cert-locked"
								type="button"
								aria-expanded={lockedExpanded}
								aria-controls="cert-locked-body"
								className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
								onClick={() => setLockedOpen(!lockedExpanded)}
							>
								<HugeiconsIcon
									icon={lockedExpanded ? ArrowDown01Icon : ArrowRight01Icon}
									strokeWidth={2}
									className="size-4 shrink-0"
									aria-hidden
								/>
								<HugeiconsIcon
									icon={LockIcon}
									strokeWidth={2}
									className="size-4 shrink-0"
									aria-hidden
								/>
								<span className="shrink-0 font-semibold">
									{lockedCount} locked field{lockedCount === 1 ? "" : "s"}
								</span>{" "}
								<span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
									Can&apos;t be edited here
								</span>
							</button>
						</h3>
						{lockedExpanded ? (
							<div id="cert-locked-body" className="space-y-2 border-t p-3">
								{CERTIFICATE_SECTIONS.map(section => {
									const rows = visibleLocked.filter(field => field.section === section.key)
									if (!rows.length) return null
									return section.key === "enb" ? (
										<EnbGroup key={section.key} rows={rows} onHighlight={onHighlight} />
									) : (
										rows.map(field => (
											<LockedRow key={field.key} field={field} onHighlight={onHighlight} />
										))
									)
								})}
							</div>
						) : null}
					</section>
				) : null}
			</div>

			<ActSwitchDialog
				state={state}
				from={act}
				to={switchTo}
				hasCustomWording={!!(fields["clause.text"] ?? clauseField?.current)}
				signingDate={dateField?.current ?? ""}
				edstUnpaid={certificateValueByKey(state, overrides, "edst.status") === "NOT_PAID"}
				onCancel={() => {
					setSwitchTo(null)
					actRef.current?.focus()
				}}
				onConfirm={keep => {
					if (switchTo) onChange(switchActType(overrides, state, clauseField, switchTo, keep))
					setSwitchTo(null)
					actRef.current?.focus()
				}}
			/>
		</div>
	)
}

const itemTarget = (item: AttentionItem): FocusTarget["target"] =>
	item.kind === "confirm" && item.key !== "clause.text" ? "confirm" : "field"

function scrollBehavior(): ScrollBehavior {
	return typeof window !== "undefined" &&
		window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
		? "auto"
		: "smooth"
}

/** First input, select, textarea or button inside a row (wording before "Customise"). */
function firstControl(key: string): HTMLElement | null {
	const row = Array.from(document.querySelectorAll<HTMLElement>("[data-field-key]")).find(
		element => element.dataset.fieldKey === key
	)
	return row?.querySelector<HTMLElement>("textarea, input, select, button") ?? null
}

/** "Needs attention": every blocking, advisory and to-confirm item, each a real button. */
function AttentionList({
	items,
	onGo,
}: {
	items: AttentionItem[]
	onGo: (item: AttentionItem) => void
}) {
	return (
		<section className="bg-card rounded-lg border" aria-labelledby="cert-attention">
			<h3
				id="cert-attention"
				className="m-0 flex items-center gap-2 px-3 py-2 text-sm font-semibold"
			>
				<HugeiconsIcon
					icon={Notification03Icon}
					strokeWidth={2}
					className="size-4 shrink-0"
					aria-hidden
				/>
				Needs attention
				<Badge variant="outline" className="tabular-nums">
					{items.length}
				</Badge>
			</h3>
			{items.length ? (
				<ul className="m-0 list-none divide-y border-t p-0">
					{items.map(item => (
						<li
							key={`${item.kind}-${item.key}-${item.message}`}
							data-attention={item.kind}
							className={cn(
								"flex items-start gap-2 px-3 py-2 text-xs",
								item.kind === "blocking" &&
									cn("bg-destructive/10 dark:bg-destructive/20", ERROR_TEXT),
								item.kind === "advisory" && "text-foreground bg-amber-500/12",
								item.kind === "confirm" && "text-foreground"
							)}
						>
							<HugeiconsIcon
								icon={item.kind === "confirm" ? AlertCircleIcon : Alert02Icon}
								strokeWidth={2}
								className="mt-0.5 size-3.5 shrink-0"
								aria-hidden
							/>
							<p className="m-0 min-w-0 flex-1">
								{item.kind === "blocking" ? (
									<span className="font-semibold">Blocks publishing. </span>
								) : item.kind === "advisory" ? (
									<span className="font-semibold">Advisory. </span>
								) : null}
								{item.message}
							</p>
							<button
								type="button"
								className="shrink-0 font-medium underline underline-offset-2"
								aria-label={`${item.kind === "confirm" ? "Confirm" : "Go to field"}: ${item.label}`}
								onClick={() => onGo(item)}
							>
								{item.kind === "confirm" ? "Confirm" : "Go to field"}
							</button>
						</li>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground m-0 border-t px-3 py-2 text-xs">
					Nothing to fix or confirm.
				</p>
			)}
		</section>
	)
}

type RowTag = "Blocks publishing" | "Advisory" | "Confirm" | "Changed"

/** Unchanged field as one line (label, value, pencil); selecting it opens the real input. */
function CompactRow({
	field,
	value,
	tags,
	onOpen,
	onHighlight,
}: {
	field: CertificateEditorField
	value: string
	tags: RowTag[]
	onOpen: () => void
	onHighlight?: (key: string | null) => void
}) {
	const shown = displayCertificateValue(field.key, value)
	return (
		<button
			id={rowId(field.key)}
			type="button"
			aria-expanded={false}
			aria-label={[field.label, shown, ...tags, "edit"].join(", ")}
			data-field-key={field.key}
			className={cn(
				"hover:bg-muted/40 flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm",
				tags.length > 0 && "border-l-2 border-amber-700"
			)}
			onClick={onOpen}
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
			onFocus={() => onHighlight?.(field.key)}
		>
			<span className="min-w-0 flex-1">
				<span className="text-muted-foreground block text-xs">{field.label}</span>
				<span className="text-foreground block truncate">{shown}</span>
			</span>
			{tags.map(tag => (
				<span
					key={tag}
					className={cn(
						"shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium",
						tag === "Blocks publishing" &&
							cn("bg-destructive/10 dark:bg-destructive/20", ERROR_TEXT),
						tag === "Advisory" && "text-foreground bg-amber-500/12",
						tag === "Confirm" && "text-foreground border-foreground/40 border bg-amber-500/12",
						tag === "Changed" && "bg-secondary text-secondary-foreground"
					)}
				>
					{tag}
				</span>
			))}
			<HugeiconsIcon
				icon={PencilEdit02Icon}
				strokeWidth={2}
				className="text-muted-foreground size-4 shrink-0"
				aria-hidden
			/>
		</button>
	)
}

function certificateValueByKey(
	state: CertificateEditorState,
	overrides: RevisionOverrides,
	key: string
) {
	const field = state.fields.find(item => item.key === key)
	return field ? certificateValue(overrides, field) : ""
}

const fieldId = (key: string) => `cert-field-${key.replace(/[^\w-]/g, "-")}`
const confirmId = (key: string) => `cert-confirm-${key.replace(/[^\w-]/g, "-")}`
const rowId = (key: string) => `cert-row-${key.replace(/[^\w-]/g, "-")}`
const lockedId = (key: string) => `cert-locked-${key.replace(/[^\w-]/g, "-")}`

function SourceChips({ field }: { field: CertificateEditorField }) {
	const records = [...new Set(field.records.map(record => record.record))]
	if (!records.length) return null
	return (
		<span className="flex flex-wrap gap-1">
			{records.map(record => (
				<span
					key={record}
					title="Editing here does not change that record."
					className="bg-background text-muted-foreground rounded border px-1.5 py-0.5 text-[11px]"
				>
					{RECORD_LABELS[record] ?? record}
				</span>
			))}
		</span>
	)
}

function FieldRow({
	state,
	field,
	overrides,
	warnings,
	disabled,
	selectRef,
	onValue,
	onAck,
	groupTick,
	selected = false,
	onCollapse,
	onHighlight,
}: {
	state: CertificateEditorState
	field: CertificateEditorField
	overrides: RevisionOverrides
	warnings: RevisionWarning[]
	disabled: boolean
	selectRef?: React.Ref<HTMLSelectElement>
	onValue: (value: string) => void
	onAck: (on: boolean) => void
	groupTick: boolean
	/** Opened from the page or "Needs attention". */
	selected?: boolean
	/** Escape: back to the compact row. */
	onCollapse?: () => void
	onHighlight?: (key: string | null) => void
}) {
	const id = fieldId(field.key)
	const value = certificateValue(overrides, field)
	const changed = field.key in certificateFields(overrides)
	const needsTick = field.tier === "record" && changed && needsConfirmation(state, field, value)
	const differs = needsTick && differsFromRecord(state, field, value)
	const acknowledged = (overrides.certificate?.acknowledged ?? []).includes(field.key)
	const isAct = field.key === "actType"
	const actDisabled = isAct && !!state.actOptions.disabledReason
	const findings = warnings.filter(isFitFinding)
	const record = field.records.find(item => item.record !== "template")
	const display = (raw: string) => (isAct ? actLabel(raw) : raw || "—")

	return (
		<div
			data-field-key={field.key}
			data-selected={selected ? "true" : undefined}
			className={cn(
				"space-y-1 rounded-md",
				changed && "bg-muted/40 border-l-2 border-amber-700 p-2",
				selected && "ring-ring p-2 ring-2"
			)}
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
			onFocus={() => onHighlight?.(field.key)}
			onKeyDown={event => {
				if (event.key !== "Escape" || !onCollapse) return
				event.stopPropagation()
				onCollapse()
			}}
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Label htmlFor={id}>{field.label}</Label>
				<span className="flex items-center gap-1">
					{changed ? <Badge variant="secondary">Changed</Badge> : null}
					<SourceChips field={field} />
				</span>
			</div>
			{isAct || field.options?.length ? (
				<NativeSelect
					id={id}
					ref={selectRef}
					value={value}
					disabled={disabled || actDisabled}
					title={actDisabled ? (state.actOptions.disabledReason ?? undefined) : undefined}
					onChange={event => onValue(event.target.value)}
				>
					{(isAct ? [...new Set([value, ...state.actOptions.allowed])] : (field.options ?? [])).map(
						option => (
							<NativeSelectOption key={option} value={option}>
								{display(option)}
							</NativeSelectOption>
						)
					)}
				</NativeSelect>
			) : (
				<Input
					id={id}
					value={value}
					maxLength={field.max}
					disabled={disabled}
					aria-invalid={findings.some(isBlockingFinding) ? true : undefined}
					onChange={event => onValue(event.target.value)}
				/>
			)}
			{actDisabled ? (
				<p className="text-muted-foreground text-xs">{state.actOptions.disabledReason}</p>
			) : null}
			<p className="text-muted-foreground text-xs">Original: {display(field.original)}</p>
			{field.sealCardPages ? (
				<p className="text-muted-foreground text-xs">
					Also printed on {field.sealCardPages} seal card{field.sealCardPages === 1 ? "" : "s"}.
				</p>
			) : null}
			{changed ? (
				<div className="flex flex-wrap gap-3 text-xs">
					<button
						type="button"
						className="text-foreground underline underline-offset-2"
						disabled={disabled}
						onClick={() => onValue(field.current)}
					>
						Undo
					</button>
					{field.original !== field.current && value !== field.original ? (
						<button
							type="button"
							className="text-foreground underline underline-offset-2"
							disabled={disabled}
							onClick={() => onValue(field.original)}
						>
							Restore original
						</button>
					) : null}
				</div>
			) : null}
			{needsTick ? (
				<div className="space-y-2 rounded-md bg-amber-500/12 p-2 text-xs">
					<p className="text-foreground font-medium">
						{differs
							? isAct
								? `Differs from the Notarial Book and Supreme Court record (${actLabel(state.registryActType)}).`
								: record
									? `Differs from the ${RECORD_LABELS[record.record] ?? record.record} (${record.value || "blank"}).`
									: "Differs from the official record."
							: isAct
								? state.registryActType
									? `Matches the Notarial Book record (${actLabel(state.registryActType)}).`
									: "No Notarial Book entry to compare with."
								: record
									? `Matches the ${RECORD_LABELS[record.record] ?? record.record}.`
									: "No ENP profile to compare with."}
					</p>
					<p className="text-muted-foreground">
						{differs
							? "That record is not changed by this correction."
							: "This detail always needs your confirmation."}
					</p>
					{!groupTick ? (
						<ConfirmTick
							id={confirmId(field.key)}
							sentence={confirmSentence(field.key)}
							checked={acknowledged}
							disabled={disabled}
							onChange={onAck}
						/>
					) : null}
				</div>
			) : null}
			{findings.map(warning => (
				<FitFinding key={warning.message} warning={warning} />
			))}
		</div>
	)
}

function ConfirmTick({
	id,
	sentence,
	checked,
	disabled,
	onChange,
}: {
	id: string
	sentence: string
	checked: boolean
	disabled: boolean
	onChange: (on: boolean) => void
}) {
	return (
		<div className="flex items-start gap-2">
			<Checkbox
				id={id}
				checked={checked}
				disabled={disabled}
				aria-label={sentence}
				aria-required={!checked ? true : undefined}
				className={cn(!checked && "border-amber-700")}
				onCheckedChange={value => onChange(value === true)}
			/>
			<Label htmlFor={id} className="text-foreground leading-snug font-normal">
				{sentence}
				{checked ? <span className="text-muted-foreground ml-1">Confirmed</span> : null}
			</Label>
		</div>
	)
}

function ClauseRow({
	state,
	field,
	overrides,
	act,
	dateText,
	warnings,
	disabled,
	selected = false,
	onChange,
	onCollapse,
	onHighlight,
}: {
	state: CertificateEditorState
	field: CertificateEditorField
	overrides: RevisionOverrides
	act: CertificateActType
	dateText: string
	warnings: RevisionWarning[]
	disabled: boolean
	selected?: boolean
	onChange: (next: RevisionOverrides) => void
	onCollapse?: () => void
	onHighlight?: (key: string | null) => void
}) {
	const id = fieldId(field.key)
	const value = certificateValue(overrides, field)
	const changed = field.key in certificateFields(overrides)
	const [customising, setCustomising] = React.useState(value !== "")
	const textRef = React.useRef<HTMLTextAreaElement>(null)
	const preview = state.clauseTemplatePreview[act]
	const acknowledged = (overrides.certificate?.acknowledged ?? []).includes(field.key)
	const mismatch =
		warnings.find(warning => warning.code === "CLAUSE_ACT_MISMATCH") ??
		(value && overrides.certificate?.clauseForAct && overrides.certificate.clauseForAct !== act
			? {
					message: `This wording was written for a ${actLabel(overrides.certificate.clauseForAct)}. Review it for a ${actLabel(act)}.`,
				}
			: null)
	const fit = warnings.find(isFitFinding)
	const set = (text: string) => onChange(setCertificateValue(overrides, state, field, text))
	const insert = (token: string) => {
		const area = textRef.current
		const start = area?.selectionStart ?? value.length
		const end = area?.selectionEnd ?? value.length
		set(`${value.slice(0, start)}${token}${value.slice(end)}`)
	}
	const standardText =
		preview?.text && dateText
			? preview.text.split(dateText).join(CLAUSE_TOKEN_DATE)
			: (preview?.text ?? "")

	return (
		<div
			data-field-key={field.key}
			data-selected={selected ? "true" : undefined}
			className={cn(
				"space-y-1 rounded-md",
				changed && "bg-muted/40 border-l-2 border-amber-700 p-2",
				selected && "ring-ring p-2 ring-2"
			)}
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
			onFocus={() => onHighlight?.(field.key)}
			onKeyDown={event => {
				if (event.key !== "Escape" || !onCollapse) return
				event.stopPropagation()
				onCollapse()
			}}
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Label htmlFor={customising ? id : undefined}>{field.label}</Label>
				<span className="flex items-center gap-1">
					{changed ? <Badge variant="secondary">Changed</Badge> : null}
					<SourceChips field={field} />
				</span>
			</div>
			{!customising && !value ? (
				<div className="space-y-2">
					<p className="bg-muted/40 rounded p-2 text-xs whitespace-pre-wrap">
						{preview?.text ?? "Standard wording"}
					</p>
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={disabled || act === "COPY_CERTIFICATION"}
						onClick={() => {
							setCustomising(true)
							set(standardText)
						}}
					>
						Customise wording
					</Button>
				</div>
			) : (
				<div className="space-y-2">
					<Textarea
						id={id}
						ref={textRef}
						rows={6}
						value={value}
						maxLength={CLAUSE_TEXT_MAX}
						disabled={disabled}
						aria-invalid={fit && isBlockingFinding(fit) ? true : undefined}
						onChange={event => set(event.target.value)}
					/>
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
						<span className="flex gap-1">
							<Button
								type="button"
								size="xs"
								variant="outline"
								disabled={disabled}
								onClick={() => insert(CLAUSE_TOKEN_DATE)}
							>
								{CLAUSE_TOKEN_DATE}
							</Button>
							{act === "ACKNOWLEDGMENT" ? (
								<Button
									type="button"
									size="xs"
									variant="outline"
									disabled={disabled}
									onClick={() => insert(CLAUSE_TOKEN_PAGES)}
								>
									{CLAUSE_TOKEN_PAGES}
								</Button>
							) : null}
						</span>
						<span className="text-muted-foreground tabular-nums">
							{value.length}/{CLAUSE_TEXT_MAX}
						</span>
					</div>
					<FitMeter state={state} warning={fit} />
					<button
						type="button"
						className="text-foreground text-xs underline underline-offset-2"
						disabled={disabled}
						onClick={() => {
							setCustomising(false)
							set("")
						}}
					>
						Use standard wording
					</button>
				</div>
			)}
			{mismatch ? (
				<div className="space-y-2 rounded-md bg-amber-500/12 p-2 text-xs">
					<p className="text-foreground font-medium">{mismatch.message}</p>
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={disabled}
						onClick={() => onChange(markClauseReviewed(overrides, state))}
					>
						Reviewed for {actLabel(act)}
					</Button>
				</div>
			) : null}
			{value ? (
				<div className="space-y-2 rounded-md bg-amber-500/12 p-2 text-xs">
					<p className="text-foreground font-medium">
						Replaces the standard {actLabel(act)} wording. Make sure the wording is legally correct
						for this act.
					</p>
					<ConfirmTick
						id={confirmId(field.key)}
						sentence={confirmSentence(field.key)}
						checked={acknowledged}
						disabled={disabled}
						onChange={on => onChange(setAcknowledged(overrides, state, [field.key], on))}
					/>
				</div>
			) : null}
		</div>
	)
}

function FitMeter({
	state,
	warning,
}: {
	state: CertificateEditorState
	warning?: RevisionWarning
}) {
	if (warning) return <FitFinding warning={warning} />
	if (!state.clauseFit) return null
	if (state.clauseFit.size < 10) {
		return (
			<p className="text-foreground rounded bg-amber-500/12 p-1.5 text-xs">
				Text will print small ({state.clauseFit.size} pt)
			</p>
		)
	}
	return <p className="text-foreground text-xs">Fits at {state.clauseFit.size} pt</p>
}

/**
 * One fit finding on a row: a blocking one ("Blocks publishing") is an error alert; an advisory
 * one ("Advisory") is an amber note that never blocks Publish.
 */
function FitFinding({ warning }: { warning: RevisionWarning }) {
	if (isBlockingFinding(warning)) {
		return (
			<p
				role="alert"
				data-finding="blocking"
				className={cn("bg-destructive/10 dark:bg-destructive/20 rounded p-1.5 text-xs", ERROR_TEXT)}
			>
				<span className="font-semibold">Blocks publishing.</span> {warning.message}
			</p>
		)
	}
	return (
		<p
			role="status"
			data-finding="advisory"
			className="text-foreground rounded bg-amber-500/12 p-1.5 text-xs"
		>
			<span className="font-semibold">Advisory.</span> {warning.message}
		</p>
	)
}

function LockedRow({
	field,
	onHighlight,
}: {
	field: CertificateEditorField
	onHighlight?: (key: string | null) => void
}) {
	return (
		<div
			id={lockedId(field.key)}
			tabIndex={-1}
			data-field-key={field.key}
			className="bg-muted/30 space-y-0.5 rounded-md p-2 text-sm"
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
		>
			<p className="text-foreground font-medium">{field.label}</p>
			<p className="text-foreground break-words">{field.current || "—"}</p>
			<p className="text-muted-foreground flex items-start gap-1 text-xs">
				<HugeiconsIcon
					icon={LockIcon}
					strokeWidth={2}
					className="mt-0.5 size-3 shrink-0"
					aria-hidden
				/>
				<span>
					<span className="sr-only">Locked. </span>
					{field.lockedReason}
				</span>
			</p>
		</div>
	)
}

/** D1-D4 as one locked group mirroring the printed line (design §4.3); NRID below it. */
function EnbGroup({
	rows,
	onHighlight,
}: {
	rows: CertificateEditorField[]
	onHighlight?: (key: string | null) => void
}) {
	const numbers = rows.filter(field => field.key.startsWith("enb."))
	const rest = rows.filter(field => !field.key.startsWith("enb."))
	return (
		<div className="space-y-2">
			{numbers.length ? (
				<div
					id={lockedId("enb")}
					tabIndex={-1}
					className="bg-muted/30 space-y-2 rounded-md p-2 text-sm"
					data-field-key="enb"
				>
					<dl className="grid grid-cols-2 gap-2">
						{numbers.map(field => (
							<div
								key={field.key}
								data-field-key={field.key}
								onMouseEnter={() => onHighlight?.(field.key)}
								onMouseLeave={() => onHighlight?.(null)}
							>
								<dt className="text-foreground font-medium">{field.label}</dt>
								<dd className="text-foreground flex flex-wrap items-center gap-1">
									{field.current || "—"}
									<span className="bg-background text-muted-foreground rounded border px-1.5 py-0.5 text-[11px]">
										Notarial Book
									</span>
								</dd>
							</div>
						))}
					</dl>
					<p className="text-muted-foreground flex items-start gap-1 text-xs">
						<HugeiconsIcon
							icon={LockIcon}
							strokeWidth={2}
							className="mt-0.5 size-3 shrink-0"
							aria-hidden
						/>
						<span>
							<span className="sr-only">Locked. </span>
							{numbers[0]?.lockedReason ?? "Must match the Notarial Book and Supreme Court record."}
						</span>
					</p>
				</div>
			) : null}
			{rest.map(field => (
				<LockedRow key={field.key} field={field} onHighlight={onHighlight} />
			))}
		</div>
	)
}

export type { CertificateSectionKey }
