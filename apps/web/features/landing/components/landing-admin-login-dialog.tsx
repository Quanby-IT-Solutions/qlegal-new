"use client"

import * as React from "react"
import type { VariantProps } from "class-variance-authority"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { LandingAdminLoginForm } from "@/features/landing/components/landing-admin-login-form"

export function LandingAdminLoginDialog({
	variant = "ghost",
	size = "sm",
	isDevAccess = false,
}: {
	variant?: VariantProps<typeof buttonVariants>["variant"]
	size?: VariantProps<typeof buttonVariants>["size"]
	isDevAccess?: boolean
}) {
	const [open, setOpen] = React.useState(false)

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					isDevAccess ? (
						<Button 
							type="button" 
							variant="outline" 
							size="lg"
							className="w-full h-12 rounded-xl border border-dashed border-amber-500/35 bg-amber-500/5 hover:bg-amber-500/10 hover:border-amber-500/60 hover:shadow-md hover:shadow-amber-500/5 transition-all duration-200 flex items-center justify-between px-4 font-mono text-[11px] tracking-wider text-amber-400 uppercase select-none active:scale-[0.98] cursor-pointer"
						>
							<div className="flex items-center gap-2">
								<span className="relative flex size-2 shrink-0">
									<span className="animate-ping absolute inline-flex size-full rounded-full bg-amber-400 opacity-60" />
									<span className="relative inline-flex size-2 rounded-full bg-amber-400" />
								</span>
								<span className="font-bold">Quick Dev Access</span>
							</div>
							<svg className="size-4 text-amber-400/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
								<path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
							</svg>
						</Button>
					) : (
						<Button 
							type="button" 
							variant={variant} 
							size={size}
							className="font-montserrat font-semibold transition-all hover:bg-foreground/5 dark:hover:bg-white/5 active:scale-95"
						>
							Admin sign-in
						</Button>
					)
				}
			/>
			<DialogContent className="sm:max-w-md rounded-2xl border border-border/80 bg-background/95 backdrop-blur-lg shadow-2xl p-6 overflow-hidden">
				{/* Top glowing bar */}
				<div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--secondary)]" />
				
				<DialogHeader className="space-y-3 pb-2 text-left">
					<div className="flex items-center gap-3">
						<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/10">
							<svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
								<path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
							</svg>
						</span>
						<div>
							<DialogTitle className="text-xl font-bold tracking-tight font-poppins text-foreground flex items-center gap-2">
								Admin sign-in
							</DialogTitle>
							<span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-500/30 text-amber-500 bg-amber-500/5 font-bold">
								Platform Operator
							</span>
						</div>
					</div>
					<DialogDescription className="font-montserrat text-sm text-[var(--muted-foreground)] leading-relaxed pt-1">
						Access the secure administrative suite. If you are operating on a local bootstrap, sign in using <span className="font-semibold text-foreground font-mono bg-foreground/5 dark:bg-white/5 px-1 py-0.5 rounded">admin</span> with your seeded password.
					</DialogDescription>
				</DialogHeader>

				<div className="py-2">
					<LandingAdminLoginForm onSuccess={() => setOpen(false)} />
				</div>
			</DialogContent>
		</Dialog>
	)
}
