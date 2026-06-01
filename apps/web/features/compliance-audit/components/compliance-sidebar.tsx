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

const complianceNavItems = [
	{ label: "Overview", href: "/compliance" },
	{ label: "Commission Records", href: "/compliance/commission-records" },
	{ label: "ENBs", href: "/compliance/enbs" },
	{ label: "Documents", href: "/compliance/documents" },
	{ label: "Recordings", href: "/compliance/recordings" },
	{ label: "Exports", href: "/compliance/exports" },
	{ label: "Access Log", href: "/compliance/access-log" },
] as const

export function ComplianceSidebar({ isAdmin }: { isAdmin: boolean }) {
	const pathname = usePathname()
	const signOut = useSignOutMutation()

	return (
		<aside className="bg-card flex h-screen w-60 flex-col border-r">
			<div className="flex h-12 items-center border-b px-4">
				<Logo href="/compliance" size="sm" text="qLegal Compliance" />
			</div>
			<nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
				{complianceNavItems.map(item => (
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
				<div className="my-2 border-t" />
				<Link
					href="/dashboard"
					className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-3 py-2 text-sm font-medium transition-colors"
				>
					Back to Dashboard
				</Link>
				{isAdmin && (
					<Link
						href="/admin"
						className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-3 py-2 text-sm font-medium transition-colors"
					>
						Back to Admin
					</Link>
				)}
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
