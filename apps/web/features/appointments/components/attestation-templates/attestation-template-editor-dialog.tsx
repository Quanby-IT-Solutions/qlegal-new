"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	type IenAttestationRole,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
	type NotarialAttestationSigningMode,
} from "@repo/contracts"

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
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	asAttestationTemplateList,
	useIenAttestationTemplatesQuery,
	useResetIenAttestationTemplateMutation,
	useUpsertIenAttestationTemplateMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import {
	ATTESTATION_ACT_SETUP_LABELS,
	ATTESTATION_ROLE_SETUP_LABELS,
	attestationTemplateDefaultContent,
	findAttestationTemplate,
	type AttestationTemplateKey,
} from "@/features/appointments/lib/attestation-template-readiness"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"

const ACT_OPTIONS: NotarialAttestationActType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"signature_witnessing",
	"copy_certification",
]

const ROLE_OPTIONS: IenAttestationRole[] = ["enp", "principal", "witness"]
const SESSION_OPTIONS: NotarialAttestationSessionMode[] = ["remote", "in_person", "hybrid"]
const SIGNING_OPTIONS: NotarialAttestationSigningMode[] = ["live", "pre_signed"]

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

	async function onSave() {
		const next = content.trim()
		if (!next) {
			toast.error("Enter attestation text before saving.")
			return
		}
		try {
			await upsert.mutateAsync({ ...key, content: next })
			toast.success("Attestation text saved.")
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save attestation text."))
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
			toast.error(getOrpcMutationErrorMessage(e, "Could not reset attestation text."))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<div className="min-w-0 flex-1 overflow-y-auto px-4 pt-4">
					<DialogHeader>
						<DialogTitle>Set attestation text</DialogTitle>
						<DialogDescription>
							Set the checkbox statement for each notarial act before the session. This is setup,
							not a legal review during the meeting.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4 py-4">
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div className="space-y-1">
								<Label className="text-xs">Notarial act</Label>
								<Select
									value={notarizationType}
									onValueChange={v => setNotarizationType(v as NotarialAttestationActType)}
								>
									<SelectTrigger className="w-full min-w-0">
										<span className="truncate text-left">
											{ATTESTATION_ACT_SETUP_LABELS[notarizationType]}
										</span>
									</SelectTrigger>
									<SelectContent>
										{ACT_OPTIONS.map(opt => (
											<SelectItem key={opt} value={opt}>
												{ATTESTATION_ACT_SETUP_LABELS[opt]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="space-y-1">
								<Label className="text-xs">Session</Label>
								<Select
									value={sessionMode}
									onValueChange={v => setSessionMode(v as NotarialAttestationSessionMode)}
								>
									<SelectTrigger className="w-full min-w-0">
										<span className="truncate text-left">{SESSION_MODE_LABELS[sessionMode]}</span>
									</SelectTrigger>
									<SelectContent>
										{SESSION_OPTIONS.map(opt => (
											<SelectItem key={opt} value={opt}>
												{SESSION_MODE_LABELS[opt]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="space-y-2">
							<Label className="text-xs">Role</Label>
							<Tabs value={role} onValueChange={v => setRole(v as IenAttestationRole)}>
								<TabsList className="w-full">
									{ROLE_OPTIONS.map(opt => (
										<TabsTrigger key={opt} value={opt} className="flex-1 text-xs">
											{ATTESTATION_ROLE_SETUP_LABELS[opt]}
										</TabsTrigger>
									))}
								</TabsList>
							</Tabs>
						</div>

						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div className="space-y-1">
								<Label className="text-xs">Signing mode</Label>
								<Select
									value={signingMode}
									onValueChange={v => setSigningMode(v as NotarialAttestationSigningMode)}
								>
									<SelectTrigger className="w-full min-w-0">
										<span className="truncate text-left">
											{signingMode === "pre_signed" ? "Pre-signed" : "Live"}
										</span>
									</SelectTrigger>
									<SelectContent>
										{SIGNING_OPTIONS.map(opt => (
											<SelectItem key={opt} value={opt}>
												{opt === "pre_signed" ? "Pre-signed" : "Live"}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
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
							<p className="text-xs font-medium">Checkbox preview</p>
							<IenAttestationPrompt
								role={role}
								notarizationType={notarizationType}
								attestationText={content}
								acknowledged={false}
								onAcknowledgedChange={() => undefined}
								disabled
								compact
							/>
						</div>
					</div>
				</div>

				<DialogFooter className="shrink-0 flex-wrap gap-2 sm:flex-row sm:justify-end">
					<Button type="button" variant="outline" disabled={busy} onClick={() => void onReset()}>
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
