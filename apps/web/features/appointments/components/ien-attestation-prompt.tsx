"use client"

import * as React from "react"

import {
	notarialActAttestationHeading,
	type IenAttestationRole,
	type NotarialAttestationActType,
} from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { resolveIenAttestationPromptText } from "@/features/appointments/lib/attestation-template-readiness"
import {
	IEN_ATTESTATION_CHECKBOX_LABEL,
	IEN_ATTESTATION_ROLE_LABELS,
	IEN_ATTESTATION_TEXTS,
} from "@/features/appointments/lib/ien-attestation-texts"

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
	hideDocumentTitle = false,
	hideHeading = false,
	unframed = false,
	layout = "stack",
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
	/** Hide document title when it is already shown elsewhere on the page. */
	hideDocumentTitle?: boolean
	/** Hide the act heading and instructional hint when the surrounding card already labels the step. */
	hideHeading?: boolean
	/** Remove the outer prompt frame when this is already inside a card. */
	unframed?: boolean
	/**
	 * `banner` — short horizontal tile for the signing gate (text + checkbox in one band).
	 * `stack` — classic vertical prompt.
	 */
	layout?: "stack" | "banner"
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

	React.useEffect(() => {
		if (acknowledged) {
			setFrozenText(current => current ?? liveText)
			return
		}
		setFrozenText(null)
	}, [acknowledged, liveText])

	const bodyText = frozenText ?? liveText
	const isBanner = layout === "banner"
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
					"bg-muted/40 overflow-y-auto rounded-lg border px-3 py-2",
					isBanner
						? "max-h-20"
						: compact
							? "bg-background max-h-28 px-2.5 py-1.5"
							: "bg-background max-h-56 min-h-36 flex-1"
				)}
			>
				{editable ? (
					<textarea
						aria-label="Notarial acknowledgment text"
						value={editableText ?? bodyText}
						onChange={event => onEditableTextChange?.(event.target.value)}
						disabled={disabled || acknowledged}
						className="text-muted-foreground min-h-36 w-full resize-y border-0 bg-transparent p-0 text-xs leading-relaxed outline-none focus-visible:ring-0 disabled:cursor-default disabled:opacity-100"
					/>
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
						{bodyText}
					</p>
				)}
			</div>

			<div
				className={cn(
					"flex items-start gap-2.5 rounded-lg border",
					isBanner || compact
						? "border-primary/40 bg-primary/5 p-2.5"
						: "border-primary/40 bg-muted/50 p-3"
				)}
			>
				<Checkbox
					id={`ien-attest-${role}`}
					checked={acknowledged}
					disabled={disabled}
					onCheckedChange={value => onAcknowledgedChange(value === true)}
					className="border-primary/80 bg-background dark:border-primary dark:bg-card data-checked:border-primary data-checked:bg-primary mt-0.5 size-5 shrink-0 border-2 shadow-sm"
				/>
				<Label
					htmlFor={`ien-attest-${role}`}
					className={cn(
						"cursor-pointer leading-snug font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
						isBanner || compact ? "text-sm" : "text-sm"
					)}
				>
					{IEN_ATTESTATION_CHECKBOX_LABEL}
				</Label>
			</div>
			<span className="sr-only">
				Notarial attestation for {roleLabel}, act {notarizationType}
			</span>
		</div>
	)
}
