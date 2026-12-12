"use client"

import * as React from "react"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	AttestationPrincipalCapacity,
	AttestationSignerCount,
	IenAttestationRole,
	NotarialAttestationActType,
	NotarialAttestationSessionMode,
	NotarialAttestationSigningMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { AttestationTemplateEditorDialog } from "@/features/appointments/components/attestation-templates/attestation-template-editor-dialog"
import {
	ATTESTATION_ACT_SETUP_LABELS,
	isAttestationActReady,
	type AttestationTemplateReadiness,
} from "@/features/appointments/lib/attestation-template-readiness"

export function AttestationTemplateReadinessStatus({
	readiness,
	notarizationType,
	onSetText,
	className,
}: {
	readiness: AttestationTemplateReadiness | undefined
	notarizationType: NotarialAttestationActType
	onSetText: () => void
	className?: string
}) {
	const ready = isAttestationActReady(readiness, notarizationType)
	return (
		<div className={cn("flex flex-wrap items-center justify-between gap-2", className)}>
			<p className={cn("text-xs font-medium", ready ? "text-emerald-700" : "text-destructive")}>
				{ready ? "Attestation ready" : "Missing attestation template"}
			</p>
			<Button type="button" variant="outline" size="sm" className="h-7" onClick={onSetText}>
				Set text
			</Button>
		</div>
	)
}

export function AttestationTemplateReadinessCard({
	readiness,
	compact = false,
	initialNotarizationType,
	initialRole = "enp",
	initialSessionMode,
	initialSigningMode,
	initialSignerCount = "individual",
	initialPrincipalCapacity = "individual",
	layout = "card",
	className,
}: {
	readiness: AttestationTemplateReadiness | undefined
	compact?: boolean
	initialNotarizationType?: NotarialAttestationActType
	initialRole?: IenAttestationRole
	initialSessionMode?: NotarialAttestationSessionMode
	initialSigningMode?: NotarialAttestationSigningMode
	initialSignerCount?: AttestationSignerCount
	initialPrincipalCapacity?: AttestationPrincipalCapacity
	/** `inline`: one alert line on the compact lobby — same copy, same Set attestation template action. */
	layout?: "card" | "inline"
	className?: string
}) {
	const [editorOpen, setEditorOpen] = React.useState(false)
	const missing = readiness?.missing ?? []
	const firstMissing = missing[0]
	const act = initialNotarizationType ?? firstMissing?.notarizationType ?? "acknowledgment"

	const editorDialog = (
		<AttestationTemplateEditorDialog
			open={editorOpen}
			onOpenChange={setEditorOpen}
			initialNotarizationType={act}
			initialRole={firstMissing?.role ?? initialRole}
			initialSessionMode={firstMissing?.sessionMode ?? initialSessionMode}
			initialSigningMode={firstMissing?.signingMode ?? initialSigningMode}
			initialSignerCount={firstMissing?.signerCount ?? initialSignerCount}
			initialPrincipalCapacity={firstMissing?.principalCapacity ?? initialPrincipalCapacity}
		/>
	)

	if (layout === "inline") {
		return (
			<div
				data-testid="lobby-template-alert"
				className={cn(
					"border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2.5 rounded-xl border px-3 py-2.5",
					className
				)}
			>
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
				<div className="min-w-0 flex-1 text-[13px] leading-snug">
					<p className="text-sm font-semibold">Missing attestation template</p>
					{compact ? (
						<p>Set the required checkbox statement before notarizing.</p>
					) : missing.length > 0 ? (
						missing.map(item => (
							<p
								key={`${item.notarizationType}-${item.role}-${item.sessionMode}-${item.signingMode}`}
							>
								{item.label ||
									`${ATTESTATION_ACT_SETUP_LABELS[item.notarizationType]} (${item.role})`}
							</p>
						))
					) : (
						<p>Required attestation template has not been set for this act.</p>
					)}
				</div>
				<Button
					type="button"
					className="h-11 max-w-[120px] shrink-0 rounded-xl px-3 text-center text-[13px] leading-tight font-semibold whitespace-normal"
					onClick={() => setEditorOpen(true)}
				>
					Set attestation template
				</Button>
				{editorDialog}
			</div>
		)
	}

	return (
		<div
			className={cn(
				"border-destructive/30 bg-destructive/5 space-y-2 rounded-lg border p-3",
				className
			)}
		>
			<p className="text-sm font-medium">Missing attestation template</p>
			{compact ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Set the required checkbox statement before notarizing.
				</p>
			) : (
				<ul className="text-muted-foreground list-disc space-y-1 ps-4 text-xs leading-relaxed">
					{missing.length > 0 ? (
						missing.map(item => (
							<li
								key={`${item.notarizationType}-${item.role}-${item.sessionMode}-${item.signingMode}`}
							>
								{item.label ||
									`${ATTESTATION_ACT_SETUP_LABELS[item.notarizationType]} (${item.role})`}
							</li>
						))
					) : (
						<li>Required attestation template has not been set for this act.</li>
					)}
				</ul>
			)}
			<Button type="button" size="sm" onClick={() => setEditorOpen(true)}>
				Set attestation template
			</Button>
			{editorDialog}
		</div>
	)
}
