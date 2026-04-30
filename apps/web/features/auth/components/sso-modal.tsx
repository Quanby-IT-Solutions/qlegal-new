"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"

import { GoogleIcon } from "./social-icons"

type SSORole = "attorney_enp" | "client"

interface SSOModalProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

const ROLES: { value: SSORole; label: string; description: string }[] = [
	{
		value: "attorney_enp",
		label: "Attorney / ENP",
		description: "Electronic notary public or legal professional",
	},
	{
		value: "client",
		label: "Client",
		description: "Individual seeking notarization or legal services",
	},
]

export function SSOModal({ open, onOpenChange }: SSOModalProps) {
	const [selectedRole, setSelectedRole] = React.useState<SSORole | null>(null)
	const [isPending, setIsPending] = React.useState(false)

	const handleContinueWithGoogle = async () => {
		if (!selectedRole) return
		setIsPending(true)
		try {
			await authClient.signIn.social({
				provider: "google",
			})
		} finally {
			setIsPending(false)
		}
	}

	const handleOpenChange = (next: boolean) => {
		if (!next) {
			setSelectedRole(null)
			setIsPending(false)
		}
		onOpenChange(next)
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="text-lg">Welcome to qLegal</DialogTitle>
					<DialogDescription>Choose your role to get started.</DialogDescription>
				</DialogHeader>

				<div className="grid gap-3 py-2">
					{ROLES.map(role => (
						<button
							key={role.value}
							type="button"
							onClick={() => setSelectedRole(role.value)}
							className={cn(
								"flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors",
								selectedRole === role.value
									? "border-primary bg-primary/5 ring-primary/20 ring-2"
									: "hover:bg-muted/50"
							)}
						>
							<span className="text-sm font-medium">{role.label}</span>
							<span className="text-muted-foreground text-xs">{role.description}</span>
						</button>
					))}
				</div>

				<Button
					className="w-full gap-2"
					size="lg"
					disabled={!selectedRole || isPending}
					onClick={handleContinueWithGoogle}
				>
					<GoogleIcon />
					{isPending ? "Redirecting..." : "Continue with Google"}
				</Button>
			</DialogContent>
		</Dialog>
	)
}
