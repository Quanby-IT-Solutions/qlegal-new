"use client"

import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"

const complianceNavItems = [
	{ label: "Overview", href: "/compliance" },
	{ label: "Commission", href: "/compliance/commission-records" },
	{ label: "ENBs", href: "/compliance/enbs" },
	{ label: "Documents", href: "/compliance/documents" },
	{ label: "Recordings", href: "/compliance/recordings" },
	{ label: "Exports", href: "/compliance/exports" },
	{ label: "Access Log", href: "/compliance/access-log" },
] as const

export function ComplianceHeader({
	userName,
	userEmail,
}: {
	userName: string
	userEmail: string
}) {
	const pathname = usePathname()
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
					{signOut.isPending ? "Signing out..." : "Sign out"}
				</Button>
			</div>
			<div className="border-t px-6 py-4">
				<div className="flex flex-col gap-3">
					<div>
						<h1 className="text-xl font-semibold">Compliance Audit - Data Sharing</h1>
						<p className="text-muted-foreground text-sm">
							Access under the Electronic Notarization Data Sharing Guidelines (GF-16, GF-26).
							All access is logged.
						</p>
					</div>
					<nav className="flex flex-wrap gap-2" aria-label="Compliance audit navigation">
						{complianceNavItems.map(item => (
							<Link
								key={item.href}
								href={item.href as Route}
								className={cn(
									"rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
									pathname === item.href
										? "bg-accent text-accent-foreground"
										: "text-muted-foreground hover:bg-muted hover:text-foreground"
								)}
							>
								{item.label}
							</Link>
						))}
					</nav>
				</div>
			</div>
		</header>
	)
}
