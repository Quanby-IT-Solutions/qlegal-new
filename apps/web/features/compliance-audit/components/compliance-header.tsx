"use client"

import { Button } from "@/core/components/ui/button"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"

export function ComplianceHeader({ userName, userEmail }: { userName: string; userEmail: string }) {
	const signOut = useSignOutMutation()

	return (
		<header className="bg-background border-b">
			<div className="flex min-h-12 flex-wrap items-center justify-between gap-3 px-6 py-3">
				<div className="min-w-0">
					<p className="truncate text-sm font-medium">{userName}</p>
					<p className="text-muted-foreground truncate text-xs">{userEmail}</p>
				</div>
				<Button
					variant="outline"
					size="sm"
					onClick={() => signOut.mutate()}
					disabled={signOut.isPending}
				>
					{signOut.isPending ? "Signing out…" : "Sign out"}
				</Button>
			</div>
			<div className="border-t px-6 py-4">
				<h1 className="text-xl font-semibold">Compliance Audit - Data Sharing</h1>
			</div>
		</header>
	)
}
