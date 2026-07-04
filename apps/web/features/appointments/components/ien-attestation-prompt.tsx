"use client"

import type { IenAttestationRole } from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import {
	IEN_ATTESTATION_CHECKBOX_LABEL,
	IEN_ATTESTATION_ROLE_LABELS,
	IEN_ATTESTATION_TEXTS,
} from "@/features/appointments/lib/ien-attestation-texts"

export function IenAttestationPrompt({
	role,
	attestationText,
	documentTitle,
	acknowledged,
	onAcknowledgedChange,
	disabled = false,
	compact = false,
	hideDocumentTitle = false,
}: {
	role: IenAttestationRole
	/** When omitted, falls back to generic IEN acknowledgment text for the role. */
	attestationText?: string
	documentTitle?: string
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	disabled?: boolean
	/** Tighter layout for dense forms and dialogs. */
	compact?: boolean
	/** Hide document title when it is already shown elsewhere on the page. */
	hideDocumentTitle?: boolean
}) {
	const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
	const bodyText = attestationText?.trim() || IEN_ATTESTATION_TEXTS[role]

	return (
		<div
			className={cn(
				"rounded-lg border",
				compact
					? "bg-muted/30 space-y-2 border-border p-2.5"
					: "bg-muted/40 flex h-full flex-col space-y-3 border-primary/25 p-4"
			)}
		>
			<div className={compact ? "space-y-0.5" : "space-y-1"}>
				<p className={cn("font-medium", compact ? "text-xs" : "text-sm")}>
					Notarial acknowledgment ({roleLabel})
				</p>
				{documentTitle && !hideDocumentTitle ? (
					<p className="text-muted-foreground text-xs">
						Document: <span className="text-foreground font-medium">{documentTitle}</span>
					</p>
				) : null}
				{!compact ? (
					<p className="text-muted-foreground text-xs leading-relaxed">
						Before proceeding, read the statement below and confirm your acknowledgment.
					</p>
				) : null}
			</div>

			<div
				className={cn(
					"bg-background overflow-y-auto rounded-md border px-2.5 py-1.5",
					compact ? "max-h-28" : "min-h-36 max-h-56 flex-1 px-3 py-2"
				)}
			>
				<p className="text-xs leading-snug whitespace-pre-wrap">{bodyText}</p>
			</div>

			<div
				className={cn(
					"flex items-start gap-3 rounded-md border p-3",
					compact
						? "border-primary/50 bg-primary/10"
						: "border-primary/40 bg-muted/50"
				)}
			>
				<Checkbox
					id={`ien-attest-${role}`}
					checked={acknowledged}
					disabled={disabled}
					onCheckedChange={value => onAcknowledgedChange(value === true)}
					className="mt-0.5 size-5 shrink-0 border-2 border-primary/80 bg-background shadow-sm dark:border-primary dark:bg-card data-checked:border-primary data-checked:bg-primary"
				/>
				<Label
					htmlFor={`ien-attest-${role}`}
					className={cn(
						"cursor-pointer leading-snug font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
						compact ? "text-sm" : "text-sm"
					)}
				>
					{IEN_ATTESTATION_CHECKBOX_LABEL}
				</Label>
			</div>
		</div>
	)
}
