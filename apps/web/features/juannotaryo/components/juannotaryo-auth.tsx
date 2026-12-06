"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { useLoginMutation } from "@/features/auth/login/api/login.hooks"
import { LoginSchema } from "@/features/auth/login/api/login.schema"
import { useRegisterMutation } from "@/features/auth/register/api/register.hooks"
import { RegisterSchema } from "@/features/auth/register/api/register.schema"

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
	ShieldIcon,
	UserIcon,
} from "./juannotaryo-icons"
import type { PendingBooking } from "./juannotaryo-nav"

type Fields = { firstName: string; lastName: string; email: string; password: string }

const EMPTY: Fields = { firstName: "", lastName: "", email: "", password: "" }

function firstIssue(error: { issues: { message: string }[] } | undefined): string | null {
	return error?.issues[0]?.message ?? null
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error && error.message ? error.message : fallback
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
 * Partner-site sign in / sign up (JuanNotaryo, PRC Notaryo), on the app's real Better Auth flows:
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
	const pendingAuth = login.isPending || register.isPending

	React.useEffect(() => {
		setFormError(null)
	}, [signUp])

	const set = (key: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement>) =>
		setFields(current => ({ ...current, [key]: event.target.value }))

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
