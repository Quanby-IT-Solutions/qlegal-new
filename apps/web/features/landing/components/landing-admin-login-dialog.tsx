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
}: {
	variant?: VariantProps<typeof buttonVariants>["variant"]
	size?: VariantProps<typeof buttonVariants>["size"]
}) {
	const [open, setOpen] = React.useState(false)

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button type="button" variant={variant} size={size}>
						Admin sign-in
					</Button>
				}
			/>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="text-lg">Admin sign-in</DialogTitle>
					<DialogDescription>
						Platform operator access. Use username{" "}
						<span className="font-mono">admin</span> after the backend has started (dev
						bootstrap creates the account).
					</DialogDescription>
				</DialogHeader>
				<LandingAdminLoginForm onSuccess={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	)
}
