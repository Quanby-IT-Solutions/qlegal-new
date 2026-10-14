"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	notarialActAttestationHeading,
	notarialAttestationTextFor,
	type IenAttestationRole,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
	type NotarialAttestationSigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	asAttestationTemplateList,
	useIenAttestationTemplatesQuery,
	useResetIenAttestationTemplateMutation,
	useUpsertIenAttestationTemplateMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	ATTESTATION_ACT_SETUP_LABELS,
	ATTESTATION_ROLE_SETUP_LABELS,
	attestationTemplateDefaultContent,
	findAttestationTemplate,
	type AttestationTemplateKey,
} from "@/features/appointments/lib/attestation-template-readiness"
import { IEN_ATTESTATION_CHECKBOX_LABEL } from "@/features/appointments/lib/ien-attestation-texts"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"

const ROLE_OPTIONS: IenAttestationRole[] = ["enp", "principal", "witness"]
const SIGNING_OPTIONS: NotarialAttestationSigningMode[] = ["live", "pre_signed"]

const SIGNING_MODE_LABELS: Record<NotarialAttestationSigningMode, string> = {
	live: "Live signing",
	pre_signed: "Pre-signed document",
}

const SIGNING_MODE_DESCRIPTIONS: Record<NotarialAttestationSigningMode, string> = {
	live: "The signer applies their signature during the notarial session.",
	pre_signed: "The signer confirms a signature already applied before the session.",
}

const ROLE_DESCRIPTIONS: Record<IenAttestationRole, string> = {
	enp: "Statement shown to the Electronic Notary Public.",
	principal: "Statement shown to the principal signer.",
	witness: "Statement shown to a witness when the act requires one.",
}

function seedForKey(
	templates: ReturnType<typeof asAttestationTemplateList>["templates"],
	key: AttestationTemplateKey
): { content: string; defaultContent: string } {
	const row = findAttestationTemplate(templates, key)
	const systemDefault =
		notarialAttestationTextFor({
			notarizationType: key.notarizationType,
			sessionMode: key.sessionMode,
			role: key.role,
			signingMode: key.signingMode,
		}) ?? ""
	return {
		content: row?.content ?? systemDefault,
		defaultContent: attestationTemplateDefaultContent(row) || systemDefault,
	}
}

export function AttestationTemplateEditorDialog({
	open,
	onOpenChange,
	initialNotarizationType = "acknowledgment",
	initialRole = "enp",
	initialSessionMode = "remote",
	initialSigningMode = "live",
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	initialNotarizationType?: NotarialAttestationActType
	initialRole?: IenAttestationRole
	initialSessionMode?: NotarialAttestationSessionMode
	initialSigningMode?: NotarialAttestationSigningMode
}) {
	const templatesQ = useIenAttestationTemplatesQuery({ enabled: open })
	const upsert = useUpsertIenAttestationTemplateMutation()
	const reset = useResetIenAttestationTemplateMutation()
	const templates = asAttestationTemplateList(templatesQ.data).templates

	const [notarizationType, setNotarizationType] =
		React.useState<NotarialAttestationActType>(initialNotarizationType)
	const [role, setRole] = React.useState<IenAttestationRole>(initialRole)
	const [sessionMode, setSessionMode] =
		React.useState<NotarialAttestationSessionMode>(initialSessionMode)
	const [signingMode, setSigningMode] =
		React.useState<NotarialAttestationSigningMode>(initialSigningMode)
	const [content, setContent] = React.useState("")
	const [defaultContent, setDefaultContent] = React.useState("")

	const key = React.useMemo<AttestationTemplateKey>(
		() => ({ notarizationType, role, sessionMode, signingMode }),
		[notarizationType, role, sessionMode, signingMode]
	)

	React.useEffect(() => {
		if (!open) return
		setNotarizationType(initialNotarizationType)
		setRole(initialRole)
		setSessionMode(initialSessionMode)
		setSigningMode(initialSigningMode)
	}, [initialNotarizationType, initialRole, initialSessionMode, initialSigningMode, open])

	React.useEffect(() => {
		if (!open) return
		const seeded = seedForKey(templates, key)
		setContent(seeded.content)
		setDefaultContent(seeded.defaultContent)
	}, [key, open, templates])

	const busy = upsert.isPending || reset.isPending
	const sessionLabel = SESSION_MODE_LABELS[sessionMode]
	const actLabel = ATTESTATION_ACT_SETUP_LABELS[notarizationType]
	const previewHeading = notarialActAttestationHeading({ notarizationType, role })

	async function onSave() {
		const next = content.trim()
		if (!next) {
			toast.error("Enter attestation template before saving.")
			return
		}
		try {
			await upsert.mutateAsync({ ...key, content: next })
			toast.success("Attestation template saved.")
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save attestation template."))
		}
	}

	async function onReset() {
		try {
			const result = await reset.mutateAsync(key)
			const next = result.content?.trim() || defaultContent
			setContent(next)
			toast.success("Restored the system default text.")
		} catch (e) {
			setContent(defaultContent)
			toast.error(getOrpcMutationErrorMessage(e, "Could not reset attestation template."))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(90vh,46rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				<div className="min-w-0 flex-1 overflow-y-auto px-4 pt-4">
					<DialogHeader>
						<div className="space-y-2">
							<div className="flex flex-wrap items-center gap-2">
								<Badge variant="secondary">{sessionLabel}</Badge>
								<Badge variant="outline">{SIGNING_MODE_LABELS[signingMode]}</Badge>
								<Badge variant="outline">{ATTESTATION_ROLE_SETUP_LABELS[role]}</Badge>
							</div>
							<DialogTitle>{actLabel} attestation template</DialogTitle>
						</div>
						<DialogDescription>
							Editing the checkbox statement for {actLabel.toLowerCase()} in a{" "}
							{sessionLabel.toLowerCase()} notarization.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4 py-4">
						<div className="space-y-2">
							<Label className="text-xs">Who sees this statement</Label>
							<RadioGroup
								value={role}
								onValueChange={v => setRole(v as IenAttestationRole)}
								className="grid gap-2 sm:grid-cols-3"
							>
								{ROLE_OPTIONS.map(opt => (
									<Label
										key={opt}
										className={cn(
											"border-border bg-card hover:bg-muted/40 flex min-h-24 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
											role === opt && "border-primary bg-primary/5"
										)}
									>
										<RadioGroupItem value={opt} className="mt-0.5" />
										<span className="min-w-0 space-y-1">
											<span className="block text-sm font-semibold">
												{ATTESTATION_ROLE_SETUP_LABELS[opt]}
											</span>
											<span className="text-muted-foreground block text-xs leading-relaxed">
												{ROLE_DESCRIPTIONS[opt]}
											</span>
										</span>
									</Label>
								))}
							</RadioGroup>
						</div>

						<div className="space-y-2">
							<Label className="text-xs">Signing mode</Label>
							<RadioGroup
								value={signingMode}
								onValueChange={v => setSigningMode(v as NotarialAttestationSigningMode)}
								className="grid gap-2 sm:grid-cols-2"
							>
								{SIGNING_OPTIONS.map(opt => (
									<Label
										key={opt}
										className={cn(
											"border-border bg-card hover:bg-muted/40 flex min-h-24 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
											signingMode === opt && "border-primary bg-primary/5"
										)}
									>
										<RadioGroupItem value={opt} className="mt-0.5" />
										<span className="min-w-0 space-y-1">
											<span className="block text-sm font-semibold">
												{SIGNING_MODE_LABELS[opt]}
											</span>
											<span className="text-muted-foreground block text-xs leading-relaxed">
												{SIGNING_MODE_DESCRIPTIONS[opt]}
											</span>
										</span>
									</Label>
								))}
							</RadioGroup>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="attestation-template-content">Statement text</Label>
							<Textarea
								id="attestation-template-content"
								value={content}
								onChange={e => setContent(e.target.value)}
								rows={8}
								disabled={busy}
								placeholder="Enter the statement the signer will confirm."
							/>
						</div>

						<div className="space-y-1.5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-xs font-medium">Preview</p>
								<Badge variant="outline">Preview only</Badge>
							</div>
							<div className="border-border bg-muted/20 space-y-3 rounded-lg border p-3">
								<div className="space-y-1">
									<p className="text-sm font-medium">{previewHeading}</p>
									<p className="text-muted-foreground text-xs">
										{ATTESTATION_ROLE_SETUP_LABELS[role]} · {sessionLabel} ·{" "}
										{SIGNING_MODE_LABELS[signingMode]}
									</p>
								</div>
								<div className="bg-background max-h-32 overflow-y-auto rounded-md border px-3 py-2">
									<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
										{content || "The attestation statement preview will appear here."}
									</p>
								</div>
								<div className="border-border bg-muted/30 flex items-start gap-2.5 rounded-lg border p-2.5">
									<span
										aria-hidden
										className="border-muted-foreground/30 bg-background mt-0.5 size-5 shrink-0 rounded-sm border"
									/>
									<div className="min-w-0">
										<p className="text-sm leading-snug font-medium">
											{IEN_ATTESTATION_CHECKBOX_LABEL}
										</p>
										<p className="text-muted-foreground mt-0.5 text-xs">
											This is a static preview. The live checkbox appears during signing.
										</p>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>

				<DialogFooter className="mx-0 mb-0 min-h-16 w-full shrink-0 items-stretch px-4 py-3 sm:flex-row sm:items-center sm:justify-end">
					<Button
						type="button"
						variant="outline"
						className="sm:mr-auto"
						disabled={busy}
						onClick={() => void onReset()}
					>
						{reset.isPending ? "Resetting…" : "Reset to default"}
					</Button>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button type="button" disabled={busy} onClick={() => void onSave()}>
						{upsert.isPending ? "Saving…" : "Save"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
