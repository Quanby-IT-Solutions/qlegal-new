"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useForm } from "@tanstack/react-form"
import { motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { trackLandingConversion } from "@/core/lib/google-ads-conversions"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"

import { HELP_OPTIONS, TalkToSalesSchema } from "./talk-to-sales.schema"

const TERMS_HREF = "/terms-of-use" as Route
const PRIVACY_HREF = "/privacy-policy" as Route

const fieldClass =
	"h-10 w-full bg-background dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"

const fadeUp = {
	hidden: { opacity: 0, y: 16 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.4, ease: "easeOut" as const },
	},
}

const fadeIn = {
	hidden: { opacity: 0 },
	visible: {
		opacity: 1,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

const slideInRight = {
	hidden: { opacity: 0, x: 28 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.5, ease: "easeOut" as const, delay: 0.08 },
	},
}

const stagger = {
	hidden: {},
	visible: {
		transition: { staggerChildren: 0.08, delayChildren: 0.06 },
	},
}

type SalesLeadHelpTopic = (typeof HELP_OPTIONS)[number]["value"]

type FormValuesSubscriptionState = {
	values: Record<string, unknown>
}

interface SalesLeadSubmitInput {
	firstName: string
	lastName: string
	companyName: string
	title: string
	email: string
	phone?: string
	helpTopic: SalesLeadHelpTopic
	helpDetails?: string
}

interface SalesLeadApiClient {
	salesLead: {
		submit: (input: SalesLeadSubmitInput) => Promise<unknown>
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

export function TalkToSalesAsideMessage() {
	return (
		<p className="max-w-sm text-sm leading-relaxed text-white/90">
			Talk with <strong className="font-bold">QLegal</strong> about enterprise notarization, ENP
			workflows, and secure integrations for your organization.
		</p>
	)
}

export function TalkToSalesHeaderLogo() {
	return <Logo href={"/" as Route} text="QLegal" size="sm" className="truncate dark:text-white" />
}

export function TalkToSalesContent() {
	const router = useRouter()
	const [isSubmitting, setIsSubmitting] = React.useState(false)
	const [submitted, setSubmitted] = React.useState(false)
	const shouldReduceMotion = useReducedMotion()
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	const form = useForm({
		defaultValues: {
			firstName: "",
			lastName: "",
			companyName: "",
			title: "",
			email: "",
			phone: "",
			helpTopic: "",
			helpDetails: "",
			acceptedTerms: false,
		},
		validators: {
			onSubmit: TalkToSalesSchema,
		},
		onSubmit: async ({ value }) => {
			const helpTopic = HELP_OPTIONS.find(option => option.value === value.helpTopic)?.value
			if (!helpTopic) {
				toast.error("Please select how we can help.")
				return
			}

			if (!value.acceptedTerms) {
				toast.error(
					"Please agree to the Terms of Use, Privacy Policy, and data sharing guidelines."
				)
				return
			}

			setIsSubmitting(true)
			try {
				await (orpcClient as unknown as SalesLeadApiClient).salesLead.submit({
					firstName: value.firstName.trim(),
					lastName: value.lastName.trim(),
					companyName: value.companyName.trim(),
					title: value.title.trim(),
					email: value.email.trim(),
					phone: value.phone.trim(),
					helpTopic,
					helpDetails: value.helpDetails.trim(),
				})
				trackLandingConversion("talk_to_sales_submit")
				setSubmitted(true)
				form.reset()
				toast.success("Thanks — we received your request.", {
					description: "Our sales team will follow up shortly.",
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

	return (
		<div className="bg-background flex min-h-dvh w-full flex-col dark:bg-[#121018]">
			<motion.header
				className="border-border/60 relative z-20 flex h-14 items-center justify-between gap-3 border-b px-4 sm:px-6 lg:px-8 dark:border-white/8"
				variants={shouldReduceMotion ? undefined : fadeIn}
				{...motionProps}
			>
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
					<TalkToSalesHeaderLogo />
				</div>
				<div className="flex shrink-0 items-center gap-2 sm:gap-3">
					<Link
						href={"/register" as Route}
						className={cn(
							buttonVariants({ size: "sm" }),
							"hidden h-8 px-3 text-xs font-semibold sm:inline-flex"
						)}
					>
						Get QLegal
					</Link>
					<div className="rounded-full border border-transparent p-0.5 dark:border-white/10 dark:bg-white/5">
						<ThemeSwitcher />
					</div>
				</div>
			</motion.header>

			<div className="flex flex-1 flex-col lg:flex-row">
				<section className="relative flex w-full flex-1 flex-col lg:max-w-[52%] xl:max-w-[48%]">
					<div className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-8 lg:px-10 xl:px-14">
						<motion.div
							className="mx-auto w-full max-w-[34rem] lg:mx-0"
							variants={shouldReduceMotion ? undefined : stagger}
							{...motionProps}
						>
							<motion.h1
								className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl dark:text-white"
								variants={shouldReduceMotion ? undefined : fadeUp}
							>
								Talk to Sales
							</motion.h1>
							<motion.p
								className="text-muted-foreground mt-2 max-w-md text-justify text-sm leading-relaxed dark:text-white/55"
								variants={shouldReduceMotion ? undefined : fadeUp}
							>
								Looking for a tailored solution for your organization? Tell us about your
								requirements and our team will help you explore QLegal demos, enterprise plans,
								integrations and customized solutions.
							</motion.p>

							{submitted ? (
								<motion.div
									className="border-border/70 bg-muted/40 mt-8 rounded-xl border p-6 dark:border-white/10 dark:bg-white/[0.04]"
									variants={shouldReduceMotion ? undefined : fadeUp}
								>
									<p className="text-foreground text-base font-semibold dark:text-white">
										Request received
									</p>
									<p className="text-muted-foreground mt-2 text-sm leading-relaxed dark:text-white/55">
										Thanks for reaching out. Our sales team will review your details and follow up
										soon.
									</p>
									<Button
										type="button"
										variant="outline"
										className="mt-5"
										onClick={() => setSubmitted(false)}
									>
										Submit another request
									</Button>
								</motion.div>
							) : (
								<motion.form
									className="mt-8"
									variants={shouldReduceMotion ? undefined : fadeUp}
									onSubmit={(e: React.FormEvent<HTMLFormElement>) => {
										e.preventDefault()
										form.handleSubmit()
									}}
								>
									<FieldGroup className="gap-4">
										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
											<form.Field
												name="firstName"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
																First name*
															</FieldLabel>
															<Input
																id={field.name}
																name={field.name}
																value={field.state.value}
																onBlur={field.handleBlur}
																onChange={e => field.handleChange(e.target.value)}
																aria-invalid={isInvalid}
																autoComplete="given-name"
																disabled={isSubmitting}
																className={fieldClass}
															/>
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
											<form.Field
												name="lastName"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
																Last name*
															</FieldLabel>
															<Input
																id={field.name}
																name={field.name}
																value={field.state.value}
																onBlur={field.handleBlur}
																onChange={e => field.handleChange(e.target.value)}
																aria-invalid={isInvalid}
																autoComplete="family-name"
																disabled={isSubmitting}
																className={fieldClass}
															/>
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
										</div>

										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
											<form.Field
												name="companyName"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
																Company Name*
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
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
											<form.Field
												name="title"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
																Title*
															</FieldLabel>
															<Input
																id={field.name}
																name={field.name}
																value={field.state.value}
																onBlur={field.handleBlur}
																onChange={e => field.handleChange(e.target.value)}
																aria-invalid={isInvalid}
																autoComplete="organization-title"
																disabled={isSubmitting}
																placeholder="e.g. Managing Partner"
																className={fieldClass}
															/>
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
										</div>

										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
											<form.Field
												name="email"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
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
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
											<form.Field
												name="phone"
												children={field => {
													const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
													return (
														<Field data-invalid={isInvalid} className="gap-1.5">
															<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
																Phone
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
															{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
														</Field>
													)
												}}
											/>
										</div>

										<form.Field
											name="helpTopic"
											children={field => {
												const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
												return (
													<Field data-invalid={isInvalid} className="gap-1.5">
														<FieldLabel htmlFor={field.name} className="text-xs font-semibold">
															How can we help you today?*
														</FieldLabel>
														<Select
															value={field.state.value || "__unset__"}
															onValueChange={value =>
																field.handleChange(value === "__unset__" ? "" : String(value))
															}
															disabled={isSubmitting}
														>
															<SelectTrigger
																id={field.name}
																className={cn(fieldClass, "w-full justify-between")}
															>
																<SelectValue>Please select</SelectValue>
															</SelectTrigger>
															<SelectContent>
																<SelectItem value="__unset__">Please select</SelectItem>
																{HELP_OPTIONS.map(option => (
																	<SelectItem key={option.value} value={option.value}>
																		{option.label}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
														{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
													</Field>
												)
											}}
										/>

										<form.Subscribe>
											{(state: FormValuesSubscriptionState) => {
												const isHelpDetailsRequired = state.values.helpTopic === "other"
												return (
													<form.Field
														name="helpDetails"
														children={field => {
															const isInvalid =
																field.state.meta.isTouched && !field.state.meta.isValid
															return (
																<Field data-invalid={isInvalid} className="gap-1.5">
																	<FieldLabel
																		htmlFor={field.name}
																		className="text-xs font-semibold"
																	>
																		{isHelpDetailsRequired
																			? "Tell us how we can help*"
																			: "Tell us more (optional)"}
																	</FieldLabel>
																	<Textarea
																		id={field.name}
																		name={field.name}
																		value={field.state.value}
																		onBlur={field.handleBlur}
																		onChange={e => field.handleChange(e.target.value)}
																		aria-invalid={isInvalid}
																		disabled={isSubmitting}
																		placeholder="Describe your needs, timeline, or any questions…"
																		rows={4}
																		className="bg-background min-h-24 w-full dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"
																	/>
																	{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
																</Field>
															)
														}}
													/>
												)
											}}
										</form.Subscribe>

										<form.Field
											name="acceptedTerms"
											children={field => {
												const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
												return (
													<Field data-invalid={isInvalid} className="gap-1.5">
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
																aria-label="Agree to Terms of Use, Privacy Policy, and data sharing guidelines"
															/>
															<label
																htmlFor={field.name}
																className="text-muted-foreground min-w-0 flex-1 cursor-pointer text-justify text-[11px] leading-relaxed select-none dark:text-white/45"
															>
																By submitting this form you agree to our{" "}
																<Link
																	href={TERMS_HREF}
																	target="_blank"
																	rel="noopener noreferrer"
																	className="text-primary underline underline-offset-2"
																	onClick={(event: React.MouseEvent<HTMLAnchorElement>) =>
																		event.stopPropagation()
																	}
																>
																	Terms of Use
																</Link>
																,{" "}
																<Link
																	href={PRIVACY_HREF}
																	target="_blank"
																	rel="noopener noreferrer"
																	className="text-primary underline underline-offset-2"
																	onClick={(event: React.MouseEvent<HTMLAnchorElement>) =>
																		event.stopPropagation()
																	}
																>
																	Privacy Policy
																</Link>
																, Electronic Notarization Data Sharing Guidelines and processing
																under Republic Act No. 10173 or the &ldquo;Data Privacy Act of
																2012&rdquo;.
															</label>
														</span>
														{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
													</Field>
												)
											}}
										/>

										<form.Subscribe>
											{(state: FormValuesSubscriptionState) => (
												<Button
													type="submit"
													disabled={isSubmitting || state.values.acceptedTerms !== true}
													className="h-10 w-full text-sm font-semibold sm:w-auto sm:min-w-36"
												>
													{isSubmitting ? "Submitting…" : "Submit"}
												</Button>
											)}
										</form.Subscribe>
									</FieldGroup>
								</motion.form>
							)}
						</motion.div>
					</div>
				</section>

				<motion.aside
					className="relative hidden min-h-[28rem] overflow-hidden lg:block lg:min-h-auto lg:w-[48%] xl:w-[52%]"
					variants={shouldReduceMotion ? undefined : slideInRight}
					{...motionProps}
				>
					<Image
						src="/home/talk-to-sales-meeting.png"
						alt="Enterprise sales meeting room with proposal materials and laptop"
						fill
						priority
						sizes="(min-width: 1024px) 52vw, 100vw"
						className="object-cover object-center"
					/>
					<div
						aria-hidden
						className="absolute inset-0 bg-linear-to-t from-[rgb(18_6_32_/0.45)] via-transparent to-[rgb(18_6_32_/0.15)]"
					/>
					<div className="absolute inset-x-0 bottom-0 p-8 xl:p-10">
						<TalkToSalesAsideMessage />
					</div>
				</motion.aside>
			</div>
		</div>
	)
}
