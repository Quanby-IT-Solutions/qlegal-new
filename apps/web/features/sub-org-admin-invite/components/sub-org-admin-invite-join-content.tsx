"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { PasswordInput } from "@/features/auth/components/password-input"
import { navigateAfterAuth } from "@/features/auth/lib/navigate-after-auth"
import {
	useAcceptSubOrgAdminInviteMutation,
	useSubOrgAdminInviteResolveQuery,
} from "@/features/sub-org-admin-invite/api/sub-org-admin-invite.hooks"

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

export function SubOrgAdminInviteJoinContent({ token }: { token: string }) {
	const router = useRouter()
	const reduceMotion = useReducedMotion()
	const resolveQ = useSubOrgAdminInviteResolveQuery(token)
	const acceptM = useAcceptSubOrgAdminInviteMutation()
	const [password, setPassword] = React.useState("")
	const [confirm, setConfirm] = React.useState("")
	const invite = resolveQ.data

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (password.length < 8) {
			toast.error("Password must be at least 8 characters")
			return
		}
		if (password !== confirm) {
			toast.error("Passwords do not match")
			return
		}
		try {
			const result = await acceptM.mutateAsync({ token, password })
			const email = invite?.email?.trim()
			if (!email) {
				toast.success(result.message)
				router.replace("/login?redirect=/admin" as Route)
				return
			}
			const signIn = await authClient.signIn.email({ email, password })
			if (signIn.error) {
				toast.success(result.message)
				router.replace("/login?redirect=/admin" as Route)
				return
			}
			await navigateAfterAuth(router, "/admin", { documentReload: true })
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to set password"))
		}
	}

	const formDisabled = !invite || acceptM.isPending

	return (
		<div className="relative flex min-h-screen flex-col overflow-hidden">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_55%)]"
			/>
			<header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
				<Logo size="sm" href={"/" as Route} />
				<p className="text-muted-foreground hidden text-sm sm:block">Firm admin invite</p>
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
						<div className="from-primary/12 via-primary/5 space-y-1.5 bg-linear-to-b to-transparent px-6 pt-8 pb-2 text-center sm:px-8">
							<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
								Firm admin invite
							</p>
							<h1 className="font-montserrat text-foreground text-2xl font-semibold tracking-tight">
								{invite?.orgName ?? "Set your password"}
							</h1>
							{invite ? (
								<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
									Welcome, {invite.name}. Choose a password for{" "}
									<span className="text-foreground font-medium">{invite.email}</span>.
								</p>
							) : null}
						</div>
						<div className="space-y-5 px-6 py-7 sm:px-8">
							{resolveQ.isError ? (
								<p className="text-red-700 dark:text-red-300 bg-destructive/10 rounded-xl px-3 py-2.5 text-sm">
									{resolveQ.error instanceof Error
										? resolveQ.error.message
										: "This invite link is invalid or has expired."}
								</p>
							) : null}
							<form className="space-y-4" onSubmit={e => void handleSubmit(e)}>
								<div className="space-y-2">
									<Label htmlFor="sub-org-admin-password">Password</Label>
									<PasswordInput
										id="sub-org-admin-password"
										autoComplete="new-password"
										className="h-11"
										value={password}
										onChange={e => setPassword(e.target.value)}
										disabled={formDisabled}
										required
										minLength={8}
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor="sub-org-admin-password-confirm">Confirm password</Label>
									<PasswordInput
										id="sub-org-admin-password-confirm"
										autoComplete="new-password"
										className="h-11"
										value={confirm}
										onChange={e => setConfirm(e.target.value)}
										disabled={formDisabled}
										required
										minLength={8}
									/>
								</div>
								<Button
									type="submit"
									size="lg"
									className="mt-2 h-11 w-full text-base"
									disabled={formDisabled}
								>
									{acceptM.isPending ? "Saving…" : "Set password and continue"}
								</Button>
							</form>
						</div>
					</div>
				</motion.div>
			</main>
		</div>
	)
}
