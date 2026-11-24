"use client"

import * as React from "react"

import {
	CreateEnterpriseApplicationSchema,
	ENTERPRISE_APPLICATION_DOCUMENT_LABELS,
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	type EnterpriseApplicationDocumentType,
	type EnterprisePreparedEditableFieldKey,
	type EnterprisePreparedFieldKey,
	type PreparedEnterpriseFormValues,
	type PublicPreparedEnterpriseFormResolve,
	type PublicPreparedEnterpriseFormSubmitResult,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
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
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"
import { EnterpriseDateTimePicker } from "@/features/auth/register/components/enterprise-datetime-picker"
import {
	useResolveEnterprisePrefilledFormQuery,
	useSubmitEnterprisePrefilledFormMutation,
	useUploadEnterprisePrefilledFormDocumentMutation,
} from "@/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks"
import {
	ENTERPRISE_PREPARED_FORM_FIELDS,
	ENTERPRISE_PREPARED_FORM_GROUPS,
	type EnterprisePreparedFormField,
} from "@/features/enterprise-prefilled-forms/lib/enterprise-form-fields"

type CustomerValues = Partial<Record<EnterprisePreparedEditableFieldKey, unknown>>
type FieldErrors = Partial<
	Record<EnterprisePreparedEditableFieldKey | "signature" | "terms", string>
>

interface CustomerEnterpriseFormProps {
	token: string
}

const REQUIRED_BUSINESS_KEYS = new Set<EnterprisePreparedFieldKey>([
	"registeredCorporateName",
	"secDtiRegistrationNumber",
	"tin",
	"taxRegistrationType",
	"registeredHeadOfficeAddress",
	"signatoryCorporateTitle",
	"signatoryEmail",
	"signatoryPhone",
	"signatoryIdTypeAndNumber",
	"adminFullName",
	"adminCorporateTitle",
	"adminEmail",
	"adminPhone",
	"primaryObjective",
	"estimatedMonthlyVolume",
	"deploymentMethods",
	"inHouseLegalTeamStatus",
	"trainingScheduleOption",
	"approximateAttendees",
])

const PUBLIC_UPLOAD_ERROR_MESSAGE = "Could not upload this PDF. Please try again."
const PUBLIC_SUBMIT_ERROR_MESSAGE =
	"This link could not be submitted. It may already be used or unavailable."

const INPUT_TYPES_BY_FIELD: Partial<
	Record<EnterprisePreparedFieldKey, React.ComponentProps<"input">["type"]>
> = {
	signatoryEmail: "email",
	adminEmail: "email",
	signatoryPhone: "tel",
	adminPhone: "tel",
	approximateAttendees: "number",
} as const

const STANDARD_TRAINING_SLOTS = [
	{
		key: "standardSlotTuesday",
		value: "tuesday",
		label: "Tuesday",
		time: "10:00 AM - 11:00 AM PHT",
	},
	{
		key: "standardSlotThursday",
		value: "thursday",
		label: "Thursday",
		time: "2:00 PM - 3:00 PM PHT",
	},
	{
		key: "standardSlotSaturday",
		value: "saturday",
		label: "Saturday",
		time: "1:00 PM - 3:00 PM PHT",
	},
] as const satisfies readonly {
	key: "standardSlotTuesday" | "standardSlotThursday" | "standardSlotSaturday"
	value: string
	label: string
	time: string
}[]

const CUSTOM_SCHEDULE_KEYS = [
	"customSchedule1",
	"customSchedule2",
	"customSchedule3",
] as const satisfies readonly EnterprisePreparedEditableFieldKey[]

type CustomerApplicationStep =
	| (typeof ENTERPRISE_PREPARED_FORM_GROUPS)[number]
	| "Documents"
	| "Sign & terms"
	| "Review"

const CUSTOMER_APPLICATION_STEPS = [
	...ENTERPRISE_PREPARED_FORM_GROUPS,
	"Documents",
	"Sign & terms",
	"Review",
] as const satisfies readonly CustomerApplicationStep[]

function stringValue(value: unknown): string {
	if (value === null || value === undefined) return ""
	if (typeof value === "string") return value
	if (typeof value === "boolean") return value ? "true" : "false"
	if (Array.isArray(value)) return value.join(", ")
	return String(value)
}

function hasValue(value: unknown): boolean {
	if (Array.isArray(value)) return value.length > 0
	if (typeof value === "string") return value.trim().length > 0
	if (typeof value === "boolean") return value
	return value !== null && value !== undefined
}

function displayValue(value: unknown): string {
	if (Array.isArray(value)) return value.map(String).join(", ")
	if (typeof value === "boolean") return value ? "Yes" : "No"
	const next = stringValue(value)
	return next.trim() ? next : "Not provided"
}

function toLocalScheduleParts(value: unknown): {
	date: Date | undefined
	dateValue: string
	time: string
} {
	const raw = stringValue(value).trim()
	const match = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/)
	if (!match) return { date: undefined, dateValue: "", time: "" }
	const [, dateValue = "", time = ""] = match
	const date = new Date(`${dateValue}T00:00:00`)
	return { date, dateValue, time }
}

function formatCalendarDate(value: string): string {
	if (!value) return "Select date"
	const date = new Date(`${value}T00:00:00`)
	if (Number.isNaN(date.getTime())) return "Select date"
	return date.toLocaleDateString(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
	})
}

function formatCustomScheduleValue(value: string): string {
	const { dateValue, time } = toLocalScheduleParts(value)
	if (!dateValue || !time) return displayValue(value)
	return `${formatCalendarDate(dateValue)} at ${time} PHT`
}

function formatCustomerDisplayValue(field: EnterprisePreparedFormField, value: unknown): string {
	if (
		field.key === "customSchedule1" ||
		field.key === "customSchedule2" ||
		field.key === "customSchedule3"
	) {
		return formatCustomScheduleValue(stringValue(value))
	}
	return displayValue(value)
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

function customerInitialValues(resolved: PublicPreparedEnterpriseFormResolve): CustomerValues {
	const editable = new Set<EnterprisePreparedFieldKey>(resolved.editableFieldKeys)
	const values: CustomerValues = {}
	for (const field of ENTERPRISE_PREPARED_FORM_FIELDS) {
		if (editable.has(field.key) && field.key !== "signatoryFullName") {
			values[field.key as EnterprisePreparedEditableFieldKey] = resolved.values[field.key]
		}
	}
	return values
}

function fileToBase64(file: File): Promise<string> {
	return file.arrayBuffer().then(buffer => {
		let binary = ""
		for (const byte of new Uint8Array(buffer)) {
			binary += String.fromCharCode(byte)
		}
		return btoa(binary)
	})
}

function publicResolveMessage(): { title: string; body: string } {
	return {
		title: "This link is invalid or unavailable",
		body: `Please check that you opened the latest link from ${brand.shortName} sales.`,
	}
}

function fieldLabel(key: EnterprisePreparedFieldKey): string {
	return ENTERPRISE_PREPARED_FORM_FIELDS.find(field => field.key === key)?.label ?? key
}

function customerStepDescription(step: CustomerApplicationStep): string | null {
	switch (step) {
		case "Training":
			return "Choose how your team wants to schedule the complimentary onboarding walkthrough."
		case "Authorized signatory":
			return "The signatory full name is locked by verified sales documents."
		case "Documents":
			return "Upload any missing mandatory PDF documents before final review."
		case "Sign & terms":
			return "Draw the authorized signatory's signature and accept the required terms."
		case "Review":
			return "Confirm the grouped application details before final submission."
		default:
			return null
	}
}

function validateCustomerValues(
	values: CustomerValues,
	resolved: PublicPreparedEnterpriseFormResolve,
	signatureDataUrl: string | null,
	acceptedTerms: boolean
): FieldErrors {
	const errors: FieldErrors = {}
	const editable = new Set<EnterprisePreparedFieldKey>(resolved.editableFieldKeys)

	for (const key of resolved.editableFieldKeys) {
		if (!REQUIRED_BUSINESS_KEYS.has(key)) continue
		if (!hasValue(values[key])) {
			errors[key] = `${fieldLabel(key)} is required`
		}
	}

	if (editable.has("trainingScheduleOption")) {
		const option = values.trainingScheduleOption
		if (option === "standard") {
			const hasSelectedSlot =
				values.standardSlotTuesday === true ||
				values.standardSlotThursday === true ||
				values.standardSlotSaturday === true
			if (!hasSelectedSlot) {
				errors.standardSlotTuesday = "Select at least one standard weekly slot"
			}
		}
		if (option === "custom") {
			for (const key of ["customSchedule1", "customSchedule2", "customSchedule3"] as const) {
				if (editable.has(key) && !hasValue(values[key])) {
					errors[key] = `${fieldLabel(key)} is required`
				}
			}
		}
	}

	const completeSnapshot = {
		...resolved.values,
		...values,
		signatureDataUrl: signatureDataUrl ?? "",
		signatoryPrintedName: resolved.values.signatoryFullName ?? "",
		designatedCorporateTitle:
			(values.signatoryCorporateTitle as string | undefined) ??
			resolved.values.signatoryCorporateTitle ??
			"",
		signedAtDate: new Date().toISOString().slice(0, 10),
		acceptedTerms: true,
		documentStagingIds: Object.fromEntries(
			ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map(type => [type, "present"])
		),
	}
	const schemaResult = CreateEnterpriseApplicationSchema.safeParse(completeSnapshot)
	if (!schemaResult.success) {
		for (const issue of schemaResult.error.issues) {
			const key = issue.path[0]
			if (
				typeof key === "string" &&
				editable.has(key as EnterprisePreparedFieldKey) &&
				!errors[key as EnterprisePreparedEditableFieldKey]
			) {
				errors[key as EnterprisePreparedEditableFieldKey] = issue.message
			}
		}
	}

	if (!signatureDataUrl) {
		errors.signature = "Draw your electronic signature before submitting."
	}
	if (!acceptedTerms) {
		errors.terms = "Accept the Terms of Use and Privacy Policy to continue."
	}

	return errors
}

function CustomerApplicationStepper({
	currentIndex,
	onStepClick,
}: {
	currentIndex: number
	onStepClick: (index: number) => void
}) {
	return (
		<nav aria-label="Enterprise application progress" className="w-full">
			<ol className="flex w-full items-start">
				{CUSTOMER_APPLICATION_STEPS.map((step, index) => {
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
										index === CUSTOMER_APPLICATION_STEPS.length - 1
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

export function CustomerEnterpriseForm({ token }: CustomerEnterpriseFormProps) {
	const resolveQuery = useResolveEnterprisePrefilledFormQuery(token)
	const submitMutation = useSubmitEnterprisePrefilledFormMutation()
	const uploadMutation = useUploadEnterprisePrefilledFormDocumentMutation()
	const signatureRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const [values, setValues] = React.useState<CustomerValues>({})
	const [acceptedTerms, setAcceptedTerms] = React.useState(false)
	const [reviewedSignatureDataUrl, setReviewedSignatureDataUrl] = React.useState<string | null>(
		null
	)
	const [errors, setErrors] = React.useState<FieldErrors>({})
	const [stepIndex, setStepIndex] = React.useState(0)
	const [submitted, setSubmitted] = React.useState<PublicPreparedEnterpriseFormSubmitResult | null>(
		null
	)
	const [localError, setLocalError] = React.useState<string | null>(null)
	const [uploadingType, setUploadingType] =
		React.useState<EnterpriseApplicationDocumentType | null>(null)
	const [isSubmitting, setIsSubmitting] = React.useState(false)
	const submitStartedRef = React.useRef(false)
	const hydratedSnapshot = React.useRef<PublicPreparedEnterpriseFormResolve | null>(null)

	React.useEffect(() => {
		if (!resolveQuery.data || hydratedSnapshot.current === resolveQuery.data) return
		hydratedSnapshot.current = resolveQuery.data
		setValues(customerInitialValues(resolveQuery.data))
		setErrors({})
		setStepIndex(0)
		setLocalError(null)
		setReviewedSignatureDataUrl(null)
	}, [resolveQuery.data])

	function setFieldValue(key: EnterprisePreparedEditableFieldKey, value: unknown) {
		setValues(current => ({ ...current, [key]: value }))
		setErrors(current => ({ ...current, [key]: undefined }))
		setReviewedSignatureDataUrl(null)
	}

	async function handleUpload(
		documentType: EnterpriseApplicationDocumentType,
		file: File | undefined
	) {
		if (!file) return
		setLocalError(null)
		setUploadingType(documentType)
		try {
			const fileBase64 = await fileToBase64(file)
			await uploadMutation.mutateAsync({
				token,
				documentType,
				fileName: file.name,
				mimeType: "application/pdf",
				sizeBytes: file.size,
				fileBase64,
			})
			await resolveQuery.refetch?.()
		} catch {
			setLocalError(PUBLIC_UPLOAD_ERROR_MESSAGE)
		} finally {
			setUploadingType(null)
		}
	}

	function validateForReview(): boolean {
		if (!resolveQuery.data) return false
		const signatureDataUrl = signatureRef.current?.getSignatureDataUrl() ?? null
		const nextErrors = validateCustomerValues(
			values,
			resolveQuery.data,
			signatureDataUrl,
			acceptedTerms
		)
		setErrors(nextErrors)
		setLocalError(null)
		if (Object.keys(nextErrors).length === 0) {
			setReviewedSignatureDataUrl(signatureDataUrl)
		}
		return Object.keys(nextErrors).length === 0
	}

	function handleReview() {
		if (!validateForReview()) return
		setStepIndex(CUSTOMER_APPLICATION_STEPS.length - 1)
	}

	function goPreviousStep() {
		setStepIndex(current => Math.max(0, current - 1))
	}

	function goNextStep() {
		const nextIndex = Math.min(CUSTOMER_APPLICATION_STEPS.length - 1, stepIndex + 1)
		const nextStep = CUSTOMER_APPLICATION_STEPS[nextIndex]
		if (nextStep === "Review") {
			handleReview()
			return
		}
		setStepIndex(nextIndex)
	}

	function handleStepClick(index: number) {
		const nextStep = CUSTOMER_APPLICATION_STEPS[index]
		if (nextStep === "Review") {
			handleReview()
			return
		}
		setStepIndex(index)
	}

	async function handleSubmit() {
		if (
			!resolveQuery.data ||
			submitted ||
			submitMutation.isPending ||
			isSubmitting ||
			submitStartedRef.current
		) {
			return
		}
		const signatureDataUrl = reviewedSignatureDataUrl
		const nextErrors = validateCustomerValues(
			values,
			resolveQuery.data,
			signatureDataUrl,
			acceptedTerms
		)
		setErrors(nextErrors)
		if (Object.keys(nextErrors).length > 0 || !signatureDataUrl) return

		const formValues: PreparedEnterpriseFormValues & {
			signatureDataUrl: string
			acceptedTerms: true
		} = {
			signatureDataUrl,
			acceptedTerms: true,
		}
		for (const key of resolveQuery.data.editableFieldKeys) {
			const value = values[key]
			if (value === undefined) continue
			formValues[key] = value as never
		}

		try {
			submitStartedRef.current = true
			setIsSubmitting(true)
			setLocalError(null)
			const result = await submitMutation.mutateAsync({ token, formValues })
			setSubmitted(result)
			setValues({})
			setReviewedSignatureDataUrl(null)
			signatureRef.current?.clear()
		} catch {
			submitStartedRef.current = false
			setLocalError(PUBLIC_SUBMIT_ERROR_MESSAGE)
		} finally {
			setIsSubmitting(false)
		}
	}

	if (resolveQuery.isPending) {
		return (
			<main className="mx-auto w-full max-w-5xl px-4 py-10">
				<Card>
					<CardHeader>
						<CardTitle>Enterprise application</CardTitle>
					</CardHeader>
					<CardContent>
						<Skeleton className="h-64 w-full" />
					</CardContent>
				</Card>
			</main>
		)
	}

	if (resolveQuery.isError || !resolveQuery.data) {
		const message = publicResolveMessage()
		return (
			<main className="mx-auto w-full max-w-2xl px-4 py-10">
				<Alert variant="destructive">
					<AlertTitle>{message.title}</AlertTitle>
					<AlertDescription>{message.body}</AlertDescription>
				</Alert>
			</main>
		)
	}

	if (submitted) {
		return (
			<main className="mx-auto w-full max-w-2xl px-4 py-10">
				<Card>
					<CardHeader>
						<CardTitle>Application received</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3 text-sm">
						<p className="text-muted-foreground leading-relaxed">
							{brand.shortName} received your enterprise application. Sales will follow up through
							your existing communication channel.
						</p>
					</CardContent>
				</Card>
			</main>
		)
	}

	const resolved = resolveQuery.data
	const editable = new Set<EnterprisePreparedFieldKey>(resolved.editableFieldKeys)
	const allDocumentsPresent = resolved.documents.every(document => document.present)
	const isBusy =
		isSubmitting || submitMutation.isPending || uploadMutation.isPending || Boolean(uploadingType)
	const activeStep = CUSTOMER_APPLICATION_STEPS[stepIndex] ?? CUSTOMER_APPLICATION_STEPS[0]
	const isReviewStep = activeStep === "Review"
	const activeStepDescription = customerStepDescription(activeStep)

	return (
		<main className="mx-auto w-full max-w-6xl px-4 py-8">
			<Card>
				<CardHeader className="space-y-2">
					<CardTitle>Enterprise application</CardTitle>
					<p className="text-muted-foreground text-sm leading-relaxed">
						Review {brand.shortName} sales&apos; prepared values, complete the editable fields,
						upload any missing PDFs, sign, and submit once.
					</p>
				</CardHeader>
				<CardContent className="space-y-6">
					{localError ? (
						<Alert variant="destructive">
							<AlertDescription>{localError}</AlertDescription>
						</Alert>
					) : null}

					<CustomerApplicationStepper currentIndex={stepIndex} onStepClick={handleStepClick} />

					<section className="space-y-4">
						<div>
							<h2 className="text-lg font-semibold">{activeStep}</h2>
							{activeStepDescription ? (
								<p className="text-muted-foreground text-sm leading-relaxed">
									{activeStepDescription}
								</p>
							) : null}
						</div>

						{activeStep === "Documents" ? (
							<DocumentStatus
								documents={resolved.documents}
								disabled={isBusy}
								uploadingType={uploadingType}
								onUpload={(documentType, file) => void handleUpload(documentType, file)}
							/>
						) : activeStep === "Sign & terms" ? (
							<SignatureAndTermsStep
								acceptedTerms={acceptedTerms}
								disabled={isBusy}
								errors={errors}
								signatureRef={signatureRef}
								onTermsChange={checked => {
									setAcceptedTerms(checked)
									setReviewedSignatureDataUrl(null)
									setErrors(current => ({ ...current, terms: undefined }))
								}}
							/>
						) : isReviewStep ? (
							<ReviewStep
								resolved={resolved}
								values={values}
								onSubmit={() => void handleSubmit()}
								disabled={isBusy}
							/>
						) : (
							<CustomerFormGroupStep
								group={activeStep}
								values={values}
								resolved={resolved}
								editable={editable}
								errors={errors}
								disabled={isBusy}
								onChange={setFieldValue}
							/>
						)}
					</section>

					<div className="flex flex-wrap justify-between gap-2 border-t pt-4">
						<Button
							type="button"
							variant="outline"
							disabled={stepIndex === 0 || isBusy}
							onClick={goPreviousStep}
						>
							Previous
						</Button>
						{isReviewStep ? null : (
							<div className="space-y-1 text-right">
								<Button
									type="button"
									disabled={isBusy || (activeStep === "Documents" && !allDocumentsPresent)}
									onClick={goNextStep}
								>
									Next
								</Button>
								{activeStep === "Documents" && !allDocumentsPresent ? (
									<p className="text-muted-foreground text-xs">
										Upload all missing PDFs before reviewing the application.
									</p>
								) : null}
							</div>
						)}
					</div>
				</CardContent>
			</Card>
		</main>
	)
}

function CustomerFormGroupStep({
	group,
	values,
	resolved,
	editable,
	errors,
	disabled,
	onChange,
}: {
	group: (typeof ENTERPRISE_PREPARED_FORM_GROUPS)[number]
	values: CustomerValues
	resolved: PublicPreparedEnterpriseFormResolve
	editable: Set<EnterprisePreparedFieldKey>
	errors: FieldErrors
	disabled: boolean
	onChange: (key: EnterprisePreparedEditableFieldKey, value: unknown) => void
}) {
	if (group === "Training") {
		return (
			<TrainingScheduleFields
				values={values}
				resolved={resolved}
				editable={editable}
				errors={errors}
				disabled={disabled}
				onChange={onChange}
			/>
		)
	}

	return (
		<div className="grid gap-4 md:grid-cols-2">
			{ENTERPRISE_PREPARED_FORM_FIELDS.filter(field => field.group === group).map(field => {
				const canEdit = editable.has(field.key) && field.key !== "signatoryFullName"
				return (
					<div
						key={field.key}
						data-testid={`customer-field-${field.key}`}
						className={cn(
							"space-y-2 rounded-md border p-3",
							field.input === "textarea" && "md:col-span-2"
						)}
					>
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0 space-y-1">
								<Label htmlFor={`customer-${field.key}`}>{field.label}</Label>
								{field.description ? (
									<p className="text-muted-foreground text-xs leading-relaxed">
										{field.description}
									</p>
								) : null}
							</div>
							<Badge variant={canEdit ? "default" : "secondary"}>
								{canEdit ? "Customer-entered" : "Locked"}
							</Badge>
						</div>
						{canEdit ? (
							<CustomerFieldControl
								id={`customer-${field.key}`}
								field={field}
								value={values[field.key as EnterprisePreparedEditableFieldKey]}
								onChange={value => onChange(field.key as EnterprisePreparedEditableFieldKey, value)}
								disabled={disabled}
							/>
						) : (
							<div className="bg-muted/50 rounded-md border px-3 py-2 text-sm">
								{displayValue(resolved.values[field.key])}
								<p className="text-muted-foreground mt-1 text-xs">
									Locked by verified sales documents.
								</p>
							</div>
						)}
						{errors[field.key as EnterprisePreparedEditableFieldKey] ? (
							<p className="text-destructive text-xs">
								{errors[field.key as EnterprisePreparedEditableFieldKey]}
							</p>
						) : null}
					</div>
				)
			})}
		</div>
	)
}

function SignatureAndTermsStep({
	acceptedTerms,
	disabled,
	errors,
	signatureRef,
	onTermsChange,
}: {
	acceptedTerms: boolean
	disabled: boolean
	errors: FieldErrors
	signatureRef: React.RefObject<EnbSignaturePadHandle | null>
	onTermsChange: (checked: boolean) => void
}) {
	return (
		<div className="space-y-4">
			<EnbSignaturePad ref={signatureRef} disabled={disabled} layoutKey="enterprise-customer" />
			{errors.signature ? <p className="text-destructive text-xs">{errors.signature}</p> : null}
			<label className="flex items-start gap-2 text-sm">
				<Checkbox
					aria-label="Accept Terms of Use and Privacy Policy"
					checked={acceptedTerms}
					disabled={disabled}
					onCheckedChange={checked => onTermsChange(checked === true)}
				/>
				<span>I accept the Terms of Use and Privacy Policy for this enterprise application.</span>
			</label>
			{errors.terms ? <p className="text-destructive text-xs">{errors.terms}</p> : null}
		</div>
	)
}

function CustomerFieldControl({
	id,
	field,
	value,
	onChange,
	disabled,
}: {
	id: string
	field: EnterprisePreparedFormField
	value: unknown
	onChange: (value: unknown) => void
	disabled: boolean
}) {
	if (field.input === "textarea") {
		return (
			<Textarea
				id={id}
				value={stringValue(value)}
				disabled={disabled}
				onChange={event => onChange(event.target.value)}
				className="min-h-24"
			/>
		)
	}

	if (field.input === "select") {
		return (
			<Select
				value={stringValue(value)}
				disabled={disabled}
				onValueChange={next => onChange(next === "true" ? true : next === "false" ? false : next)}
			>
				<SelectTrigger id={id} className="w-full">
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
							disabled={disabled}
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
			type={INPUT_TYPES_BY_FIELD[field.key] ?? "text"}
			min={field.key === "approximateAttendees" ? 1 : undefined}
			inputMode={field.key === "approximateAttendees" ? "numeric" : undefined}
			value={stringValue(value)}
			disabled={disabled}
			onChange={event => onChange(event.target.value)}
		/>
	)
}

function TrainingScheduleFields({
	values,
	resolved,
	editable,
	errors,
	disabled,
	onChange,
}: {
	values: CustomerValues
	resolved: PublicPreparedEnterpriseFormResolve
	editable: Set<EnterprisePreparedFieldKey>
	errors: FieldErrors
	disabled: boolean
	onChange: (key: EnterprisePreparedEditableFieldKey, value: unknown) => void
}) {
	const optionCanEdit = editable.has("trainingScheduleOption")
	const selectedOption = optionCanEdit
		? stringValue(values.trainingScheduleOption)
		: stringValue(resolved.values.trainingScheduleOption)
	function effectiveValue(key: EnterprisePreparedFieldKey): unknown {
		return Object.prototype.hasOwnProperty.call(values, key)
			? values[key as EnterprisePreparedEditableFieldKey]
			: resolved.values[key]
	}
	const selectedStandardSlot = STANDARD_TRAINING_SLOTS.find(
		slot => effectiveValue(slot.key) === true
	)?.value
	const approximateAttendeesCanEdit = editable.has("approximateAttendees")

	function setTrainingOption(value: unknown) {
		const nextValue = stringValue(value)
		if (nextValue !== "standard" && nextValue !== "custom") return
		onChange("trainingScheduleOption", nextValue)
		for (const slot of STANDARD_TRAINING_SLOTS) onChange(slot.key, false)
		for (const key of CUSTOM_SCHEDULE_KEYS) onChange(key, "")
	}

	function setStandardSlot(value: unknown) {
		const nextValue = stringValue(value)
		for (const slot of STANDARD_TRAINING_SLOTS) onChange(slot.key, slot.value === nextValue)
	}

	if (!optionCanEdit) {
		return (
			<div
				data-testid="customer-field-trainingScheduleOption"
				className="space-y-2 rounded-md border p-3"
			>
				<div className="flex items-start justify-between gap-3">
					<Label>Training schedule option</Label>
					<Badge variant="secondary">Locked</Badge>
				</div>
				<div className="bg-muted/50 rounded-md border px-3 py-2 text-sm">
					{displayValue(resolved.values.trainingScheduleOption)}
					<p className="text-muted-foreground mt-1 text-xs">Locked by verified sales documents.</p>
				</div>
			</div>
		)
	}

	return (
		<div className="space-y-4">
			<div data-testid="customer-field-trainingScheduleOption" className="space-y-2">
				<div className="flex items-center justify-center">
					<RadioGroup
						value={selectedOption}
						onValueChange={setTrainingOption}
						disabled={disabled}
						className="mx-auto grid w-full max-w-3xl gap-3 sm:grid-cols-2"
					>
						{[
							{
								value: "standard",
								title: "Standard weekly slots",
								description: "Choose one fixed onboarding window.",
							},
							{
								value: "custom",
								title: "Propose custom schedule",
								description: "Provide three preferred business date/time options.",
							},
						].map(option => {
							const selected = selectedOption === option.value
							return (
								<label
									key={option.value}
									className={cn(
										"flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
										selected
											? "border-primary bg-primary/5 ring-primary/20 ring-2"
											: "border-border hover:bg-muted/50"
									)}
								>
									<RadioGroupItem value={option.value} className="mt-0.5" />
									<span className="min-w-0 flex-1 space-y-1">
										<span className="block text-sm font-medium">{option.title}</span>
										<span className="text-muted-foreground block text-xs leading-relaxed">
											{option.description}
										</span>
									</span>
								</label>
							)
						})}
					</RadioGroup>
				</div>
				{errors.trainingScheduleOption ? (
					<p className="text-destructive text-center text-xs">{errors.trainingScheduleOption}</p>
				) : null}
			</div>

			{selectedOption === "standard" ? (
				<div data-testid="customer-field-standardSlotTuesday" className="space-y-2">
					<Label>Standard training schedule</Label>
					<RadioGroup
						value={selectedStandardSlot ?? ""}
						onValueChange={setStandardSlot}
						disabled={disabled}
						className="grid gap-2 md:grid-cols-3"
					>
						{STANDARD_TRAINING_SLOTS.map(slot => {
							const selected = selectedStandardSlot === slot.value
							return (
								<label
									key={slot.value}
									className={cn(
										"flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
										selected
											? "border-primary bg-primary/5 ring-primary/20 ring-2"
											: "border-border hover:bg-muted/50"
									)}
								>
									<RadioGroupItem value={slot.value} className="mt-0.5" />
									<span className="space-y-0.5">
										<span className="block text-sm font-medium">{slot.label}</span>
										<span className="text-muted-foreground block text-xs">{slot.time}</span>
									</span>
								</label>
							)
						})}
					</RadioGroup>
					{errors.standardSlotTuesday ? (
						<p className="text-destructive text-xs">{errors.standardSlotTuesday}</p>
					) : null}
				</div>
			) : null}

			{selectedOption === "custom" ? (
				<div className="grid gap-4 md:grid-cols-3">
					{CUSTOM_SCHEDULE_KEYS.map((key, index) => (
						<div key={key} data-testid={`customer-field-${key}`} className="space-y-2">
							<Label htmlFor={`customer-${key}`}>Preferred date & time {index + 1}</Label>
							<EnterpriseDateTimePicker
								id={`customer-${key}`}
								value={stringValue(values[key])}
								onChange={next => onChange(key, next)}
								disabled={disabled}
								placeholder="Select date & time (PHT)"
							/>
							{errors[key] ? <p className="text-destructive text-xs">{errors[key]}</p> : null}
						</div>
					))}
				</div>
			) : null}

			{selectedOption ? (
				<div data-testid="customer-field-approximateAttendees" className="space-y-2">
					<div className="flex items-start justify-between gap-3">
						<Label htmlFor="customer-approximateAttendees">Approximate attendees</Label>
						<Badge variant={approximateAttendeesCanEdit ? "default" : "secondary"}>
							{approximateAttendeesCanEdit ? "Customer-entered" : "Locked"}
						</Badge>
					</div>
					{approximateAttendeesCanEdit ? (
						<Input
							id="customer-approximateAttendees"
							type="number"
							min={1}
							inputMode="numeric"
							value={stringValue(values.approximateAttendees)}
							disabled={disabled}
							onChange={event => onChange("approximateAttendees", event.target.value)}
						/>
					) : (
						<div className="bg-muted/50 rounded-md border px-3 py-2 text-sm">
							{displayValue(resolved.values.approximateAttendees)}
							<p className="text-muted-foreground mt-1 text-xs">
								Locked by verified sales documents.
							</p>
						</div>
					)}
					{errors.approximateAttendees ? (
						<p className="text-destructive text-xs">{errors.approximateAttendees}</p>
					) : null}
				</div>
			) : null}
		</div>
	)
}

function DocumentStatus({
	documents,
	disabled,
	uploadingType,
	onUpload,
}: {
	documents: PublicPreparedEnterpriseFormResolve["documents"]
	disabled: boolean
	uploadingType: EnterpriseApplicationDocumentType | null
	onUpload: (documentType: EnterpriseApplicationDocumentType, file: File | undefined) => void
}) {
	return (
		<section className="space-y-4">
			<div>
				<h2 className="text-sm font-semibold">Required PDF documents</h2>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Upload only missing documents. Completed documents stay token-bound to this application.
				</p>
			</div>
			<div className="grid gap-3 md:grid-cols-2">
				{documents.map(document => {
					const label = ENTERPRISE_APPLICATION_DOCUMENT_LABELS[document.documentType]
					const inputId = `customer-doc-${document.documentType}`
					const isUploading = uploadingType === document.documentType
					return (
						<div key={document.documentType} className="space-y-2 rounded-md border p-3">
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="text-sm font-medium">{label}</p>
									<p className="text-muted-foreground truncate text-xs">
										{document.present && document.fileName ? document.fileName : "Missing PDF"}
									</p>
								</div>
								<Badge variant={document.present ? "secondary" : "destructive"}>
									{document.present ? "Received" : "Missing"}
								</Badge>
							</div>
							{document.present ? null : (
								<div>
									<Label htmlFor={inputId} className="sr-only">
										Upload {label}
									</Label>
									<Input
										id={inputId}
										type="file"
										accept="application/pdf,.pdf"
										disabled={disabled || isUploading}
										aria-label={`Upload ${label}`}
										onChange={event => {
											onUpload(document.documentType, event.target.files?.[0])
											event.target.value = ""
										}}
									/>
									<p className="text-muted-foreground mt-1 text-xs">
										{isUploading ? "Uploading PDF..." : "PDF only, up to 8 MB."}
									</p>
								</div>
							)}
						</div>
					)
				})}
			</div>
		</section>
	)
}

function ReviewStep({
	resolved,
	values,
	disabled,
	onSubmit,
}: {
	resolved: PublicPreparedEnterpriseFormResolve
	values: CustomerValues
	disabled: boolean
	onSubmit: () => void
}) {
	const editable = new Set<EnterprisePreparedFieldKey>(resolved.editableFieldKeys)
	function finalValue(field: EnterprisePreparedFormField): unknown {
		if (editable.has(field.key) && field.key !== "signatoryFullName") {
			return values[field.key as EnterprisePreparedEditableFieldKey]
		}
		return resolved.values[field.key]
	}

	return (
		<section className="space-y-5">
			<div>
				<p className="text-muted-foreground text-sm leading-relaxed">
					Review each part of the enterprise application in the same structure as the form. Locked
					values stay unchanged; customer-entered values are submitted as your final updates.
				</p>
			</div>
			<div className="space-y-4">
				{ENTERPRISE_PREPARED_FORM_GROUPS.map(group => (
					<div key={group} className="space-y-3 rounded-xl border p-4">
						<h3 className="text-sm font-semibold">{group}</h3>
						<div className="grid gap-3 md:grid-cols-2">
							{ENTERPRISE_PREPARED_FORM_FIELDS.filter(field => field.group === group).map(field => {
								const isCustomerEntered =
									editable.has(field.key) && field.key !== "signatoryFullName"
								return (
									<div key={field.key} className="bg-muted/30 rounded-md p-3 text-sm">
										<div className="mb-1.5 flex items-start justify-between gap-3">
											<p className="text-muted-foreground text-xs">{field.label}</p>
											<Badge variant={isCustomerEntered ? "default" : "secondary"}>
												{isCustomerEntered ? "Customer-entered" : "Locked"}
											</Badge>
										</div>
										<p className="whitespace-pre-wrap">
											{formatCustomerDisplayValue(field, finalValue(field))}
										</p>
									</div>
								)
							})}
						</div>
					</div>
				))}
				<div className="space-y-3 rounded-xl border p-4">
					<h3 className="text-sm font-semibold">Required PDF documents</h3>
					<div className="grid gap-3 md:grid-cols-2">
						{resolved.documents.map(document => (
							<div key={document.documentType} className="bg-muted/30 rounded-md p-3 text-sm">
								<div className="mb-1.5 flex items-start justify-between gap-3">
									<p className="text-muted-foreground text-xs">
										{ENTERPRISE_APPLICATION_DOCUMENT_LABELS[document.documentType]}
									</p>
									<Badge variant={document.present ? "secondary" : "destructive"}>
										{document.present ? "Received" : "Missing"}
									</Badge>
								</div>
								<p>{document.fileName ?? "Not uploaded"}</p>
							</div>
						))}
					</div>
				</div>
			</div>
			<div className="flex flex-wrap justify-end gap-2">
				<Button type="button" disabled={disabled} onClick={onSubmit}>
					{disabled ? "Submitting..." : "Submit application"}
				</Button>
			</div>
		</section>
	)
}
