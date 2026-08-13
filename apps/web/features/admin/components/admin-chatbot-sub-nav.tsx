"use client"

import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/core/lib/utils"
import { isNavItemActive } from "@/features/navigation/nav-config"

const TABS = [
	{ href: "/admin/chatbot", label: "Overview", exact: true },
	{ href: "/admin/chatbot/faqs", label: "Knowledge base", exact: false },
	{ href: "/admin/chatbot/conversations", label: "Conversations", exact: false },
	{ href: "/admin/chatbot/unanswered", label: "Unanswered questions", exact: false },
	{ href: "/admin/chatbot/knowledge-review", label: "OCR intake", exact: false },
	{ href: "/admin/chatbot/document-review", label: "Document intake", exact: false },
] as const

export function AdminChatbotSubNav() {
	const pathname = usePathname()

	return (
		<nav className="border-border -mx-1 flex gap-1 overflow-x-auto border-b px-1 pb-px">
			{TABS.map(tab => {
				const active = tab.exact ? pathname === tab.href : isNavItemActive(pathname, tab.href)
				return (
					<Link
						key={tab.href}
						href={tab.href as Route}
						className={cn(
							"shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
							active
								? "border-primary text-foreground"
								: "text-muted-foreground hover:text-foreground border-transparent"
						)}
					>
						{tab.label}
					</Link>
				)
			})}
		</nav>
	)
}
