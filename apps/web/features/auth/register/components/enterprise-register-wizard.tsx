"use client"

import * as React from "react"
import { useForm } from "@tanstack/react-form"
import { toast } from "sonner"

import {
	CreateEnterpriseApplicationSchema,
	ENTERPRISE_APPLICATION_DOCUMENT_LABELS,
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	EnterpriseApplicationCompanyStepSchema,
	EnterpriseApplicationComplianceStepSchema,
	EnterpriseApplicationRepresentativesStepSchema,
	EnterpriseApplicationScopeStepSchema,
	EnterpriseApplicationTrainingStepSchema,
	type CreateEnterpriseApplicationInput,
	type EnterpriseApplicationDocumentType,
	type EnterpriseDeploymentMethod,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"
import { SignupLegalConsent } from "@/features/auth/components/signup-legal-consent"

import {
	clearEnterpriseWizardDraft,
	loadEnterpriseWizardDraft,
	saveEnterpriseWizardDraft,
} from "../lib/enterprise-application-draft"
import { uploadEnterpriseApplicationDocument } from "../lib/upload-enterprise-application-document"
import { EnterpriseDateTimePicker } from "./enterprise-datetime-picker"
import { RegisterAccountTypeBack } from "./register-account-type-chooser"

const STEPS = [
	{ key: "company", label: "Company" },
	{ key: "reps", label: "Contacts" },
	{ key: "scope", label: "Scope" },
	{ key: "training", label: "Training" },
	{ key: "compliance", label: "Sign-off" },
] as const

function EnterpriseFlatStepper({
	currentIndex,
	onStepClick,
}: {
	currentIndex: number
	onStepClick?: (index: number) => void
}) {
	return (
		<nav aria-label="Application progress" className="w-full">
			<ol className="flex w-full items-start">
				{STEPS.map((step, i) => {
					const isComplete = i < currentIndex
					const isCurrent = i === currentIndex
					const isClickable = Boolean(onStepClick) && i <= currentIndex

					return (
						<li key={step.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
							<div className="flex w-full items-center">
								<div
									className={cn(
										"h-px flex-1",
										i === 0
											? "bg-transparent"
											: isComplete || isCurrent
												? "bg-primary/50"
												: "bg-border"
									)}
								/>
								<button
									type="button"
									disabled={!isClickable}
									onClick={() => isClickable && onStepClick?.(i)}
									aria-current={isCurrent ? "step" : undefined}
									className={cn(
										"flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
										isComplete && "bg-primary text-primary-foreground",
										isCurrent && "bg-primary text-primary-foreground",
										!isComplete && !isCurrent && "bg-muted text-muted-foreground",
										isClickable ? "cursor-pointer" : "cursor-default"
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
										i + 1
									)}
								</button>
								<div
									className={cn(
										"h-px flex-1",
										i === STEPS.length - 1
											? "bg-transparent"
											: isComplete
												? "bg-primary/50"
												: "bg-border"
									)}
								/>
							</div>
							<span
								className={cn(
									"max-w-full truncate px-0.5 text-center text-[11px] font-medium",
									isCurrent ? "text-foreground" : "text-muted-foreground"
								)}
							>
								{step.label}
							</span>
						</li>
					)
				})}
			</ol>
		</nav>
	)
}

const DEPLOYMENT_OPTIONS: { value: EnterpriseDeploymentMethod; label: string }[] = [
	{
		value: "web_platform_only",
		label: "NotarioPH Web Platform Access Only (browser dashboard login for teams)",
	},
	{
		value: "api_sandbox_integration",
		label: "API Sandbox / Backend Integration (HR/CRM/ERP)",
	},
	{
		value: "corporate_website",
		label: "Corporate Company website",
	},
]

const IN_HOUSE_OPTIONS = [
	{
		value: "yes_in_house_enps" as const,
		label: "Yes — in-house lawyers will register as internal ENPs",
	},
	{
		value: "no_ondemand_network" as const,
		label: "No — route to the NotarioPH On-Demand ENP Network",
	},
	{
		value: "hybrid_fallback_ondemand" as const,
		label: "Hybrid — use on-demand ENP when in-house lawyers are unavailable",
	},
]

type EnterpriseAppClient = {
	enterpriseApplication: {
		submit: (
			input: CreateEnterpriseApplicationInput
		) => Promise<{ id: string; salesLeadId: number | null }>
	}
}

type FormValues = Omit<CreateEnterpriseApplicationInput, "acceptedTerms"> & {
	acceptedTerms: boolean
}

type TrainingScheduleSubscriptionState = {
	values: Pick<FormValues, "trainingScheduleOption">
}

function emptyDocumentStagingIds(): FormValues["documentStagingIds"] {
	return {
		sec_dti_certificate: "",
		articles_of_incorporation: "",
		mayors_business_permit: "",
		bir_2303: "",
		secretary_certificate: "",
		signatory_government_id: "",
	}
}

function validateEnterpriseTin(value: string): string | undefined {
	const result = EnterpriseApplicationCompanyStepSchema.shape.tin.safeParse(value)
	if (result.success) return undefined
	return result.error.issues[0]?.message ?? "Enter a valid TIN"
}

function validateWhitelistedEmailDomains(value: string): string | undefined {
	const result =
		EnterpriseApplicationCompanyStepSchema.shape.whitelistedEmailDomains.safeParse(value)
	if (result.success) return undefined
	return result.error.issues[0]?.message ?? "Enter a valid corporate email domain"
}

function validateEnterprisePhone(value: string): string | undefined {
	const result =
		EnterpriseApplicationRepresentativesStepSchema.shape.signatoryPhone.safeParse(value)
	if (result.success) return undefined
	return result.error.issues[0]?.message ?? "Enter a valid contact number"
}

/** Keep digits and common phone formatting; strip letters and other junk. */
function sanitizePhoneInput(value: string): string {
	return value.replace(/[^\d+\s\-()]/g, "")
}

function fieldErrorMessage(errors: unknown[]): string | undefined {
	for (const error of errors) {
		if (typeof error === "string" && error.trim()) return error
		if (error && typeof error === "object" && "message" in error) {
			const message = (error as { message?: unknown }).message
			if (typeof message === "string" && message.trim()) return message
		}
	}
	return undefined
}

function defaultValues(draft: ReturnType<typeof loadEnterpriseWizardDraft>): FormValues {
	return {
		registeredCorporateName: draft?.registeredCorporateName ?? "",
		tradeDbaName: draft?.tradeDbaName ?? "",
		secDtiRegistrationNumber: draft?.secDtiRegistrationNumber ?? "",
		tin: draft?.tin ?? "",
		taxRegistrationType: draft?.taxRegistrationType ?? "vat",
		registeredHeadOfficeAddress: draft?.registeredHeadOfficeAddress ?? "",
		primaryCorporateWebsite: draft?.primaryCorporateWebsite ?? "",
		whitelistedEmailDomains: draft?.whitelistedEmailDomains ?? "",
		signatoryFullName: draft?.signatoryFullName ?? "",
		signatoryCorporateTitle: draft?.signatoryCorporateTitle ?? "",
		signatoryEmail: draft?.signatoryEmail ?? "",
		signatoryPhone: draft?.signatoryPhone ?? "",
		signatoryIdTypeAndNumber: draft?.signatoryIdTypeAndNumber ?? "",
		adminFullName: draft?.adminFullName ?? "",
		adminCorporateTitle: draft?.adminCorporateTitle ?? "",
		adminEmail: draft?.adminEmail ?? "",
		adminPhone: draft?.adminPhone ?? "",
		primaryObjective: draft?.primaryObjective ?? "",
		estimatedMonthlyVolume: draft?.estimatedMonthlyVolume ?? "",
		deploymentMethods: draft?.deploymentMethods ?? [],
		inHouseLegalTeamStatus: draft?.inHouseLegalTeamStatus ?? "yes_in_house_enps",
		trainingScheduleOption: draft?.trainingScheduleOption ?? "standard",
		standardSlotTuesday: draft?.standardSlotTuesday ?? false,
		standardSlotThursday: draft?.standardSlotThursday ?? false,
		standardSlotSaturday: draft?.standardSlotSaturday ?? false,
		customSchedule1: draft?.customSchedule1 ?? "",
		customSchedule2: draft?.customSchedule2 ?? "",
		customSchedule3: draft?.customSchedule3 ?? "",
		approximateAttendees: draft?.approximateAttendees ?? "",
		signatureDataUrl: "",
		signatoryPrintedName: draft?.signatoryPrintedName ?? "",
		designatedCorporateTitle: draft?.designatedCorporateTitle ?? "",
		signedAtDate: draft?.signedAtDate ?? new Date().toISOString().slice(0, 10),
		acceptedTerms: false,
		documentStagingIds: {
			...emptyDocumentStagingIds(),
			...draft?.documentStagingIds,
		},
	}
}

function validateStep(stepIndex: number, value: FormValues) {
	const schemas = [
		EnterpriseApplicationCompanyStepSchema,
		EnterpriseApplicationRepresentativesStepSchema,
		EnterpriseApplicationScopeStepSchema,
		EnterpriseApplicationTrainingStepSchema,
		EnterpriseApplicationComplianceStepSchema,
	]
	return schemas[stepIndex]!.safeParse(value)
}

interface EnterpriseRegisterWizardProps {
	onBack: () => void
	className?: string
}

export function EnterpriseRegisterWizard({ onBack, className }: EnterpriseRegisterWizardProps) {
	const draft = React.useMemo(() => loadEnterpriseWizardDraft(), [])
	const [stepIndex, setStepIndex] = React.useState(draft?.stepIndex ?? 0)
	const [hasConsented, setHasConsented] = React.useState(false)
	const [isSubmitting, setIsSubmitting] = React.useState(false)
	const [submitted, setSubmitted] = React.useState(false)
	const [uploadingType, setUploadingType] =
		React.useState<EnterpriseApplicationDocumentType | null>(null)
	const [documentFileNames, setDocumentFileNames] = React.useState<
		Partial<Record<EnterpriseApplicationDocumentType, string>>
	>(draft?.documentFileNames ?? {})
	const signatureRef = React.useRef<EnbSignaturePadHandle | null>(null)

	const inputClassName =
		"bg-muted/40 border-border/80 h-10 shadow-none dark:border-white/15 dark:bg-[#0a1a3d] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-[#5b8dff]/50"
	const labelClassName = "text-foreground/90 text-sm font-medium dark:text-white/85"
	const visibleControlClassName = "border-primary dark:border-primary"

	const form = useForm({
		defaultValues: defaultValues(draft),
		onSubmit: async ({ value }) => {
			const signatureDataUrl = signatureRef.current?.getSignatureDataUrl()
			if (!signatureDataUrl) {
				toast.error("Please draw your signature before submitting.")
				return
			}
			if (!hasConsented) return

			const payload: FormValues = {
				...value,
				signatureDataUrl,
				acceptedTerms: true,
				signatoryPrintedName: value.signatoryPrintedName.trim() || value.signatoryFullName.trim(),
				designatedCorporateTitle:
					value.designatedCorporateTitle.trim() || value.signatoryCorporateTitle.trim(),
			}

			const parsed = CreateEnterpriseApplicationSchema.safeParse(payload)
			if (!parsed.success) {
				toast.error(parsed.error.issues[0]?.message ?? "Please complete all required fields.")
				return
			}

			setIsSubmitting(true)
			try {
				await (orpcClient as unknown as EnterpriseAppClient).enterpriseApplication.submit(
					parsed.data
				)
				clearEnterpriseWizardDraft()
				setSubmitted(true)
				toast.success("Enterprise application received", {
					description: "Our sales team will review your submission and follow up.",
				})
			} catch (error) {
				toast.error(getOrpcMutationErrorMessage(error))
			} finally {
				setIsSubmitting(false)
			}
		},
	})

	React.useEffect(() => {
		const id = window.setInterval(() => {
			const value = form.store.state.values
			saveEnterpriseWizardDraft({
				...value,
				stepIndex,
				documentFileNames,
			})
		}, 1500)
		return () => window.clearInterval(id)
	}, [form.store, stepIndex, documentFileNames])

	async function goNext() {
		const value = form.store.state.values
		const result = validateStep(stepIndex, {
			...value,
			acceptedTerms: hasConsented,
			signatureDataUrl: signatureRef.current?.getSignatureDataUrl() ?? value.signatureDataUrl,
		})
		if (!result.success) {
			toast.error(result.error.issues[0]?.message ?? "Please complete this step.")
			return
		}
		setStepIndex(i => Math.min(i + 1, STEPS.length - 1))
	}

	function goBackStep() {
		if (stepIndex === 0) {
			onBack()
			return
		}
		setStepIndex(i => Math.max(i - 1, 0))
	}

	async function onUploadDocument(
		documentType: EnterpriseApplicationDocumentType,
		file: File | undefined
	) {
		if (!file) return
		setUploadingType(documentType)
		try {
			const uploaded = await uploadEnterpriseApplicationDocument({ documentType, file })
			form.setFieldValue("documentStagingIds", {
				...form.store.state.values.documentStagingIds,
				[documentType]: uploaded.stagingId,
			})
			setDocumentFileNames(prev => ({ ...prev, [documentType]: uploaded.fileName }))
			toast.success(`${ENTERPRISE_APPLICATION_DOCUMENT_LABELS[documentType]} uploaded`)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Upload failed")
		} finally {
			setUploadingType(null)
		}
	}

	if (submitted) {
		return (
			<div
				className={cn("flex flex-col gap-4", className)}
				data-testid="enterprise-register-wizard-success"
			>
				<RegisterAccountTypeBack onBack={onBack} />
				<div className="border-border/80 bg-muted/40 space-y-2 rounded-lg border p-4 dark:border-white/12 dark:bg-white/5">
					<p className="text-foreground text-sm font-semibold">Application received</p>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
						We saved your Enterprise Trial Application and supporting documents. This is not an
						account yet — sales will review and a superadmin will provision your firm after
						approval.
					</p>
				</div>
				<Button type="button" variant="outline" onClick={onBack} className="w-full">
					Back to account types
				</Button>
			</div>
		)
	}

	return (
		<div className={cn("flex flex-col gap-5", className)} data-testid="enterprise-register-wizard">
			<div className="flex flex-col gap-2">
				<RegisterAccountTypeBack onBack={onBack} />
				<p className="text-muted-foreground text-xs leading-relaxed dark:text-white/55">
					Complete the Enterprise Trial Application. Add whitelisted domains only when a corporate
					domain should be allowed for Enterprise administrative layers. Public domains like
					@gmail.com or @yahoo.com do not need to be whitelisted. No password is created here —
					sales and superadmin provision your firm.
				</p>
			</div>

			<EnterpriseFlatStepper
				currentIndex={stepIndex}
				onStepClick={index => {
					if (index <= stepIndex) setStepIndex(index)
				}}
			/>

			<form
				className="flex flex-col gap-5"
				onSubmit={e => {
					e.preventDefault()
					if (stepIndex < STEPS.length - 1) {
						void goNext()
						return
					}
					void form.handleSubmit()
				}}
			>
				<FieldGroup className="gap-4">
					{stepIndex === 0 ? (
						<>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Part I — Company profile & legal identity
							</p>
							<form.Field name="registeredCorporateName">
								{field => (
									<TextField
										field={field}
										label="Registered Corporate Name"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="tradeDbaName">
								{field => (
									<TextField
										field={field}
										label="Trade / DBA Name"
										optional
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="secDtiRegistrationNumber">
								{field => (
									<TextField
										field={field}
										label="SEC/DTI Registration Number"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field
								name="tin"
								validators={{
									onChange: ({ value }) => validateEnterpriseTin(value),
									onBlur: ({ value }) => validateEnterpriseTin(value),
								}}
							>
								{field => {
									const errorMessage = fieldErrorMessage(field.state.meta.errors)
									const showError = Boolean(errorMessage) && field.state.value.length > 0
									return (
										<Field data-invalid={showError || undefined}>
											<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
												<FieldLabel htmlFor={field.name} className={labelClassName}>
													Tax Identification Number (TIN)
												</FieldLabel>
												{showError ? (
													<p
														className="text-destructive text-xs font-medium"
														role="alert"
														aria-live="polite"
													>
														{errorMessage}
													</p>
												) : null}
											</div>
											<Input
												id={field.name}
												name={field.name}
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												className={inputClassName}
												disabled={isSubmitting}
												placeholder="9-digit TIN + branch code"
												aria-invalid={showError || undefined}
											/>
										</Field>
									)
								}}
							</form.Field>
							<form.Field name="taxRegistrationType">
								{field => (
									<Field>
										<FieldLabel className={labelClassName}>Tax registration</FieldLabel>
										<RadioGroup
											value={field.state.value}
											onValueChange={value =>
												field.handleChange(value as FormValues["taxRegistrationType"])
											}
											className="gap-2"
											disabled={isSubmitting}
										>
											<label className="flex items-center gap-2 text-sm">
												<RadioGroupItem value="vat" />
												VAT
											</label>
											<label className="flex items-center gap-2 text-sm">
												<RadioGroupItem value="non_vat" />
												NON-VAT
											</label>
										</RadioGroup>
									</Field>
								)}
							</form.Field>
							<form.Field name="registeredHeadOfficeAddress">
								{field => (
									<AreaField
										field={field}
										label="Registered Head Office Address"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="primaryCorporateWebsite">
								{field => (
									<TextField
										field={field}
										label="Primary Corporate Website"
										optional
										placeholder="https://yourcompany.com"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field
								name="whitelistedEmailDomains"
								validators={{
									onChange: ({ value }) => validateWhitelistedEmailDomains(value),
									onBlur: ({ value }) => validateWhitelistedEmailDomains(value),
								}}
							>
								{field => {
									const errorMessage = fieldErrorMessage(field.state.meta.errors)
									const showError = Boolean(errorMessage) && field.state.value.trim().length > 0
									return (
										<Field data-invalid={showError || undefined}>
											<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
												<FieldLabel htmlFor={field.name} className={labelClassName}>
													Whitelisted Email Domain(s){" "}
													<span className="text-muted-foreground font-normal">(optional)</span>
												</FieldLabel>
												{showError ? (
													<p
														className="text-destructive text-xs font-medium"
														role="alert"
														aria-live="polite"
													>
														{errorMessage}
													</p>
												) : null}
											</div>
											<Input
												id={field.name}
												name={field.name}
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												className={inputClassName}
												disabled={isSubmitting}
												placeholder="@yourcompany.com (only if whitelisting is needed)"
												aria-invalid={showError || undefined}
											/>
											<p className="text-muted-foreground text-[11px] leading-snug">
												Leave blank for public email addresses like @gmail.com or @yahoo.com. If
												provided, use corporate domains only.
											</p>
										</Field>
									)
								}}
							</form.Field>
						</>
					) : null}

					{stepIndex === 1 ? (
						<>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Part II — Designated representatives & administrators
							</p>
							<p className="text-muted-foreground text-xs font-medium">A. Authorized Signatory</p>
							<form.Field name="signatoryFullName">
								{field => (
									<TextField
										field={field}
										label="Full Name"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="signatoryCorporateTitle">
								{field => (
									<TextField
										field={field}
										label="Corporate Title"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="signatoryEmail">
								{field => (
									<TextField
										field={field}
										label="Official Corporate Email"
										type="email"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field
								name="signatoryPhone"
								validators={{
									onChange: ({ value }) => validateEnterprisePhone(value),
									onBlur: ({ value }) => validateEnterprisePhone(value),
								}}
							>
								{field => {
									const errorMessage = fieldErrorMessage(field.state.meta.errors)
									const showError = Boolean(errorMessage) && field.state.value.trim().length > 0
									return (
										<Field data-invalid={showError || undefined}>
											<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
												<FieldLabel htmlFor={field.name} className={labelClassName}>
													Contact Number
												</FieldLabel>
												{showError ? (
													<p
														className="text-destructive text-xs font-medium"
														role="alert"
														aria-live="polite"
													>
														{errorMessage}
													</p>
												) : null}
											</div>
											<Input
												id={field.name}
												name={field.name}
												type="tel"
												inputMode="tel"
												autoComplete="tel"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(sanitizePhoneInput(e.target.value))}
												className={inputClassName}
												disabled={isSubmitting}
												placeholder="09XXXXXXXXX or +639XXXXXXXXX"
												aria-invalid={showError || undefined}
											/>
										</Field>
									)
								}}
							</form.Field>
							<form.Field name="signatoryIdTypeAndNumber">
								{field => (
									<TextField
										field={field}
										label="Presented ID Type & Number"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<p className="text-muted-foreground pt-2 text-xs font-medium">
								B. Primary System Administrator
							</p>
							<form.Field name="adminFullName">
								{field => (
									<TextField
										field={field}
										label="Full Name"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="adminCorporateTitle">
								{field => (
									<TextField
										field={field}
										label="Corporate Title"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="adminEmail">
								{field => (
									<TextField
										field={field}
										label="Official Corporate Email"
										type="email"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field
								name="adminPhone"
								validators={{
									onChange: ({ value }) => validateEnterprisePhone(value),
									onBlur: ({ value }) => validateEnterprisePhone(value),
								}}
							>
								{field => {
									const errorMessage = fieldErrorMessage(field.state.meta.errors)
									const showError = Boolean(errorMessage) && field.state.value.trim().length > 0
									return (
										<Field data-invalid={showError || undefined}>
											<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
												<FieldLabel htmlFor={field.name} className={labelClassName}>
													Contact Number
												</FieldLabel>
												{showError ? (
													<p
														className="text-destructive text-xs font-medium"
														role="alert"
														aria-live="polite"
													>
														{errorMessage}
													</p>
												) : null}
											</div>
											<Input
												id={field.name}
												name={field.name}
												type="tel"
												inputMode="tel"
												autoComplete="tel"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(sanitizePhoneInput(e.target.value))}
												className={inputClassName}
												disabled={isSubmitting}
												placeholder="09XXXXXXXXX or +639XXXXXXXXX"
												aria-invalid={showError || undefined}
											/>
										</Field>
									)
								}}
							</form.Field>
						</>
					) : null}

					{stepIndex === 2 ? (
						<>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Part III — Operational scope & use case
							</p>
							<form.Field name="primaryObjective">
								{field => (
									<AreaField
										field={field}
										label="Primary Objective"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="estimatedMonthlyVolume">
								{field => (
									<TextField
										field={field}
										label="Estimated Monthly Transaction Volume"
										placeholder="e.g. 50–100 documents"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="deploymentMethods">
								{field => (
									<Field>
										<FieldLabel className={labelClassName}>Deployment Method</FieldLabel>
										<div className="space-y-2">
											{DEPLOYMENT_OPTIONS.map(option => {
												const checked = field.state.value.includes(option.value)
												return (
													<label
														key={option.value}
														className="flex items-start gap-2 text-sm leading-snug"
													>
														<Checkbox
															checked={checked}
															disabled={isSubmitting}
															className={cn("mt-0.5", visibleControlClassName)}
															onCheckedChange={next => {
																const on = next === true
																field.handleChange(
																	on
																		? [...field.state.value, option.value]
																		: field.state.value.filter(
																				(v: EnterpriseDeploymentMethod) => v !== option.value
																			)
																)
															}}
														/>
														<span>{option.label}</span>
													</label>
												)
											})}
										</div>
									</Field>
								)}
							</form.Field>
							<form.Field name="inHouseLegalTeamStatus">
								{field => (
									<Field>
										<FieldLabel className={labelClassName}>In-House Legal Team Status</FieldLabel>
										<RadioGroup
											value={field.state.value}
											onValueChange={value =>
												field.handleChange(value as FormValues["inHouseLegalTeamStatus"])
											}
											className="gap-2"
											disabled={isSubmitting}
										>
											{IN_HOUSE_OPTIONS.map(option => (
												<label
													key={option.value}
													className="flex items-start gap-2 text-sm leading-snug"
												>
													<RadioGroupItem value={option.value} className="mt-0.5" />
													<span>{option.label}</span>
												</label>
											))}
										</RadioGroup>
									</Field>
								)}
							</form.Field>
						</>
					) : null}

					{stepIndex === 3 ? (
						<>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Part IV — Complimentary onboarding & team training
							</p>
							<p className="text-muted-foreground text-xs leading-relaxed">
								NotarioPH by QLegal provides a complimentary 2-hour platform walkthrough for your
								30-day trial evaluation.
							</p>
							<form.Field name="trainingScheduleOption">
								{field => (
									<Field>
										<FieldLabel className={labelClassName}>Schedule option</FieldLabel>
										<RadioGroup
											value={field.state.value}
											onValueChange={value =>
												field.handleChange(value as FormValues["trainingScheduleOption"])
											}
											className="grid gap-2.5 sm:grid-cols-2"
											disabled={isSubmitting}
										>
											{(
												[
													{
														value: "standard" as const,
														title: "Option A — Standard weekly slots",
														description:
															"Pick one or more of the fixed Tuesday, Thursday, or Saturday training windows.",
													},
													{
														value: "custom" as const,
														title: "Option B — Propose custom schedule",
														description:
															"Provide three preferred business date and time options for our onboarding specialists.",
													},
												] as const
											).map(option => {
												const selected = field.state.value === option.value
												return (
													<label
														key={option.value}
														className={cn(
															"flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
															selected
																? "border-primary bg-primary/5 dark:border-primary/70 dark:bg-primary/10"
																: "border-border/80 hover:bg-muted/50 dark:border-white/15 dark:hover:bg-white/[0.04]"
														)}
													>
														<RadioGroupItem
															value={option.value}
															className={cn("mt-0.5", visibleControlClassName)}
														/>
														<span className="min-w-0 flex-1 space-y-0.5">
															<span className="text-foreground block text-sm leading-snug font-medium">
																{option.title}
															</span>
															<span className="text-muted-foreground block text-xs leading-relaxed">
																{option.description}
															</span>
														</span>
													</label>
												)
											})}
										</RadioGroup>
									</Field>
								)}
							</form.Field>
							<form.Subscribe>
								{(state: TrainingScheduleSubscriptionState) =>
									state.values.trainingScheduleOption === "standard" ? (
										<div className="space-y-2">
											<form.Field name="standardSlotTuesday">
												{field => (
													<label className="flex items-center gap-2 text-sm">
														<Checkbox
															checked={field.state.value}
															disabled={isSubmitting}
															className={visibleControlClassName}
															onCheckedChange={next => field.handleChange(next === true)}
														/>
														Tuesday 10:00 AM – 11:00 AM PHT
													</label>
												)}
											</form.Field>
											<form.Field name="standardSlotThursday">
												{field => (
													<label className="flex items-center gap-2 text-sm">
														<Checkbox
															checked={field.state.value}
															disabled={isSubmitting}
															className={visibleControlClassName}
															onCheckedChange={next => field.handleChange(next === true)}
														/>
														Thursday 2:00 PM – 3:00 PM PHT
													</label>
												)}
											</form.Field>
											<form.Field name="standardSlotSaturday">
												{field => (
													<label className="flex items-center gap-2 text-sm">
														<Checkbox
															checked={field.state.value}
															disabled={isSubmitting}
															className={visibleControlClassName}
															onCheckedChange={next => field.handleChange(next === true)}
														/>
														Saturday 1:00 PM – 3:00 PM PHT
													</label>
												)}
											</form.Field>
										</div>
									) : (
										<div className="space-y-4">
											{(
												[
													["customSchedule1", "Preferred Date & Time 1"],
													["customSchedule2", "Preferred Date & Time 2"],
													["customSchedule3", "Preferred Date & Time 3"],
												] as const
											).map(([name, label]) => (
												<form.Field key={name} name={name}>
													{field => (
														<Field>
															<FieldLabel htmlFor={field.name} className={labelClassName}>
																{label}
															</FieldLabel>
															<EnterpriseDateTimePicker
																id={field.name}
																value={field.state.value}
																onChange={next => field.handleChange(next)}
																disabled={isSubmitting}
																placeholder="Select date & time (PHT)"
															/>
														</Field>
													)}
												</form.Field>
											))}
										</div>
									)
								}
							</form.Subscribe>
							<form.Field name="approximateAttendees">
								{field => (
									<TextField
										field={field}
										label="Approximate Number of Attendees"
										placeholder="e.g. 5–10 team members"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
						</>
					) : null}

					{stepIndex === 4 ? (
						<>
							<p className="text-foreground text-sm font-semibold tracking-tight">
								Part V — Compliance acknowledgment & sign-off
							</p>
							<div className="border-border/70 bg-muted/30 space-y-2 rounded-lg border p-3 text-xs leading-relaxed dark:border-white/10 dark:bg-white/5">
								<p>
									By submitting, the Enterprise acknowledges the 30-day Free Trial limitations,
									compliance with Supreme Court Rules on Electronic Notarization [A.M. No.
									24-02-14-SC] and the Data Privacy Act of 2012, and sole liability for authenticity
									of entities, signatures, and user profiles in its workspace.
								</p>
							</div>

							<p className="text-muted-foreground text-xs font-medium">
								Mandatory document checklist (PDF)
							</p>
							{ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map(
								(type: EnterpriseApplicationDocumentType) => {
									const uploadedName = documentFileNames[type]
									const isUploading = uploadingType === type
									const inputId = `enterprise-doc-${type}`
									return (
										<div key={type} className="space-y-1.5">
											<FieldLabel htmlFor={inputId} className={labelClassName}>
												{ENTERPRISE_APPLICATION_DOCUMENT_LABELS[type]}
											</FieldLabel>
											{uploadedName ? (
												<div className="border-primary/30 bg-primary/5 flex items-center gap-3 rounded-lg border px-3 py-2.5">
													<div className="min-w-0 flex-1">
														<p className="text-foreground truncate text-sm font-medium">
															{uploadedName}
														</p>
														<p className="text-muted-foreground text-xs">PDF uploaded</p>
													</div>
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={isSubmitting || isUploading}
														className="shrink-0"
														onClick={() => {
															document.getElementById(inputId)?.click()
														}}
													>
														{isUploading ? "Uploading…" : "Replace"}
													</Button>
												</div>
											) : (
												<label
													htmlFor={inputId}
													className={cn(
														"border-border/80 bg-muted/40 hover:bg-muted/60 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-2.5 transition-colors dark:border-white/15 dark:bg-[#0a1a3d]",
														(isSubmitting || isUploading) && "pointer-events-none opacity-60"
													)}
												>
													<span className="text-muted-foreground text-sm">
														{isUploading ? "Uploading PDF…" : "Choose PDF file"}
													</span>
													<span className="text-primary text-xs font-medium">Browse</span>
												</label>
											)}
											<input
												id={inputId}
												type="file"
												accept="application/pdf,.pdf"
												disabled={isSubmitting || isUploading}
												className="sr-only"
												onChange={e => {
													void onUploadDocument(type, e.target.files?.[0])
													e.target.value = ""
												}}
											/>
										</div>
									)
								}
							)}

							<form.Field name="signatoryPrintedName">
								{field => (
									<TextField
										field={field}
										label="Printed Name of Authorized Signatory"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="designatedCorporateTitle">
								{field => (
									<TextField
										field={field}
										label="Designated Corporate Title"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>
							<form.Field name="signedAtDate">
								{field => (
									<TextField
										field={field}
										label="Date"
										type="date"
										className={inputClassName}
										labelClassName={labelClassName}
										disabled={isSubmitting}
									/>
								)}
							</form.Field>

							<EnbSignaturePad
								ref={signatureRef}
								disabled={isSubmitting}
								layoutKey={stepIndex}
								padHeight={120}
							/>

							<form.Field name="acceptedTerms">
								{field => (
									<SignupLegalConsent
										idPrefix="enterprise-register-wizard"
										consented={hasConsented}
										onConsentChange={next => {
											setHasConsented(next)
											field.handleChange(next)
										}}
										disabled={isSubmitting}
										actionLabel="submit this application"
									/>
								)}
							</form.Field>
						</>
					) : null}

					<div className="flex gap-3 pt-2">
						<Button
							type="button"
							variant="outline"
							className="flex-1"
							disabled={isSubmitting}
							onClick={goBackStep}
						>
							{stepIndex === 0 ? "Back" : "Previous"}
						</Button>
						{stepIndex < STEPS.length - 1 ? (
							<Button type="submit" className="flex-1" disabled={isSubmitting}>
								Next
							</Button>
						) : (
							<Button
								type="submit"
								className="flex-1"
								disabled={isSubmitting || !hasConsented || uploadingType !== null}
								data-testid="enterprise-register-wizard-submit"
							>
								{isSubmitting ? "Submitting…" : "Submit application"}
							</Button>
						)}
					</div>
				</FieldGroup>
			</form>
		</div>
	)
}

function TextField({
	field,
	label,
	optional,
	type = "text",
	placeholder,
	className,
	labelClassName,
	disabled,
}: {
	field: {
		name: string
		state: { value: string; meta: { isTouched: boolean; isValid: boolean; errors: unknown[] } }
		handleBlur: () => void
		handleChange: (value: string) => void
	}
	label: string
	optional?: boolean
	type?: string
	placeholder?: string
	className: string
	labelClassName: string
	disabled?: boolean
}) {
	const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
	return (
		<Field data-invalid={isInvalid || undefined}>
			<FieldLabel htmlFor={field.name} className={labelClassName}>
				{label}
				{optional ? <span className="text-muted-foreground font-normal"> (optional)</span> : null}
			</FieldLabel>
			<Input
				id={field.name}
				name={field.name}
				type={type}
				value={field.state.value}
				onBlur={field.handleBlur}
				onChange={e => field.handleChange(e.target.value)}
				className={className}
				disabled={disabled}
				placeholder={placeholder}
				aria-invalid={isInvalid || undefined}
			/>
			{isInvalid ? (
				<FieldError errors={field.state.meta.errors as ({ message?: string } | undefined)[]} />
			) : null}
		</Field>
	)
}

function AreaField({
	field,
	label,
	className,
	labelClassName,
	disabled,
}: {
	field: {
		name: string
		state: { value: string; meta: { isTouched: boolean; isValid: boolean; errors: unknown[] } }
		handleBlur: () => void
		handleChange: (value: string) => void
	}
	label: string
	className: string
	labelClassName: string
	disabled?: boolean
}) {
	const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
	return (
		<Field data-invalid={isInvalid || undefined}>
			<FieldLabel htmlFor={field.name} className={labelClassName}>
				{label}
			</FieldLabel>
			<Textarea
				id={field.name}
				name={field.name}
				value={field.state.value}
				onBlur={field.handleBlur}
				onChange={e => field.handleChange(e.target.value)}
				className={cn(className, "min-h-20 py-2")}
				disabled={disabled}
				aria-invalid={isInvalid || undefined}
			/>
			{isInvalid ? (
				<FieldError errors={field.state.meta.errors as ({ message?: string } | undefined)[]} />
			) : null}
		</Field>
	)
}
