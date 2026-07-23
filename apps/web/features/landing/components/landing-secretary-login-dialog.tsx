"use client"

import * as React from "react"
import type { VariantProps } from "class-variance-authority"

import { Button, type buttonVariants } from "@/core/components/ui/button"
import { Dialog, DialogTrigger } from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { LandingDevLoginDialogShell } from "@/features/landing/components/landing-dev-login-dialog-shell"
import { LandingSecretaryLoginForm } from "@/features/landing/components/landing-secretary-login-form"

export function LandingSecretaryLoginDialog({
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
		triggerId ??
		(isDevAccess ? "auth-dev-secretary-login-trigger" : "landing-secretary-login-trigger")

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
								"flex w-full cursor-pointer select-none items-center justify-between rounded-xl border border-dashed border-emerald-500/35 bg-emerald-500/5 font-mono uppercase tracking-wider text-emerald-400 transition-all duration-200 hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:shadow-md hover:shadow-emerald-500/5 active:scale-[0.98]",
								compact ? "h-9 px-3 text-[10px]" : "h-12 px-4 text-[11px]"
							)}
						>
							<div className="flex items-center gap-2">
								<span className="relative flex size-2 shrink-0">
									<span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
									<span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
								</span>
								<span className="font-bold">Secretary Dev</span>
							</div>
							<svg
								className="size-4 text-emerald-400/60"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2.5}
								aria-hidden
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0119 9.414V19a2 2 0 01-2 2z"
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
							Secretary sign-in
						</Button>
					)
				}
			/>
			<LandingDevLoginDialogShell variant="secretary">
				<LandingSecretaryLoginForm onSuccess={() => setOpen(false)} />
			</LandingDevLoginDialogShell>
		</Dialog>
	)
}
