"use client"

import * as React from "react"
import type { VariantProps } from "class-variance-authority"

import { Button, type buttonVariants } from "@/core/components/ui/button"
import { Dialog, DialogTrigger } from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { LandingAdminLoginForm } from "@/features/landing/components/landing-admin-login-form"
import { LandingDevLoginDialogShell } from "@/features/landing/components/landing-dev-login-dialog-shell"

export function LandingAdminLoginDialog({
	variant = "ghost",
	size = "sm",
	isDevAccess = false,
	compact = false,
	triggerId,
}: {
	variant?: VariantProps<typeof buttonVariants>["variant"]
	size?: VariantProps<typeof buttonVariants>["size"]
	isDevAccess?: boolean
	compact?: boolean
	triggerId?: string
}) {
	const [open, setOpen] = React.useState(false)
	const stableTriggerId =
		triggerId ?? (isDevAccess ? "auth-dev-admin-login-trigger" : "landing-admin-login-trigger")

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				id={stableTriggerId}
				render={
					isDevAccess ? (
						<Button
							type="button"
							variant="outline"
							size={compact ? "sm" : "lg"}
							className={cn(
								"flex w-full cursor-pointer items-center justify-between rounded-xl border border-dashed border-amber-500/35 bg-amber-500/5 font-mono tracking-wider text-amber-400 uppercase transition-all duration-200 select-none hover:border-amber-500/60 hover:bg-amber-500/10 hover:shadow-md hover:shadow-amber-500/5 active:scale-[0.98]",
								compact ? "h-9 px-3 text-[10px]" : "h-12 px-4 text-[11px]"
							)}
						>
							<div className="flex items-center gap-2">
								<span className="relative flex size-2 shrink-0">
									<span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" />
									<span className="relative inline-flex size-2 rounded-full bg-amber-400" />
								</span>
								<span className="font-bold">ENA Dev Access</span>
							</div>
							<svg
								className="size-4 text-amber-400/60"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2.5}
								aria-hidden
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
								/>
							</svg>
						</Button>
					) : (
						<Button
							type="button"
							variant={variant}
							size={size}
							className="font-semibold transition-all active:scale-95"
						>
							ENA sign-in
						</Button>
					)
				}
			/>
			<LandingDevLoginDialogShell variant="admin">
				<LandingAdminLoginForm onSuccess={() => setOpen(false)} />
			</LandingDevLoginDialogShell>
		</Dialog>
	)
}
