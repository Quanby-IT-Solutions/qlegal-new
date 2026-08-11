"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useForm } from "@tanstack/react-form"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"
import { z } from "zod"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"

import {
	BUSINESS_TYPE_OPTIONS,
	BusinessTypeSchema,
	DOMAIN_MANAGEMENT_OPTIONS,
	DomainManagementSchema,
	INITIAL_TERM_OPTIONS,
	InitialTermSchema,
	INTEGRATION_HOSTING_OPTIONS,
	IntegrationHostingSchema,
	OrderFormSchema,
	type OrderFormValues,
} from "./order-form.schema"

const TERMS_HREF = "/terms-of-use" as Route
const PRIVACY_HREF = "/privacy-policy" as Route

const STEPS = [
	{ id: "partner", label: "Partner", title: "Business Partner Details" },
	{ id: "term", label: "Term", title: "1. Target Date & Term" },
	{ id: "services", label: "Customization", title: "2. Customization" },
] as const

type StepId = (typeof STEPS)[number]["id"]

const fieldClass =
	"h-10 w-full bg-background/90 dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"

const optionCardClass =
	"border-border/80 hover:bg-muted/60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors dark:border-white/10 dark:hover:bg-white/[0.04] dark:has-[[data-state=checked]]:border-primary/60 dark:has-[[data-state=checked]]:bg-primary/10"

const StepPartnerSchema = z
	.object({
		fullLegalBusinessName: z.string().min(1, "Full legal / business name is required").max(255),
		businessType: BusinessTypeSchema,
		businessTypeOther: z.string().max(255),
		address: z.string().min(1, "Address is required").max(500),
		authorizedRepresentative: z
			.string()
			.min(1, "Authorized representative is required")
			.max(255),
		email: z.email("Please enter a valid email"),
		mobile: z.string().min(1, "Mobile number is required").max(50),
	})
	.superRefine((data, ctx) => {
		if (data.businessType === "other" && !data.businessTypeOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify the business type",
				path: ["businessTypeOther"],
			})
		}
	})

const StepTermSchema = z
	.object({
		effectiveDate: z.string().min(1, "Effective date is required"),
		initialTerm: InitialTermSchema,
		initialTermOther: z.string().max(255),
	})
	.superRefine((data, ctx) => {
		if (data.initialTerm === "other" && !data.initialTermOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify the initial term",
				path: ["initialTermOther"],
			})
		}
	})

const StepServicesSchema = z
	.object({
		includeWhiteLabel: z.boolean(),
		whiteLabelPreferredDomain: z.string().max(255),
		whiteLabelDomainManagement: z.union([z.literal(""), DomainManagementSchema]),
		whiteLabelServiceDescription: z.string().max(2000),
		includeApiIntegration: z.boolean(),
		apiSystemForIntegration: z.string().max(255),
		apiHostingType: z.union([z.literal(""), IntegrationHostingSchema]),
		apiPreferredDomain: z.string().max(255),
		apiDomainManagement: z.union([z.literal(""), DomainManagementSchema]),
		apiServiceDescription: z.string().max(2000),
		acceptedTerms: z.boolean().refine(value => value === true, {
			message: "Please agree to the Terms and Conditions",
		}),
	})
	.superRefine((data, ctx) => {
		if (!data.includeWhiteLabel && !data.includeApiIntegration) {
			ctx.addIssue({
				code: "custom",
				message: "Select at least one customization option",
				path: ["includeWhiteLabel"],
			})
		}

		if (data.includeWhiteLabel) {
			if (!data.whiteLabelPreferredDomain.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Partner preferred domain is required",
					path: ["whiteLabelPreferredDomain"],
				})
			}
			if (!data.whiteLabelDomainManagement) {
				ctx.addIssue({
					code: "custom",
					message: "Choose who will manage the domain",
					path: ["whiteLabelDomainManagement"],
				})
			}
			if (!data.whiteLabelServiceDescription.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Description of service required is required",
					path: ["whiteLabelServiceDescription"],
				})
			}
		}

		if (data.includeApiIntegration) {
			if (!data.apiSystemForIntegration.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "System for integration is required",
					path: ["apiSystemForIntegration"],
				})
			}
			if (!data.apiHostingType) {
				ctx.addIssue({
					code: "custom",
					message: "Select whether the system is on premise or web based",
					path: ["apiHostingType"],
				})
			}
			if (!data.apiPreferredDomain.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Partner preferred domain is required",
					path: ["apiPreferredDomain"],
				})
			}
			if (!data.apiDomainManagement) {
				ctx.addIssue({
					code: "custom",
					message: "Choose who will manage the domain",
					path: ["apiDomainManagement"],
				})
			}
			if (!data.apiServiceDescription.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Description of service required is required",
					path: ["apiServiceDescription"],
				})
			}
		}
	})

interface PartnerOrderApiClient {
	partnerOrder: {
		submit: (input: {
			fullLegalBusinessName: string
			businessType: OrderFormValues["businessType"]
			businessTypeOther?: string
			address: string
			authorizedRepresentative: string
			email: string
			mobile: string
			effectiveDate: string
			initialTerm: OrderFormValues["initialTerm"]
			initialTermOther?: string
			includeWhiteLabel: boolean
			whiteLabelPreferredDomain?: string
			whiteLabelDomainManagement?: "quanby" | "partner"
			whiteLabelServiceDescription?: string
			includeApiIntegration: boolean
			apiSystemForIntegration?: string
			apiHostingType?: "on_premise" | "web_based"
			apiPreferredDomain?: string
			apiDomainManagement?: "quanby" | "partner"
			apiServiceDescription?: string
		}) => Promise<unknown>
	}
}

function resolveErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) {
		return error.message
	}

	if (error && typeof error === "object") {
		const err = error as { message?: unknown; data?: { message?: unknown } }
		if (typeof err.data?.message === "string" && err.data.message.trim()) {
			return err.data.message
		}
		if (typeof err.message === "string" && err.message.trim()) {
			return err.message
		}
	}

	return "Something went wrong. Please try again."
}

const defaultValues: OrderFormValues = {
	fullLegalBusinessName: "",
	businessType: "law_firm",
	businessTypeOther: "",
	address: "",
	authorizedRepresentative: "",
	email: "",
	mobile: "",
	effectiveDate: "",
	initialTerm: "12_months",
	initialTermOther: "",
	includeWhiteLabel: true,
	whiteLabelPreferredDomain: "",
	whiteLabelDomainManagement: "",
	whiteLabelServiceDescription: "",
	includeApiIntegration: false,
	apiSystemForIntegration: "",
	apiHostingType: "",
	apiPreferredDomain: "",
	apiDomainManagement: "",
	apiServiceDescription: "",
	acceptedTerms: false,
}

function StepProgress({ currentStep }: { currentStep: number }) {
	return (
		<ol className="grid grid-cols-3 gap-2">
			{STEPS.map((step, index) => {
				const done = index < currentStep
				const active = index === currentStep
				return (
					<li
						key={step.id}
						className={cn(
							"rounded-lg border px-2.5 py-2 sm:px-3",
							active && "border-primary/40 bg-primary/5 dark:border-primary/50 dark:bg-primary/10",
							done && !active && "border-primary/25 bg-primary/[0.03]",
							!done && !active && "border-border/70 dark:border-white/10"
						)}
					>
						<div className="flex items-center gap-2">
							<span
								className={cn(
									"flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
									(active || done) && "bg-primary text-primary-foreground",
									!active && !done && "bg-muted text-muted-foreground dark:bg-white/10"
								)}
							>
								{done ? (
									<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" />
								) : (
									index + 1
								)}
							</span>
							<span
								className={cn(
									"truncate text-[11px] font-medium sm:text-xs",
									active
										? "text-foreground dark:text-white"
										: "text-muted-foreground dark:text-white/45"
								)}
							>
								{step.label}
							</span>
						</div>
					</li>
				)
			})}
		</ol>
	)
}

export function OrderFormContent() {
	const router = useRouter()
	const [stepIndex, setStepIndex] = React.useState(0)
	const [isSubmitting, setIsSubmitting] = React.useState(false)
	const [submitted, setSubmitted] = React.useState(false)
	const shouldReduceMotion = useReducedMotion()

	const form = useForm({
		defaultValues,
		validators: {
			onSubmit: OrderFormSchema,
		},
		onSubmit: async ({ value }) => {
			if (!value.acceptedTerms) {
				toast.error("Please agree to the Terms and Conditions.")
				return
			}

			setIsSubmitting(true)
			try {
				await (orpcClient as unknown as PartnerOrderApiClient).partnerOrder.submit({
					fullLegalBusinessName: value.fullLegalBusinessName.trim(),
					businessType: value.businessType,
					businessTypeOther: value.businessTypeOther.trim(),
					address: value.address.trim(),
					authorizedRepresentative: value.authorizedRepresentative.trim(),
					email: value.email.trim(),
					mobile: value.mobile.trim(),
					effectiveDate: value.effectiveDate,
					initialTerm: value.initialTerm,
					initialTermOther: value.initialTermOther.trim(),
					includeWhiteLabel: value.includeWhiteLabel,
					whiteLabelPreferredDomain: value.whiteLabelPreferredDomain.trim(),
					whiteLabelDomainManagement:
						value.whiteLabelDomainManagement === ""
							? undefined
							: value.whiteLabelDomainManagement,
					whiteLabelServiceDescription: value.whiteLabelServiceDescription.trim(),
					includeApiIntegration: value.includeApiIntegration,
					apiSystemForIntegration: value.apiSystemForIntegration.trim(),
					apiHostingType: value.apiHostingType === "" ? undefined : value.apiHostingType,
					apiPreferredDomain: value.apiPreferredDomain.trim(),
					apiDomainManagement:
						value.apiDomainManagement === "" ? undefined : value.apiDomainManagement,
					apiServiceDescription: value.apiServiceDescription.trim(),
				})
				setSubmitted(true)
				form.reset()
				setStepIndex(0)
				toast.success("Order form submitted.", {
					description: "Our partnerships team will follow up shortly.",
				})
			} catch (error) {
				toast.error(resolveErrorMessage(error))
			} finally {
				setIsSubmitting(false)
			}
		},
	})

	const handleBack = React.useCallback(() => {
		if (typeof window !== "undefined" && window.history.length > 1) {
			router.back()
			return
		}
		router.push("/" as Route)
	}, [router])

	const validateStep = React.useCallback(
		(step: StepId) => {
			const values = form.state.values
			const schema =
				step === "partner"
					? StepPartnerSchema
					: step === "term"
						? StepTermSchema
						: StepServicesSchema
			const result = schema.safeParse(values)
			if (result.success) return true
			toast.error(result.error.issues[0]?.message ?? "Please complete the required fields.")
			return false
		},
		[form]
	)

	const goNext = React.useCallback(() => {
		const current = STEPS[stepIndex]
		if (!current) return
		if (!validateStep(current.id)) return
		setStepIndex(index => Math.min(index + 1, STEPS.length - 1))
	}, [stepIndex, validateStep])

	const goPrev = React.useCallback(() => {
		setStepIndex(index => Math.max(index - 1, 0))
	}, [])

	const currentStep = STEPS[stepIndex]!

	return (
		<div className="relative flex min-h-dvh w-full flex-col overflow-hidden">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(139,48,236,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(74,1,115,0.08),_transparent_45%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(139,48,236,0.18),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(74,1,115,0.2),_transparent_40%)]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.2]"
				style={{
					backgroundImage:
						"linear-gradient(to right, color-mix(in oklab, var(--border) 65%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--border) 65%, transparent) 1px, transparent 1px)",
					backgroundSize: "28px 28px",
					maskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
				}}
			/>

			<header className="border-border/60 relative z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/70 px-4 backdrop-blur-md sm:px-6 lg:px-8 dark:border-white/8 dark:bg-[#121018]/80">
				<div className="flex min-w-0 items-center gap-2 sm:gap-3">
					<button
						type="button"
						onClick={handleBack}
						className={cn(
							buttonVariants({ variant: "ghost", size: "sm" }),
							"text-muted-foreground hover:text-foreground -ml-2 gap-1.5 dark:text-white/60 dark:hover:text-white"
						)}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" />
						<span className="hidden sm:inline">Back</span>
					</button>
					<div className="bg-border hidden h-4 w-px sm:block dark:bg-white/15" />
					<Logo
						href={"/" as Route}
						text="Quanby Legal"
						size="sm"
						className="truncate dark:text-white"
					/>
				</div>
				<div className="flex shrink-0 items-center gap-2 sm:gap-3">
					<Link
						href={"/talk-to-sales" as Route}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"hidden h-8 px-3 text-xs font-semibold sm:inline-flex"
						)}
					>
						Contact Sales
					</Link>
					<div className="rounded-full border border-transparent p-0.5 dark:border-white/10 dark:bg-white/5">
						<ThemeSwitcher />
					</div>
				</div>
			</header>

			<main className="relative z-10 flex flex-1 justify-center px-4 py-8 sm:px-6 sm:py-10">
				<div className="w-full max-w-2xl">
					<div className="border-border/70 bg-background/90 rounded-2xl border p-5 shadow-[0_20px_60px_-30px_rgba(74,1,115,0.35)] backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-[#17131f]/90 dark:shadow-[0_20px_60px_-28px_rgba(0,0,0,0.7)]">
						<div className="mb-6 text-center sm:mb-7">
							<p className="text-primary text-[11px] font-semibold tracking-[0.18em] uppercase">
								Business partners
							</p>
							<h1 className="text-foreground mt-2 text-2xl font-semibold tracking-tight sm:text-3xl dark:text-white">
								Quanby Legal Order Form
							</h1>
							<p className="text-muted-foreground mx-auto mt-2 max-w-lg text-sm leading-relaxed dark:text-white/55">
								Complete partner details, term, and customization for white-label portal and API
								integration.
							</p>
						</div>

						{submitted ? (
							<div className="border-border/70 bg-muted/40 rounded-xl border p-6 text-center dark:border-white/10 dark:bg-white/[0.04]">
								<p className="text-foreground text-base font-semibold dark:text-white">
									Order received
								</p>
								<p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-relaxed dark:text-white/55">
									Thanks for submitting your Quanby Legal order form. Our partnerships team will
									review your details and follow up soon.
								</p>
								<Button
									type="button"
									variant="outline"
									className="mt-5"
									onClick={() => {
										setSubmitted(false)
										setStepIndex(0)
									}}
								>
									Submit another order
								</Button>
							</div>
						) : (
							<>
								<StepProgress currentStep={stepIndex} />

								<form
									className="mt-6"
									onSubmit={e => {
										e.preventDefault()
										if (stepIndex < STEPS.length - 1) {
											goNext()
											return
										}
										form.handleSubmit()
									}}
								>
									<div className="mb-4 border-b border-black/6 pb-3 dark:border-white/8">
										<p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase dark:text-white/40">
											Step {stepIndex + 1} of {STEPS.length}
										</p>
										<h2 className="text-foreground mt-0.5 text-lg font-semibold dark:text-white">
											{currentStep.title}
										</h2>
									</div>

									<AnimatePresence mode="wait">
										<motion.div
											key={currentStep.id}
											initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
											animate={{ opacity: 1, y: 0 }}
											exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
											transition={{ duration: 0.2, ease: "easeOut" }}
										>
											<FieldGroup className="gap-3.5">
												{currentStep.id === "partner" ? (
													<>
														<form.Field
															name="fullLegalBusinessName"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-1.5">
																		<FieldLabel
																			htmlFor={field.name}
																			className="text-xs font-semibold"
																		>
																			Full Legal / Business Name*
																		</FieldLabel>
																		<Input
																			id={field.name}
																			name={field.name}
																			value={field.state.value}
																			onBlur={field.handleBlur}
																			onChange={e => field.handleChange(e.target.value)}
																			aria-invalid={isInvalid}
																			autoComplete="organization"
																			disabled={isSubmitting}
																			className={fieldClass}
																		/>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<form.Field
															name="businessType"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-2">
																		<FieldLabel className="text-xs font-semibold">
																			Business Type*
																		</FieldLabel>
																		<RadioGroup
																			value={field.state.value}
																			onValueChange={value =>
																				field.handleChange(
																					value as OrderFormValues["businessType"]
																				)
																			}
																			disabled={isSubmitting}
																			className="grid grid-cols-2 gap-2"
																		>
																			{BUSINESS_TYPE_OPTIONS.map(option => (
																				<label
																					key={option.value}
																					htmlFor={`business-type-${option.value}`}
																					className={optionCardClass}
																				>
																					<RadioGroupItem
																						value={option.value}
																						id={`business-type-${option.value}`}
																					/>
																					<span className="leading-snug">{option.label}</span>
																				</label>
																			))}
																		</RadioGroup>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<form.Subscribe selector={state => state.values.businessType}>
															{businessType =>
																businessType === "other" ? (
																	<form.Field
																		name="businessTypeOther"
																		children={field => {
																			const isInvalid =
																				field.state.meta.isTouched && !field.state.meta.isValid
																			return (
																				<Field data-invalid={isInvalid} className="gap-1.5">
																					<FieldLabel
																						htmlFor={field.name}
																						className="text-xs font-semibold"
																					>
																						Other*
																					</FieldLabel>
																					<Input
																						id={field.name}
																						name={field.name}
																						value={field.state.value}
																						onBlur={field.handleBlur}
																						onChange={e =>
																							field.handleChange(e.target.value)
																						}
																						aria-invalid={isInvalid}
																						disabled={isSubmitting}
																						className={fieldClass}
																					/>
																					{isInvalid ? (
																						<FieldError errors={field.state.meta.errors} />
																					) : null}
																				</Field>
																			)
																		}}
																	/>
																) : null
															}
														</form.Subscribe>

														<form.Field
															name="address"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-1.5">
																		<FieldLabel
																			htmlFor={field.name}
																			className="text-xs font-semibold"
																		>
																			Address*
																		</FieldLabel>
																		<Textarea
																			id={field.name}
																			name={field.name}
																			value={field.state.value}
																			onBlur={field.handleBlur}
																			onChange={e => field.handleChange(e.target.value)}
																			aria-invalid={isInvalid}
																			autoComplete="street-address"
																			disabled={isSubmitting}
																			rows={2}
																			className="bg-background/90 min-h-16 w-full dark:border-white/12 dark:bg-white/[0.04]"
																		/>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<form.Field
															name="authorizedRepresentative"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-1.5">
																		<FieldLabel
																			htmlFor={field.name}
																			className="text-xs font-semibold"
																		>
																			Authorized Representative*
																		</FieldLabel>
																		<Input
																			id={field.name}
																			name={field.name}
																			value={field.state.value}
																			onBlur={field.handleBlur}
																			onChange={e => field.handleChange(e.target.value)}
																			aria-invalid={isInvalid}
																			autoComplete="name"
																			disabled={isSubmitting}
																			className={fieldClass}
																		/>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
															<form.Field
																name="email"
																children={field => {
																	const isInvalid =
																		field.state.meta.isTouched && !field.state.meta.isValid
																	return (
																		<Field data-invalid={isInvalid} className="gap-1.5">
																			<FieldLabel
																				htmlFor={field.name}
																				className="text-xs font-semibold"
																			>
																				Email*
																			</FieldLabel>
																			<Input
																				id={field.name}
																				name={field.name}
																				type="email"
																				value={field.state.value}
																				onBlur={field.handleBlur}
																				onChange={e => field.handleChange(e.target.value)}
																				aria-invalid={isInvalid}
																				autoComplete="email"
																				disabled={isSubmitting}
																				className={fieldClass}
																			/>
																			{isInvalid ? (
																				<FieldError errors={field.state.meta.errors} />
																			) : null}
																		</Field>
																	)
																}}
															/>
															<form.Field
																name="mobile"
																children={field => {
																	const isInvalid =
																		field.state.meta.isTouched && !field.state.meta.isValid
																	return (
																		<Field data-invalid={isInvalid} className="gap-1.5">
																			<FieldLabel
																				htmlFor={field.name}
																				className="text-xs font-semibold"
																			>
																				Mobile*
																			</FieldLabel>
																			<Input
																				id={field.name}
																				name={field.name}
																				type="tel"
																				value={field.state.value}
																				onBlur={field.handleBlur}
																				onChange={e => field.handleChange(e.target.value)}
																				aria-invalid={isInvalid}
																				autoComplete="tel"
																				disabled={isSubmitting}
																				placeholder="+63"
																				className={fieldClass}
																			/>
																			{isInvalid ? (
																				<FieldError errors={field.state.meta.errors} />
																			) : null}
																		</Field>
																	)
																}}
															/>
														</div>
													</>
												) : null}

												{currentStep.id === "term" ? (
													<>
														<form.Field
															name="effectiveDate"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-1.5">
																		<FieldLabel
																			htmlFor={field.name}
																			className="text-xs font-semibold"
																		>
																			Effective Date*
																		</FieldLabel>
																		<Input
																			id={field.name}
																			name={field.name}
																			type="date"
																			value={field.state.value}
																			onBlur={field.handleBlur}
																			onChange={e => field.handleChange(e.target.value)}
																			aria-invalid={isInvalid}
																			disabled={isSubmitting}
																			className={cn(fieldClass, "max-w-xs")}
																		/>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<form.Field
															name="initialTerm"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field data-invalid={isInvalid} className="gap-2">
																		<FieldLabel className="text-xs font-semibold">
																			Initial Term*
																		</FieldLabel>
																		<RadioGroup
																			value={field.state.value}
																			onValueChange={value =>
																				field.handleChange(
																					value as OrderFormValues["initialTerm"]
																				)
																			}
																			disabled={isSubmitting}
																			className="grid grid-cols-2 gap-2"
																		>
																			{INITIAL_TERM_OPTIONS.map(option => (
																				<label
																					key={option.value}
																					htmlFor={`initial-term-${option.value}`}
																					className={optionCardClass}
																				>
																					<RadioGroupItem
																						value={option.value}
																						id={`initial-term-${option.value}`}
																					/>
																					<span>{option.label}</span>
																				</label>
																			))}
																		</RadioGroup>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>

														<form.Subscribe selector={state => state.values.initialTerm}>
															{initialTerm =>
																initialTerm === "other" ? (
																	<form.Field
																		name="initialTermOther"
																		children={field => {
																			const isInvalid =
																				field.state.meta.isTouched && !field.state.meta.isValid
																			return (
																				<Field data-invalid={isInvalid} className="gap-1.5">
																					<FieldLabel
																						htmlFor={field.name}
																						className="text-xs font-semibold"
																					>
																						Other*
																					</FieldLabel>
																					<Input
																						id={field.name}
																						name={field.name}
																						value={field.state.value}
																						onBlur={field.handleBlur}
																						onChange={e =>
																							field.handleChange(e.target.value)
																						}
																						aria-invalid={isInvalid}
																						disabled={isSubmitting}
																						className={fieldClass}
																					/>
																					{isInvalid ? (
																						<FieldError errors={field.state.meta.errors} />
																					) : null}
																				</Field>
																			)
																		}}
																	/>
																) : null
															}
														</form.Subscribe>

														<p className="text-muted-foreground rounded-lg border border-dashed border-black/10 px-3 py-2.5 text-xs leading-relaxed dark:border-white/12 dark:text-white/45">
															Automatic renewal unless 30 days&apos; written notice of
															non-renewal is given.
														</p>
													</>
												) : null}

												{currentStep.id === "services" ? (
													<>
														<div className="space-y-3">
															<div className="flex items-center justify-between gap-3">
																<p className="text-foreground text-sm font-semibold dark:text-white">
																	White-Label Portal Details
																</p>
																<form.Field
																	name="includeWhiteLabel"
																	children={field => (
																		<label className="text-muted-foreground flex items-center gap-2 text-xs dark:text-white/50">
																			<Checkbox
																				id={field.name}
																				className="after:content-none"
																				checked={field.state.value}
																				onCheckedChange={checked => {
																					field.handleChange(checked === true)
																					field.handleBlur()
																				}}
																				disabled={isSubmitting}
																			/>
																			Include
																		</label>
																	)}
																/>
															</div>

															<form.Subscribe
																selector={state => state.values.includeWhiteLabel}
															>
																{includeWhiteLabel =>
																	includeWhiteLabel ? (
																		<div className="bg-muted/25 space-y-3 rounded-xl border border-black/6 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
																			<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase dark:text-white/45">
																				New Domain
																			</p>
																			<form.Field
																				name="whiteLabelPreferredDomain"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-1.5"
																						>
																							<FieldLabel
																								htmlFor={field.name}
																								className="text-xs font-semibold"
																							>
																								Partner&apos;s preferred domain*
																							</FieldLabel>
																							<Input
																								id={field.name}
																								name={field.name}
																								value={field.state.value}
																								onBlur={field.handleBlur}
																								onChange={e =>
																									field.handleChange(e.target.value)
																								}
																								aria-invalid={isInvalid}
																								disabled={isSubmitting}
																								placeholder="notarize.partner.com"
																								className={fieldClass}
																							/>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<form.Field
																				name="whiteLabelDomainManagement"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-2"
																						>
																							<RadioGroup
																								value={field.state.value || undefined}
																								onValueChange={value =>
																									field.handleChange(
																										value as OrderFormValues["whiteLabelDomainManagement"]
																									)
																								}
																								disabled={isSubmitting}
																								className="grid gap-2"
																							>
																								{DOMAIN_MANAGEMENT_OPTIONS.map(
																									option => (
																										<label
																											key={option.value}
																											htmlFor={`wl-domain-${option.value}`}
																											className={cn(
																												optionCardClass,
																												"items-start"
																											)}
																										>
																											<RadioGroupItem
																												value={option.value}
																												id={`wl-domain-${option.value}`}
																												className="mt-0.5"
																											/>
																											<span className="text-xs leading-snug sm:text-sm">
																												{option.label}
																											</span>
																										</label>
																									)
																								)}
																							</RadioGroup>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<form.Field
																				name="whiteLabelServiceDescription"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-1.5"
																						>
																							<FieldLabel
																								htmlFor={field.name}
																								className="text-xs font-semibold"
																							>
																								Description of Service required*
																							</FieldLabel>
																							<Textarea
																								id={field.name}
																								name={field.name}
																								value={field.state.value}
																								onBlur={field.handleBlur}
																								onChange={e =>
																									field.handleChange(e.target.value)
																								}
																								aria-invalid={isInvalid}
																								disabled={isSubmitting}
																								rows={3}
																								className="bg-background/90 min-h-20 w-full dark:border-white/12 dark:bg-white/[0.04]"
																							/>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																		</div>
																	) : (
																		<p className="text-muted-foreground text-xs dark:text-white/40">
																			Skipped — turn on Include to add white-label details.
																		</p>
																	)
																}
															</form.Subscribe>
														</div>

														<div className="space-y-3 border-t border-black/6 pt-4 dark:border-white/8">
															<div className="flex items-center justify-between gap-3">
																<p className="text-foreground text-sm font-semibold dark:text-white">
																	API / Integration Details
																</p>
																<form.Field
																	name="includeApiIntegration"
																	children={field => (
																		<label className="text-muted-foreground flex items-center gap-2 text-xs dark:text-white/50">
																			<Checkbox
																				id={field.name}
																				className="after:content-none"
																				checked={field.state.value}
																				onCheckedChange={checked => {
																					field.handleChange(checked === true)
																					field.handleBlur()
																				}}
																				disabled={isSubmitting}
																			/>
																			Include
																		</label>
																	)}
																/>
															</div>

															<form.Subscribe
																selector={state => state.values.includeApiIntegration}
															>
																{includeApiIntegration =>
																	includeApiIntegration ? (
																		<div className="bg-muted/25 space-y-3 rounded-xl border border-black/6 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
																			<form.Field
																				name="apiSystemForIntegration"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-1.5"
																						>
																							<FieldLabel
																								htmlFor={field.name}
																								className="text-xs font-semibold"
																							>
																								System for Integration*
																							</FieldLabel>
																							<Input
																								id={field.name}
																								name={field.name}
																								value={field.state.value}
																								onBlur={field.handleBlur}
																								onChange={e =>
																									field.handleChange(e.target.value)
																								}
																								aria-invalid={isInvalid}
																								disabled={isSubmitting}
																								className={fieldClass}
																							/>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<form.Field
																				name="apiHostingType"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-2"
																						>
																							<RadioGroup
																								value={field.state.value || undefined}
																								onValueChange={value =>
																									field.handleChange(
																										value as OrderFormValues["apiHostingType"]
																									)
																								}
																								disabled={isSubmitting}
																								className="grid grid-cols-1 gap-2 sm:grid-cols-2"
																							>
																								{INTEGRATION_HOSTING_OPTIONS.map(
																									option => (
																										<label
																											key={option.value}
																											htmlFor={`api-hosting-${option.value}`}
																											className={optionCardClass}
																										>
																											<RadioGroupItem
																												value={option.value}
																												id={`api-hosting-${option.value}`}
																											/>
																											<span className="text-xs sm:text-sm">
																												{option.label}
																											</span>
																										</label>
																									)
																								)}
																							</RadioGroup>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase dark:text-white/45">
																				Existing Domain
																			</p>
																			<form.Field
																				name="apiPreferredDomain"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-1.5"
																						>
																							<FieldLabel
																								htmlFor={field.name}
																								className="text-xs font-semibold"
																							>
																								Partner&apos;s preferred domain*
																							</FieldLabel>
																							<Input
																								id={field.name}
																								name={field.name}
																								value={field.state.value}
																								onBlur={field.handleBlur}
																								onChange={e =>
																									field.handleChange(e.target.value)
																								}
																								aria-invalid={isInvalid}
																								disabled={isSubmitting}
																								className={fieldClass}
																							/>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<form.Field
																				name="apiDomainManagement"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-2"
																						>
																							<RadioGroup
																								value={field.state.value || undefined}
																								onValueChange={value =>
																									field.handleChange(
																										value as OrderFormValues["apiDomainManagement"]
																									)
																								}
																								disabled={isSubmitting}
																								className="grid gap-2"
																							>
																								{DOMAIN_MANAGEMENT_OPTIONS.map(
																									option => (
																										<label
																											key={option.value}
																											htmlFor={`api-domain-${option.value}`}
																											className={cn(
																												optionCardClass,
																												"items-start"
																											)}
																										>
																											<RadioGroupItem
																												value={option.value}
																												id={`api-domain-${option.value}`}
																												className="mt-0.5"
																											/>
																											<span className="text-xs leading-snug sm:text-sm">
																												{option.label}
																											</span>
																										</label>
																									)
																								)}
																							</RadioGroup>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																			<form.Field
																				name="apiServiceDescription"
																				children={field => {
																					const isInvalid =
																						field.state.meta.isTouched &&
																						!field.state.meta.isValid
																					return (
																						<Field
																							data-invalid={isInvalid}
																							className="gap-1.5"
																						>
																							<FieldLabel
																								htmlFor={field.name}
																								className="text-xs font-semibold"
																							>
																								Description of Service required*
																							</FieldLabel>
																							<Textarea
																								id={field.name}
																								name={field.name}
																								value={field.state.value}
																								onBlur={field.handleBlur}
																								onChange={e =>
																									field.handleChange(e.target.value)
																								}
																								aria-invalid={isInvalid}
																								disabled={isSubmitting}
																								rows={3}
																								className="bg-background/90 min-h-20 w-full dark:border-white/12 dark:bg-white/[0.04]"
																							/>
																							{isInvalid ? (
																								<FieldError
																									errors={field.state.meta.errors}
																								/>
																							) : null}
																						</Field>
																					)
																				}}
																			/>
																		</div>
																	) : (
																		<p className="text-muted-foreground text-xs dark:text-white/40">
																			Skipped — turn on Include to add API / integration
																			details.
																		</p>
																	)
																}
															</form.Subscribe>
														</div>

														<form.Field
															name="acceptedTerms"
															children={field => {
																const isInvalid =
																	field.state.meta.isTouched && !field.state.meta.isValid
																return (
																	<Field
																		data-invalid={isInvalid}
																		className="gap-1.5 border-t border-black/6 pt-4 dark:border-white/8"
																	>
																		<span className="inline-flex w-full items-start gap-2.5">
																			<Checkbox
																				id={field.name}
																				className="mt-0.5 shrink-0 after:content-none"
																				checked={field.state.value}
																				onCheckedChange={checked => {
																					field.handleChange(checked === true)
																					field.handleBlur()
																				}}
																				disabled={isSubmitting}
																				aria-invalid={isInvalid}
																			/>
																			<label
																				htmlFor={field.name}
																				className="text-muted-foreground min-w-0 flex-1 cursor-pointer text-[11px] leading-relaxed select-none dark:text-white/45"
																			>
																				By submitting this Order Form, I agree to the{" "}
																				<Link
																					href={TERMS_HREF}
																					target="_blank"
																					rel="noopener noreferrer"
																					className="text-primary underline underline-offset-2"
																					onClick={event => event.stopPropagation()}
																				>
																					Terms and Conditions
																				</Link>{" "}
																				and{" "}
																				<Link
																					href={PRIVACY_HREF}
																					target="_blank"
																					rel="noopener noreferrer"
																					className="text-primary underline underline-offset-2"
																					onClick={event => event.stopPropagation()}
																				>
																					Privacy Policy
																				</Link>
																				.
																			</label>
																		</span>
																		{isInvalid ? (
																			<FieldError errors={field.state.meta.errors} />
																		) : null}
																	</Field>
																)
															}}
														/>
													</>
												) : null}
											</FieldGroup>
										</motion.div>
									</AnimatePresence>

									<div className="mt-6 flex items-center justify-between gap-3">
										{stepIndex > 0 ? (
											<Button
												type="button"
												variant="outline"
												onClick={goPrev}
												disabled={isSubmitting}
												className="gap-1.5"
											>
												<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
												Back
											</Button>
										) : (
											<span />
										)}

										{stepIndex < STEPS.length - 1 ? (
											<Button type="submit" className="min-w-28 gap-1.5">
												Continue
												<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
											</Button>
										) : (
											<form.Subscribe selector={state => state.values.acceptedTerms}>
												{acceptedTerms => (
													<Button
														type="submit"
														disabled={isSubmitting || !acceptedTerms}
														className="min-w-36"
													>
														{isSubmitting ? "Submitting…" : "Submit Order Form"}
													</Button>
												)}
											</form.Subscribe>
										)}
									</div>
								</form>
							</>
						)}
					</div>
				</div>
			</main>
		</div>
	)
}
