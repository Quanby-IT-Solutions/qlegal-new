"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	ArrowLeft01Icon,
	CheckmarkCircle02Icon,
	FileValidationIcon,
	UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useForm } from "@tanstack/react-form"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { cn, getAppUrl } from "@/core/lib/utils"
import { GooglePrivacyConsentDialog } from "@/features/auth/components/google-privacy-consent-dialog"
import { LegalDocumentSheet } from "@/features/auth/components/legal-document-sheet"
import { PasswordInput } from "@/features/auth/components/password-input"
import { GoogleIcon } from "@/features/auth/components/social-icons"
import { authClient } from "@/services/better-auth/auth-client"

import { useBusinessRegisterMutation } from "../api/business-register.hooks"
import { BusinessRegisterSchema } from "../api/business-register.schema"

const BACK_FALLBACK = "/#get-started" as const

const fieldInputClass =
	"h-10 bg-background dark:border-white/12 dark:bg-white/[0.04] dark:placeholder:text-white/35"

const BUSINESS_HIGHLIGHTS = [
	{
		icon: UserCheck01Icon,
		title: "Built for firms and enterprises",
		description: "Team workspaces, admin controls, and volume-ready notarization workflows.",
	},
	{
		icon: FileValidationIcon,
		title: "Compliance-first infrastructure",
		description: "Identity-linked sessions, audit trails, and Supreme Court–aligned records.",
	},
	{
		icon: CheckmarkCircle02Icon,
		title: "Priority onboarding support",
		description: "Work with our team on integrations, white labeling, and rollout.",
	},
] as const

export function BusinessRegisterForm() {
	const router = useRouter()
	const { mutateAsync: register, isPending, isError, error } = useBusinessRegisterMutation()
	const [hasConsented, setHasConsented] = React.useState(false)
	const [googleConsented, setGoogleConsented] = React.useState(false)
	const [googleConsentDialogOpen, setGoogleConsentDialogOpen] = React.useState(false)
	const [googlePending, setGooglePending] = React.useState(false)

	const form = useForm({
		defaultValues: {
			firstName: "",
			lastName: "",
			businessName: "",
			email: "",
			password: "",
		},
		validators: {
			onSubmit: BusinessRegisterSchema,
		},
		onSubmit: async ({ value }) => {
			await register(value)
		},
	})

	const handleBack = React.useCallback(() => {
		if (typeof window !== "undefined" && window.history.length > 1) {
			router.back()
			return
		}
		router.push(BACK_FALLBACK as Route)
	}, [router])

	const startGoogleSignUp = React.useCallback(async () => {
		setGooglePending(true)
		try {
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: `${getAppUrl()}/oauth/callback`,
			})
			if (result?.error) {
				setGooglePending(false)
			}
		} catch {
			setGooglePending(false)
		}
	}, [])

	const handleGoogleClick = React.useCallback(() => {
		if (googleConsented || hasConsented) {
			void startGoogleSignUp()
			return
		}
		setGoogleConsentDialogOpen(true)
	}, [googleConsented, hasConsented, startGoogleSignUp])

	const handleConfirmGoogleConsent = React.useCallback(() => {
		setGoogleConsented(true)
		setHasConsented(true)
		setGoogleConsentDialogOpen(false)
		try {
			sessionStorage.setItem("ql-terms-consented", "1")
		} catch {
			/* ignore */
		}
		void startGoogleSignUp()
	}, [startGoogleSignUp])

	const busy = isPending || googlePending

	return (
		<div className="bg-background flex min-h-dvh w-full flex-col lg:flex-row dark:bg-[#121018]">
			{/* Form column */}
			<section className="relative flex min-h-dvh w-full flex-1 flex-col lg:max-w-[52%] xl:max-w-[48%]">
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 dark:hidden"
					style={{
						background:
							"radial-gradient(ellipse 80% 50% at 0% 0%, rgb(91 26 128 / 0.06), transparent 55%)",
					}}
				/>

				<header className="relative z-10 flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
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
						<p className="text-muted-foreground hidden text-sm sm:block dark:text-white/55">
							Already have an account?{" "}
							<Link
								href={"/login" as Route}
								className="text-foreground font-medium underline-offset-4 hover:underline dark:text-white"
							>
								Log in
							</Link>
						</p>
						<div className="rounded-full border border-transparent p-0.5 dark:border-white/10 dark:bg-white/5">
							<ThemeSwitcher />
						</div>
					</div>
				</header>

				<div className="relative z-10 flex flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:px-10 xl:px-14">
					<div className="mx-auto w-full max-w-[26rem] lg:mx-0 lg:max-w-[28rem]">
						<div className="mb-6 space-y-1.5 lg:mb-7">
							<p className="text-primary text-[11px] font-semibold tracking-[0.16em] uppercase dark:text-violet-300">
								Business
							</p>
							<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
								Join Quanby Legal for Business
							</h1>
							<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/55">
								One account for your firm — sign, verify, and collaborate with your team.
							</p>
						</div>

						<form
							className="space-y-0"
							onSubmit={e => {
								e.preventDefault()
								if (!hasConsented) return
								form.handleSubmit()
							}}
						>
							<FieldGroup className="gap-3.5">
								{isError ? (
									<div
										className="border-destructive/30 bg-destructive/8 text-destructive rounded-lg border px-3 py-2 text-sm"
										role="alert"
									>
										{error instanceof Error ? error.message : "An unexpected error occurred"}
									</div>
								) : null}

								<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:items-start">
									<form.Field
										name="firstName"
										children={field => {
											const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
											return (
												<Field data-invalid={isInvalid} className="gap-1.5">
													<FieldLabel
														htmlFor={field.name}
														className="text-muted-foreground text-xs font-medium dark:text-white/65"
													>
														First name
													</FieldLabel>
													<Input
														id={field.name}
														name={field.name}
														value={field.state.value}
														onBlur={field.handleBlur}
														onChange={e => field.handleChange(e.target.value)}
														aria-invalid={isInvalid}
														autoComplete="given-name"
														disabled={busy}
														placeholder="Jane"
														className={fieldInputClass}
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
													<FieldLabel
														htmlFor={field.name}
														className="text-muted-foreground text-xs font-medium dark:text-white/65"
													>
														Last name
													</FieldLabel>
													<Input
														id={field.name}
														name={field.name}
														value={field.state.value}
														onBlur={field.handleBlur}
														onChange={e => field.handleChange(e.target.value)}
														aria-invalid={isInvalid}
														autoComplete="family-name"
														disabled={busy}
														placeholder="Doe"
														className={fieldInputClass}
													/>
													{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
												</Field>
											)
										}}
									/>
								</div>

								<form.Field
									name="businessName"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid} className="gap-1.5">
												<FieldLabel
													htmlFor={field.name}
													className="text-muted-foreground text-xs font-medium dark:text-white/65"
												>
													Business name
												</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													value={field.state.value}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													autoComplete="organization"
													disabled={busy}
													placeholder="Acme Legal LLP"
													className={fieldInputClass}
												/>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>

								<form.Field
									name="email"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid} className="gap-1.5">
												<FieldLabel
													htmlFor={field.name}
													className="text-muted-foreground text-xs font-medium dark:text-white/65"
												>
													Business email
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
													disabled={busy}
													placeholder="jane@acme.legal"
													required
													className={fieldInputClass}
												/>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>

								<form.Field
									name="password"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid} className="gap-1.5">
												<FieldLabel
													htmlFor={field.name}
													className="text-muted-foreground text-xs font-medium dark:text-white/65"
												>
													Create password
												</FieldLabel>
												<PasswordInput
													id={field.name}
													name={field.name}
													value={field.state.value}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													autoComplete="new-password"
													disabled={busy}
													required
													className={fieldInputClass}
												/>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>

								<FieldDescription className="text-muted-foreground pt-0.5 text-left text-[11px] leading-snug dark:text-white/45">
									<span className="inline-flex items-start gap-2">
										<Checkbox
											id="business-register-consent"
											className="mt-0.5 shrink-0 after:content-none dark:border-white/25"
											checked={hasConsented}
											disabled={busy}
											onCheckedChange={checked => setHasConsented(checked === true)}
											aria-label="Agree to terms and privacy"
										/>
										<label
											htmlFor="business-register-consent"
											className="cursor-pointer select-none"
										>
											By signing up you agree to our{" "}
											<LegalDocumentSheet document="enb-guidelines" /> and processing under{" "}
											<LegalDocumentSheet document="ra10173" />.
										</label>
									</span>
								</FieldDescription>

								<div className="space-y-2.5 pt-1">
									<Button
										type="submit"
										disabled={busy || !hasConsented}
										className="h-10 w-full text-sm font-semibold"
									>
										{isPending ? "Creating account…" : "Sign up"}
									</Button>

									<div className="flex items-center gap-3">
										<div className="via-border to-border/40 h-px flex-1 bg-linear-to-r from-transparent dark:via-white/12" />
										<span className="text-muted-foreground text-[10px] tracking-wider uppercase dark:text-white/40">
											or
										</span>
										<div className="via-border to-border/40 h-px flex-1 bg-linear-to-l from-transparent dark:via-white/12" />
									</div>

									<Button
										type="button"
										variant="outline"
										disabled={busy}
										onClick={handleGoogleClick}
										className="border-border/80 h-10 w-full gap-2.5 text-sm font-medium dark:border-white/12 dark:bg-white/[0.03] dark:text-white dark:hover:bg-white/[0.07]"
									>
										<span className="size-4 shrink-0">
											<GoogleIcon />
										</span>
										{googlePending ? "Redirecting…" : "Sign up with Google"}
									</Button>
								</div>
							</FieldGroup>
						</form>

						<p className="text-muted-foreground mt-6 text-xs leading-relaxed dark:text-white/45">
							Looking for personal notarization?{" "}
							<Link
								href={"/" as Route}
								className="text-foreground font-medium underline-offset-2 hover:underline dark:text-white/80"
							>
								Notarize a document
							</Link>
						</p>
						<p className="text-muted-foreground mt-2 text-xs sm:hidden dark:text-white/45">
							Already have an account?{" "}
							<Link
								href={"/login" as Route}
								className="text-foreground font-medium underline dark:text-white"
							>
								Log in
							</Link>
						</p>
					</div>
				</div>
			</section>

			{/* Brand panel */}
			<aside className="relative hidden min-h-dvh overflow-hidden lg:flex lg:w-[48%] lg:flex-col lg:justify-between xl:w-[52%]">
				<div
					aria-hidden
					className="absolute inset-0"
					style={{
						background:
							"radial-gradient(ellipse 85% 75% at 55% 40%, rgb(110 35 150 / 0.98) 0%, rgb(55 16 85 / 0.98) 42%, rgb(18 6 32) 100%)",
					}}
				/>
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
				>
					<img
						src="/qlegal-mark.png"
						alt=""
						width={800}
						height={800}
						className="size-[min(42rem,95%)] max-w-none object-contain opacity-40 blur-[10px] select-none"
					/>
					<img
						src="/qlegal-mark.png"
						alt=""
						width={640}
						height={640}
						className="absolute size-[min(30rem,72%)] max-w-none object-contain opacity-35 blur-[6px] select-none"
					/>
				</div>
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 opacity-[0.14]"
					style={{
						backgroundImage:
							"radial-gradient(circle at 1px 1px, rgb(255 255 255 / 0.35) 1px, transparent 0)",
						backgroundSize: "28px 28px",
					}}
				/>
				<div
					aria-hidden
					className="pointer-events-none absolute top-1/3 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-fuchsia-400/18 blur-3xl"
				/>
				<div
					aria-hidden
					className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-black/35 to-transparent"
				/>

				<div className="relative z-10 flex flex-1 flex-col justify-between px-10 py-12 xl:px-14 xl:py-14">
					<div>
						<Image
							src="/qlegal_long.png"
							alt="Quanby Legal"
							width={240}
							height={64}
							priority
							className="h-10 w-auto object-contain brightness-0 invert xl:h-11"
						/>
					</div>

					<div className="max-w-md space-y-8">
						<div className="space-y-3">
							<p className="text-[11px] font-semibold tracking-[0.18em] text-white/55 uppercase">
								For teams that notarize at scale
							</p>
							<h2 className="text-3xl leading-tight font-semibold tracking-tight text-white xl:text-4xl">
								Enterprise-ready notarization for firms, ENPs, and government.
							</h2>
							<p className="text-sm leading-relaxed text-white/75 xl:text-base">
								Connect workflows, manage high volume, and keep every notarization identity-linked
								and audit-ready.
							</p>
						</div>

						<ul className="space-y-4">
							{BUSINESS_HIGHLIGHTS.map(item => (
								<li key={item.title} className="flex gap-3">
									<span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white">
										<HugeiconsIcon icon={item.icon} strokeWidth={1.75} className="size-4" />
									</span>
									<div className="min-w-0">
										<p className="text-sm font-medium text-white">{item.title}</p>
										<p className="mt-0.5 text-sm leading-snug text-white/65">{item.description}</p>
									</div>
								</li>
							))}
						</ul>
					</div>

					<p className="text-xs text-white/45">
						&copy; {new Date().getFullYear()} Quanby Legal
					</p>
				</div>
			</aside>

			<GooglePrivacyConsentDialog
				open={googleConsentDialogOpen}
				onOpenChange={setGoogleConsentDialogOpen}
				consented={googleConsented}
				onConsentChange={setGoogleConsented}
				onConfirm={handleConfirmGoogleConsent}
				isPending={googlePending}
			/>
		</div>
	)
}
