"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	type AttestationPrincipalCapacity,
	type AttestationSignerCount,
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	asAttestationTemplateList,
	useIenAttestationTemplatesQuery,
	useResetIenAttestationTemplateMutation,
	useUpsertIenAttestationTemplateMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	customPlaceholderFromName,
	customPlaceholderFromToken,
	DEFAULT_CUSTOM_ATTESTATION_PLACEHOLDERS,
	PREFILLED_ATTESTATION_PLACEHOLDERS,
	removeAttestationPlaceholder,
	tokensInAttestationContent,
	type AttestationPlaceholder,
} from "@/features/appointments/lib/attestation-placeholders"
import {
	ATTESTATION_ACT_SETUP_LABELS,
	ATTESTATION_ROLE_SETUP_LABELS,
	attestationTemplateDefaultContent,
	findAttestationTemplate,
	type AttestationTemplateKey,
} from "@/features/appointments/lib/attestation-template-readiness"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"

const ROLE_OPTIONS: IenAttestationRole[] = ["enp", "principal", "witness"]
const SIGNING_OPTIONS: NotarialAttestationSigningMode[] = ["live", "pre_signed"]
const SIGNER_COUNT_OPTIONS: AttestationSignerCount[] = ["individual", "multiple"]
const PRINCIPAL_CAPACITY_OPTIONS: AttestationPrincipalCapacity[] = ["individual", "representative"]

const SIGNING_MODE_LABELS: Record<NotarialAttestationSigningMode, string> = {
	live: "Live signing",
	pre_signed: "Pre-signed document",
}

const SIGNING_MODE_DESCRIPTIONS: Record<NotarialAttestationSigningMode, string> = {
	live: "The signer applies their signature during the notarial session.",
	pre_signed: "The signer confirms a signature already applied before the session.",
}

const SIGNER_COUNT_LABELS: Record<AttestationSignerCount, string> = {
	individual: "1 signer",
	multiple: "Multiple signers",
}

const PRINCIPAL_CAPACITY_LABELS: Record<AttestationPrincipalCapacity, string> = {
	individual: "Individual capacity",
	representative: "Representative capacity",
}

const ROLE_DESCRIPTIONS: Record<IenAttestationRole, string> = {
	enp: "Statement shown to the Electronic Notary Public.",
	principal: "Statement shown to the principal signer.",
	witness: "Statement shown to a witness when the act requires one.",
}

function placeholdersMatch(
	current: readonly AttestationPlaceholder[],
	next: readonly AttestationPlaceholder[]
) {
	if (current.length !== next.length) return false
	for (let index = 0; index < current.length; index += 1) {
		const left = current[index]
		const right = next[index]
		if (!left || !right) return false
		if (
			left.key !== right.key ||
			left.token !== right.token ||
			left.label !== right.label ||
			left.kind !== right.kind
		) {
			return false
		}
	}
	return true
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
			signerCount: key.signerCount,
			principalCapacity: key.principalCapacity,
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
	initialSignerCount = "individual",
	initialPrincipalCapacity = "individual",
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	initialNotarizationType?: NotarialAttestationActType
	initialRole?: IenAttestationRole
	initialSessionMode?: NotarialAttestationSessionMode
	initialSigningMode?: NotarialAttestationSigningMode
	initialSignerCount?: AttestationSignerCount
	initialPrincipalCapacity?: AttestationPrincipalCapacity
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
	const [signerCount, setSignerCount] = React.useState<AttestationSignerCount>(initialSignerCount)
	const [principalCapacity, setPrincipalCapacity] =
		React.useState<AttestationPrincipalCapacity>(initialPrincipalCapacity)
	const representativeAllowed = sessionMode === "in_person"
	const [content, setContent] = React.useState("")
	const [defaultContent, setDefaultContent] = React.useState("")
	const [customPlaceholders, setCustomPlaceholders] = React.useState<AttestationPlaceholder[]>(
		DEFAULT_CUSTOM_ATTESTATION_PLACEHOLDERS
	)
	const [newPlaceholderName, setNewPlaceholderName] = React.useState("")
	const contentRef = React.useRef<HTMLDivElement>(null)
	const selectionRef = React.useRef<Range | null>(null)

	const key = React.useMemo<AttestationTemplateKey>(
		() => ({ notarizationType, role, sessionMode, signingMode, signerCount, principalCapacity }),
		[notarizationType, role, sessionMode, signingMode, signerCount, principalCapacity]
	)

	React.useEffect(() => {
		if (!representativeAllowed && principalCapacity !== "individual") {
			setPrincipalCapacity("individual")
		}
	}, [principalCapacity, representativeAllowed])

	React.useEffect(() => {
		if (!open) return
		setNotarizationType(initialNotarizationType)
		setRole(initialRole)
		setSessionMode(initialSessionMode)
		setSigningMode(initialSigningMode)
		setSignerCount(initialSignerCount)
		setPrincipalCapacity(initialPrincipalCapacity)
		setNewPlaceholderName("")
	}, [
		initialNotarizationType,
		initialRole,
		initialSessionMode,
		initialSigningMode,
		initialSignerCount,
		initialPrincipalCapacity,
		open,
	])

	React.useEffect(() => {
		if (!open) return
		const seeded = seedForKey(templates, key)
		setContent(current => (current === seeded.content ? current : seeded.content))
		setDefaultContent(current =>
			current === seeded.defaultContent ? current : seeded.defaultContent
		)
		const knownTokens = new Set([
			...PREFILLED_ATTESTATION_PLACEHOLDERS.map(item => item.token),
			...DEFAULT_CUSTOM_ATTESTATION_PLACEHOLDERS.map(item => item.token),
		])
		const savedCustomPlaceholders = tokensInAttestationContent(seeded.content)
			.filter(token => !knownTokens.has(token))
			.map(customPlaceholderFromToken)
			.filter((item): item is AttestationPlaceholder => item !== null)
		const nextPlaceholders = [
			...DEFAULT_CUSTOM_ATTESTATION_PLACEHOLDERS,
			...savedCustomPlaceholders,
		]
		setCustomPlaceholders(current =>
			placeholdersMatch(current, nextPlaceholders) ? current : nextPlaceholders
		)
	}, [key, open, templates])

	const busy = upsert.isPending || reset.isPending
	const sessionLabel = SESSION_MODE_LABELS[sessionMode]
	const actLabel = ATTESTATION_ACT_SETUP_LABELS[notarizationType]
	function insertPlaceholder(placeholder: AttestationPlaceholder) {
		const editor = contentRef.current
		if (!editor) return
		editor.focus()
		const selection = window.getSelection()
		const currentRange = selectionRef.current
		const range = currentRange?.cloneRange() ?? document.createRange()
		if (!currentRange || !editor.contains(range.commonAncestorContainer)) {
			range.selectNodeContents(editor)
			range.collapse(false)
		}
		range.deleteContents()
		range.insertNode(createPlaceholderChip(placeholder))
		range.collapse(false)
		selection?.removeAllRanges()
		selection?.addRange(range)
		selectionRef.current = range.cloneRange()
		setContent(serializeAttestationEditor(editor))
	}

	function addCustomPlaceholder() {
		const placeholder = customPlaceholderFromName(newPlaceholderName)
		if (!placeholder) return
		if (!customPlaceholders.some(item => item.token === placeholder.token)) {
			setCustomPlaceholders(current => [...current, placeholder])
		}
		setNewPlaceholderName("")
		insertPlaceholder(placeholder)
	}

	function removeCustomPlaceholder(placeholder: AttestationPlaceholder) {
		setCustomPlaceholders(current => current.filter(item => item.token !== placeholder.token))
		setContent(current => removeAttestationPlaceholder(current, placeholder.token))
	}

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
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex max-h-[min(90vh,52rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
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

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label className="text-xs">Signer format</Label>
								<RadioGroup
									value={signerCount}
									onValueChange={value => setSignerCount(value as AttestationSignerCount)}
									className="grid gap-2 sm:grid-cols-2"
								>
									{SIGNER_COUNT_OPTIONS.map(option => (
										<Label
											key={option}
											className={cn(
												"border-border bg-card flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-xs",
												signerCount === option && "border-primary bg-primary/5"
											)}
										>
											<RadioGroupItem value={option} />
											{SIGNER_COUNT_LABELS[option]}
										</Label>
									))}
								</RadioGroup>
							</div>
							<div className="space-y-2">
								<Label className="text-xs">Principal capacity</Label>
								<RadioGroup
									value={principalCapacity}
									onValueChange={value =>
										setPrincipalCapacity(value as AttestationPrincipalCapacity)
									}
									className="grid gap-2 sm:grid-cols-2"
								>
									{PRINCIPAL_CAPACITY_OPTIONS.map(option => {
										const disabled = option === "representative" && !representativeAllowed
										return (
											<Label
												key={option}
												className={cn(
													"border-border bg-card flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-xs",
													disabled && "cursor-not-allowed opacity-50",
													principalCapacity === option && "border-primary bg-primary/5"
												)}
											>
												<RadioGroupItem value={option} disabled={disabled} />
												{PRINCIPAL_CAPACITY_LABELS[option]}
											</Label>
										)
									})}
								</RadioGroup>
								<p className="text-muted-foreground text-[0.6875rem]">
									Representative capacity is available for IEN / in-person sessions only.
								</p>
							</div>
						</div>

						<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
							<div className="min-w-0 space-y-1.5">
								<div className="flex items-center justify-between gap-2">
									<Label htmlFor="attestation-template-content">Statement text</Label>
									<span className="text-muted-foreground text-[0.6875rem]">
										Click a field to insert at cursor
									</span>
								</div>
								<div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[0.6875rem]">
									<span>
										<span className="mr-1 inline-block size-2 rounded-full bg-sky-400 align-middle" />
										Prefilled
									</span>
									<span>
										<span className="mr-1 inline-block size-2 rounded-full bg-amber-400 align-middle" />
										Editable
									</span>
								</div>
								<AttestationRichTextEditor
									ref={contentRef}
									id="attestation-template-content"
									value={content}
									onChange={e => setContent(e.target.value)}
									disabled={busy}
									placeholders={[...PREFILLED_ATTESTATION_PLACEHOLDERS, ...customPlaceholders]}
									onSelectionChange={range => {
										selectionRef.current = range
									}}
								/>
							</div>

							<aside className="border-border bg-muted/20 min-w-0 space-y-4 rounded-lg border p-3">
								<div className="space-y-2">
									<div>
										<p className="text-sm font-semibold">Prefilled fields</p>
										<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">
											Filled automatically from the notarization session.
										</p>
									</div>
									<div className="space-y-2">
										{PREFILLED_ATTESTATION_PLACEHOLDERS.map(placeholder => (
											<PlaceholderButton
												key={placeholder.key}
												placeholder={placeholder}
												onInsert={insertPlaceholder}
											/>
										))}
									</div>
								</div>

								<div className="border-border border-t pt-3">
									<div className="space-y-2">
										<div>
											<p className="text-sm font-semibold">Editable placeholders</p>
											<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">
												Add values that will be requested when preparing the act.
											</p>
										</div>
										<div className="flex gap-2">
											<input
												value={newPlaceholderName}
												onChange={e => setNewPlaceholderName(e.target.value)}
												onKeyDown={e => {
													if (e.key === "Enter") {
														e.preventDefault()
														addCustomPlaceholder()
													}
												}}
												placeholder="e.g. Capacity"
												className="border-input bg-background focus-visible:ring-ring min-w-0 flex-1 rounded-md border px-2.5 py-2 text-xs outline-none focus-visible:ring-2"
											/>
											<Button
												type="button"
												size="sm"
												variant="secondary"
												onClick={addCustomPlaceholder}
												disabled={!newPlaceholderName.trim()}
											>
												Add
											</Button>
										</div>
										<div className="space-y-2">
											{customPlaceholders.map(placeholder => (
												<div key={placeholder.key} className="flex items-center gap-2">
													<PlaceholderButton
														placeholder={placeholder}
														onInsert={insertPlaceholder}
														className="flex-1"
													/>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="text-muted-foreground size-8 shrink-0"
														onClick={() => removeCustomPlaceholder(placeholder)}
														aria-label={`Remove ${placeholder.label}`}
													>
														×
													</Button>
												</div>
											))}
										</div>
									</div>
								</div>
							</aside>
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

function PlaceholderButton({
	placeholder,
	onInsert,
	className,
}: {
	placeholder: AttestationPlaceholder
	onInsert: (placeholder: AttestationPlaceholder) => void
	className?: string
}) {
	return (
		<button
			type="button"
			onClick={() => onInsert(placeholder)}
			className={cn(
				"border-border bg-background hover:bg-muted/60 flex min-w-0 items-start gap-2 rounded-md border p-2 text-left transition-colors",
				className
			)}
		>
			<span className="bg-primary/10 text-primary mt-0.5 size-2 shrink-0 rounded-full" />
			<span className="min-w-0">
				<span className="block truncate text-xs font-medium">{placeholder.label}</span>
				<span className="text-muted-foreground block truncate text-[0.625rem]">
					Click to insert at cursor
				</span>
			</span>
		</button>
	)
}

const TOKEN_PATTERN = /\{\{[A-Z0-9_]+\}\}/g

function escapeEditorText(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
}

function createPlaceholderChip(placeholder: AttestationPlaceholder): HTMLSpanElement {
	const chip = document.createElement("span")
	chip.contentEditable = "false"
	chip.dataset.attestationToken = placeholder.token
	chip.className = placeholderChipClasses(placeholder)
	chip.textContent = placeholder.label
	const remove = document.createElement("button")
	remove.type = "button"
	remove.dataset.attestationRemove = "true"
	remove.className = "ml-0.5 rounded-sm px-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
	remove.setAttribute("aria-label", `Remove ${placeholder.label}`)
	remove.textContent = "×"
	chip.append(remove)
	return chip
}

function placeholderChipClasses(placeholder: AttestationPlaceholder): string {
	return cn(
		"mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 align-baseline text-xs font-medium select-none",
		placeholder.kind === "prefilled"
			? "border-sky-300/60 bg-sky-100 text-sky-800 dark:border-sky-400/40 dark:bg-sky-950/40 dark:text-sky-200"
			: "border-amber-300/60 bg-amber-100 text-amber-800 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200"
	)
}

function editorHtml(value: string, placeholders: AttestationPlaceholder[]): string {
	const byToken = new Map(placeholders.map(placeholder => [placeholder.token, placeholder]))
	const matches = [...value.matchAll(TOKEN_PATTERN)]
	let cursor = 0
	let html = ""
	for (const match of matches) {
		const token = match[0]
		const start = match.index ?? cursor
		const placeholder = byToken.get(token) ?? customPlaceholderFromToken(token)
		html += escapeEditorText(value.slice(cursor, start))
		if (!placeholder) {
			html += escapeEditorText(token)
		} else {
			html += `<span contenteditable="false" data-attestation-token="${token}" class="${placeholderChipClasses(placeholder)}">${escapeEditorText(placeholder.label)}<button type="button" data-attestation-remove="true" class="ml-0.5 rounded-sm px-0.5 opacity-70 hover:bg-black/10 hover:opacity-100" aria-label="Remove ${escapeEditorText(placeholder.label)}">×</button></span>`
		}
		cursor = start + token.length
	}
	return html + escapeEditorText(value.slice(cursor))
}

function serializeAttestationEditor(editor: HTMLDivElement): string {
	let value = ""
	function visit(node: Node) {
		if (node.nodeType === Node.TEXT_NODE) {
			value += node.textContent ?? ""
			return
		}
		if (!(node instanceof HTMLElement)) return
		const token = node.dataset.attestationToken
		if (token) {
			value += token
			return
		}
		node.childNodes.forEach(visit)
	}
	editor.childNodes.forEach(visit)
	return value
}

const AttestationRichTextEditor = React.forwardRef<
	HTMLDivElement,
	{
		id: string
		value: string
		onChange: (event: { target: { value: string } }) => void
		disabled: boolean
		placeholders: AttestationPlaceholder[]
		onSelectionChange: (range: Range) => void
	}
>(function AttestationRichTextEditor(
	{ id, value, onChange, disabled, placeholders, onSelectionChange },
	ref
) {
	const innerRef = React.useRef<HTMLDivElement | null>(null)
	const setRef = React.useCallback(
		(node: HTMLDivElement | null) => {
			innerRef.current = node
			if (typeof ref === "function") ref(node)
			else if (ref) ref.current = node
		},
		[ref]
	)
	const lastValue = React.useRef<string | null>(null)

	React.useLayoutEffect(() => {
		const editor = innerRef.current
		if (!editor || lastValue.current === value) return
		if (document.activeElement !== editor) editor.innerHTML = editorHtml(value, placeholders)
		lastValue.current = value
	}, [placeholders, value])

	function rememberSelection() {
		const editor = innerRef.current
		const selection = window.getSelection()
		if (!editor || !selection?.rangeCount) return
		const range = selection.getRangeAt(0)
		if (!editor.contains(range.commonAncestorContainer)) return
		onSelectionChange(range.cloneRange())
	}

	return (
		<div
			ref={setRef}
			id={id}
			contentEditable={!disabled}
			onInput={event => {
				const next = serializeAttestationEditor(event.currentTarget)
				lastValue.current = next
				onChange({ target: { value: next } })
			}}
			onKeyUp={rememberSelection}
			onMouseUp={rememberSelection}
			onClick={event => {
				if ((event.target as HTMLElement).dataset.attestationRemove) {
					event.preventDefault()
					;(event.target as HTMLElement).closest("[data-attestation-token]")?.remove()
					const editor = innerRef.current
					if (editor) {
						const next = serializeAttestationEditor(editor)
						lastValue.current = next
						onChange({ target: { value: next } })
					}
				}
			}}
			onBlur={rememberSelection}
			className={cn(
				"border-input bg-background focus-visible:ring-ring min-h-72 w-full rounded-md border px-3 py-2 font-mono text-[0.8125rem] leading-relaxed outline-none focus-visible:ring-2",
				disabled && "cursor-not-allowed opacity-50"
			)}
			role="textbox"
			aria-multiline="true"
			data-placeholder="Enter the statement, then place dynamic fields where they belong."
			suppressContentEditableWarning
		/>
	)
})
