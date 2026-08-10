"use client"

import Link from "next/link"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

const LINKS = [
	{
		href: "/admin/chatbot/faqs",
		title: "Knowledge base",
		description: "Edit FAQ answers and retrieval content.",
	},
	{
		href: "/admin/chatbot/conversations",
		title: "Conversations",
		description: "Browse logged chat sessions.",
	},
	{
		href: "/admin/chatbot/knowledge-review",
		title: "OCR intake",
		description: "Turn scanned documents into knowledge items.",
	},
	{
		href: "/admin/chatbot/document-review",
		title: "Document intake",
		description: "Turn Word, Markdown, or text files into knowledge items.",
	},
] as const

export function AdminChatbotOverviewContent() {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
			{LINKS.map(link => (
				<Link key={link.href} href={link.href}>
					<Card className="hover:border-primary/40 transition-colors">
						<CardHeader>
							<CardTitle className="text-base">{link.title}</CardTitle>
						</CardHeader>
						<CardContent>
							<p className="text-muted-foreground text-sm">{link.description}</p>
						</CardContent>
					</Card>
				</Link>
			))}
		</div>
	)
}
