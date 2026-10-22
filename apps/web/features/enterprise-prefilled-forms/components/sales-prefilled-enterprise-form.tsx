"use client"

import * as React from "react"
import { Copy01Icon, Link04Icon, RefreshIcon, Unlink01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	PreparedEnterpriseFormValuesSchema,
	type EnterprisePreparedEditableFieldKey,
	type EnterprisePreparedFieldKey,
	type PreparedEnterpriseFormManagement,
	type PreparedEnterpriseFormValues,
} from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useCreateEnterprisePrefilledFormDraftMutation,
	useCreateEnterprisePrefilledFormLinkMutation,
	useEnterprisePrefilledFormByConversationQuery,
	useEnterprisePrefilledFormByIdQuery,
	useEnterprisePrefilledFormBySalesLeadQuery,
	useRevokeEnterprisePrefilledFormLinkMutation,
	useUpdateEnterprisePrefilledFormDraftMutation,
} from "@/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks"
import {
	defaultEditablePreparedEnterpriseFields,
	ENTERPRISE_PREPARED_FORM_FIELDS,
	ENTERPRISE_SALES_PREPARED_FORM_GROUPS,
	isEnterprisePreparedEditableField,
	isEnterprisePreparedFieldRequired,
	missingLockedRequiredPreparedEnterpriseFields,
} from "@/features/enterprise-prefilled-forms/lib/enterprise-form-fields"

type DraftValues = Partial<Record<EnterprisePreparedFieldKey, unknown>>
type FieldValidationErrors = Partial<Record<EnterprisePreparedFieldKey, string>>
type PreparedLink = PreparedEnterpriseFormManagement["links"][number]
type PreparedFormStep = (typeof ENTERPRISE_SALES_PREPARED_FORM_GROUPS)[number] | "Customer link"

const PREPARED_FORM_STEPS = [
	...ENTERPRISE_SALES_PREPARED_FORM_GROUPS,
	"Customer link",
] as const satisfies readonly PreparedFormStep[]

interface SalesPrefilledEnterpriseFormProps {
	salesLeadId?: number
	conversationId?: string
	preparedFormId?: string
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error ? error.message : fallback
}

function formatDateTime(value: Date | string): string {
	return new Date(value).toLocaleString()
}

function latestLink(links: PreparedLink[]): PreparedLink | null {
	return (
		[...links].sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
		)[0] ?? null
	)
}

function stringValue(value: unknown): string {
	if (value === null || value === undefined) return ""
	if (typeof value === "string") return value
	if (typeof value === "boolean") return value ? "true" : "false"
	if (Array.isArray(value)) return value.join(", ")
	return String(value)
}

function valuesForApi(values: DraftValues): PreparedEnterpriseFormValues {
	const next: Record<string, unknown> = {}
	for (const field of ENTERPRISE_PREPARED_FORM_FIELDS) {
		const value = values[field.key]
		if (value === "" || value === undefined) continue
		next[field.key] = value
	}
	return next as PreparedEnterpriseFormValues
}

function toggleArrayValue(current: unknown, value: string, checked: boolean): string[] {
	const values = Array.isArray(current) ? current.map(String) : []
	const set = new Set(values)
	if (checked) {
		set.add(value)
	} else {
		set.delete(value)
	}
	return [...set]
}

function isDraftDirty(
	values: DraftValues,
	savedValues: DraftValues,
	editableFieldKeys: readonly EnterprisePreparedEditableFieldKey[],
	form: PreparedEnterpriseFormManagement | null
): boolean {
	if (!form) return true
	return (
		JSON.stringify(valuesForApi(values)) !== JSON.stringify(valuesForApi(savedValues)) ||
		JSON.stringify(editableFieldKeys) !== JSON.stringify(form.editableFieldKeys)
	)
}

function linkStatusVariant(
	status: PreparedLink["status"]
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "active":
			return "default"
		case "submitted":
			return "secondary"
		case "revoked":
			return "destructive"
		case "expired":
			return "outline"
		default:
			return "outline"
	}
}

function validationErrorsForValues(values: DraftValues): FieldValidationErrors {
	const result = PreparedEnterpriseFormValuesSchema.safeParse(valuesForApi(values))
	if (result.success) return {}

	const fieldKeys = new Set(ENTERPRISE_PREPARED_FORM_FIELDS.map(field => field.key))
	const errors: FieldValidationErrors = {}
	for (const issue of result.error.issues) {
		const [fieldKey] = issue.path
		if (typeof fieldKey !== "string" || !fieldKeys.has(fieldKey as EnterprisePreparedFieldKey)) {
			continue
		}
		const key = fieldKey as EnterprisePreparedFieldKey
		errors[key] ??= issue.message
	}
	return errors
}

function PreparedFormStepper({
	currentIndex,
	onStepClick,
}: {
	currentIndex: number
	onStepClick: (index: number) => void
}) {
	return (
		<nav aria-label="Prepared enterprise form progress" className="w-full">
			<ol className="flex w-full items-start">
				{PREPARED_FORM_STEPS.map((step, index) => {
					const isComplete = index < currentIndex
					const isCurrent = index === currentIndex
					return (
						<li key={step} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
							<div className="flex w-full items-center">
								<div
									className={cn(
										"h-px flex-1",
										index === 0
											? "bg-transparent"
											: isComplete || isCurrent
												? "bg-primary/50"
												: "bg-border"
									)}
								/>
								<button
									type="button"
									aria-label={step}
									aria-current={isCurrent ? "step" : undefined}
									onClick={() => onStepClick(index)}
									className={cn(
										"flex size-7 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold tabular-nums",
										isComplete || isCurrent
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground"
									)}
								>
									{isComplete ? (
										<svg
											className="size-3.5"
											fill="none"
											viewBox="0 0 24 24"
											strokeWidth={2.5}
											stroke="currentColor"
											aria-hidden
										>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												d="M4.5 12.75l6 6 9-13.5"
											/>
										</svg>
									) : (
										index + 1
									)}
								</button>
								<div
									className={cn(
										"h-px flex-1",
										index === PREPARED_FORM_STEPS.length - 1
											? "bg-transparent"
											: isComplete
												? "bg-primary/50"
												: "bg-border"
									)}
								/>
							</div>
							<span
								className={cn(
									"max-w-full truncate px-0.5 text-center text-[0.6875rem] font-medium",
									isCurrent ? "text-foreground" : "text-muted-foreground"
								)}
							>
								{step}
							</span>
						</li>
					)
				})}
			</ol>
		</nav>
	)
}

export function SalesPrefilledEnterpriseForm({
	salesLeadId,
	conversationId,
	preparedFormId,
}: SalesPrefilledEnterpriseFormProps) {
	const hasFormContext = Boolean(salesLeadId || conversationId || preparedFormId)
	const leadFormQuery = useEnterprisePrefilledFormBySalesLeadQuery(salesLeadId ?? null)
	const conversationFormQuery = useEnterprisePrefilledFormByConversationQuery(
		conversationId ?? null
	)
	const preparedFormQuery = useEnterprisePrefilledFormByIdQuery(preparedFormId ?? null)
	const formQuery = preparedFormId
		? preparedFormQuery
		: conversationId
			? conversationFormQuery
			: leadFormQuery
	const createDraft = useCreateEnterprisePrefilledFormDraftMutation()
	const updateDraft = useUpdateEnterprisePrefilledFormDraftMutation()
	const createLink = useCreateEnterprisePrefilledFormLinkMutation()
	const revokeLink = useRevokeEnterprisePrefilledFormLinkMutation()
	const [values, setValues] = React.useState<DraftValues>({})
	const [savedValues, setSavedValues] = React.useState<DraftValues>({})
	const [editableFieldKeys, setEditableFieldKeys] = React.useState<
		EnterprisePreparedEditableFieldKey[]
	>(defaultEditablePreparedEnterpriseFields)
	const [generatedUrl, setGeneratedUrl] = React.useState<string | null>(null)
	const [localError, setLocalError] = React.useState<string | null>(null)
	const [fieldErrors, setFieldErrors] = React.useState<FieldValidationErrors>({})
	const [stepIndex, setStepIndex] = React.useState(0)
	const [localForm, setLocalForm] = React.useState<PreparedEnterpriseFormManagement | null>(null)
	const hydratedFormId = React.useRef<string | null>(null)

	React.useEffect(() => {
		const form = formQuery.data
		if (!form || hydratedFormId.current === form.id) return
		hydratedFormId.current = form.id
		setLocalForm(null)
		setValues(form.values as DraftValues)
		setSavedValues(form.values as DraftValues)
		setEditableFieldKeys(form.editableFieldKeys)
		setGeneratedUrl(null)
		setLocalError(null)
		setFieldErrors({})
	}, [formQuery.data])

	const form = localForm ?? formQuery.data ?? null
	const link = form ? latestLink(form.links) : null
	const dirty = isDraftDirty(values, savedValues, editableFieldKeys, form)
	const activeStep = PREPARED_FORM_STEPS[stepIndex] ?? PREPARED_FORM_STEPS[0]
	const activeFields =
		activeStep === "Customer link"
			? []
			: ENTERPRISE_PREPARED_FORM_FIELDS.filter(field => field.group === activeStep)
	const isBusy =
		createDraft.isPending || updateDraft.isPending || createLink.isPending || revokeLink.isPending

	function setFieldValue(key: EnterprisePreparedFieldKey, value: unknown) {
		setValues(current => {
			const nextValues = { ...current, [key]: value }
			const nextFieldError = validationErrorsForValues(nextValues)[key]
			setFieldErrors(currentErrors => {
				if (!nextFieldError && !currentErrors[key]) return currentErrors
				return { ...currentErrors, [key]: nextFieldError }
			})
			return nextValues
		})
	}

	/** Checkbox is "Customer can't edit": checked → lock (remove from editable set). */
	function toggleCustomerCantEdit(key: EnterprisePreparedFieldKey, locked: boolean) {
		if (!isEnterprisePreparedEditableField(key)) return
		setEditableFieldKeys(current => {
			const set = new Set(current)
			if (locked) {
				set.delete(key)
			} else {
				set.add(key)
			}
			return ENTERPRISE_PREPARED_FORM_FIELDS.map(field => field.key).filter(
				(fieldKey): fieldKey is EnterprisePreparedEditableFieldKey =>
					isEnterprisePreparedEditableField(fieldKey) && set.has(fieldKey)
			)
		})
	}

	function validateDraftValues(): boolean {
		const errors = validationErrorsForValues(values)
		setFieldErrors(errors)
		const firstInvalidField = ENTERPRISE_PREPARED_FORM_FIELDS.find(field => errors[field.key])
		if (!firstInvalidField) {
			setLocalError(null)
			return true
		}

		const firstInvalidStep = PREPARED_FORM_STEPS.findIndex(step => step === firstInvalidField.group)
		if (firstInvalidStep >= 0) setStepIndex(firstInvalidStep)
		setLocalError("Fix the highlighted fields before saving or generating a customer link.")
		return false
	}

	async function saveDraft(): Promise<PreparedEnterpriseFormManagement> {
		setLocalError(null)
		const inputValues = valuesForApi(values)
		try {
			const saved = form
				? await updateDraft.mutateAsync({
						id: form.id,
						values: inputValues,
						editableFieldKeys,
					})
				: await createDraft.mutateAsync({
						...(conversationId ? { conversationId } : salesLeadId ? { salesLeadId } : {}),
						values: inputValues,
						editableFieldKeys,
					})
			hydratedFormId.current = saved.id
			setLocalForm(saved)
			setSavedValues(saved.values as DraftValues)
			setValues(saved.values as DraftValues)
			setEditableFieldKeys(saved.editableFieldKeys)
			toast.success("Prepared enterprise form saved")
			return saved
		} catch (error) {
			setLocalError(errorMessage(error, "Could not save prepared enterprise form."))
			throw error
		}
	}

	function validateBeforeLink() {
		const missingLockedFields = missingLockedRequiredPreparedEnterpriseFields(
			values,
			editableFieldKeys
		)
		if (missingLockedFields.length > 0) {
			setLocalError(
				`Before generating a link, fill these locked required fields or uncheck "Customer can't edit" on them: ${missingLockedFields.join(", ")}.`
			)
			return false
		}
		setLocalError(null)
		return true
	}

	async function handleSave() {
		if (!validateDraftValues()) return
		try {
			await saveDraft()
		} catch {
			// Local error state is set in saveDraft.
		}
	}

	async function handleCreateLink() {
		if (!validateDraftValues()) return
		if (!validateBeforeLink()) return
		try {
			const saved = form && !dirty ? form : await saveDraft()
			const result = await createLink.mutateAsync({ id: saved.id })
			setGeneratedUrl(result.url)
			toast.success("Customer link generated")
		} catch (error) {
			setLocalError(errorMessage(error, "Could not generate customer link."))
		}
	}

	async function handleRevokeLink() {
		if (!form || !link || link.status !== "active") return
		try {
			setLocalError(null)
			await revokeLink.mutateAsync({ id: form.id, linkId: link.id })
			setGeneratedUrl(null)
			toast.success("Customer link revoked")
		} catch (error) {
			setLocalError(errorMessage(error, "Could not revoke customer link."))
		}
	}

	async function handleCopyLink() {
		if (!generatedUrl) return
		await navigator.clipboard.writeText(generatedUrl)
		toast.success("Link copied")
	}

	function goPreviousStep() {
		setStepIndex(current => Math.max(0, current - 1))
	}

	function goNextStep() {
		setStepIndex(current => Math.min(PREPARED_FORM_STEPS.length - 1, current + 1))
	}

	if (hasFormContext && formQuery.isPending) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Prepare enterprise form</CardTitle>
				</CardHeader>
				<CardContent>
					<Skeleton className="h-48 w-full" />
				</CardContent>
			</Card>
		)
	}

	if (hasFormContext && formQuery.isError) {
		return (
			<Alert variant="destructive">
				<AlertDescription>
					{errorMessage(formQuery.error, "Could not load prepared enterprise form.")}
				</AlertDescription>
			</Alert>
		)
	}

	return (
		<Card>
			<CardHeader className="space-y-2">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">Prepare enterprise form</CardTitle>
						<p className="text-muted-foreground text-sm leading-relaxed">
							Prefill verified business values, choose what the customer may correct, then copy the
							one-time generated link for your existing sales channel.
						</p>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant={form?.status === "submitted" ? "secondary" : "outline"}>
							{form?.status ?? "not started"}
						</Badge>
						{link ? <Badge variant={linkStatusVariant(link.status)}>{link.status}</Badge> : null}
					</div>
				</div>
				{link ? (
					<p className="text-muted-foreground text-xs">
						Last generated {formatDateTime(link.createdAt)}
						{link.status === "active" ? ` · expires ${formatDateTime(link.expiresAt)}` : ""}
					</p>
				) : null}
			</CardHeader>
			<CardContent className="space-y-5">
				{localError ? (
					<Alert variant="destructive">
						<AlertDescription>{localError}</AlertDescription>
					</Alert>
				) : null}

				<PreparedFormStepper currentIndex={stepIndex} onStepClick={setStepIndex} />

				{activeStep !== "Customer link" ? (
					<section>
						<div className="grid gap-4 md:grid-cols-2">
							{activeFields.map(field => (
								<fieldset
									key={field.key}
									data-testid={`enterprise-field-${field.key}`}
									className={cn("space-y-2", field.input === "textarea" && "md:col-span-2")}
								>
									<div className="flex flex-wrap items-start justify-between gap-3">
										<div className="min-w-0 space-y-1">
											<Label
												htmlFor={`enterprise-${field.key}`}
												className="inline-flex flex-wrap items-center gap-1.5"
											>
												{field.label}
												{isEnterprisePreparedFieldRequired(field.key) ? null : (
													<span className="text-muted-foreground text-xs font-normal">
														Optional
													</span>
												)}
												{fieldErrors[field.key] ? (
													<span className="text-destructive text-xs font-normal" role="alert">
														{fieldErrors[field.key]}
													</span>
												) : null}
											</Label>
											{field.description ? (
												<p className="text-muted-foreground text-xs leading-relaxed">
													{field.description}
												</p>
											) : null}
										</div>
										{field.permanentlyLocked ? (
											<Badge
												variant="secondary"
												className="shrink-0"
												title="Verified from authorized-signatory documentation."
											>
												Permanently locked
											</Badge>
										) : (
											<label className="flex shrink-0 items-center gap-2 text-xs">
												<Checkbox
													checked={
														!editableFieldKeys.includes(
															field.key as EnterprisePreparedEditableFieldKey
														)
													}
													onCheckedChange={checked =>
														toggleCustomerCantEdit(field.key, checked === true)
													}
												/>
												Customer can&apos;t edit
											</label>
										)}
									</div>
									<FieldControl
										id={`enterprise-${field.key}`}
										field={field}
										value={values[field.key]}
										error={fieldErrors[field.key]}
										onChange={value => setFieldValue(field.key, value)}
									/>
								</fieldset>
							))}
						</div>
					</section>
				) : (
					<div className="space-y-3 rounded-md border p-3">
						<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
							<div>
								<p className="text-sm font-semibold">Customer link</p>
								<p className="text-muted-foreground text-xs leading-relaxed">
									Generate a secure one-time application link for your existing sales channel. No
									email is sent automatically.
								</p>
							</div>
							<div className="flex flex-wrap gap-2">
								<Button
									type="button"
									disabled={isBusy || form?.status === "submitted"}
									onClick={() => void handleCreateLink()}
								>
									<HugeiconsIcon
										icon={link ? RefreshIcon : Link04Icon}
										className="size-4"
										strokeWidth={2}
									/>
									{link ? "Generate replacement link" : "Generate link"}
								</Button>
								{link?.status === "active" ? (
									<Button
										type="button"
										variant="outline"
										disabled={isBusy}
										onClick={() => void handleRevokeLink()}
									>
										<HugeiconsIcon icon={Unlink01Icon} className="size-4" strokeWidth={2} />
										Revoke link
									</Button>
								) : null}
							</div>
						</div>
						{generatedUrl ? (
							<div className="flex flex-col gap-2 sm:flex-row">
								<Input readOnly value={generatedUrl} aria-label="Generated customer link" />
								<Button type="button" variant="outline" onClick={() => void handleCopyLink()}>
									<HugeiconsIcon icon={Copy01Icon} className="size-4" strokeWidth={2} />
									Copy link
								</Button>
							</div>
						) : link ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								For security, the raw customer URL is only shown immediately after generation.
								Generate a replacement link if sales needs a fresh copy.
							</p>
						) : null}
					</div>
				)}

				<div className="flex flex-wrap justify-between gap-2 border-t pt-4">
					<Button
						type="button"
						variant="outline"
						disabled={stepIndex === 0 || isBusy}
						onClick={goPreviousStep}
					>
						Previous
					</Button>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={isBusy}
							onClick={() => void handleSave()}
						>
							Save draft
						</Button>
						<Button
							type="button"
							disabled={stepIndex === PREPARED_FORM_STEPS.length - 1 || isBusy}
							onClick={goNextStep}
						>
							Next
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}

function FieldControl({
	id,
	field,
	value,
	error,
	onChange,
}: {
	id: string
	field: (typeof ENTERPRISE_PREPARED_FORM_FIELDS)[number]
	value: unknown
	error?: string
	onChange: (value: unknown) => void
}) {
	if (field.input === "textarea") {
		return (
			<Textarea
				id={id}
				value={stringValue(value)}
				aria-invalid={Boolean(error)}
				onChange={event => onChange(event.target.value)}
				className="min-h-24"
			/>
		)
	}

	if (field.input === "select") {
		return (
			<Select
				value={stringValue(value)}
				onValueChange={next => onChange(next === "true" ? true : next === "false" ? false : next)}
			>
				<SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error)}>
					<SelectValue>Select value</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{field.options?.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		)
	}

	if (field.input === "checkboxes") {
		return (
			<div className="space-y-2">
				{field.options?.map(option => (
					<label key={option.value} className="flex items-center gap-2 text-sm">
						<Checkbox
							checked={Array.isArray(value) && value.map(String).includes(option.value)}
							onCheckedChange={checked =>
								onChange(toggleArrayValue(value, option.value, checked === true))
							}
						/>
						{option.label}
					</label>
				))}
			</div>
		)
	}

	return (
		<Input
			id={id}
			value={stringValue(value)}
			aria-invalid={Boolean(error)}
			onChange={event => onChange(event.target.value)}
		/>
	)
}
