"use client"

import * as React from "react"
import { LockIcon } from "@hugeicons/core-free-icons"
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
	CERTIFICATE_SECTIONS,
	certificateFields,
	certificateSummary,
	certificateValue,
	confirmSentence,
	differsFromRecord,
	effectiveActType,
	isBlockingFinding,
	isFitFinding,
	markClauseReviewed,
	needsConfirmation,
	RECORD_LABELS,
	restoreAllCertificate,
	setAcknowledged,
	setCertificateValue,
	switchActType,
	type CertificateSectionKey,
} from "../lib/certificate"
import { ActSwitchDialog } from "./act-switch-dialog"
import { AffiantForm } from "./affiant-form"

const ERROR_TEXT = "text-red-700 dark:text-red-300"

/** T-015b "Certificate details" tab (design §2-§6). */
export function CertificateDetailsPanel({
	state,
	overrides,
	affiants,
	warnings,
	disabled,
	onChange,
	onHighlight,
	focusKey,
}: {
	state: CertificateEditorState
	overrides: RevisionOverrides
	affiants: RevisionAffiant[]
	warnings: RevisionWarning[]
	disabled: boolean
	onChange: (next: RevisionOverrides) => void
	/** Hover/focus a row: highlight its printed region (never moves focus). */
	onHighlight?: (key: string | null) => void
	/** Set by the header counter: scroll to and focus this row's tick or input. */
	focusKey?: { key: string; at: number } | null
}) {
	const [query, setQuery] = React.useState("")
	const [changedOnly, setChangedOnly] = React.useState(false)
	const [restoreOpen, setRestoreOpen] = React.useState(false)
	const [switchTo, setSwitchTo] = React.useState<CertificateActType | null>(null)
	const [open, setOpen] = React.useState<Record<string, boolean>>(() =>
		Object.fromEntries(CERTIFICATE_SECTIONS.map(section => [section.key, true]))
	)
	const restoreRef = React.useRef<HTMLButtonElement>(null)
	const actRef = React.useRef<HTMLSelectElement>(null)
	const fields = certificateFields(overrides)
	const summary = certificateSummary(state, overrides, warnings)
	const act = effectiveActType(overrides, state)
	const clauseField = state.fields.find(field => field.key === "clause.text")
	const dateField = state.fields.find(field => field.key === "locked.date")

	React.useEffect(() => {
		if (!focusKey) return
		const section = state.fields.find(field => field.key === focusKey.key)?.section
		if (section) setOpen(current => ({ ...current, [section]: true }))
		window.requestAnimationFrame(() => {
			const target =
				document.getElementById(confirmId(focusKey.key)) ??
				document.getElementById(fieldId(focusKey.key))
			target?.scrollIntoView({ block: "center", behavior: "smooth" })
			target?.focus({ preventScroll: true })
		})
	}, [focusKey, state.fields])

	const matches = (field: CertificateEditorField) => {
		if (changedOnly && !(field.key in fields)) return false
		const q = query.trim().toLowerCase()
		if (!q) return true
		return (
			field.label.toLowerCase().includes(q) ||
			certificateValue(overrides, field).toLowerCase().includes(q)
		)
	}
	const warningFor = (key: string) => warnings.filter(warning => warning.fieldKey === key)
	const set = (field: CertificateEditorField, value: string) =>
		onChange(setCertificateValue(overrides, state, field, value))

	const edstConfirm = summary.unconfirmed.filter(key => key.startsWith("edst."))
	const edstTickKeys = Object.keys(fields).filter(key => {
		const field = state.fields.find(item => item.key === key)
		return (
			field?.tier === "record" &&
			key.startsWith("edst.") &&
			differsFromRecord(state, field, fields[key]!)
		)
	})

	return (
		<div className="space-y-3" aria-label="Certificate details">
			<div className="space-y-2">
				<Input
					type="search"
					aria-label="Find a field"
					placeholder="Find a field"
					value={query}
					onChange={event => setQuery(event.target.value)}
				/>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<Checkbox
							id="certificate-changed-only"
							checked={changedOnly}
							onCheckedChange={value => setChangedOnly(value === true)}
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

			{CERTIFICATE_SECTIONS.map(section => {
				const rows = state.fields.filter(field => field.section === section.key)
				const visible = rows.filter(matches)
				const showSigners = section.key === "signers" && !changedOnly && !query.trim()
				if (!visible.length && !showSigners) return null
				const changed = rows.filter(field => field.key in fields).length
				const pending = rows.some(field => summary.unconfirmed.includes(field.key))
				const blocking = rows.some(field =>
					warningFor(field.key).some(warning => isFitFinding(warning) && isBlockingFinding(warning))
				)
				const expanded = open[section.key] !== false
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
								className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-semibold"
								onClick={() => setOpen(current => ({ ...current, [section.key]: !expanded }))}
							>
								<span className="flex items-center gap-2">
									{section.title}
									{blocking ? (
										<span
											className="bg-destructive size-2 rounded-full"
											aria-label="Has an error"
										/>
									) : pending ? (
										<span
											className="size-2 rounded-full bg-amber-700"
											aria-label="Needs confirmation"
										/>
									) : null}
								</span>
								{changed ? <Badge variant="secondary">{changed} changed</Badge> : null}
							</button>
						</h3>
						{expanded ? (
							<div className="space-y-3 border-t p-3">
								{showSigners ? (
									<AffiantForm
										affiants={affiants}
										overrides={overrides}
										disabled={disabled}
										onChange={onChange}
									/>
								) : null}
								{section.key === "enb" ? (
									<EnbGroup rows={visible} onHighlight={onHighlight} />
								) : (
									visible.map(field =>
										field.tier === "locked" ? (
											<LockedRow key={field.key} field={field} onHighlight={onHighlight} />
										) : field.key === "clause.text" ? (
											<ClauseRow
												key={field.key}
												state={state}
												field={field}
												overrides={overrides}
												act={act}
												dateText={dateField?.current ?? ""}
												warnings={warningFor(field.key)}
												disabled={disabled}
												onChange={onChange}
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
												onHighlight={onHighlight}
											/>
										)
									)
								)}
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
			className={cn(
				"space-y-1 rounded-md",
				changed && "bg-muted/40 border-l-2 border-amber-700 p-2"
			)}
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
			onFocus={() => onHighlight?.(field.key)}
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
	onChange,
	onHighlight,
}: {
	state: CertificateEditorState
	field: CertificateEditorField
	overrides: RevisionOverrides
	act: CertificateActType
	dateText: string
	warnings: RevisionWarning[]
	disabled: boolean
	onChange: (next: RevisionOverrides) => void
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
			className={cn(
				"space-y-1 rounded-md",
				changed && "bg-muted/40 border-l-2 border-amber-700 p-2"
			)}
			onMouseEnter={() => onHighlight?.(field.key)}
			onMouseLeave={() => onHighlight?.(null)}
			onFocus={() => onHighlight?.(field.key)}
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
				<div className="bg-muted/30 space-y-2 rounded-md p-2 text-sm" data-field-key="enb">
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
