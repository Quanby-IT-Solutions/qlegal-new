"use client"

import * as React from "react"

import {
	notarialActAttestationHeading,
	type IenAttestationRole,
	type NotarialAttestationActType,
} from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"
import { resolveIenAttestationPromptText } from "@/features/appointments/lib/attestation-template-readiness"
import {
	IEN_ATTESTATION_CHECKBOX_LABEL,
	IEN_ATTESTATION_ROLE_LABELS,
	IEN_ATTESTATION_TEXTS,
} from "@/features/appointments/lib/ien-attestation-texts"

const PLACEHOLDER_PATTERN = /\{\{([A-Z0-9_]+)\}\}/g

function placeholderLabel(key: string): string {
	return key
		.toLowerCase()
		.replaceAll("_", " ")
		.replace(/\b\w/g, character => character.toUpperCase())
}

function EditableAttestationText({
	value,
	onChange,
	disabled,
}: {
	value: string
	onChange: (value: string) => void
	disabled: boolean
}) {
	const templateRef = React.useRef(value)
	const lastSubmittedRef = React.useRef(value)
	const [placeholderValues, setPlaceholderValues] = React.useState<Record<number, string>>({})

	React.useEffect(() => {
		if (value === lastSubmittedRef.current) return
		templateRef.current = value
		lastSubmittedRef.current = value
		setPlaceholderValues({})
	}, [value])

	// eslint-disable-next-line react-hooks/refs
	const matches = [...templateRef.current.matchAll(PLACEHOLDER_PATTERN)]
	if (!matches.length) {
		return (
			<textarea
				aria-label="Notarial acknowledgment text"
				value={value}
				onChange={event => {
					lastSubmittedRef.current = event.target.value
					onChange(event.target.value)
				}}
				disabled={disabled}
				className="text-muted-foreground min-h-36 w-full resize-y border-0 bg-transparent p-0 text-xs leading-relaxed outline-none focus-visible:ring-0 disabled:cursor-default disabled:opacity-100"
			/>
		)
	}

	function resolvedText(nextValues: Record<number, string>): string {
		const template = templateRef.current
		let result = ""
		let cursor = 0
		matches.forEach((match, index) => {
			const token = match[0]
			const start = match.index ?? cursor
			result += template.slice(cursor, start) + (nextValues[index]?.trim() || token)
			cursor = start + token.length
		})
		return result + template.slice(cursor)
	}

	let cursor = 0
	return (
		<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
			{/* eslint-disable-next-line react-hooks/refs */}
			{matches.map((match, index) => {
				const token = match[0]
				const start = match.index ?? cursor
				const before = templateRef.current.slice(cursor, start)
				cursor = start + token.length
				const key = match[1] ?? token
				return (
					<React.Fragment key={`${token}-${start}`}>
						{before}
						<input
							aria-label={placeholderLabel(key)}
							value={placeholderValues[index] ?? ""}
							placeholder={placeholderLabel(key)}
							disabled={disabled}
							className="border-foreground/60 focus:border-primary mx-0.5 inline-block min-w-24 border-0 border-b bg-transparent px-0.5 text-inherit outline-none placeholder:italic disabled:opacity-70"
							onChange={event => {
								const next = { ...placeholderValues, [index]: event.target.value }
								setPlaceholderValues(next)
								lastSubmittedRef.current = resolvedText(next)
								onChange(lastSubmittedRef.current)
							}}
						/>
					</React.Fragment>
				)
			})}
			{/* eslint-disable-next-line react-hooks/refs */}
			{templateRef.current.slice(cursor)}
		</p>
	)
}

export function IenAttestationPrompt({
	role,
	notarizationType = "acknowledgment",
	attestationText,
	recordedAcknowledgmentText,
	editable = false,
	editableText,
	onEditableTextChange,
	documentTitle,
	acknowledged,
	onAcknowledgedChange,
	disabled = false,
	compact = false,
	/** Grow with the attestation text instead of scrolling inside a capped box (e.g. location dialog). */
	expandText = false,
	hideDocumentTitle = false,
	hideHeading = false,
	unframed = false,
	layout = "stack",
	statementExpanded = false,
	onStatementExpand,
	className,
}: {
	role: IenAttestationRole
	/** Drives the heading label (Acknowledgment / Jurat / …). Body text is still passed via attestationText. */
	notarizationType?: NotarialAttestationActType
	/** When omitted, falls back to generic IEN acknowledgment text for the role. */
	attestationText?: string
	/** Snapshot captured when the signer already confirmed. Always wins over live template text. */
	recordedAcknowledgmentText?: string
	/** Allows the ENP to correct the resolved statement before recording it. */
	editable?: boolean
	editableText?: string
	onEditableTextChange?: (value: string) => void
	documentTitle?: string
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	disabled?: boolean
	/** Tighter layout for dense forms and dialogs. */
	compact?: boolean
	/** Grow with the attestation text instead of scrolling inside a capped box (e.g. location dialog). */
	expandText?: boolean
	/** Hide document title when it is already shown elsewhere on the page. */
	hideDocumentTitle?: boolean
	/** Hide the act heading and instructional hint when the surrounding card already labels the step. */
	hideHeading?: boolean
	/** Remove the outer prompt frame when this is already inside a card. */
	unframed?: boolean
	/**
	 * `banner` — short horizontal tile for the signing gate (text + checkbox in one band).
	 * `stack` — classic vertical prompt.
	 * `flat` — no frames: heading, a plain scrolling statement and a bare checkbox row (IEN mobile).
	 * `row` — compact session lobby: a 2-line statement preview that opens to the full scroll
	 * box (`statementExpanded`), and a framed 52px checkbox row that always shows.
	 */
	layout?: "stack" | "banner" | "flat" | "row"
	/** `row` only: show the full scrolling statement instead of the 2-line preview. */
	statementExpanded?: boolean
	/** `row` only: a tap on the 2-line preview asks the parent to open the full statement. */
	onStatementExpand?: () => void
	className?: string
}) {
	const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
	const heading = notarialActAttestationHeading({ notarizationType, role })
	const liveText = resolveIenAttestationPromptText({
		recordedAcknowledgmentText,
		resolvedAttestationText: attestationText,
		fallbackText: IEN_ATTESTATION_TEXTS[role],
	})
	const [frozenText, setFrozenText] = React.useState<string | null>(null)
	const checkboxId = React.useId()

	React.useEffect(() => {
		if (acknowledged) {
			setFrozenText(current => current ?? liveText)
			return
		}
		setFrozenText(null)
	}, [acknowledged, liveText])

	const bodyText = frozenText ?? liveText
	const isBanner = layout === "banner"
	const isRow = layout === "row"
	const isFlat = layout === "flat" || isRow
	const statementCollapsed = isRow && !statementExpanded
	const [statementAtEnd, setStatementAtEnd] = React.useState(false)
	const hint =
		notarizationType === "jurat"
			? "Before proceeding, read the statement below and confirm your jurat attestation."
			: notarizationType === "oath_affirmation"
				? "Before proceeding, read the statement below and confirm your oath or affirmation."
				: notarizationType === "signature_witnessing"
					? "Before proceeding, read the statement below and confirm your signature-witnessing attestation."
					: notarizationType === "copy_certification"
						? "Before proceeding, read the statement below and confirm your copy-certification attestation."
						: "Before proceeding, read the statement below and confirm your acknowledgment."

	if (isFlat) {
		return (
			<div
				className={cn("min-w-0", isRow ? "space-y-2" : "space-y-3", className)}
				data-testid={isRow ? "ien-attestation-row" : "ien-attestation-flat"}
			>
				{!hideHeading ? (
					<h2 className="text-[15px] leading-snug font-bold tracking-tight">{heading}</h2>
				) : null}
				<div
					role="region"
					aria-label={
						statementCollapsed ? `${heading} statement, preview` : `${heading} statement, scrollable`
					}
					tabIndex={0}
					data-at-end={statementAtEnd || undefined}
					data-collapsed={statementCollapsed || undefined}
					onScroll={event => {
						const el = event.currentTarget
						setStatementAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4)
					}}
					onClick={statementCollapsed ? onStatementExpand : undefined}
					className={cn(
						isRow
							? [
									"focus-visible:ring-ring border-primary mt-1.5 border-l-[3px] px-2.5 py-2 text-sm leading-normal outline-none focus-visible:ring-2",
									editable
										? "bg-card border-muted-foreground/60 border-l-primary rounded-lg border-[1.5px] border-l-[3px]"
										: "bg-muted/40 rounded-r-[10px]",
									statementCollapsed
										? "h-[58px] cursor-pointer overflow-hidden"
										: "max-h-[236px] overflow-y-auto overscroll-contain",
								]
							: "border-primary/35 focus-visible:ring-ring max-h-[236px] overflow-y-auto overscroll-contain border-l-[3px] px-3.5 py-0.5 text-[14.5px] leading-[1.6] outline-none focus-visible:ring-2",
						!statementAtEnd &&
							!statementCollapsed &&
							"[mask-image:linear-gradient(#000_82%,transparent)] [-webkit-mask-image:linear-gradient(#000_82%,transparent)]"
					)}
				>
					{editable ? (
						<EditableAttestationText
							value={editableText ?? bodyText}
							onChange={value => onEditableTextChange?.(value)}
							disabled={disabled || acknowledged}
						/>
					) : (
						<p
							className={cn(
								"text-foreground whitespace-pre-wrap",
								statementCollapsed && "line-clamp-2"
							)}
						>
							{bodyText}
						</p>
					)}
				</div>
				<div
					role="checkbox"
					aria-checked={acknowledged}
					aria-disabled={disabled || undefined}
					aria-labelledby={`${checkboxId}-label`}
					tabIndex={disabled ? -1 : 0}
					onClick={() => {
						if (disabled) return
						onAcknowledgedChange(!acknowledged)
					}}
					onKeyDown={event => {
						if (disabled) return
						if (event.key !== " " && event.key !== "Enter") return
						event.preventDefault()
						onAcknowledgedChange(!acknowledged)
					}}
					className={cn(
						isRow
							? [
									"flex min-h-[52px] w-full touch-manipulation items-center gap-3 rounded-xl border-[1.5px] px-3 py-2 text-left",
									acknowledged ? "border-primary bg-primary/5" : "border-muted-foreground/60",
								]
							: "flex min-h-12 w-full touch-manipulation items-start gap-3 py-1.5 text-left",
						disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
					)}
				>
					<Checkbox
						id={checkboxId}
						checked={acknowledged}
						disabled={disabled}
						tabIndex={-1}
						aria-hidden
						className={cn(
							"bg-card data-checked:border-primary data-checked:bg-primary pointer-events-none size-6 shrink-0 rounded-[7px] border-2 after:hidden",
							isRow ? "border-foreground" : "border-foreground/45"
						)}
					/>
					<span
						id={`${checkboxId}-label`}
						className={cn("leading-snug font-semibold", isRow ? "text-sm" : "text-[15px]")}
					>
						{IEN_ATTESTATION_CHECKBOX_LABEL}
					</span>
				</div>
				<span className="sr-only">
					Notarial attestation for {roleLabel}, act {notarizationType}
				</span>
			</div>
		)
	}

	return (
		<div
			className={cn(
				unframed
					? "flex h-full flex-col space-y-3"
					: [
							"rounded-xl border",
							isBanner
								? "bg-card border-border space-y-2.5 p-3 shadow-xs"
								: compact
									? "bg-muted/30 border-border space-y-2 p-2.5"
									: "bg-muted/40 border-primary/25 flex h-full flex-col space-y-3 p-4",
						],
				className
			)}
		>
			{!hideHeading ? (
				<div className={cn(isBanner || compact ? "space-y-0.5" : "space-y-1")}>
					<p className={cn("font-medium", isBanner ? "text-sm" : compact ? "text-xs" : "text-sm")}>
						{heading}
					</p>
					{documentTitle && !hideDocumentTitle ? (
						<p className="text-muted-foreground text-xs">
							Document: <span className="text-foreground font-medium">{documentTitle}</span>
						</p>
					) : null}
					{!compact && !isBanner ? (
						<p className="text-muted-foreground text-xs leading-relaxed">{hint}</p>
					) : null}
				</div>
			) : null}

			<div
				className={cn(
					"bg-muted/40 rounded-lg border px-3 py-2",
					expandText
						? "bg-background"
						: "overflow-y-auto",
					!expandText &&
						(isBanner
							? "max-h-20"
							: compact
								? "bg-background max-h-28 px-2.5 py-1.5"
								: "bg-background max-h-56 min-h-36 flex-1"),
					expandText && compact ? "px-2.5 py-1.5" : null
				)}
			>
				{editable ? (
					<EditableAttestationText
						value={editableText ?? bodyText}
						onChange={value => onEditableTextChange?.(value)}
						disabled={disabled || acknowledged}
					/>
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
						{bodyText}
					</p>
				)}
			</div>

			{/*
			  iOS Safari: Label htmlFor + Checkbox (expanded ::after hit area) double-fires the
			  same tap → checks then immediately unchecks. One row handler toggles once; the
			  visual Checkbox ignores pointer events so the tap is not delivered twice.
			*/}
			<div
				role="checkbox"
				aria-checked={acknowledged}
				aria-disabled={disabled || undefined}
				aria-labelledby={`${checkboxId}-label`}
				tabIndex={disabled ? -1 : 0}
				onClick={() => {
					if (disabled) return
					onAcknowledgedChange(!acknowledged)
				}}
				onKeyDown={event => {
					if (disabled) return
					if (event.key !== " " && event.key !== "Enter") return
					event.preventDefault()
					onAcknowledgedChange(!acknowledged)
				}}
				className={cn(
					"flex w-full touch-manipulation items-start gap-2.5 rounded-lg border text-left",
					isBanner || compact
						? "border-primary/40 bg-primary/5 p-2.5"
						: "border-primary/40 bg-muted/50 p-3",
					disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
				)}
			>
				<Checkbox
					id={checkboxId}
					checked={acknowledged}
					disabled={disabled}
					tabIndex={-1}
					aria-hidden
					className="border-primary/80 bg-background dark:border-primary dark:bg-card data-checked:border-primary data-checked:bg-primary pointer-events-none mt-0.5 size-5 shrink-0 border-2 shadow-sm after:hidden"
				/>
				<span
					id={`${checkboxId}-label`}
					className={cn("leading-snug font-medium", isBanner || compact ? "text-sm" : "text-sm")}
				>
					{IEN_ATTESTATION_CHECKBOX_LABEL}
				</span>
			</div>
			<span className="sr-only">
				Notarial attestation for {roleLabel}, act {notarizationType}
			</span>
		</div>
	)
}
