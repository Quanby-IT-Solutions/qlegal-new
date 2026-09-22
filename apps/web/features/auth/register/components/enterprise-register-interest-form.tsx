"use client"

import * as React from "react"
import { useForm } from "@tanstack/react-form"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { SignupLegalConsent } from "@/features/auth/components/signup-legal-consent"

import { EnterpriseRegisterInterestSchema } from "../api/enterprise-register-interest.schema"
import { buildEnterpriseFirmInterestDetails } from "../lib/register-account-type"
import { RegisterAccountTypeBack } from "./register-account-type-chooser"

interface SalesLeadApiClient {
	salesLead: {
		submit: (input: {
			firstName: string
			lastName: string
			companyName: string
			title: string
			email: string
			phone?: string
			helpTopic: "enterprise"
			helpDetails?: string
		}) => Promise<unknown>
	}
}

interface EnterpriseRegisterInterestFormProps {
	onBack: () => void
	className?: string
}

export function EnterpriseRegisterInterestForm({
	onBack,
	className,
}: EnterpriseRegisterInterestFormProps) {
	const [hasConsented, setHasConsented] = React.useState(false)
	const [isSubmitting, setIsSubmitting] = React.useState(false)
	const [submitted, setSubmitted] = React.useState(false)

	const inputClassName =
		"auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#0a1a3d] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-[#5b8dff]/50"
	const labelClassName = "dark:text-white/85"

	const form = useForm({
		defaultValues: {
			firstName: "",
			lastName: "",
			title: "",
			email: "",
			phone: "",
			companyName: "",
			address: "",
			approxEnps: "",
			notes: "",
			acceptedTerms: false,
		},
		validators: {
			onSubmit: ({ value }) => {
				const result = EnterpriseRegisterInterestSchema.safeParse(value)
				if (!result.success) return result.error
			},
		},
		onSubmit: async ({ value }) => {
			if (!hasConsented) return
			setIsSubmitting(true)
			try {
				const parsed = EnterpriseRegisterInterestSchema.parse({
					...value,
					acceptedTerms: hasConsented,
				})
				const helpDetails = buildEnterpriseFirmInterestDetails({
					address: parsed.address,
					approxEnps: parsed.approxEnps,
					notes: parsed.notes,
				})
				await (orpcClient as unknown as SalesLeadApiClient).salesLead.submit({
					firstName: parsed.firstName.trim(),
					lastName: parsed.lastName.trim(),
					companyName: parsed.companyName.trim(),
					title: parsed.title.trim(),
					email: parsed.email.trim(),
					phone: parsed.phone.trim(),
					helpTopic: "enterprise",
					helpDetails,
				})
				setSubmitted(true)
				form.reset()
				setHasConsented(false)
				toast.success("Thanks — we received your firm details.", {
					description:
						"Our sales team will follow up. Superadmin will create your firm after that.",
				})
			} catch (error) {
				toast.error(getOrpcMutationErrorMessage(error))
			} finally {
				setIsSubmitting(false)
			}
		},
	})

	if (submitted) {
		return (
			<div
				className={cn("flex flex-col gap-4", className)}
				data-testid="enterprise-register-interest-success"
			>
				<RegisterAccountTypeBack onBack={onBack} />
				<div className="border-border/80 bg-muted/40 space-y-2 rounded-lg border p-4 dark:border-white/12 dark:bg-white/5">
					<p className="text-foreground text-sm font-semibold">Request received</p>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
						We saved your firm details as a sales inquiry. Our team will contact you — this is not
						an account yet. After review, a superadmin will create your firm and email the firm
						admin a set-password invite.
					</p>
				</div>
				<Button type="button" variant="outline" onClick={onBack} className="w-full">
					Back to account types
				</Button>
			</div>
		)
	}

	return (
		<div
			className={cn("flex flex-col gap-3", className)}
			data-testid="enterprise-register-interest-form"
		>
			<RegisterAccountTypeBack onBack={onBack} />
			<p className="text-muted-foreground text-xs leading-relaxed dark:text-white/55">
				Share contact and firm details for a sales-led Enterprise setup (&gt;5,000 Qredits minimum).
				No password or login is created here — sales and superadmin provision your firm.
			</p>

			<form
				className="flex flex-col gap-3"
				onSubmit={e => {
					e.preventDefault()
					if (!hasConsented) return
					void form.handleSubmit()
				}}
			>
				<FieldGroup className="gap-3">
					<div className="grid gap-3 sm:grid-cols-2">
						<form.Field name="firstName">
							{field => {
								const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
								return (
									<Field data-invalid={isInvalid}>
										<FieldLabel htmlFor={field.name} className={labelClassName}>
											First name
										</FieldLabel>
										<Input
											id={field.name}
											name={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => field.handleChange(e.target.value)}
											className={inputClassName}
											disabled={isSubmitting}
											autoComplete="given-name"
											aria-invalid={isInvalid}
										/>
										{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
									</Field>
								)
							}}
						</form.Field>
						<form.Field name="lastName">
							{field => {
								const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
								return (
									<Field data-invalid={isInvalid}>
										<FieldLabel htmlFor={field.name} className={labelClassName}>
											Last name
										</FieldLabel>
										<Input
											id={field.name}
											name={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => field.handleChange(e.target.value)}
											className={inputClassName}
											disabled={isSubmitting}
											autoComplete="family-name"
											aria-invalid={isInvalid}
										/>
										{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
									</Field>
								)
							}}
						</form.Field>
					</div>

					<form.Field name="title">
						{field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor={field.name} className={labelClassName}>
										Title / role
									</FieldLabel>
									<Input
										id={field.name}
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										className={inputClassName}
										disabled={isSubmitting}
										placeholder="Managing Partner"
										autoComplete="organization-title"
										aria-invalid={isInvalid}
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					</form.Field>

					<form.Field name="email">
						{field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor={field.name} className={labelClassName}>
										Work email
									</FieldLabel>
									<Input
										id={field.name}
										name={field.name}
										type="email"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										className={inputClassName}
										disabled={isSubmitting}
										autoComplete="email"
										aria-invalid={isInvalid}
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					</form.Field>

					<form.Field name="phone">
						{field => (
							<Field>
								<FieldLabel htmlFor={field.name} className={labelClassName}>
									Phone <span className="text-muted-foreground font-normal">(optional)</span>
								</FieldLabel>
								<Input
									id={field.name}
									name={field.name}
									type="tel"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									className={inputClassName}
									disabled={isSubmitting}
									autoComplete="tel"
								/>
							</Field>
						)}
					</form.Field>

					<form.Field name="companyName">
						{field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor={field.name} className={labelClassName}>
										Firm / organization name
									</FieldLabel>
									<Input
										id={field.name}
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										className={inputClassName}
										disabled={isSubmitting}
										autoComplete="organization"
										aria-invalid={isInvalid}
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					</form.Field>

					<form.Field name="address">
						{field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor={field.name} className={labelClassName}>
										Firm address
									</FieldLabel>
									<Textarea
										id={field.name}
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										className={cn(inputClassName, "min-h-20 py-2")}
										disabled={isSubmitting}
										aria-invalid={isInvalid}
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					</form.Field>

					<form.Field name="approxEnps">
						{field => (
							<Field>
								<FieldLabel htmlFor={field.name} className={labelClassName}>
									Approx. number of ENPs{" "}
									<span className="text-muted-foreground font-normal">(optional)</span>
								</FieldLabel>
								<Input
									id={field.name}
									name={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									className={inputClassName}
									disabled={isSubmitting}
									placeholder="e.g. 3–10"
								/>
							</Field>
						)}
					</form.Field>

					<form.Field name="notes">
						{field => (
							<Field>
								<FieldLabel htmlFor={field.name} className={labelClassName}>
									Notes <span className="text-muted-foreground font-normal">(optional)</span>
								</FieldLabel>
								<Textarea
									id={field.name}
									name={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									className={cn(inputClassName, "min-h-20 py-2")}
									disabled={isSubmitting}
									placeholder="Timeline, Document Vault needs, etc."
								/>
							</Field>
						)}
					</form.Field>

					<form.Field name="acceptedTerms">
						{field => (
							<SignupLegalConsent
								idPrefix="enterprise-register-interest"
								consented={hasConsented}
								onConsentChange={next => {
									setHasConsented(next)
									field.handleChange(next)
								}}
								disabled={isSubmitting}
								actionLabel="submit this request"
							/>
						)}
					</form.Field>

					<Button
						type="submit"
						className="w-full"
						disabled={isSubmitting || !hasConsented}
						data-testid="enterprise-register-interest-submit"
					>
						{isSubmitting ? "Sending…" : "Submit firm details to sales"}
					</Button>
				</FieldGroup>
			</form>
		</div>
	)
}
