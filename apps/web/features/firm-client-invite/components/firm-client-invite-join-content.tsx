"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { absoluteApiFileUrl } from "@/core/lib/firm-branding"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import {
	useAcceptFirmClientInviteMutation,
	useFirmClientInviteResolveQuery,
} from "@/features/firm-client-invite/api/firm-client-invite.hooks"

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

function OrgAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
	const initials = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")

	const resolvedPhotoUrl = absoluteApiFileUrl(photoUrl) ?? photoUrl
	if (resolvedPhotoUrl) {
		return (
			// Firm logos may be absolute CDN URLs — plain img avoids next/image remote config.
			// eslint-disable-next-line @next/next/no-img-element
			<img
				src={resolvedPhotoUrl}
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

export function FirmClientInviteJoinContent({ token }: { token: string }) {
	const reduceMotion = useReducedMotion()
	const resolveQ = useFirmClientInviteResolveQuery(token)
	const acceptM = useAcceptFirmClientInviteMutation()
	const { data: session, isPending: sessionPending } = authClient.useSession()

	const [firstName, setFirstName] = React.useState("")
	const [lastName, setLastName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [doneMessage, setDoneMessage] = React.useState<string | null>(null)
	const [checkEmail, setCheckEmail] = React.useState<string | null>(null)
	const emailPrefillApplied = React.useRef(false)
	const namePrefillApplied = React.useRef(false)

	const invite = resolveQ.data
	const sessionEmail = session?.user?.email?.trim() || ""
	const lockedEmail = invite?.email?.trim() || sessionEmail
	const joinedAsSignedInUser =
		Boolean(sessionEmail) && email.trim().toLowerCase() === sessionEmail.toLowerCase()
	const inviteEmail = invite?.email?.trim() || ""
	const wrongAccount =
		Boolean(sessionEmail) &&
		Boolean(inviteEmail) &&
		inviteEmail.toLowerCase() !== sessionEmail.toLowerCase()
	// §7.3: an email invite opened while signed out asks the invitee to sign in first.
	const signInToAccept = !sessionPending && !sessionEmail && invite?.kind === "email"

	React.useEffect(() => {
		if (!lockedEmail || emailPrefillApplied.current) return
		setEmail(lockedEmail)
		emailPrefillApplied.current = true
	}, [lockedEmail])

	React.useEffect(() => {
		if (namePrefillApplied.current) return
		const sessionName = session?.user?.name?.trim()
		if (!sessionName) return
		const parts = sessionName.split(/\s+/).filter(Boolean)
		if (parts.length === 0) return
		setFirstName(parts[0] ?? "")
		setLastName(parts.slice(1).join(" "))
		namePrefillApplied.current = true
	}, [session?.user?.name])

	async function submitAccept(values: { firstName: string; lastName: string; email: string }) {
		try {
			const result = await acceptM.mutateAsync({ token, ...values })
			if (result.status === "joined") {
				toast.success(`You joined ${result.orgName}.`)
				const signedInJoin =
					Boolean(sessionEmail) && values.email.trim().toLowerCase() === sessionEmail.toLowerCase()
				if (signedInJoin) {
					// Hard navigation: soft Link kept the pre-join Personal profile until a full refresh.
					window.location.assign("/dashboard")
					return
				}
				setDoneMessage(`You joined ${result.orgName}.`)
			} else if (result.status === "check_email") {
				setCheckEmail(values.email)
			} else {
				toast.message(result.message)
			}
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to join organization"))
		}
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!firstName.trim() || !lastName.trim() || !email.trim()) {
			toast.error("Please fill in all fields")
			return
		}
		await submitAccept({
			firstName: firstName.trim(),
			lastName: lastName.trim(),
			email: email.trim(),
		})
	}

	/** §7.1: signed in, the session account is the only one that can join. */
	async function handleSignedInJoin() {
		const parts = (session?.user?.name?.trim() || sessionEmail.split("@")[0] || "Client")
			.split(/\s+/)
			.filter(Boolean)
		await submitAccept({
			firstName: parts[0] ?? "Client",
			lastName: parts.slice(1).join(" ") || (parts[0] ?? "Client"),
			email: sessionEmail,
		})
	}

	async function switchAccount() {
		await authClient.signOut()
		window.location.assign(joinLoginHref)
	}

	const formDisabled = !invite || acceptM.isPending
	const registerHref = "/register?redirect=%2Fdashboard" as Route
	const loginHref = "/login?redirect=%2Fdashboard" as Route
	const joinRedirect = encodeURIComponent(`/join/firm/${token}`)
	const joinLoginHref = `/login?redirect=${joinRedirect}` as Route
	const joinRegisterHref = `/register?redirect=${joinRedirect}` as Route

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
				<p className="text-muted-foreground hidden text-sm sm:block">Invite to join</p>
			</header>

			<main className="relative z-10 flex flex-1 items-center justify-center px-4 pt-4 pb-16">
				<motion.div
					className="w-full max-w-md"
					initial={reduceMotion ? false : "hidden"}
					animate="visible"
					variants={fadeUp}
				>
					<div
						className={cn(
							"bg-card/90 border-border/70 overflow-hidden rounded-3xl border shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] backdrop-blur-md"
						)}
					>
						<div className="from-primary/12 via-primary/5 flex flex-col items-center gap-4 bg-linear-to-b to-transparent px-6 pt-8 pb-2 text-center sm:px-8">
							{resolveQ.isPending ? (
								<div className="bg-muted size-20 animate-pulse rounded-2xl" />
							) : invite ? (
								<OrgAvatar name={invite.orgName} photoUrl={invite.photoUrl} />
							) : (
								<div className="bg-destructive/10 text-destructive flex size-20 items-center justify-center rounded-2xl text-2xl font-semibold">
									!
								</div>
							)}

							<div className="space-y-1.5">
								<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
									Join organization
								</p>
								<h1 className="font-montserrat text-foreground text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
									{invite?.orgName ?? "Organization"}
								</h1>
								{invite ? (
									<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
										Enter your details to join{" "}
										<span className="text-foreground font-medium">{invite.orgName}</span> on{" "}
										{brand.shortName}.
									</p>
								) : null}
							</div>
						</div>

						<div className="space-y-5 px-6 py-7 sm:px-8">
							{resolveQ.isError ? (
								<p className="text-destructive bg-destructive/10 rounded-xl px-3 py-2.5 text-sm">
									{resolveQ.error instanceof Error
										? resolveQ.error.message
										: "This invite link is invalid or has expired."}
								</p>
							) : null}

							{doneMessage ? (
								<div className="space-y-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 px-4 py-5 text-center">
									<div className="space-y-2">
										<p className="text-foreground text-sm font-medium">{doneMessage}</p>
										<p className="text-muted-foreground text-sm leading-relaxed">
											{joinedAsSignedInUser
												? "Open your dashboard to continue as a client of this organization."
												: `Next, create a ${brand.shortName} account (or sign in) with the same email to continue as a client of this organization.`}
										</p>
									</div>
									<div className="flex flex-col gap-2.5">
										{joinedAsSignedInUser ? (
											<a
												href="/dashboard"
												className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
											>
												Continue to dashboard
											</a>
										) : (
											<>
												<Link
													href={registerHref}
													className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
												>
													Create {brand.shortName} account
												</Link>
												<Link
													href={loginHref}
													className={cn(
														buttonVariants({ variant: "outline", size: "lg" }),
														"h-11 w-full text-base"
													)}
												>
													Already have an account? Sign in
												</Link>
											</>
										)}
									</div>
									{joinedAsSignedInUser ? null : (
										<p className="text-muted-foreground text-xs leading-relaxed">
											Sign in or register with the same email you used above so it matches this
											invite.
										</p>
									)}
								</div>
							) : checkEmail ? (
								<div className="bg-primary/8 space-y-3 rounded-2xl px-4 py-5 text-center">
									<p className="text-foreground text-sm font-medium">
										Check {checkEmail} to confirm.
									</p>
									<p className="text-muted-foreground text-sm leading-relaxed">
										We sent a link to join {invite?.orgName ?? "this enterprise"}. If you already
										have an account, the email asks you to sign in to accept. We haven&apos;t added
										anyone yet.
									</p>
									<Button
										variant="outline"
										disabled={acceptM.isPending}
										onClick={() =>
											void submitAccept({
												firstName: firstName.trim(),
												lastName: lastName.trim(),
												email: checkEmail,
											})
										}
									>
										Resend email
									</Button>
								</div>
							) : !invite || sessionPending ? null : wrongAccount ? (
								<div className="space-y-3 text-center">
									<p className="text-foreground text-sm font-medium">
										This invite is for another email.
									</p>
									<p className="text-muted-foreground text-sm leading-relaxed">
										You&apos;re signed in as {sessionEmail}. This invite is for {inviteEmail}. Sign
										in with that account to accept.
									</p>
									<Button variant="outline" className="w-full" onClick={() => void switchAccount()}>
										Sign out and switch account
									</Button>
								</div>
							) : sessionEmail ? (
								<div className="space-y-4 text-center">
									<p className="text-foreground text-sm font-medium">
										Join {invite.orgName} as {sessionEmail}?
									</p>
									<p className="text-muted-foreground text-sm leading-relaxed">
										You&apos;re signed in. Confirm to join this enterprise as a client. This will
										not change any other account.
									</p>
									<div className="flex gap-2.5">
										<Link
											href={"/dashboard" as Route}
											className={cn(
												buttonVariants({ variant: "outline", size: "lg" }),
												"h-11 flex-1"
											)}
										>
											Cancel
										</Link>
										<Button
											size="lg"
											className="h-11 flex-1"
											disabled={acceptM.isPending}
											onClick={() => void handleSignedInJoin()}
										>
											{acceptM.isPending ? "Joining…" : "Join organization"}
										</Button>
									</div>
								</div>
							) : signInToAccept ? (
								<div className="space-y-4 text-center">
									<p className="text-foreground text-sm font-medium">Sign in to accept.</p>
									<p className="text-muted-foreground text-sm leading-relaxed">
										This invite is for {inviteEmail} to join {invite.orgName}. Sign in with that
										account to continue. Nobody is added until you accept.
									</p>
									<div className="flex flex-col gap-2.5">
										<Link
											href={joinLoginHref}
											className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
										>
											Sign in to accept
										</Link>
										<Link
											href={joinRegisterHref}
											className={cn(
												buttonVariants({ variant: "outline", size: "lg" }),
												"h-11 w-full text-base"
											)}
										>
											New here? Create {brand.shortName} account
										</Link>
									</div>
								</div>
							) : (
								<form className="space-y-4" onSubmit={e => void handleSubmit(e)}>
									<div className="grid gap-4 sm:grid-cols-2">
										<div className="space-y-2">
											<Label htmlFor="invite-first-name">First name</Label>
											<Input
												id="invite-first-name"
												autoComplete="given-name"
												placeholder="Jane"
												className="h-11"
												value={firstName}
												onChange={e => setFirstName(e.target.value)}
												disabled={formDisabled}
												required
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="invite-last-name">Last name</Label>
											<Input
												id="invite-last-name"
												autoComplete="family-name"
												placeholder="Doe"
												className="h-11"
												value={lastName}
												onChange={e => setLastName(e.target.value)}
												disabled={formDisabled}
												required
											/>
										</div>
									</div>
									<div className="space-y-2">
										<Label htmlFor="invite-email">Email</Label>
										<Input
											id="invite-email"
											type="email"
											autoComplete="email"
											placeholder="you@company.com"
											className="h-11"
											value={email}
											onChange={e => setEmail(e.target.value)}
											disabled={formDisabled || Boolean(lockedEmail)}
											readOnly={Boolean(lockedEmail)}
											required
										/>
									</div>
									<Button
										type="submit"
										size="lg"
										className="mt-2 h-11 w-full text-base"
										disabled={formDisabled}
									>
										{acceptM.isPending ? "Joining…" : "Join organization"}
									</Button>
								</form>
							)}
						</div>
					</div>
				</motion.div>
			</main>
		</div>
	)
}
