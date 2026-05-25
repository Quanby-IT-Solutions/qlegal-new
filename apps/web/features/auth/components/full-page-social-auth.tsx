"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { AnimatePresence, motion } from "framer-motion"
import { useTheme } from "next-themes"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { getApiUrl, getAppUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { TermsPrivacyNote } from "@/features/auth/components/terms-privacy-note"
import { clearBetterAuthBrowserCookies } from "@/features/auth/lib/clear-better-auth-cookies"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { LandingAdminLoginDialog } from "@/features/landing/components/landing-admin-login-dialog"
import { env } from "@/env"

import { GoogleIcon } from "./social-icons"

interface SSOErrorDetails {
	message: string
	code?: string
	status?: number | string
	name?: string
	endpoint?: string
}

function extractErrorDetails(raw: unknown, endpoint: string, fallback: string): SSOErrorDetails {
	if (raw && typeof raw === "object") {
		const err = raw as Record<string, unknown>
		const message =
			(typeof err.message === "string" && err.message) ||
			(typeof err.statusText === "string" && err.statusText) ||
			fallback
		return {
			message,
			code: typeof err.code === "string" ? err.code : undefined,
			status:
				typeof err.status === "number" || typeof err.status === "string" ? err.status : undefined,
			name: typeof err.name === "string" ? err.name : undefined,
			endpoint,
		}
	}
	return { message: fallback, endpoint }
}

interface FullPageSocialAuthProps {
	mode?: "login" | "register"
	/** After OAuth, return here (e.g. guest session lobby). Falls back to dashboard/onboarding. */
	postAuthRedirectPath?: string | null
}

const FEATURES = [
	{ id: "notarization", label: "Supreme Court compliant notarization" },
	{ id: "kyc", label: "Secure Google OAuth with KYC verification" },
	{ id: "sessions", label: "QuickSign or live remote notary sessions" },
	{ id: "dashboard", label: "One dashboard for appointments and registry" },
]

export function FullPageSocialAuth({
	mode = "login",
	postAuthRedirectPath,
}: FullPageSocialAuthProps) {
	const [isPending, setIsPending] = React.useState(false)
	const [errorDetails, setErrorDetails] = React.useState<SSOErrorDetails | null>(null)
	const { theme, setTheme } = useTheme()
	const [mounted, setMounted] = React.useState(false)

	React.useEffect(() => {
		setMounted(true)
	}, [])

	const isDark = mounted && theme === "dark"

	const handleContinueWithGoogle = async () => {
		setIsPending(true)
		setErrorDetails(null)

		const apiUrl = getApiUrl()
		const endpoint = `${apiUrl}/auth/sign-in/social`
		try {
			// Drop stale OAuth state/session cookies from a prior attempt or sign-out.
			clearBetterAuthBrowserCookies()
			if (postAuthRedirectPath) {
				savePostLoginRedirect(postAuthRedirectPath)
			}
			const callbackURL = `${getAppUrl()}/oauth/callback`
			console.info("[SSO] starting Google sign-in", {
				endpoint,
				callbackURL,
			})
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL,
			})
			if (result?.error) {
				console.error("[SSO] Google sign-in returned error", {
					error: result.error,
					endpoint,
					callbackURL,
				})
				setErrorDetails(
					extractErrorDetails(
						result.error,
						endpoint,
						"Sign-in failed. Please try again or contact support."
					)
				)
				setIsPending(false)
				return
			}
			console.info("[SSO] Google sign-in dispatched (awaiting redirect)", result)
		} catch (error) {
			const err = error as {
				name?: string
				message?: string
				status?: number | string
				code?: string
				body?: unknown
				cause?: unknown
			} | null
			console.error("[SSO] Google sign-in threw", {
				name: err?.name,
				message: err?.message,
				status: err?.status,
				code: err?.code,
				body: err?.body,
				cause: err?.cause,
				endpoint,
				raw: error,
			})
			setErrorDetails(
				extractErrorDetails(
					error,
					endpoint,
					"Unexpected error starting Google sign-in. Please try again."
				)
			)
			setIsPending(false)
		}
	}

	const heading = mode === "register" ? "Create your account" : "Welcome back"
	const subtitle =
		mode === "register"
			? "Continue with Google to set up your client account and start booking notaries."
			: "Continue with Google. First-time users choose Attorney / ENP or Client inside onboarding."

	return (
		<div className="relative flex min-h-screen w-full flex-col overflow-hidden bg-[var(--background)] font-sans antialiased selection:bg-[var(--primary)]/10 selection:text-[var(--primary)] lg:flex-row">
			{/* Ambient background decorations */}
			{/* 1. Animated gradient orb */}
			<motion.div
				className="pointer-events-none absolute top-1/4 left-1/4 h-[350px] w-[350px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.1] blur-[100px] md:h-[600px] md:w-[600px] md:blur-[140px] dark:opacity-[0.14]"
				style={{
					background:
						"radial-gradient(circle, var(--accent) 0%, var(--primary) 40%, var(--secondary) 80%, var(--chart-4) 100%)",
				}}
				animate={{
					scale: [1, 1.15, 0.95, 1.05, 1],
					x: [0, 40, -30, 20, 0],
					y: [0, -30, 40, -20, 0],
				}}
				transition={{
					duration: 35,
					repeat: Infinity,
					ease: "easeInOut",
				}}
			/>

			{/* 2. Thin grid lines representing legal document margins */}
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
				style={{
					backgroundImage: `
						linear-gradient(to right, var(--border) 1px, transparent 1px),
						linear-gradient(to bottom, var(--border) 1px, transparent 1px)
					`,
					backgroundSize: "40px 40px",
				}}
			/>

			{/* 3. Margin vertical red lines suggesting legal notepad margins */}
			<div className="pointer-events-none absolute inset-y-0 left-[8%] hidden w-px bg-red-500/10 lg:block" />
			<div className="pointer-events-none absolute inset-y-0 left-[8.2%] hidden w-px bg-red-500/5 lg:block" />

			{/* Top Right Header for Theme Switcher */}
			<div className="absolute top-6 right-6 z-50">
				{mounted && (
					<button
						onClick={() => setTheme(isDark ? "light" : "dark")}
						className="relative flex h-8 w-14 cursor-pointer items-center justify-between rounded-full border border-[var(--border)] p-1 px-2 shadow-sm transition-all duration-300 focus:ring-2 focus:ring-[var(--ring)] focus:outline-none"
						style={{
							background: isDark
								? "linear-gradient(135deg, var(--primary) 0%, var(--accent) 100%)"
								: "linear-gradient(135deg, #FFFDF9 0%, #E5DFF0 100%)",
						}}
						aria-label="Toggle theme"
					>
						{/* Sun icon */}
						<svg
							className={`size-3.5 transition-opacity ${isDark ? "text-white/50 opacity-30" : "text-amber-600 opacity-100"}`}
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
							strokeWidth={2}
						>
							<circle cx="12" cy="12" r="4" />
							<path
								strokeLinecap="round"
								d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
							/>
						</svg>

						{/* Moon icon */}
						<svg
							className={`size-3.5 transition-opacity ${isDark ? "text-indigo-200 opacity-100" : "text-purple-400 opacity-30"}`}
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
							strokeWidth={2}
						>
							<path
								strokeLinecap="round"
								strokeLinejoin="round"
								d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
							/>
						</svg>

						{/* Slider Thumb */}
						<motion.div
							className="pointer-events-none absolute left-[3px] flex size-6 items-center justify-center rounded-full bg-white shadow-md"
							animate={{ x: isDark ? 24 : 0 }}
							transition={{ type: "spring", stiffness: 450, damping: 22 }}
						/>
					</button>
				)}
			</div>

			{/* LEFT COLUMN — BRAND SHOWCASE PANEL (Desktop, 55%) / HEADER (Mobile) */}
			<div className="relative flex w-full flex-col justify-center overflow-hidden border-b border-[var(--border)] bg-[#0B0414] px-6 py-12 md:px-12 lg:w-[55%] lg:border-r lg:border-b-0 lg:px-20">
				{/* Brand wash background inside Left Column */}
				<div
					className="pointer-events-none absolute inset-0 opacity-80"
					style={{
						background:
							"radial-gradient(circle at bottom left, var(--primary) 0%, transparent 65%), radial-gradient(circle at top right, var(--accent) 0%, transparent 60%), radial-gradient(circle at center, var(--secondary) 0%, transparent 70%)",
					}}
				/>
				<div className="pointer-events-none absolute inset-0 bg-black/20 backdrop-blur-[1px]" />

				{/* Floating security/legal motifs */}
				<div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
					{/* Floating scales of justice */}
					<motion.div
						className="absolute top-[15%] left-[20%] size-12 text-white/5 dark:text-white/10"
						animate={{ y: [0, -15, 0], rotate: [0, 8, 0] }}
						transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
					>
						<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
							<path
								strokeLinecap="round"
								strokeLinejoin="round"
								d="M12 3v17M9 20h6M4 7h16M4 7l-3 7h6l-3-7zM20 7l-3 7h6l-3-7z"
							/>
						</svg>
					</motion.div>

					{/* Floating document with seal */}
					<motion.div
						className="absolute bottom-[20%] left-[15%] size-16 text-white/5 dark:text-white/10"
						animate={{ y: [0, 20, 0], rotate: [0, -12, 0] }}
						transition={{ duration: 22, repeat: Infinity, ease: "easeInOut", delay: 2 }}
					>
						<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
							<path
								strokeLinecap="round"
								strokeLinejoin="round"
								d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
							/>
						</svg>
					</motion.div>

					{/* Floating lock */}
					<motion.div
						className="absolute top-[25%] right-[20%] size-10 text-white/5 dark:text-white/10"
						animate={{ y: [0, -12, 0], rotate: [0, 15, 0] }}
						transition={{ duration: 16, repeat: Infinity, ease: "easeInOut", delay: 1 }}
					>
						<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
							<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
							<path d="M7 11V7a5 5 0 0110 0v4" />
						</svg>
					</motion.div>

					{/* Floating signature flourish */}
					<motion.div
						className="absolute right-[25%] bottom-[12%] size-14 text-white/5 dark:text-white/10"
						animate={{ y: [0, 15, 0], rotate: [0, 10, 0] }}
						transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 3 }}
					>
						<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
							<path strokeLinecap="round" d="M4 16c2-3 5-1 7-4s2-2 3-3 M16 13H8M12 17H8" />
						</svg>
					</motion.div>

					{/* Massive faint Q monogram */}
					<motion.div
						className="pointer-events-none absolute -bottom-32 -left-32 h-[480px] w-[480px] text-white/[0.03] select-none dark:text-white/[0.06]"
						animate={{ rotate: 360 }}
						transition={{ duration: 120, repeat: Infinity, ease: "linear" }}
					>
						<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={1.5}>
							<circle cx="50" cy="50" r="40" />
							<path d="M78 78 L95 95" strokeLinecap="round" />
						</svg>
					</motion.div>
				</div>

				{/* Main Content Area in Left Brand Column */}
				<div className="relative z-10 mx-auto flex max-w-xl flex-col gap-8 text-left lg:mx-0 lg:gap-14">
					{/* 1. Brand Identity Block */}
					<motion.div
						initial={{ opacity: 0, y: 15 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ type: "spring", stiffness: 100, damping: 18 }}
						className="flex flex-col gap-4"
					>
						<Image
							src="/qlegal_long.png"
							alt="Q LEGAL Logo"
							width={320}
							height={90}
							priority
							className="h-16 w-auto object-contain brightness-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.3)] invert md:h-20"
						/>
					</motion.div>

					{/* 2. Editorial Brand Statement */}
					<div className="space-y-4 md:space-y-6">
						<motion.h1
							initial={{ opacity: 0, y: 20 }}
							animate={{ opacity: 1, y: 0 }}
							transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.3 }}
							className="font-poppins text-2xl leading-tight font-semibold text-white md:text-4xl md:leading-snug"
						>
							Digital notarization made secure, simple, and trusted.
						</motion.h1>
						<motion.p
							initial={{ opacity: 0, y: 20 }}
							animate={{ opacity: 1, y: 0 }}
							transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.4 }}
							className="font-montserrat text-sm leading-relaxed text-white/85 md:text-base"
						>
							Q LEGAL is your all-in-one platform for electronic notarization. We provide a
							seamless, secure, and officially recognized way to notarize documents online.
						</motion.p>
					</div>

					{/* 3. Compliance Badges Row */}
					<motion.div
						initial="hidden"
						animate="visible"
						variants={{
							hidden: { opacity: 0 },
							visible: {
								opacity: 1,
								transition: {
									staggerChildren: 0.1,
									delayChildren: 0.5,
								},
							},
						}}
						className="flex flex-wrap gap-2 md:gap-3"
					>
						{/* Badge 1 */}
						<motion.div
							variants={{
								hidden: { opacity: 0, scale: 0.9, y: 5 },
								visible: { opacity: 1, scale: 1, y: 0 },
							}}
							className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] text-white shadow-sm backdrop-blur-sm md:text-xs dark:border-white/10 dark:bg-white/5"
						>
							<svg
								className="mr-1.5 size-3 shrink-0 text-white/90"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2}
							>
								<circle cx="12" cy="12" r="10" />
								<circle cx="12" cy="12" r="6" strokeDasharray="3 3" />
								<path d="M12 8v8M8 12h8" />
							</svg>
							Court-Compliant
						</motion.div>
						{/* Badge 2 */}
						<motion.div
							variants={{
								hidden: { opacity: 0, scale: 0.9, y: 5 },
								visible: { opacity: 1, scale: 1, y: 0 },
							}}
							className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] text-white shadow-sm backdrop-blur-sm md:text-xs dark:border-white/10 dark:bg-white/5"
						>
							<svg
								className="mr-1.5 size-3 shrink-0 text-white/90"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2}
							>
								<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
							</svg>
							Data Privacy Act
						</motion.div>
						{/* Badge 3 */}
						<motion.div
							variants={{
								hidden: { opacity: 0, scale: 0.9, y: 5 },
								visible: { opacity: 1, scale: 1, y: 0 },
							}}
							className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] text-white shadow-sm backdrop-blur-sm md:text-xs dark:border-white/10 dark:bg-white/5"
						>
							<svg
								className="mr-1.5 size-3 shrink-0 text-white/90"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2}
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
								/>
							</svg>
							Verified Identity
						</motion.div>
						{/* Badge 4 */}
						<motion.div
							variants={{
								hidden: { opacity: 0, scale: 0.9, y: 5 },
								visible: { opacity: 1, scale: 1, y: 0 },
							}}
							className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] text-white shadow-sm backdrop-blur-sm md:text-xs dark:border-white/10 dark:bg-white/5"
						>
							<svg
								className="mr-1.5 size-3 shrink-0 text-white/90"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2}
							>
								<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
								<path d="M14 2v6h6" />
								<path d="M8 13h8M8 17h5" />
							</svg>
							Secure Archiving
						</motion.div>
					</motion.div>
				</div>
			</div>

			{/* RIGHT COLUMN — AUTHENTICATION CARD (Desktop, 45%) */}
			<div className="relative z-20 flex w-full flex-col justify-center px-4 py-12 md:px-8 lg:w-[45%] lg:px-12">
				<div className="mx-auto flex w-full max-w-md flex-col gap-6 lg:gap-8">
					{/* Above Card Header */}
					<div className="space-y-4 text-center lg:text-left">
						<motion.span
							initial={{ opacity: 0, scale: 0.9 }}
							animate={{ opacity: 1, scale: 1 }}
							transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.4 }}
							className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--background)]/60 px-2.5 py-1 font-mono text-[11px] tracking-wide text-[var(--muted-foreground)] uppercase backdrop-blur"
						>
							{/* Pulsing Success Indicator */}
							<motion.span
								animate={{ opacity: [1, 0.4, 1] }}
								transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
								className="inline-flex size-1.5 rounded-full bg-[var(--chart-5)]"
								aria-hidden="true"
							/>
							{mode === "register" ? "Get started in seconds" : "Sign in to qLegal"}
						</motion.span>

						<div className="space-y-2">
							<motion.h1
								initial={{ opacity: 0, y: 15 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.5 }}
								className="font-poppins text-3xl font-bold tracking-tight text-[var(--foreground)] lg:text-4xl"
							>
								{heading === "Welcome back" ? (
									<>
										Welcome back to{" "}
										<span className="bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--secondary)] bg-clip-text text-transparent">
											QLegal
										</span>
									</>
								) : (
									<>
										Create your{" "}
										<span className="bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--secondary)] bg-clip-text text-transparent">
											QLegal
										</span>{" "}
										account
									</>
								)}
							</motion.h1>

							<motion.p
								initial={{ opacity: 0, y: 15 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.6 }}
								className="font-montserrat text-sm leading-relaxed text-balance text-[var(--muted-foreground)]"
							>
								{subtitle}
							</motion.p>
						</div>
					</div>

					{/* Authentication Card */}
					<motion.div
						initial={{ opacity: 0, y: 20 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ type: "spring", stiffness: 90, damping: 16, delay: 0.7 }}
					>
						<motion.div
							style={{
								transform: errorDetails ? "translateX(0px)" : "none",
							}}
							animate={errorDetails ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
							transition={{ duration: 0.35, ease: "easeInOut" }}
						>
							<Card className="relative w-full overflow-hidden border-[var(--border)] bg-[var(--card)] shadow-xl shadow-black/5 dark:shadow-black/40">
								{/* Shimmering Gradient Top Accent Line */}
								<motion.div
									aria-hidden="true"
									className="absolute inset-x-0 top-0 h-[3px]"
									style={{
										background:
											"linear-gradient(90deg, var(--primary) 0%, var(--accent) 33%, var(--secondary) 66%, var(--chart-4) 100%, var(--primary) 200%)",
										backgroundSize: "200% 100%",
									}}
									animate={{
										backgroundPosition: ["0% 0%", "-200% 0%"],
									}}
									transition={{
										duration: 12,
										repeat: Infinity,
										ease: "linear",
									}}
								/>

								<CardContent className="flex flex-col gap-6 px-6 py-8">
									{/* Error Alert Block with AnimatePresence */}
									<AnimatePresence>
										{errorDetails && (
											<motion.div
												initial={{ opacity: 0, height: 0, y: -10 }}
												animate={{ opacity: 1, height: "auto", y: 0 }}
												exit={{ opacity: 0, height: 0, y: -10 }}
												className="flex gap-3 overflow-hidden rounded-r-md border-y border-r border-l-[4px] border-[var(--border)] border-[var(--destructive)] bg-[var(--destructive)]/8 p-4 text-left"
												role="alert"
												aria-live="polite"
											>
												<span className="shrink-0 text-[var(--destructive)]">
													{/* Custom geometric Warning Shield SVG */}
													<svg
														className="size-5 text-[var(--destructive)]"
														fill="none"
														viewBox="0 0 24 24"
														stroke="currentColor"
														strokeWidth={2}
														strokeLinecap="round"
														strokeLinejoin="round"
													>
														<path d="M12 9v4M12 17h.01" />
														<path
															d="M12 2L2 7v5c0 5.25 4.2 9.4 10 11 5.8-1.6 10-5.75 10-11V7L12 2z"
															fill="currentColor"
															fillOpacity={0.1}
														/>
													</svg>
												</span>
												<div className="min-w-0 flex-1">
													<p className="font-montserrat text-xs font-semibold text-[var(--destructive)]">
														{errorDetails.message}
													</p>
													{(errorDetails.code ||
														errorDetails.status !== undefined ||
														errorDetails.name ||
														errorDetails.endpoint) && (
														<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 rounded border border-[var(--border)]/50 bg-black/5 p-2 font-mono text-[10px] leading-snug text-[var(--muted-foreground)] dark:bg-white/5">
															{errorDetails.code && (
																<>
																	<dt className="font-semibold">code:</dt>
																	<dd className="text-left break-all">{errorDetails.code}</dd>
																</>
															)}
															{errorDetails.status !== undefined && (
																<>
																	<dt className="font-semibold">status:</dt>
																	<dd className="text-left break-all">
																		{String(errorDetails.status)}
																	</dd>
																</>
															)}
															{errorDetails.name && (
																<>
																	<dt className="font-semibold">name:</dt>
																	<dd className="text-left break-all">{errorDetails.name}</dd>
																</>
															)}
															{errorDetails.endpoint && (
																<>
																	<dt className="font-semibold">endpoint:</dt>
																	<dd className="text-left break-all">{errorDetails.endpoint}</dd>
																</>
															)}
														</dl>
													)}
													<p className="mt-2.5 font-mono text-[10px] leading-relaxed text-[var(--muted-foreground)]">
														Check the browser console for full details (filter by
														<code className="rounded bg-black/5 px-1 py-0.5 font-semibold dark:bg-white/5">
															{" "}
															[SSO]{" "}
														</code>
														).
													</p>
												</div>
											</motion.div>
										)}
									</AnimatePresence>

									{/* Continue with Google Button */}
									<motion.div
										initial={{ opacity: 0, scale: 0.96 }}
										animate={{ opacity: 1, scale: 1 }}
										transition={{ type: "spring", stiffness: 100, damping: 18, delay: 0.8 }}
										whileHover={{ scale: 1.02, y: -2 }}
										whileTap={{ scale: 0.98 }}
									>
										<Button
											className="font-montserrat relative flex h-12 w-full cursor-pointer items-center justify-center gap-3 overflow-hidden rounded-lg border-0 text-sm font-semibold text-white shadow-md"
											style={{
												background:
													"linear-gradient(135deg, var(--primary) 0%, var(--accent) 40%, var(--secondary) 75%, var(--chart-4) 100%)",
												backgroundSize: "150% 150%",
											}}
											disabled={isPending}
											onClick={() => void handleContinueWithGoogle()}
										>
											{/* GoogleIcon */}
											<span className="z-10 flex size-5 shrink-0 items-center justify-center">
												<GoogleIcon />
											</span>

											<span className="z-10 font-bold tracking-wide">
												{isPending ? "Redirecting…" : "Continue with Google"}
											</span>

											{/* Loading Spinner */}
											{isPending && (
												<motion.svg
													className="z-10 size-4 shrink-0 text-white"
													animate={{ rotate: 360 }}
													transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
													fill="none"
													viewBox="0 0 24 24"
												>
													<circle
														className="opacity-25"
														cx="12"
														cy="12"
														r="10"
														stroke="currentColor"
														strokeWidth="4"
													/>
													<path
														className="opacity-75"
														fill="currentColor"
														d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
													/>
												</motion.svg>
											)}

											{/* Overlay for subtle brightness boost on hover */}
											<span className="pointer-events-none absolute inset-0 bg-white/0 transition-colors duration-200 hover:bg-white/10" />
										</Button>
									</motion.div>

									{/* What you get Divider */}
									<motion.div
										initial={{ opacity: 0 }}
										animate={{ opacity: 1 }}
										transition={{ duration: 0.5, delay: 0.9 }}
										className="flex items-center gap-3 font-mono text-[10px] tracking-widest text-[var(--muted-foreground)] uppercase"
									>
										<div className="h-px flex-1 bg-[var(--border)] opacity-70" />
										<span>What you get</span>
										<div className="h-px flex-1 bg-[var(--border)] opacity-70" />
									</motion.div>

									{/* Feature list */}
									<motion.ul
										initial="hidden"
										animate="visible"
										variants={{
											hidden: { opacity: 0 },
											visible: {
												opacity: 1,
												transition: {
													staggerChildren: 0.08,
													delayChildren: 0.95,
												},
											},
										}}
										className="space-y-4"
									>
										{FEATURES.map(feature => (
											<motion.li
												key={feature.label}
												variants={{
													hidden: { opacity: 0, x: -10 },
													visible: { opacity: 1, x: 0 },
												}}
												className="font-montserrat flex items-start gap-3 text-sm leading-snug text-[var(--foreground)]/90"
											>
												<span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--primary)]/5 bg-[var(--primary)]/10 text-[var(--primary)] shadow-sm">
													{feature.id === "notarization" && (
														<svg
															className="size-4 text-[var(--primary)]"
															fill="none"
															viewBox="0 0 24 24"
															stroke="currentColor"
															strokeWidth={2}
															strokeLinecap="round"
															strokeLinejoin="round"
														>
															<path d="M12 3v17M9 20h6" />
															<path d="M4 7h16" />
															<path d="M4 7l-3 7h6l-3-7z" fill="currentColor" fillOpacity={0.15} />
															<path d="M1 14a3 1 0 006 0" />
															<path d="M20 7l-3 7h6l-3-7z" fill="currentColor" fillOpacity={0.15} />
															<path d="M17 14a3 1 0 006 0" />
														</svg>
													)}
													{feature.id === "kyc" && (
														<svg
															className="size-4 text-[var(--primary)]"
															fill="none"
															viewBox="0 0 24 24"
															stroke="currentColor"
															strokeWidth={2}
															strokeLinecap="round"
															strokeLinejoin="round"
														>
															<path
																d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
																fill="currentColor"
																fillOpacity={0.15}
															/>
															<path
																d="M9 11l2 2 4-4"
																strokeLinecap="round"
																strokeLinejoin="round"
															/>
														</svg>
													)}
													{feature.id === "sessions" && (
														<svg
															className="size-4 text-[var(--primary)]"
															fill="none"
															viewBox="0 0 24 24"
															stroke="currentColor"
															strokeWidth={2}
															strokeLinecap="round"
															strokeLinejoin="round"
														>
															<path
																d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
																fill="currentColor"
																fillOpacity={0.15}
															/>
															<path d="M14 2v6h6" />
															<path d="M16 13H8M12 17H8" />
															<path d="M6 16c2-3 5-1 7-4s2-2 3-3" strokeWidth={1.5} />
														</svg>
													)}
													{feature.id === "dashboard" && (
														<svg
															className="size-4 text-[var(--primary)]"
															fill="none"
															viewBox="0 0 24 24"
															stroke="currentColor"
															strokeWidth={2}
															strokeLinecap="round"
															strokeLinejoin="round"
														>
															<rect
																x="3"
																y="4"
																width="18"
																height="18"
																rx="2"
																ry="2"
																fill="currentColor"
																fillOpacity={0.15}
															/>
															<line x1="16" y1="2" x2="16" y2="6" />
															<line x1="8" y1="2" x2="8" y2="6" />
															<line x1="3" y1="10" x2="21" y2="10" />
															<circle cx="12" cy="15" r="2" />
															<path d="M8 19c0-1.5 2-2.5 4-2.5s4 1 4 2.5" />
														</svg>
													)}
												</span>
												<span className="pt-1 leading-relaxed select-none">{feature.label}</span>
											</motion.li>
										))}
									</motion.ul>
								</CardContent>
							</Card>
						</motion.div>
					</motion.div>

					{/* Terms Privacy Note Component */}
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						transition={{ duration: 0.5, delay: 1.1 }}
						className="w-full"
					>
						<TermsPrivacyNote />
					</motion.div>

					{/* Mode Toggle Link */}
					<motion.p
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						transition={{ duration: 0.5, delay: 1.2 }}
						className="font-montserrat text-center text-sm text-[var(--muted-foreground)]"
					>
						{mode === "register" ? (
							<>
								Already have an account?{" "}
								<Link
									href={
										(postAuthRedirectPath
											? `/login?redirect=${encodeURIComponent(postAuthRedirectPath)}`
											: "/login") as Route
									}
									className="font-semibold text-[var(--foreground)] underline-offset-4 transition-colors hover:text-[var(--primary)] hover:underline"
								>
									Sign in
								</Link>
							</>
						) : (
							<>
								New to qLegal?{" "}
								<Link
									href={
										(postAuthRedirectPath
											? `/register?redirect=${encodeURIComponent(postAuthRedirectPath)}`
											: "/register") as Route
									}
									className="font-semibold text-[var(--foreground)] underline-offset-4 transition-colors hover:text-[var(--primary)] hover:underline"
								>
									Create an account
								</Link>
							</>
						)}
					</motion.p>

					{/* DEV ONLY — Quick Access Panel */}
					{env.NODE_ENV === "development" && <LandingAdminLoginDialog isDevAccess />}
				</div>
			</div>
		</div>
	)
}
