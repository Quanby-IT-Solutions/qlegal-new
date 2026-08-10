"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useDoconchainInviteResolveQuery,
	useSubmitDoconchainInviteMutation,
} from "@/features/doconchain-invite/api/doconchain-invite.hooks"

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

function SubOrgAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
	const initials = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")

	if (photoUrl) {
		return (
			// External DocOnChain CDN URLs — plain img avoids next/image remote config.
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

export function DoconchainInviteJoinContent({ token }: { token: string }) {
	const reduceMotion = useReducedMotion()
	const resolveQ = useDoconchainInviteResolveQuery(token)
	const submitM = useSubmitDoconchainInviteMutation()

	const [firstName, setFirstName] = React.useState("")
	const [lastName, setLastName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [doneMessage, setDoneMessage] = React.useState<string | null>(null)

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!firstName.trim() || !lastName.trim() || !email.trim()) {
			toast.error("Please fill in all fields")
			return
		}
		try {
			const result = await submitM.mutateAsync({
				token,
				firstName: firstName.trim(),
				lastName: lastName.trim(),
				email: email.trim(),
			})
			setDoneMessage(result.message)
			toast.success(result.message)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to join sub-organization"))
		}
	}

	const invite = resolveQ.data
	const formDisabled = !invite || submitM.isPending

	const joinedFullName = `${firstName.trim()} ${lastName.trim()}`.trim()
	const joinedEmail = email.trim()
	const authQuery = new URLSearchParams({
		redirect: "/onboarding",
		...(joinedEmail ? { email: joinedEmail } : {}),
	})
	const registerQuery = new URLSearchParams(authQuery)
	if (joinedFullName) registerQuery.set("name", joinedFullName)
	const registerHref = `/register?${registerQuery.toString()}` as Route
	const loginHref = `/login?${authQuery.toString()}` as Route

	return (
		<div className="relative flex min-h-screen flex-col overflow-hidden">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_55%),radial-gradient(ellipse_at_bottom_right,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_45%)]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
			/>

			<header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
				<Logo size="sm" href={"/" as Route} />
				<p className="text-muted-foreground hidden text-sm sm:block">Invite to join</p>
			</header>

			<main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-16 pt-4">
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
						<div className="from-primary/12 via-primary/5 to-transparent flex flex-col items-center gap-4 bg-linear-to-b px-6 pb-2 pt-8 text-center sm:px-8">
							{resolveQ.isPending ? (
								<div className="bg-muted size-20 animate-pulse rounded-2xl" />
							) : invite ? (
								<SubOrgAvatar name={invite.name} photoUrl={invite.photoUrl} />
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
									{invite?.name ?? "Sub-organization"}
								</h1>
								{invite ? (
									<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
										Enter your details to join{" "}
										<span className="text-foreground font-medium">{invite.name}</span> on
										Quanby Legal.
									</p>
								) : null}
							</div>
						</div>

						<div className="space-y-5 px-6 py-7 sm:px-8">
							{resolveQ.isError ? (
								<p className="text-destructive bg-destructive/10 rounded-xl px-3 py-2.5 text-sm">
									{resolveQ.error instanceof Error
										? resolveQ.error.message
										: "This invite link is invalid or has been revoked."}
								</p>
							) : null}

							{doneMessage ? (
								<div className="space-y-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 px-4 py-5 text-center">
									<div className="space-y-2">
										<p className="text-foreground text-sm font-medium">{doneMessage}</p>
										<p className="text-muted-foreground text-sm leading-relaxed">
											Next, create a Quanby Legal account (or sign in) with the same email to
											continue ENP setup and notarization.
										</p>
									</div>
									<div className="flex flex-col gap-2.5">
										<Link
											href={registerHref}
											className={cn(
												buttonVariants({ size: "lg" }),
												"h-11 w-full text-base"
											)}
										>
											Create Quanby account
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
									</div>
									<p className="text-muted-foreground text-xs leading-relaxed">
										Use <span className="text-foreground font-medium">{email.trim()}</span> so
										it matches your DocOnChain membership. A DocOnChain invite email may also
										arrive separately.
									</p>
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
											disabled={formDisabled}
											required
										/>
									</div>
									<Button
										type="submit"
										size="lg"
										className="mt-2 h-11 w-full text-base"
										disabled={formDisabled}
									>
										{submitM.isPending ? "Joining…" : "Join organization"}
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
