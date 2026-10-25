"use client"

import * as React from "react"
import Link from "next/link"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	Building06Icon,
	CheckmarkCircle02Icon,
	SecurityCheckIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"

import "@/features/home/landing-brand.css"

import {
	BILLING_PREFERENCES,
	BusinessInformationSchema,
	INDUSTRIES,
	INITIAL_REGISTRATION_VALUES,
	INTEGRATION_NEEDS,
	MONTHLY_VOLUMES,
	NOTARIZATION_MODES,
	REGISTRATION_TYPES,
	RequirementsConsentSchema,
	USE_CASES,
	type EnterpriseRegistrationValues,
} from "../lib/enterprise-registration-form"

type FormErrors = Partial<Record<keyof EnterpriseRegistrationValues, string>>
type TextFieldKey = {
	[K in keyof EnterpriseRegistrationValues]: EnterpriseRegistrationValues[K] extends string
		? K
		: never
}[keyof EnterpriseRegistrationValues]
type Step = 0 | 1 | 2

const STEP_LABELS = ["Business information", "Requirements and consent"] as const
const CONTROL_CLASS = "bg-background h-11 shadow-none"

function RegistrationField({
	name,
	label,
	values,
	errors,
	onChange,
	options,
	multiline = false,
	optional = false,
	...inputProps
}: {
	name: TextFieldKey
	label: string
	values: EnterpriseRegistrationValues
	errors: FormErrors
	onChange: (name: TextFieldKey, value: string) => void
	options?: readonly string[]
	multiline?: boolean
	optional?: boolean
} & Pick<
	React.ComponentProps<"input">,
	"type" | "autoComplete" | "inputMode" | "placeholder" | "maxLength"
>) {
	const error = errors[name]
	const id = `enterprise-${name}`
	const props = {
		id,
		name,
		"value": values[name],
		"required": !optional,
		"aria-invalid": Boolean(error),
		"aria-describedby": error ? `${id}-error` : undefined,
		"onChange": (
			event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
		) => onChange(name, event.target.value),
	}
	return (
		<Field data-invalid={Boolean(error)}>
			<FieldLabel htmlFor={id} className="text-sm font-medium">
				{label}
				{optional ? (
					<span className="text-muted-foreground font-normal"> (optional)</span>
				) : (
					<span aria-hidden className="text-primary">
						{" "}
						*
					</span>
				)}
			</FieldLabel>
			{options ? (
				<NativeSelect {...props} className="w-full [&_select]:h-11">
					<NativeSelectOption value="">
						{name === "industry" ? "Select your industry" : "Select an option"}
					</NativeSelectOption>
					{options.map(option => (
						<NativeSelectOption key={option} value={option}>
							{option}
						</NativeSelectOption>
					))}
				</NativeSelect>
			) : multiline ? (
				<Textarea
					{...props}
					autoComplete={inputProps.autoComplete}
					maxLength={inputProps.maxLength}
					className="bg-background min-h-24 resize-y shadow-none"
				/>
			) : (
				<Input {...props} {...inputProps} className={CONTROL_CLASS} />
			)}
			{error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
		</Field>
	)
}

function ChoiceGroup({
	name,
	label,
	options,
	values,
	error,
	onChange,
}: {
	name: "useCases" | "integrationNeeds"
	label: string
	options: readonly string[]
	values: string[]
	error?: string
	onChange: (values: string[]) => void
}) {
	return (
		<fieldset
			aria-describedby={error ? `enterprise-${name}-error` : undefined}
			className="space-y-3"
		>
			<legend className="text-sm font-medium">
				{label} <span className="text-muted-foreground font-normal">(select all that apply)</span>
			</legend>
			<div className="grid gap-2.5 sm:grid-cols-2">
				{options.map((option, index) => (
					<label
						key={option}
						htmlFor={`enterprise-${name}-${index}`}
						className={cn(
							"border-border bg-background flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-relaxed transition-colors",
							values.includes(option) && "border-primary/60 bg-primary/5"
						)}
					>
						<Checkbox
							id={`enterprise-${name}-${index}`}
							aria-label={option}
							checked={values.includes(option)}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? `enterprise-${name}-error` : undefined}
							onCheckedChange={checked =>
								onChange(checked ? [...values, option] : values.filter(value => value !== option))
							}
							className="mt-0.5"
						/>
						{option}
					</label>
				))}
			</div>
			{error ? <FieldError id={`enterprise-${name}-error`}>{error}</FieldError> : null}
		</fieldset>
	)
}

function SummarySection({
	title,
	children,
	onEdit,
}: {
	title: string
	children: React.ReactNode
	onEdit: () => void
}) {
	return (
		<section className="space-y-4 rounded-2xl border p-5">
			<div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h3 className="font-semibold">{title}</h3>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={onEdit}
					className="h-auto max-w-full py-1.5 text-left whitespace-normal"
				>
					Edit {title.toLowerCase()}
				</Button>
			</div>
			<dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">{children}</dl>
		</section>
	)
}

function SummaryItem({ label, value }: { label: string; value: string | string[] }) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-1 wrap-anywhere whitespace-pre-wrap">
				{Array.isArray(value) ? value.join(", ") : value.trim() || "Not provided"}
			</dd>
		</div>
	)
}

export function EnterpriseRegistrationContent() {
	const [step, setStep] = React.useState<Step>(0)
	const [values, setValues] = React.useState<EnterpriseRegistrationValues>(
		INITIAL_REGISTRATION_VALUES
	)
	const [errors, setErrors] = React.useState<FormErrors>({})
	const [errorFocusVersion, setErrorFocusVersion] = React.useState(0)
	const headingRef = React.useRef<HTMLHeadingElement>(null)
	const formRef = React.useRef<HTMLFormElement>(null)

	React.useEffect(() => {
		headingRef.current?.focus()
	}, [step])
	React.useEffect(() => {
		if (errorFocusVersion)
			formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
	}, [errorFocusVersion])

	function update<K extends keyof EnterpriseRegistrationValues>(
		name: K,
		value: EnterpriseRegistrationValues[K]
	) {
		setValues(current => ({ ...current, [name]: value }))
		setErrors(current => {
			const next = { ...current }
			delete next[name]
			return next
		})
	}

	function navigate(next: Step) {
		setErrors({})
		setStep(next)
	}

	function handleNext(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const result = (step === 0 ? BusinessInformationSchema : RequirementsConsentSchema).safeParse(
			values
		)
		if (!result.success) {
			const nextErrors: FormErrors = {}
			for (const issue of result.error.issues) {
				const name = issue.path[0] as keyof EnterpriseRegistrationValues
				nextErrors[name] ??= issue.message
			}
			setErrors(nextErrors)
			setErrorFocusVersion(current => current + 1)
			return
		}
		navigate(step === 0 ? 1 : 2)
	}

	const fieldProps = { values, errors, onChange: update }
	const consentItems = [
		{
			key: "privacyConsent",
			text: (
				<>
					I have read and agree to the{" "}
					<Link
						href="/privacy-policy"
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary underline underline-offset-4"
					>
						Privacy Policy
					</Link>{" "}
					and{" "}
					<Link
						href="/terms-of-use"
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary underline underline-offset-4"
					>
						Terms of Use
					</Link>
					.
				</>
			),
		},
		{
			key: "authorizedRepresentative",
			text: "I confirm that I am authorized to represent this organization and that the information provided is accurate.",
		},
		{
			key: "reviewAcknowledgment",
			text: "I understand that an enterprise inquiry is subject to review. Review does not mean approval or account activation.",
		},
	] as const

	return (
		<div className="landing-brand min-h-dvh">
			<header className="border-border/70 bg-background border-b">
				<div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
					<NotarioPhLogo variant="header" size="sm" priority />
					<div className="flex items-center gap-5">
						<Link
							href="/"
							className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm"
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
							Back to home
						</Link>
						<QuanbyLegalAttribution className="hidden w-28 sm:inline-block" />
					</div>
				</div>
			</header>
			<main className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.6fr)] lg:gap-10">
				<aside className="relative order-2 flex flex-col overflow-hidden rounded-3xl bg-[var(--brand-navy)] p-6 text-white sm:p-8 lg:order-1 lg:self-start lg:p-9">
					<div
						aria-hidden
						className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full border-[40px] border-white/5"
					/>
					<div className="relative">
						<p className="text-xs font-semibold tracking-[0.16em] text-white/70 uppercase">
							Built for your organization
						</p>
						<h2 className="mt-4 text-3xl leading-tight font-semibold tracking-tight">
							One enterprise.
							<br />A more connected workflow.
						</h2>
						<p className="mt-4 text-sm leading-relaxed text-white/75">
							Bring your teams, documents, and notarization needs together with an enterprise setup
							that fits your operations.
						</p>
					</div>
					<div className="relative mt-8 grid gap-5 sm:grid-cols-3 lg:grid-cols-1">
						{[
							{
								icon: Building06Icon,
								title: "Scalable operations",
								copy: "Support recurring and high-volume document workflows.",
							},
							{
								icon: UserGroupIcon,
								title: "Connected teams",
								copy: "Plan access and integrations around the way your organization works.",
							},
							{
								icon: SecurityCheckIcon,
								title: "Secure workflows",
								copy: "Keep electronic notarization at the center of your business process.",
							},
						].map(item => (
							<div key={item.title} className="flex items-start gap-3">
								<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
									<HugeiconsIcon icon={item.icon} className="size-5" aria-hidden />
								</span>
								<div>
									<h3 className="text-sm font-semibold">{item.title}</h3>
									<p className="mt-1 text-xs leading-relaxed text-white/70">{item.copy}</p>
								</div>
							</div>
						))}
					</div>
					<div className="relative mt-8 border-t border-white/15 pt-6">
						<h3 className="text-sm font-semibold">What happens when submissions open?</h3>
						<p className="mt-2 text-xs leading-relaxed text-white/70">
							Verify your email, have your requirements reviewed, and discuss the appropriate setup
							with our team. Enterprise access is activated separately after approval.
						</p>
					</div>
				</aside>
				<div className="order-1 min-w-0 space-y-7 lg:order-2">
					<div>
						<p className="text-primary text-xs font-semibold tracking-wide">
							{brand.name} | Powered by {brand.operator}
						</p>
						<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
							Enterprise Account Registration
						</h1>
						<p className="text-muted-foreground mt-3 max-w-2xl text-sm leading-relaxed sm:text-base">
							A secure, scalable electronic notarization solution for organizations and high-volume
							transactions.
						</p>
					</div>
					<nav aria-label="Registration progress">
						<ol className="grid grid-cols-2 gap-3">
							{STEP_LABELS.map((label, index) => (
								<li key={label}>
									<button
										type="button"
										onClick={() => navigate(index as Step)}
										disabled={index > step}
										aria-current={step === index ? "step" : undefined}
										className={cn(
											"flex w-full flex-col items-start gap-2 rounded-xl border px-3 py-3 text-left text-sm font-medium disabled:cursor-default sm:flex-row sm:items-center sm:gap-3 sm:px-4",
											step === index
												? "border-primary/50 bg-primary/5 text-primary"
												: "border-border text-muted-foreground"
										)}
									>
										<span
											className={cn(
												"flex size-7 shrink-0 items-center justify-center rounded-full text-xs",
												index <= step ? "bg-primary text-primary-foreground" : "bg-muted"
											)}
										>
											{index + 1}
										</span>
										{label}
									</button>
								</li>
							))}
						</ol>
					</nav>
					<div
						className="border-primary/20 bg-primary/5 rounded-xl border px-4 py-3 text-sm leading-relaxed"
						role="note"
					>
						This is a preview. Your details will not be submitted.
					</div>
					<section className="bg-card rounded-3xl border p-5 shadow-sm sm:p-7">
						<h2
							ref={headingRef}
							tabIndex={-1}
							className="mb-2 text-xl font-semibold tracking-tight outline-none"
						>
							{step === 2 ? "Review your registration preview" : STEP_LABELS[step]}
						</h2>
						{step === 2 ? (
							<div className="mt-5 space-y-5">
								<div className="border-primary/25 bg-primary/5 flex gap-3 rounded-xl border p-4">
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										className="text-primary mt-0.5 size-5 shrink-0"
										aria-hidden
									/>
									<div>
										<h3 className="font-semibold">Your preview is complete</h3>
										<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
											No inquiry has been sent. Email verification and enterprise review will be
											available when submissions open.
										</p>
									</div>
								</div>
								<SummarySection title="Business information" onEdit={() => navigate(0)}>
									<SummaryItem label="Organization" value={values.businessName} />
									<SummaryItem label="Registration type" value={values.registrationType} />
									<SummaryItem label="Industry / sector" value={values.industry} />
									<SummaryItem label="Business address" value={values.businessAddress} />
									<SummaryItem
										label="Country of registration"
										value={values.countryOfRegistration}
									/>
									<SummaryItem label="Business TIN" value={values.businessTin} />
									<SummaryItem label="Company website" value={values.companyWebsite} />
									<SummaryItem
										label="Authorized representative"
										value={`${values.firstName} ${values.lastName}`}
									/>
									<SummaryItem label="Job title / position" value={values.jobTitle} />
									<SummaryItem label="Business email" value={values.businessEmail} />
									<SummaryItem label="Contact number" value={values.contactNumber} />
								</SummarySection>
								<SummarySection title="Requirements and consent" onEdit={() => navigate(1)}>
									<SummaryItem
										label="Estimated monthly volume"
										value={values.estimatedMonthlyVolume}
									/>
									<SummaryItem label="Notarization use cases" value={values.useCases} />
									<SummaryItem label="Preferred mode" value={values.preferredMode} />
									<SummaryItem label="Integration needs" value={values.integrationNeeds} />
									<SummaryItem label="Billing preference" value={values.billingPreference} />
									<SummaryItem label="Additional requirements" value={values.requirementsNotes} />
									<SummaryItem
										label="Confirmations"
										value="Privacy and terms accepted; representative authorization and separate review / activation acknowledged."
									/>
								</SummarySection>
								<p className="text-muted-foreground text-xs leading-relaxed">
									Your entries stay in this page only and will be cleared when you leave or reload.
								</p>
							</div>
						) : (
							<form ref={formRef} noValidate onSubmit={handleNext} className="mt-5 space-y-7">
								{step === 0 ? (
									<>
										<fieldset className="space-y-5">
											<legend className="font-semibold">Organization details</legend>
											<p className="text-muted-foreground text-sm leading-relaxed">
												Tell us about your organization so we can prepare the appropriate enterprise
												setup.
											</p>
											<div className="grid gap-5 sm:grid-cols-2">
												<RegistrationField
													{...fieldProps}
													name="businessName"
													label="Registered business / organization name"
													autoComplete="organization"
													maxLength={255}
												/>
												<RegistrationField
													{...fieldProps}
													name="registrationType"
													label="Business registration type"
													options={REGISTRATION_TYPES}
												/>
												<RegistrationField
													{...fieldProps}
													name="industry"
													label="Industry / sector"
													options={INDUSTRIES}
												/>
												<RegistrationField
													{...fieldProps}
													name="countryOfRegistration"
													label="Country of registration"
													autoComplete="country-name"
													maxLength={255}
												/>
												<div className="sm:col-span-2">
													<RegistrationField
														{...fieldProps}
														name="businessAddress"
														label="Business address"
														multiline
														autoComplete="street-address"
														maxLength={1000}
													/>
												</div>
												<RegistrationField
													{...fieldProps}
													name="businessTin"
													label="Business TIN"
													optional
													maxLength={100}
												/>
												<RegistrationField
													{...fieldProps}
													name="companyWebsite"
													label="Company website"
													optional
													type="url"
													autoComplete="url"
													placeholder="https://example.com"
													maxLength={2000}
												/>
											</div>
										</fieldset>
										<fieldset className="border-border space-y-5 border-t pt-6">
											<legend className="pt-6 font-semibold">Authorized representative</legend>
											<p className="text-muted-foreground text-sm leading-relaxed">
												Provide the details of the person responsible for the enterprise account.
											</p>
											<div className="grid gap-5 sm:grid-cols-2">
												<RegistrationField
													{...fieldProps}
													name="firstName"
													label="First name"
													autoComplete="given-name"
													maxLength={255}
												/>
												<RegistrationField
													{...fieldProps}
													name="lastName"
													label="Last name"
													autoComplete="family-name"
													maxLength={255}
												/>
												<RegistrationField
													{...fieldProps}
													name="jobTitle"
													label="Job title / designation"
													autoComplete="organization-title"
													maxLength={255}
												/>
												<RegistrationField
													{...fieldProps}
													name="businessEmail"
													label="Official business email"
													type="email"
													autoComplete="email"
													maxLength={255}
												/>
												<RegistrationField
													{...fieldProps}
													name="contactNumber"
													label="Contact number"
													type="tel"
													autoComplete="tel"
													placeholder="+63 917 123 4567"
													maxLength={50}
												/>
											</div>
										</fieldset>
									</>
								) : (
									<>
										<p className="text-muted-foreground text-sm leading-relaxed">
											Help us understand how your organization plans to use electronic notarization.
										</p>
										<RegistrationField
											{...fieldProps}
											name="estimatedMonthlyVolume"
											label="Estimated monthly document volume"
											options={MONTHLY_VOLUMES}
										/>
										<ChoiceGroup
											name="useCases"
											label="Intended notarization use cases"
											options={USE_CASES}
											values={values.useCases}
											error={errors.useCases}
											onChange={value => update("useCases", value)}
										/>
										<RegistrationField
											{...fieldProps}
											name="preferredMode"
											label="Preferred notarization mode"
											optional
											options={NOTARIZATION_MODES}
										/>
										<ChoiceGroup
											name="integrationNeeds"
											label="Integration needs"
											options={INTEGRATION_NEEDS}
											values={values.integrationNeeds}
											error={errors.integrationNeeds}
											onChange={value => update("integrationNeeds", value)}
										/>
										<RegistrationField
											{...fieldProps}
											name="billingPreference"
											label="Billing preference"
											options={BILLING_PREFERENCES}
										/>
										<RegistrationField
											{...fieldProps}
											name="requirementsNotes"
											label="Additional requirements"
											multiline
											optional
											maxLength={2000}
										/>
										<p className="bg-muted text-muted-foreground rounded-xl p-4 text-xs leading-relaxed">
											No documents are needed for this preview. Supporting business documents may be
											requested later if needed.
										</p>
										<fieldset className="border-border space-y-4 border-t pt-5">
											<legend className="pt-5 font-semibold">Consent and confirmations</legend>
											{consentItems.map(item => (
												<div key={item.key}>
													<label
														htmlFor={`enterprise-${item.key}`}
														className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed"
													>
														<Checkbox
															id={`enterprise-${item.key}`}
															aria-labelledby={`enterprise-${item.key}-label`}
															checked={values[item.key]}
															onCheckedChange={checked => update(item.key, Boolean(checked))}
															aria-invalid={Boolean(errors[item.key])}
															aria-describedby={
																errors[item.key] ? `enterprise-${item.key}-error` : undefined
															}
															className="mt-1"
														/>
														<span id={`enterprise-${item.key}-label`}>{item.text}</span>
													</label>
													{errors[item.key] ? (
														<FieldError id={`enterprise-${item.key}-error`} className="mt-2 pl-7">
															{errors[item.key]}
														</FieldError>
													) : null}
												</div>
											))}
										</fieldset>
									</>
								)}
								<div className="border-border flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
									{step === 1 ? (
										<Button
											type="button"
											variant="outline"
											onClick={() => navigate(0)}
											className="h-11"
										>
											<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
											Back
										</Button>
									) : (
										<p className="text-muted-foreground text-xs">
											Fields are required unless marked optional.
										</p>
									)}
									<Button type="submit" className="h-11 px-5">
										{step === 0 ? "Continue to requirements" : "Preview registration"}
										<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" aria-hidden />
									</Button>
								</div>
							</form>
						)}
					</section>
				</div>
			</main>
			<footer className="border-border/70 border-t px-5 py-7 text-center">
				<p className="text-sm font-semibold">{brand.name}</p>
				<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
					Electronic notarization for business. Secure workflows. Scalable operations.
				</p>
				<p className="text-muted-foreground mt-2 text-xs">Quanby Solutions, Inc. · {brand.operator}</p>
			</footer>
		</div>
	)
}
