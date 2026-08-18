"use client"

import type { Route } from "next"
import Link from "next/link"
import { Home01Icon, Logout01FreeIcons, UserCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { cn, getInitials } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import type { HomeHref } from "@/features/auth/lib/admin-role"

export interface LandingAccountUser {
	name: string
	email?: string | null
	image?: string | null
}

const lightPrimaryMenuContentClassName =
	"w-60 **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:bg-primar5y! **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:text-primary-foreground! **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:**:text-primary-foreground! **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:bg-primary! **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:text-primary-foreground! **:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:**:text-primary-foreground! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:bg-foreground/10! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:text-accent-foreground! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:focus:**:text-accent-foreground! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:bg-foreground/10! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:text-accent-foreground! dark:**:data-[slot=dropdown-menu-item]:not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground!"

export function LandingAccountMenu({
	user,
	homeHref = "/dashboard",
}: {
	user: LandingAccountUser
	homeHref?: HomeHref
}) {
	const signOut = useSignOutMutation()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={cn(
					"border-border hover:border-primary/50 focus-visible:ring-ring rounded-full border p-0.5 transition-colors outline-none focus-visible:ring-2"
				)}
				aria-label={`Account menu for ${user.name}`}
			>
				<Avatar size="sm" className="size-8">
					{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
					<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-xs font-semibold text-white">
						{getInitials(user.name)}
					</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className={lightPrimaryMenuContentClassName}>
				<div className="flex items-center gap-3 px-2 py-2">
					<Avatar className="size-10 shrink-0">
						{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
						<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-sm font-semibold text-white">
							{getInitials(user.name)}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-semibold">{user.name}</p>
						{user.email ? (
							<p className="text-muted-foreground truncate text-xs">{user.email}</p>
						) : null}
					</div>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem render={<Link href={homeHref as Route} className="gap-2" />}>
					<HugeiconsIcon icon={Home01Icon} className="size-4" strokeWidth={2} />
					{homeHref === "/admin"
						? "Admin"
						: homeHref === "/secretary"
							? "Secretary"
							: homeHref === "/warehouse"
								? "Warehouse"
								: "Dashboard"}
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link href={"/profile" as Route} className="gap-2" />}>
					<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
					My profile
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					className="gap-2"
					onClick={() => signOut.mutate()}
					disabled={signOut.isPending}
				>
					<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
					{signOut.isPending ? "Signing out…" : "Sign out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
