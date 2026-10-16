"use client"

import * as React from "react"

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
	className?: string
}) {
	const [editorOpen, setEditorOpen] = React.useState(false)
	const missing = readiness?.missing ?? []
	const firstMissing = missing[0]
	const act = initialNotarizationType ?? firstMissing?.notarizationType ?? "acknowledgment"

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
		</div>
	)
}
