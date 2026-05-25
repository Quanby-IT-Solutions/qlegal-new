"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/core/components/ui/sheet"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import { filterNavByRole, siteNavItems, type SiteRole } from "@/features/navigation/nav-config"

interface SiteNavProps {
	user: { name: string; email: string; image?: string | null } | null
	role: SiteRole | null
}

export function SiteNav({ user, role }: SiteNavProps) {
	const pathname = usePathname()
	const isMobile = useIsMobile()
	const [drawerOpen, setDrawerOpen] = React.useState(false)
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => {
		setMounted(true)
	}, [])
	const signOut = useSignOutMutation()
	const visibleNavItems = filterNavByRole(siteNavItems, role)
	const conversationsQuery = useConversationsQuery()
	const convs = conversationsQuery.data as Conversation[] | undefined
	const unreadCount = convs?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0

	const navLinks = visibleNavItems.map(item => {
		const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)
		return (
			<Link
				key={item.href}
				href={item.href as Route}
				className={cn(
					"hover:text-foreground relative text-sm font-medium transition-colors after:absolute after:-bottom-2 after:left-0 after:h-0.5 after:w-full after:rounded-full after:transition-colors",
					isActive
						? "text-foreground after:bg-primary"
						: "text-muted-foreground after:bg-transparent"
				)}
				onClick={() => setDrawerOpen(false)}
			>
				{item.label}
				{item.href === "/messages" && unreadCount > 0 && (
					<span className="bg-destructive text-destructive-foreground absolute -top-1.5 -right-3 flex size-4 items-center justify-center rounded-full text-[10px] font-bold">
						{unreadCount > 9 ? "9+" : unreadCount}
					</span>
				)}
			</Link>
		)
	})

	return (
		<header className="bg-background/95 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 border-b backdrop-blur">
			<div className="relative mx-auto flex h-14 w-full max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
				<Logo href="/" size="default" text="Quanby Legal" />

				{/* Desktop nav */}
				<nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-5 md:flex">
					{navLinks}
				</nav>

				<div className="ml-auto flex items-center gap-2">
					{mounted && user && (
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button variant="ghost" className="relative size-8 rounded-full" size="icon" />
								}
							>
								<Avatar size="sm">
									{user.image && <AvatarImage src={user.image} alt={user.name} />}
									<AvatarFallback>{getInitials(user.name)}</AvatarFallback>
								</Avatar>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-48">
								<div className="px-2 py-1.5">
									<p className="text-sm font-medium">{user.name}</p>
									<p className="text-muted-foreground text-xs">{user.email}</p>
								</div>
								<DropdownMenuSeparator />
								<DropdownMenuItem render={<Link href={"/profile" as Route} />}>
									Profile
								</DropdownMenuItem>
								<DropdownMenuSeparator />
								<div className="flex items-center justify-between px-2 py-1.5">
									<p className="text-sm">Theme</p>
									<ThemeSwitcher />
								</div>
								<DropdownMenuSeparator />
								<DropdownMenuItem onClick={() => signOut.mutate()} disabled={signOut.isPending}>
									{signOut.isPending ? "Signing out..." : "Sign out"}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					)}

					{/* Mobile hamburger */}
					{isMobile && (
						<Button
							variant="ghost"
							size="icon"
							className="md:hidden"
							onClick={() => setDrawerOpen(true)}
							aria-label="Open navigation menu"
						>
							<HugeiconsIcon icon={Menu01FreeIcons} className="size-5" />
						</Button>
					)}
				</div>
			</div>

			{/* Mobile drawer */}
			<Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
				<SheetContent side="left" className="w-72 p-0">
					<SheetHeader className="border-b px-4 py-3">
						<SheetTitle>
							<Logo size="default" />
						</SheetTitle>
					</SheetHeader>
					<nav className="flex flex-col gap-1 p-4">
						{visibleNavItems.map(item => (
							<Link
								key={item.href}
								href={item.href as Route}
								onClick={() => setDrawerOpen(false)}
								className={cn(
									"rounded-md px-3 py-2 text-sm font-medium transition-colors",
									pathname === item.href || pathname.startsWith(`${item.href}/`)
										? "bg-accent text-accent-foreground"
										: "text-muted-foreground hover:bg-muted hover:text-foreground"
								)}
							>
								{item.label}
							</Link>
						))}
					</nav>
				</SheetContent>
			</Sheet>
		</header>
	)
}
