"use client"

import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Logout01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { adminNavItems } from "@/features/navigation/nav-config"

export function AdminSidebar() {
	const pathname = usePathname()
	const signOut = useSignOutMutation()

	return (
		<aside className="bg-card flex h-screen w-56 flex-col border-r">
			<div className="flex h-12 items-center border-b px-4">
				<Logo href="/admin" size="sm" text="qLegal Admin" />
			</div>
			<nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
				{adminNavItems.map(item => (
					<Link
						key={item.href}
						href={item.href as Route}
						className={cn(
							"rounded-md px-3 py-2 text-sm font-medium transition-colors",
							pathname === item.href
								? "bg-accent text-accent-foreground"
								: "text-muted-foreground hover:bg-muted hover:text-foreground"
						)}
					>
						{item.label}
					</Link>
				))}
			</nav>
			<div className="border-t p-3">
				<Button
					variant="outline"
					className="w-full justify-start gap-2"
					onClick={() => signOut.mutate()}
					disabled={signOut.isPending}
				>
					<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
					{signOut.isPending ? "Signing out…" : "Sign out"}
				</Button>
			</div>
		</aside>
	)
}
