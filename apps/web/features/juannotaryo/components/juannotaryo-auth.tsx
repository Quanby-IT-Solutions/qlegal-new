"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { PhilippinePhoneSchema, normalizePhilippineMobile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { sanitizePhoneInput } from "@/core/lib/phone-input"
import { useLoginMutation } from "@/features/auth/login/api/login.hooks"
import { LoginSchema } from "@/features/auth/login/api/login.schema"
import { useRegisterMutation } from "@/features/auth/register/api/register.hooks"
import { RegisterSchema } from "@/features/auth/register/api/register.schema"
import { saveOAuthSignupPhone } from "@/features/auth/lib/oauth-signup-phone"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshOAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

import { useChannelBrand } from "./channel-brand-context"
import { JnImage } from "./juannotaryo-brand"
import {
	ArrowRightIcon,
	BackIcon,
	CheckIcon,
	EyeIcon,
	EyeOffIcon,
	LockIcon,
	MailIcon,
	PhoneIcon,
	ShieldIcon,
	UserIcon,
} from "./juannotaryo-icons"
import type { PendingBooking } from "./juannotaryo-nav"

type Fields = {
	firstName: string
	lastName: string
	phone: string
	email: string
	password: string
}

const EMPTY: Fields = { firstName: "", lastName: "", phone: "", email: "", password: "" }

function firstIssue(error: { issues: { message: string }[] } | undefined): string | null {
	return error?.issues[0]?.message ?? null
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error && error.message ? error.message : fallback
}

/** Google's four-colour "G" (the shared GoogleIcon is monochrome and would be tinted blue here). */
function GoogleGIcon() {
	return (
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true">
			<path
				fill="#FFC107"
				d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"
			/>
			<path
				fill="#FF3D00"
				d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
			/>
			<path
				fill="#4CAF50"
				d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
			/>
			<path
				fill="#1976D2"
				d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
			/>
		</svg>
	)
}

function AuthPanel({ onBack }: { onBack: () => void }) {
	const brand = useChannelBrand()
	return (
		<aside className="auth-panel">
			<div className="ap-top">
				<button type="button" className="back-pill" aria-label="Back" onClick={onBack}>
					<BackIcon />
					Back
				</button>
			</div>
			<div className="ap-brand">
				<span className="logo-chip">
					<JnImage asset="logo" alt={brand.logoAlt} />
				</span>
			</div>
			<div className="ap-body">
				<p className="eyebrow">{brand.tagline}</p>
				<h2>
					Your documents,
					<br />
					notarized <span>online.</span>
				</h2>
				<p className="ap-lead">
					Book a commissioned Electronic Notary Public or talk to a lawyer — from anywhere in the
					Philippines.
				</p>
				<ul className="ap-list">
					{[
						"Book an Electronic Notary Public",
						"Consult a lawyer from anywhere",
						"Secure, paperless, no long lines",
					].map((item, k) => (
						<li key={item} style={{ "--k": k } as React.CSSProperties}>
							<i>
								<CheckIcon />
							</i>
							{item}
						</li>
					))}
				</ul>
			</div>
			<div className="ap-art" aria-hidden="true">
				<div className="a-doc">
					<div className="bar" />
					<div className="ln" />
					<div className="ln" />
					<div className="ln s" />
					<div className="ln" />
					<div className="ln s" />
					<div className="sig">J. dela Cruz</div>
					<div className="sigline" />
				</div>
				<div className="a-seal">
					<span>
						<JnImage asset="mark" alt="" />
					</span>
				</div>
				<div className="a-chip c1">
					<i>
						<CheckIcon />
					</i>
					Notarized online
				</div>
				<div className="a-chip c2">
					<i>
						<CheckIcon />
					</i>
					Secure &amp; paperless
				</div>
			</div>
			<p className="ap-foot">
				© {brand.name} · {brand.tagline}
			</p>
		</aside>
	)
}

/**
 * Partner-site sign in / sign up (JuanNotaryo, PRC, DFA), on the app's real Better Auth flows:
 * - Sign up uses `useRegisterMutation` (profile, Terms acceptance, email OTP at /mfa) and sends
 *   the brand's signup channel (`juannotaryo`, `prc`) so the server tags the new account.
 * - Sign in uses `useLoginMutation` (email MFA OTP at /mfa). Signing in never changes the tag.
 * After /mfa the client lands on the professional's booking card when they picked one.
 */
export function JuanNotaryoAuth({
	signUp,
	pending,
	onBack,
	onModeChange,
}: {
	signUp: boolean
	pending: PendingBooking | null
	onBack: () => void
	onModeChange: (signUp: boolean) => void
}) {
	const brand = useChannelBrand()
	const redirect = pending?.path ?? null
	const login = useLoginMutation({ postAuthRedirectPath: redirect })
	const register = useRegisterMutation({
		postAuthRedirectPath: redirect,
		signupChannel: brand.signupChannel,
	})
	const [fields, setFields] = React.useState<Fields>(EMPTY)
	const [showPassword, setShowPassword] = React.useState(false)
	const [consented, setConsented] = React.useState(false)
	const [formError, setFormError] = React.useState<string | null>(null)
	const [googlePending, setGooglePending] = React.useState(false)
	const pendingAuth = login.isPending || register.isPending

	// Same Better Auth Google flow as the main /login and /register pages. The channel rides in
	// Better Auth's OAuth state so the server can tag a NEW account (users.signup_channel); an
	// existing account signing in with Google is never re-tagged. A booking started before sign-in
	// is saved the way the email flow saves it, so the user lands on it after /mfa.
	const continueWithGoogle = async () => {
		if (googlePending || pendingAuth) return
		setFormError(null)
		if (signUp) {
			const parsedPhone = PhilippinePhoneSchema.safeParse(fields.phone)
			if (!parsedPhone.success) {
				setFormError(firstIssue(parsedPhone.error) ?? "Contact number is required")
				return
			}
			const normalized = normalizePhilippineMobile(parsedPhone.data)
			if (!normalized) {
				setFormError("Contact number is required")
				return
			}
			saveOAuthSignupPhone(normalized)
		}
		setGooglePending(true)
		try {
			await prepareFreshOAuthSignIn()
			if (redirect) savePostLoginRedirect(redirect)
			if (signUp) {
				try {
					sessionStorage.setItem("ql-terms-consented", "1")
				} catch {
					/* private mode */
				}
			}
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: getOAuthCallbackUrl(),
				errorCallbackURL: getOAuthErrorUrl(),
				additionalData: { signupChannel: brand.signupChannel },
			})
			if (result?.error) {
				setFormError(result.error.message || "We couldn’t start Google sign-in. Please try again.")
				setGooglePending(false)
			}
		} catch (error) {
			setFormError(errorMessage(error, "We couldn’t start Google sign-in. Please try again."))
			setGooglePending(false)
		}
	}

	React.useEffect(() => {
		setFormError(null)
	}, [signUp])

	const set = (key: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement>) => {
		const value = key === "phone" ? sanitizePhoneInput(event.target.value) : event.target.value
		setFields(current => ({ ...current, [key]: value }))
	}

	const submit = (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (pendingAuth) return
		setFormError(null)
		if (signUp) {
			if (!consented) {
				setFormError("Please agree to the Terms of Use and Privacy Policy to continue.")
				return
			}
			const parsed = RegisterSchema.safeParse({ ...fields, middleName: "", suffix: "" })
			if (!parsed.success) {
				setFormError(firstIssue(parsed.error))
				return
			}
			register.mutate(parsed.data, {
				onError: error => setFormError(errorMessage(error, "We couldn’t create your account.")),
			})
			return
		}
		const parsed = LoginSchema.safeParse({ email: fields.email, password: fields.password })
		if (!parsed.success) {
			setFormError(firstIssue(parsed.error))
			return
		}
		login.mutate(parsed.data, {
			onError: error => setFormError(errorMessage(error, "We couldn’t sign you in.")),
		})
	}

	const submitLabel = pendingAuth
		? signUp
			? "Creating account…"
			: "Signing in…"
		: signUp
			? "Create account"
			: "Sign in"

	return (
		<section className="screen active" id="s-auth" aria-label="Sign in or sign up">
			<AuthPanel onBack={onBack} />
			<main className="auth-main">
				<div className="am-top">
					<span>{signUp ? "Already have an account?" : `New to ${brand.name}?`}</span>
					<button type="button" onClick={() => onModeChange(!signUp)}>
						{signUp ? "Sign in" : "Create account"}
					</button>
				</div>
				<div className="auth-card">
					<div className="card-head">
						<span className="card-badge">
							<JnImage asset="mark" alt="" />
						</span>
						<div>
							<h1>{signUp ? "Create your account" : "Welcome back"}</h1>
							<p className="sub">
								{signUp
									? "It takes a minute. Then you can book right away."
									: "Sign in to book and manage your notarizations."}
							</p>
						</div>
					</div>
					<div className={`ctx${pending ? "show" : ""}`} role="status">
						{pending
							? `Almost there — ${signUp ? "create your account" : "sign in"} to continue booking with ${pending.label}`
							: null}
					</div>
					<div className={`tabs${signUp ? "up" : ""}`} role="tablist">
						<span className="ind" />
						<button
							type="button"
							role="tab"
							aria-selected={!signUp}
							onClick={() => onModeChange(false)}
						>
							Sign in
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={signUp}
							onClick={() => onModeChange(true)}
						>
							Sign up
						</button>
					</div>
					<form className={signUp ? "up" : undefined} noValidate onSubmit={submit}>
						<div className="signup-only">
							<div className="jn-name-row">
								<div className="field">
									<label htmlFor="jn-fn">First name</label>
									<div className="input">
										<UserIcon />
										<input
											id="jn-fn"
											type="text"
											placeholder={`e.g. ${brand.firstNameExample}`}
											autoComplete="given-name"
											value={fields.firstName}
											onChange={set("firstName")}
											disabled={!signUp || pendingAuth}
										/>
									</div>
								</div>
								<div className="field">
									<label htmlFor="jn-ln">Last name</label>
									<div className="input">
										<UserIcon />
										<input
											id="jn-ln"
											type="text"
											placeholder="e.g. Dela Cruz"
											autoComplete="family-name"
											value={fields.lastName}
											onChange={set("lastName")}
											disabled={!signUp || pendingAuth}
										/>
									</div>
								</div>
							</div>
							<div className="field">
								<label htmlFor="jn-phone">Mobile number</label>
								<div className="input">
									<PhoneIcon />
									<input
										id="jn-phone"
										type="tel"
										inputMode="tel"
										placeholder="09XXXXXXXXX or +639XXXXXXXXX"
										autoComplete="tel"
										maxLength={32}
										value={fields.phone}
										onChange={set("phone")}
										disabled={!signUp || pendingAuth}
										required={signUp}
									/>
								</div>
							</div>
						</div>
						<div className="field">
							<label htmlFor="jn-em">Email</label>
							<div className="input">
								<MailIcon />
								<input
									id="jn-em"
									type="email"
									placeholder="you@example.com"
									autoComplete="email"
									value={fields.email}
									onChange={set("email")}
									disabled={pendingAuth}
								/>
							</div>
						</div>
						<div className="field">
							<label htmlFor="jn-pw">Password</label>
							<div className="input">
								<LockIcon />
								<input
									id="jn-pw"
									type={showPassword ? "text" : "password"}
									placeholder={signUp ? "Create a password" : "Enter your password"}
									autoComplete={signUp ? "new-password" : "current-password"}
									value={fields.password}
									onChange={set("password")}
									disabled={pendingAuth}
								/>
								<button
									type="button"
									className={`eye${showPassword ? "shown" : ""}`}
									aria-label={showPassword ? "Hide password" : "Show password"}
									aria-pressed={showPassword}
									onClick={() => setShowPassword(value => !value)}
								>
									<EyeIcon />
									<EyeOffIcon />
								</button>
							</div>
							{signUp ? (
								<p className="jn-hint">
									At least 6 characters with a number, a symbol, and upper- and lowercase letters.
								</p>
							) : null}
						</div>
						{signUp ? null : (
							<div className="row-between">
								<span />
								<Link href={"/forgot-password" as Route}>Forgot password?</Link>
							</div>
						)}
						<label className="check signup-only" style={{ flexDirection: "row" }}>
							<input
								type="checkbox"
								checked={consented}
								onChange={event => setConsented(event.target.checked)}
								disabled={!signUp || pendingAuth}
							/>
							<span>
								I agree to the{" "}
								<a href="/terms-of-use" target="_blank" rel="noopener noreferrer">
									Terms of Use
								</a>{" "}
								and{" "}
								<a href="/privacy-policy" target="_blank" rel="noopener noreferrer">
									Privacy Policy
								</a>
								.
							</span>
						</label>
						{formError ? (
							<p className="jn-error" role="alert">
								{formError}
							</p>
						) : null}
						<button
							className="btn btn-gold"
							type="submit"
							disabled={pendingAuth || (signUp && !consented)}
						>
							<span>{submitLabel}</span>
							<ArrowRightIcon />
						</button>
					</form>
					<div className="or jn-oauth-or" aria-hidden="true">
						or
					</div>
					<button
						type="button"
						className="btn btn-ghost jn-google"
						data-testid="channel-continue-with-google"
						disabled={googlePending || pendingAuth}
						onClick={continueWithGoogle}
					>
						<GoogleGIcon />
						<span>{googlePending ? "Redirecting…" : "Continue with Google"}</span>
					</button>
					<p className="secure">
						<ShieldIcon />
						Secure, encrypted sign-in · we’ll email you a one-time code to confirm it’s you
					</p>
				</div>
				<p className="auth-foot">
					© {brand.name} · {brand.tagline}
				</p>
			</main>
		</section>
	)
}
