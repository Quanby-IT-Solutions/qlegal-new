"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useForm } from "@tanstack/react-form"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { EnpOnboardingSubOrgSelect } from "@/features/enp-onboarding/components/enp-onboarding-sub-org-select"
import {
	getStoredEnpOnboardingSubOrgId,
	isEnpOnboardingSubOrgLocked,
} from "@/features/enp-onboarding/lib/enp-onboarding-sub-org-cookie"

import {
	AVAILABILITY_OPTIONS,
	CLIENT_COVERAGE_OPTIONS,
	DOCUMENT_OPTIONS,
	ENP_PARTNER_STEPS,
	EnpPartnerNetworkSchema,
	INTEREST_OPTIONS,
	SERVICE_COVERAGE_OPTIONS,
	validateEnpPartnerStep,
	type EnpPartnerNetworkForm,
} from "./enp-partner-network.schema"

interface EnpPartnerApplicationApiClient {
	enpPartnerApplication: {
		submit: (input: EnpPartnerNetworkForm) => Promise<unknown>
	}
}

const fieldClass =
	"border-border bg-background text-foreground placeholder:text-muted-foreground h-11 w-full dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"
const textareaClass =
	"border-border bg-background text-foreground placeholder:text-muted-foreground min-h-24 w-full dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"
const optionCardClass =
	"border-border text-foreground hover:bg-muted/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors dark:border-white/10 dark:hover:bg-white/[0.04] dark:has-[[data-state=checked]]:border-primary/60 dark:has-[[data-state=checked]]:bg-primary/10"
const labelClass = "text-foreground text-sm font-medium leading-snug"
const TOTAL_STEPS = ENP_PARTNER_STEPS.length

const defaultValues: EnpPartnerNetworkForm = {
	subOrgId: "",
	fullName: "",
	commissionName: "",
	dateOfBirth: "",
	mobileNumber: "",
	email: "",
	residentialAddress: "",
	rollNumber: "",
	ibpChapter: "",
	ibpMembershipNo: "",
	ptrNo: "",
	mcleComplianceNo: "",
	lawOffice: "",
	lawOfficeAddress: "",
	yearsInPractice: "",
	commissionedNotary: "no",
	electronicNotaryStatus: "no",
	notarialCommissionNo: "",
	commissionDateIssued: "",
	commissionValidUntil: "",
	affiliatedWithEnf: "no",
	enfName: "",
	enfAccreditation: "",
	hasElectronicSeal: "no",
	serviceCoverage: [],
	availability: [],
	interests: [],
	interestOther: "",
	clientCoverage: [],
	clientCoverageOther: "",
	documents: [],
	documentsOther: "",
	applicantFullName: "",
	signature: "",
	declarationDate: "",
	acceptedDeclaration: false,
}

/** Shared form instance type for field helpers (TanStack Form generics are invariant). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PartnerForm = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PartnerFieldApi = any

type PartnerSubscriptionState = {
	values: Pick<
		EnpPartnerNetworkForm,
		"affiliatedWithEnf" | "interests" | "clientCoverage" | "documents"
	>
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="border-border bg-card space-y-5 rounded-2xl border p-5 shadow-sm sm:p-6">
			<h2 className="text-foreground text-lg font-semibold tracking-tight">{title}</h2>
			{children}
		</section>
	)
}

function TextField({
	label,
	name,
	type = "text",
	form,
}: {
	label: string
	name: keyof EnpPartnerNetworkForm
	type?: string
	form: PartnerForm
}) {
	return (
		<form.Field
			name={name}
			children={(field: PartnerFieldApi) => {
				const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
				return (
					<Field className="gap-1.5">
						<FieldLabel htmlFor={field.name} className={labelClass}>
							{label}
						</FieldLabel>
						{type === "textarea" ? (
							<Textarea
								id={field.name}
								name={field.name}
								value={String(field.state.value ?? "")}
								onBlur={field.handleBlur}
								onChange={e => field.handleChange(e.target.value)}
								className={textareaClass}
								aria-invalid={isInvalid || undefined}
							/>
						) : (
							<Input
								id={field.name}
								name={field.name}
								type={type}
								value={String(field.state.value ?? "")}
								onBlur={field.handleBlur}
								onChange={e => field.handleChange(e.target.value)}
								className={fieldClass}
								aria-invalid={isInvalid || undefined}
							/>
						)}
						{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
					</Field>
				)
			}}
		/>
	)
}

function RadioGroupField({
	label,
	name,
	options,
	form,
}: {
	label: string
	name: keyof EnpPartnerNetworkForm
	options: ReadonlyArray<{ value: string; label: string }>
	form: PartnerForm
}) {
	return (
		<form.Field
			name={name}
			children={(field: PartnerFieldApi) => {
				const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
				return (
					<Field className="gap-2">
						<FieldLabel className={labelClass}>{label}</FieldLabel>
						<div className="flex flex-wrap gap-2.5">
							{options.map(option => (
								<label
									key={option.value}
									className={cn(optionCardClass, "inline-flex items-center gap-2 px-3 py-2")}
								>
									<input
										type="radio"
										name={field.name}
										value={option.value}
										checked={field.state.value === option.value}
										onBlur={field.handleBlur}
										onChange={() => field.handleChange(option.value)}
										className="accent-primary size-4"
									/>
									{option.label}
								</label>
							))}
						</div>
						{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
					</Field>
				)
			}}
		/>
	)
}

function CheckboxGroupField({
	label,
	name,
	options,
	form,
}: {
	label: string
	name: keyof EnpPartnerNetworkForm
	options: ReadonlyArray<{ value: string; label: string }>
	form: PartnerForm
}) {
	return (
		<form.Field
			name={name}
			mode="array"
			children={(field: PartnerFieldApi) => {
				const selected = (field.state.value as string[]) ?? []
				const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
				return (
					<Field className="gap-2">
						<FieldLabel className={labelClass}>{label}</FieldLabel>
						<div className="grid gap-2 sm:grid-cols-2">
							{options.map(option => {
								const checked = selected.includes(option.value)
								return (
									<label key={option.value} className={cn(optionCardClass, "items-start")}>
										<Checkbox
											checked={checked}
											onCheckedChange={next => {
												const on = next === true
												field.handleChange(
													on
														? [...selected, option.value]
														: selected.filter(value => value !== option.value)
												)
											}}
										/>
										<span className="leading-snug">{option.label}</span>
									</label>
								)
							})}
						</div>
						{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
					</Field>
				)
			}}
		/>
	)
}

function StepProgress({ currentStep }: { currentStep: number }) {
	const step = ENP_PARTNER_STEPS[currentStep]!
	const progress = ((currentStep + 1) / TOTAL_STEPS) * 100

	return (
		<div className="border-border bg-card space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5">
			<div className="flex items-center justify-between gap-3">
				<p className="text-foreground text-sm font-semibold">
					Step {currentStep + 1} of {TOTAL_STEPS}
				</p>
				<p className="text-primary text-xs font-semibold tracking-wide uppercase">{step.title}</p>
			</div>
			<div
				className="bg-muted h-2.5 overflow-hidden rounded-full"
				role="progressbar"
				aria-valuemin={1}
				aria-valuemax={TOTAL_STEPS}
				aria-valuenow={currentStep + 1}
				aria-label={`Application progress, step ${currentStep + 1} of ${TOTAL_STEPS}`}
			>
				<div
					className="bg-primary h-full rounded-full transition-[width] duration-300"
					style={{ width: `${progress}%` }}
				/>
			</div>
			<ol className="hidden gap-2 sm:grid sm:grid-cols-4">
				{ENP_PARTNER_STEPS.map((item, index) => {
					const isComplete = index < currentStep
					const isCurrent = index === currentStep
					return (
						<li
							key={item.id}
							className={cn(
								"rounded-lg border px-2.5 py-2 text-center text-xs font-semibold",
								isCurrent
									? "border-primary bg-primary/10 text-primary"
									: isComplete
										? "border-primary/30 bg-primary/5 text-foreground"
										: "border-border bg-muted/40 text-foreground/75"
							)}
						>
							<span className="block tabular-nums">{index + 1}</span>
							<span className="mt-0.5 block truncate">{item.title}</span>
						</li>
					)
				})}
			</ol>
			<p className="text-foreground/80 text-sm leading-relaxed">{step.description}</p>
		</div>
	)
}

function resolveErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) return error.message
	if (error && typeof error === "object") {
		const err = error as { message?: unknown; data?: { message?: unknown } }
		if (typeof err.data?.message === "string" && err.data.message.trim()) {
			return err.data.message
		}
		if (typeof err.message === "string" && err.message.trim()) return err.message
	}
	return "Could not submit your application. Please try again."
}

export function EnpPartnerNetworkContent() {
	const router = useRouter()
	const [submitting, setSubmitting] = React.useState(false)
	const [currentStep, setCurrentStep] = React.useState(0)
	const [partnerLocked, setPartnerLocked] = React.useState(false)
	const isLastStep = currentStep === TOTAL_STEPS - 1

	const form = useForm({
		defaultValues,
		validators: {
			onSubmit: EnpPartnerNetworkSchema,
		},
		onSubmit: async ({ value }) => {
			setSubmitting(true)
			try {
				await (
					orpcClient as unknown as EnpPartnerApplicationApiClient
				).enpPartnerApplication.submit(value)
				toast.success("Application submitted", {
					description:
						"Thank you. QLegal will review your application and follow up about document verification.",
				})
				router.push("/" as Route)
			} catch (error) {
				toast.error(resolveErrorMessage(error))
			} finally {
				setSubmitting(false)
			}
		},
	})

	React.useEffect(() => {
		const stored = getStoredEnpOnboardingSubOrgId()
		const locked = Boolean(stored && isEnpOnboardingSubOrgLocked())
		if (stored) {
			form.setFieldValue("subOrgId", stored)
		}
		setPartnerLocked(locked)
		// Prefill once on mount from invite cookie.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only
	}, [])

	const goNext = async () => {
		const values = form.state.values as EnpPartnerNetworkForm
		const result = validateEnpPartnerStep(currentStep, values)
		if (!result.success) {
			for (const [fieldName, message] of Object.entries(result.fieldErrors)) {
				form.setFieldMeta(fieldName as keyof EnpPartnerNetworkForm, meta => ({
					...meta,
					isTouched: true,
					errorMap: {
						...meta.errorMap,
						onChange: message,
					},
				}))
			}
			toast.error("Please complete the required fields on this step.")
			return
		}
		setCurrentStep(step => Math.min(step + 1, TOTAL_STEPS - 1))
		window.scrollTo({ top: 0, behavior: "smooth" })
	}

	const goBack = () => {
		setCurrentStep(step => Math.max(step - 1, 0))
		window.scrollTo({ top: 0, behavior: "smooth" })
	}

	return (
		<div className="bg-background min-h-screen">
			<header className="border-border/70 bg-background/90 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
					<div className="flex min-w-0 items-center gap-3">
						<Link
							href={"/enp-commission-application" as Route}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"text-muted-foreground h-8 gap-1.5 px-2"
							)}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={1.75} />
							<span className="sr-only sm:not-sr-only">Back</span>
						</Link>
						<Logo href={"/" as Route} text="Quanby Legal" size="sm" />
					</div>
					<ThemeSwitcher />
				</div>
			</header>

			<div className="from-primary/6 via-background pointer-events-none absolute inset-x-0 top-14 h-56 bg-linear-to-b to-transparent" />

			<main className="relative mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
				<header className="space-y-3">
					<p className="text-primary border-primary/20 bg-primary/10 inline-flex rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase">
						QLegal ENP Partner Network
					</p>
					<h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
						Application Form for QLegal ENP Partner
					</h1>
					<p className="text-foreground/80 text-justify text-sm leading-relaxed sm:text-base">
						Thank you for your interest in joining the QLegal ENP Partner Network. Complete the{" "}
						{TOTAL_STEPS} short steps below. All applications are subject to verification,
						accreditation, and compliance with applicable Supreme Court rules.
					</p>
				</header>

				<StepProgress currentStep={currentStep} />

				<form
					className="space-y-6"
					onSubmit={e => {
						e.preventDefault()
						e.stopPropagation()
						if (!isLastStep) {
							void goNext()
							return
						}
						void form.handleSubmit()
					}}
				>
					{currentStep === 0 ? (
						<>
							<Section title="Partner group">
								<form.Field
									name="subOrgId"
									children={(field: PartnerFieldApi) => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field className="gap-1.5">
												<EnpOnboardingSubOrgSelect
													value={String(field.state.value ?? "")}
													onChange={subOrgId => field.handleChange(subOrgId)}
													locked={partnerLocked}
												/>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>
							</Section>

							<Section title="I. Personal Information">
								<FieldGroup className="grid gap-4 sm:grid-cols-2">
									<div className="sm:col-span-2">
										<TextField
											form={form}
											name="fullName"
											label="Full Name (Last Name, First Name, Middle Name)"
										/>
									</div>
									<div className="sm:col-span-2">
										<TextField
											form={form}
											name="commissionName"
											label="Name as Appearing in Supreme Court Commission"
										/>
									</div>
									<TextField form={form} name="dateOfBirth" label="Date of Birth" type="date" />
									<TextField form={form} name="mobileNumber" label="Mobile Number" />
									<TextField form={form} name="email" label="Email Address" type="email" />
									<div className="sm:col-span-2">
										<TextField
											form={form}
											name="residentialAddress"
											label="Residential Address"
											type="textarea"
										/>
									</div>
								</FieldGroup>
							</Section>

							<Section title="II. Professional Information">
								<FieldGroup className="grid gap-4 sm:grid-cols-2">
									<TextField form={form} name="rollNumber" label="Roll of Attorneys No." />
									<TextField form={form} name="ibpChapter" label="IBP Chapter" />
									<TextField form={form} name="ibpMembershipNo" label="IBP Membership No." />
									<TextField form={form} name="ptrNo" label="PTR No." />
									<TextField form={form} name="mcleComplianceNo" label="MCLE Compliance No." />
									<TextField form={form} name="yearsInPractice" label="Years in Legal Practice" />
									<div className="sm:col-span-2">
										<TextField form={form} name="lawOffice" label="Current Law Office / Firm" />
									</div>
									<div className="sm:col-span-2">
										<TextField
											form={form}
											name="lawOfficeAddress"
											label="Law Office Address"
											type="textarea"
										/>
									</div>
								</FieldGroup>
							</Section>
						</>
					) : null}

					{currentStep === 1 ? (
						<>
							<Section title="III. Notarial Commission Information">
								<FieldGroup className="space-y-4">
									<RadioGroupField
										form={form}
										name="commissionedNotary"
										label="Are you currently a Commissioned Notary Public?"
										options={[
											{ value: "yes", label: "Yes" },
											{ value: "no", label: "No" },
										]}
									/>
									<RadioGroupField
										form={form}
										name="electronicNotaryStatus"
										label="Are you currently authorized/commissioned as an Electronic Notary Public by the Supreme Court?"
										options={[
											{ value: "yes", label: "Yes" },
											{ value: "no", label: "No" },
											{ value: "pending", label: "Application Pending" },
										]}
									/>
									<p className="text-foreground/80 text-sm leading-relaxed">
										If yes, please prepare your current Commission Certificate for follow-up
										verification after submission.
									</p>
									<div className="grid gap-4 sm:grid-cols-3">
										<TextField
											form={form}
											name="notarialCommissionNo"
											label="Notarial Commission No."
										/>
										<TextField
											form={form}
											name="commissionDateIssued"
											label="Date Issued"
											type="date"
										/>
										<TextField
											form={form}
											name="commissionValidUntil"
											label="Commission Valid Until"
											type="date"
										/>
									</div>
								</FieldGroup>
							</Section>

							<Section title="IV. Electronic Notarization Information">
								<FieldGroup className="space-y-4">
									<RadioGroupField
										form={form}
										name="affiliatedWithEnf"
										label="Are you currently affiliated with an Electronic Notarization Facility (ENF)?"
										options={[
											{ value: "yes", label: "Yes" },
											{ value: "no", label: "No" },
										]}
									/>
									<form.Subscribe>
										{(state: PartnerSubscriptionState) =>
											state.values.affiliatedWithEnf === "yes" ? (
												<div className="grid gap-4 sm:grid-cols-2">
													<TextField form={form} name="enfName" label="Name of ENF" />
													<TextField
														form={form}
														name="enfAccreditation"
														label="ENF Provider Certification / Accreditation Details"
													/>
												</div>
											) : null
										}
									</form.Subscribe>
									<RadioGroupField
										form={form}
										name="hasElectronicSeal"
										label="Do you have the required electronic notarial seal and digital signing capability?"
										options={[
											{ value: "yes", label: "Yes" },
											{ value: "no", label: "No" },
										]}
									/>
									<CheckboxGroupField
										form={form}
										name="serviceCoverage"
										label="Preferred QLegal Service Coverage"
										options={SERVICE_COVERAGE_OPTIONS}
									/>
									<CheckboxGroupField
										form={form}
										name="availability"
										label="Preferred Availability"
										options={AVAILABILITY_OPTIONS}
									/>
								</FieldGroup>
							</Section>
						</>
					) : null}

					{currentStep === 2 ? (
						<>
							<Section title="V. QLegal Partner Preferences">
								<FieldGroup className="space-y-4">
									<CheckboxGroupField
										form={form}
										name="interests"
										label="Why are you interested in joining the QLegal ENP Partner Network?"
										options={INTEREST_OPTIONS}
									/>
									<form.Subscribe>
										{(state: PartnerSubscriptionState) =>
											state.values.interests.includes("other") ? (
												<TextField form={form} name="interestOther" label="Other interest" />
											) : null
										}
									</form.Subscribe>
									<CheckboxGroupField
										form={form}
										name="clientCoverage"
										label="Preferred Client Coverage"
										options={CLIENT_COVERAGE_OPTIONS}
									/>
									<form.Subscribe>
										{(state: PartnerSubscriptionState) =>
											state.values.clientCoverage.includes("other") ? (
												<TextField
													form={form}
													name="clientCoverageOther"
													label="Other client coverage"
												/>
											) : null
										}
									</form.Subscribe>
								</FieldGroup>
							</Section>

							<Section title="VI. Required Documents">
								<FieldGroup className="space-y-4">
									<p className="text-foreground/80 text-justify text-sm leading-relaxed">
										Please indicate which clear and valid copies you can provide. After submission,
										QLegal will follow up for document upload or email instructions.
									</p>
									<CheckboxGroupField
										form={form}
										name="documents"
										label="Documents you can provide"
										options={DOCUMENT_OPTIONS}
									/>
									<form.Subscribe>
										{(state: PartnerSubscriptionState) =>
											state.values.documents.includes("other") ? (
												<TextField form={form} name="documentsOther" label="Other documents" />
											) : null
										}
									</form.Subscribe>
								</FieldGroup>
							</Section>
						</>
					) : null}

					{currentStep === 3 ? (
						<Section title="VII. Declaration and Consent">
							<FieldGroup className="space-y-4">
								<ul className="text-foreground/80 list-disc space-y-2 pl-5 text-justify text-sm leading-relaxed">
									<li>
										I hereby certify that the information provided in this application is true,
										complete, and accurate to the best of my knowledge.
									</li>
									<li>
										I understand that submission of this application does not automatically
										constitute accreditation or appointment as a QLegal ENP Partner. My application
										is subject to verification, qualification, and approval by QLegal and compliance
										with applicable laws, regulations, and Supreme Court rules.
									</li>
									<li>
										I agree to comply with the applicable requirements, standards, policies,
										security procedures, professional responsibilities, and data privacy
										requirements governing the QLegal ENP Partner Network.
									</li>
									<li>
										I authorize QLegal to verify the information and documents submitted in
										connection with this application for purposes of accreditation, onboarding, and
										compliance.
									</li>
								</ul>
								<div className="grid gap-4 sm:grid-cols-2">
									<TextField form={form} name="applicantFullName" label="Applicant's Full Name" />
									<TextField form={form} name="signature" label="Signature (type full name)" />
									<TextField form={form} name="declarationDate" label="Date" type="date" />
								</div>
								<form.Field
									name="acceptedDeclaration"
									children={(field: PartnerFieldApi) => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field className="gap-3" orientation="horizontal">
												<Checkbox
													id={field.name}
													checked={field.state.value === true}
													onCheckedChange={next => field.handleChange(next === true)}
												/>
												<FieldLabel
													htmlFor={field.name}
													className="text-foreground text-sm leading-relaxed font-normal"
												>
													I confirm the declaration and consent above.
												</FieldLabel>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>
							</FieldGroup>
						</Section>
					) : null}

					<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-foreground/70 order-last text-center text-xs sm:order-first sm:text-left">
							Step {currentStep + 1} of {TOTAL_STEPS}
						</p>
						<div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
							{currentStep > 0 ? (
								<Button
									type="button"
									variant="outline"
									size="lg"
									className="w-full sm:w-auto"
									onClick={goBack}
									disabled={submitting}
								>
									Previous
								</Button>
							) : (
								<Link
									href={"/enp-commission-application" as Route}
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"w-full sm:w-auto"
									)}
								>
									Cancel
								</Link>
							)}
							{isLastStep ? (
								<Button type="submit" size="lg" className="w-full sm:w-auto" disabled={submitting}>
									{submitting ? "Submitting…" : "Submit application"}
								</Button>
							) : (
								<Button type="submit" size="lg" className="w-full sm:w-auto">
									Next
								</Button>
							)}
						</div>
					</div>
				</form>
			</main>
		</div>
	)
}
