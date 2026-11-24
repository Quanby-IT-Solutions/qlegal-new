"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { LocationVerificationModal } from "@/features/document-review/components/location-verification-modal"
import { useUploadLocationGate } from "@/features/document-review/hooks/use-upload-location-gate"
import { isUploadLocationVerificationRequiredError } from "@/features/document-review/lib/upload-location-error"
import {
	useEnterpriseIntakeResolveQuery,
	useEnterpriseIntakeSubmitMutation,
	type EnterpriseIntakeResolve,
	type EnterpriseIntakeSubmitResult,
	type IntakeFieldDefinition,
	type IntakeFieldPrefill,
} from "@/features/enterprise-intake/api/enterprise-intake.hooks"

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

type WizardStep = "welcome" | "auth" | "form" | "review" | "confirmation"

const STEPS: WizardStep[] = ["welcome", "auth", "form", "review", "confirmation"]

function stepIndex(step: WizardStep): number {
	return STEPS.indexOf(step)
}

function OrgAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
	const initials = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")

	if (photoUrl) {
		return (
			// eslint-disable-next-line @next/next/no-img-element
			<img
				src={photoUrl}
				alt={`${name} logo`}
				className="size-20 rounded-2xl object-cover shadow-md ring-1 ring-black/5"
			/>
		)
	}

	return (
		<div
			aria-hidden
			className="from-primary/90 to-primary text-primary-foreground flex size-20 items-center justify-center rounded-2xl bg-linear-to-br text-2xl font-semibold tracking-wide shadow-md"
		>
			{initials || "?"}
		</div>
	)
}

function isAutoFilledField(field: IntakeFieldDefinition): boolean {
	return Boolean(field.prefillFrom)
}

function resolvePrefillDisplayValue(args: {
	field: IntakeFieldDefinition
	intake: EnterpriseIntakeResolve
	sessionName: string
	sessionEmail: string
	formValues: Record<string, string>
}): string {
	const { field, intake, sessionName, sessionEmail, formValues } = args
	switch (field.prefillFrom) {
		case "client_name":
			return sessionName || "Your account name"
		case "client_email":
			return sessionEmail || "Your account email"
		case "employee_label":
			return intake.employeeLabel
		case "sub_org_name":
			return intake.orgName
		case "today":
			return new Date().toISOString().slice(0, 10)
		default:
			return formValues[field.key]?.trim() || "—"
	}
}

function prefillHint(prefill: IntakeFieldPrefill | undefined): string | null {
	switch (prefill) {
		case "client_name":
		case "client_email":
			return "From your account"
		case "employee_label":
			return "From QR invite"
		case "sub_org_name":
			return "Firm name"
		case "today":
			return "Auto date"
		default:
			return null
	}
}

function WizardProgress({ step }: { step: WizardStep }) {
	const labels: Record<WizardStep, string> = {
		welcome: "Start",
		auth: "Sign in",
		form: "Details",
		review: "Review",
		confirmation: "Done",
	}
	const activeIndex = stepIndex(step)

	return (
		<ol className="flex flex-wrap items-center justify-center gap-2 pb-1">
			{STEPS.filter(item => item !== "confirmation").map((item, index) => {
				const done = activeIndex > index
				const active = step === item
				return (
					<li key={item} className="flex items-center gap-2">
						<span
							className={cn(
								"inline-flex size-6 items-center justify-center rounded-full text-[0.6875rem] font-semibold",
								done || active
									? "bg-primary text-primary-foreground"
									: "bg-muted text-muted-foreground"
							)}
						>
							{index + 1}
						</span>
						<span
							className={cn(
								"text-xs font-medium",
								active ? "text-foreground" : "text-muted-foreground"
							)}
						>
							{labels[item]}
						</span>
						{index < STEPS.length - 2 ? (
							<span aria-hidden className="text-muted-foreground/50 hidden sm:inline">
								·
							</span>
						) : null}
					</li>
				)
			})}
		</ol>
	)
}

function groupFieldsBySection(fields: IntakeFieldDefinition[]) {
	const sections = new Map<string, IntakeFieldDefinition[]>()
	for (const field of fields) {
		const section = field.section?.trim() || "Details"
		const existing = sections.get(section) ?? []
		existing.push(field)
		sections.set(section, existing)
	}
	return Array.from(sections.entries())
}

function IntakeFieldInput({
	field,
	value,
	onChange,
	disabled,
}: {
	field: IntakeFieldDefinition
	value: string
	onChange: (value: string) => void
	disabled: boolean
}) {
	const id = `intake-${field.key}`

	if (field.type === "textarea") {
		return (
			<Textarea
				id={id}
				value={value}
				onChange={e => onChange(e.target.value)}
				placeholder={field.placeholder}
				disabled={disabled}
				required={field.required}
				className="min-h-24"
			/>
		)
	}

	if (field.type === "select" && field.options?.length) {
		return (
			<Select
				value={value}
				onValueChange={next => {
					if (typeof next === "string") onChange(next)
				}}
				disabled={disabled}
			>
				<SelectTrigger id={id} className="w-full">
					<SelectValue>{value || field.placeholder || "Select"}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{field.options.map(option => (
						<SelectItem key={option} value={option}>
							{option}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		)
	}

	return (
		<Input
			id={id}
			type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
			value={value}
			onChange={e => onChange(e.target.value)}
			placeholder={field.placeholder}
			disabled={disabled}
			required={field.required}
			className="h-11"
		/>
	)
}

function draftStorageKey(token: string) {
	return `enterprise-intake-draft:${token}`
}

export function IntakeJoinContent({ token }: { token: string }) {
	const reduceMotion = useReducedMotion()
	const resolveQ = useEnterpriseIntakeResolveQuery(token)
	const submitM = useEnterpriseIntakeSubmitMutation()
	const { data: session } = authClient.useSession()

	const [step, setStep] = React.useState<WizardStep>("welcome")
	const [formValues, setFormValues] = React.useState<Record<string, string>>({})
	const [submitResult, setSubmitResult] = React.useState<EnterpriseIntakeSubmitResult | null>(null)
	const draftLoaded = React.useRef(false)
	// The intake is a notarization request, so it needs the same Philippines location check as the
	// upload dialog. Form values stay in place while the check runs.
	const gate = useUploadLocationGate({ userId: session?.user?.id })
	const submitAfterGateRef = React.useRef(false)

	const intake = resolveQ.data
	const sessionEmail = session?.user?.email?.trim() || ""
	const sessionName = session?.user?.name?.trim() || sessionEmail
	const editableFields = React.useMemo(
		() => intake?.fields.filter(field => !isAutoFilledField(field)) ?? [],
		[intake?.fields]
	)
	const loginHref = `/login?redirect=${encodeURIComponent(`/join/intake/${token}`)}` as Route
	const registerHref = `/register?redirect=${encodeURIComponent(`/join/intake/${token}`)}` as Route

	React.useEffect(() => {
		if (draftLoaded.current || !intake) return
		try {
			const raw = sessionStorage.getItem(draftStorageKey(token))
			if (raw) {
				const parsed = JSON.parse(raw) as Record<string, string>
				setFormValues(parsed)
			}
		} catch {
			// ignore invalid draft
		}
		draftLoaded.current = true
	}, [intake, token])

	React.useEffect(() => {
		if (!draftLoaded.current) return
		try {
			sessionStorage.setItem(draftStorageKey(token), JSON.stringify(formValues))
		} catch {
			// ignore storage errors
		}
	}, [formValues, token])

	React.useEffect(() => {
		if (!sessionEmail || step !== "auth") return
		setStep("form")
	}, [sessionEmail, step])

	function updateField(key: string, value: string) {
		setFormValues(current => ({ ...current, [key]: value }))
	}

	function validateForm(): boolean {
		if (!intake) return false
		for (const field of editableFields) {
			if (field.required && !formValues[field.key]?.trim()) {
				toast.error(`Please fill in ${field.label}`)
				return false
			}
		}
		return true
	}

	async function submitIntake() {
		try {
			const result = await submitM.mutateAsync({
				token,
				formValues,
			})
			setSubmitResult(result)
			sessionStorage.removeItem(draftStorageKey(token))
			setStep("confirmation")
			toast.success("Intake submitted")
		} catch (err) {
			if (isUploadLocationVerificationRequiredError(err)) {
				// Stale or missing location record: verify again, keep the form, no generic toast and no
				// automatic resubmit.
				submitAfterGateRef.current = false
				gate.reverify()
				return
			}
			toast.error(getOrpcMutationErrorMessage(err, "Failed to submit intake"))
		}
	}

	function handleSubmit() {
		if (!validateForm()) return
		if (gate.start()) {
			void submitIntake()
			return
		}
		submitAfterGateRef.current = true
	}

	function handleGateClose() {
		submitAfterGateRef.current = false
		gate.cancel()
	}

	const gateVerifiedEpoch = gate.verifiedEpoch
	React.useEffect(() => {
		if (gateVerifiedEpoch === 0 || !submitAfterGateRef.current) return
		submitAfterGateRef.current = false
		void submitIntake()
		// `submitIntake` reads the latest form values; only a passed gate should trigger it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [gateVerifiedEpoch])

	const currentStep = stepIndex(step) + 1
	const totalSteps = STEPS.length - 1

	return (
		<div className="relative flex min-h-screen flex-col overflow-hidden">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_55%),radial-gradient(ellipse_at_bottom_right,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_45%)]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] [background-size:48px_48px] opacity-[0.35]"
			/>

			<header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
				<Logo size="sm" href={"/" as Route} />
				{step !== "confirmation" ? (
					<p className="text-muted-foreground hidden text-sm sm:block">
						Step {Math.min(currentStep, totalSteps)} of {totalSteps}
					</p>
				) : null}
			</header>

			<main className="relative z-10 flex flex-1 items-center justify-center px-4 pt-4 pb-16">
				<motion.div
					className="w-full max-w-lg"
					initial={reduceMotion ? false : "hidden"}
					animate="visible"
					variants={fadeUp}
				>
					<div className="bg-card/90 border-border/70 overflow-hidden rounded-3xl border shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] backdrop-blur-md">
						<div className="from-primary/12 via-primary/5 flex flex-col items-center gap-4 bg-linear-to-b to-transparent px-6 pt-8 pb-2 text-center sm:px-8">
							{resolveQ.isPending ? (
								<div className="bg-muted size-20 animate-pulse rounded-2xl" />
							) : intake ? (
								<OrgAvatar name={intake.orgName} photoUrl={intake.photoUrl} />
							) : (
								<div className="bg-destructive/10 text-destructive flex size-20 items-center justify-center rounded-2xl text-2xl font-semibold">
									!
								</div>
							)}

							<div className="space-y-3">
								<WizardProgress step={step} />
								<div className="space-y-1.5">
									<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
										Enterprise intake
									</p>
									<h1 className="font-montserrat text-foreground text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
										{intake?.orgName ?? "Organization"}
									</h1>
									{intake ? (
										<p className="text-muted-foreground mx-auto max-w-md text-sm leading-relaxed">
											{intake.documentTitle}
											{intake.employeeLabel ? (
												<>
													{" "}
													· Invited by{" "}
													<span className="text-foreground font-medium">
														{intake.employeeLabel}
													</span>
												</>
											) : null}
										</p>
									) : null}
								</div>
							</div>
						</div>

						<div className="space-y-5 px-6 py-7 sm:px-8">
							{resolveQ.isError ? (
								<p className="text-destructive bg-destructive/10 rounded-xl px-3 py-2.5 text-sm">
									{resolveQ.error instanceof Error
										? resolveQ.error.message
										: "This intake link is invalid or has expired."}
								</p>
							) : null}

							{step === "welcome" && intake ? (
								<div className="space-y-4">
									<p className="text-muted-foreground text-sm leading-relaxed">
										Complete a short intake form so we can prepare your{" "}
										<span className="text-foreground font-medium">{intake.documentTitle}</span> and
										connect you with a notary from {intake.orgName}.
									</p>
									<Button
										size="lg"
										className="h-11 w-full text-base"
										onClick={() => setStep(sessionEmail ? "form" : "auth")}
									>
										Get started
									</Button>
								</div>
							) : null}

							{step === "auth" ? (
								<div className="space-y-4">
									<p className="text-muted-foreground text-sm leading-relaxed">
										Sign in or create a {brand.shortName} account to submit your intake. We will use
										your account to prepare the document and assign a notary.
									</p>
									<div className="flex flex-col gap-2.5">
										<Link
											href={registerHref}
											className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
										>
											Create account
										</Link>
										<Link
											href={loginHref}
											className={cn(
												buttonVariants({ variant: "outline", size: "lg" }),
												"h-11 w-full text-base"
											)}
										>
											Sign in
										</Link>
									</div>
									<Button
										type="button"
										variant="ghost"
										className="w-full"
										onClick={() => setStep("welcome")}
									>
										Back
									</Button>
								</div>
							) : null}

							{step === "form" && intake ? (
								<div className="space-y-5">
									{sessionName ? (
										<div className="bg-muted/40 rounded-xl border px-3 py-2.5 text-sm">
											Signed in as{" "}
											<span className="text-foreground font-medium">{sessionName}</span>
											{intake.fields.some(field => field.prefillFrom === "client_name") ? (
												<span className="text-muted-foreground">
													{" "}
													— your name will be added to the document automatically.
												</span>
											) : null}
										</div>
									) : null}
									{editableFields.length === 0 ? (
										<p className="text-muted-foreground text-sm leading-relaxed">
											All document fields are filled automatically from your account. Continue to
											review and submit.
										</p>
									) : (
										groupFieldsBySection(editableFields).map(([section, fields]) => (
											<div key={section} className="space-y-3">
												<h2 className="text-foreground text-sm font-semibold">{section}</h2>
												{fields.map(field => (
													<div key={field.key} className="space-y-2">
														<Label htmlFor={`intake-${field.key}`}>{field.label}</Label>
														<IntakeFieldInput
															field={field}
															value={formValues[field.key] ?? ""}
															onChange={value => updateField(field.key, value)}
															disabled={submitM.isPending}
														/>
													</div>
												))}
											</div>
										))
									)}
									<div className="flex gap-2 pt-2">
										<Button
											type="button"
											variant="outline"
											className="flex-1"
											onClick={() => setStep(sessionEmail ? "welcome" : "auth")}
										>
											Back
										</Button>
										<Button
											type="button"
											className="flex-1"
											onClick={() => {
												if (validateForm()) setStep("review")
											}}
										>
											Review
										</Button>
									</div>
								</div>
							) : null}

							{step === "review" && intake ? (
								<div className="space-y-5">
									<div className="space-y-3 rounded-2xl border p-4">
										{intake.fields.map(field => {
											const hint = prefillHint(field.prefillFrom)
											const value = resolvePrefillDisplayValue({
												field,
												intake,
												sessionName,
												sessionEmail,
												formValues,
											})
											return (
												<div
													key={field.key}
													className="flex flex-col gap-1 border-b pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-start sm:gap-4"
												>
													<div className="min-w-36 shrink-0">
														<span className="text-muted-foreground text-sm">{field.label}</span>
														{hint ? (
															<Badge
																variant="secondary"
																className="mt-1 block w-fit text-[0.625rem]"
															>
																{hint}
															</Badge>
														) : null}
													</div>
													<span className="text-foreground text-sm font-medium">{value}</span>
												</div>
											)
										})}
									</div>
									<div className="flex gap-2">
										<Button
											type="button"
											variant="outline"
											className="flex-1"
											onClick={() => setStep("form")}
											disabled={submitM.isPending}
										>
											Edit
										</Button>
										<Button
											type="button"
											className="flex-1"
											disabled={submitM.isPending}
											onClick={handleSubmit}
										>
											{submitM.isPending ? "Submitting…" : "Submit intake"}
										</Button>
									</div>
								</div>
							) : null}

							{step === "confirmation" && submitResult ? (
								<div className="space-y-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 px-4 py-5 text-center">
									<div className="space-y-2">
										<p className="text-foreground text-sm font-medium">Intake submitted</p>
										<p className="text-muted-foreground text-sm leading-relaxed">
											Your {submitResult.orgName} intake was assigned to{" "}
											<span className="text-foreground font-medium">
												{submitResult.assignedEnpName}
											</span>
											. Continue to review your document and book notarization.
										</p>
									</div>
									<Link
										href={submitResult.nextUrl as Route}
										className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
									>
										Continue
									</Link>
								</div>
							) : null}
						</div>
					</div>
				</motion.div>
			</main>
			<LocationVerificationModal
				open={gate.modalOpen}
				view={gate.view}
				onRetry={gate.retry}
				onClose={handleGateClose}
				onEnableLocation={gate.acceptBrowserLocation}
				onEnableLocationDenied={gate.markRecoveryFailed}
			/>
		</div>
	)
}
