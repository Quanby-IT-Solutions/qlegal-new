"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"

import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import { NotaryDirectoryContent } from "./notary-directory-content"

type BookNotarizationTab = "uploads" | "notaries"

function tabFromParam(value: string | null): BookNotarizationTab {
	return value === "notaries" ? "notaries" : "uploads"
}

export function BookNotarizationContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()

	const activeTab = tabFromParam(searchParams.get("tab"))

	function setActiveTab(tab: BookNotarizationTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "uploads") {
			params.delete("tab")
		} else {
			params.set("tab", "notaries")
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	return (
		<div className="space-y-6">
			<BookNotarizationBookingQuotes />
			<Tabs
				value={activeTab}
				onValueChange={value => setActiveTab(value as BookNotarizationTab)}
				className="w-full space-y-4"
			>
				<TabsList>
					<TabsTrigger value="uploads">Uploads</TabsTrigger>
					<TabsTrigger value="notaries">Notaries</TabsTrigger>
				</TabsList>

				<TabsContent value="uploads" className="mt-0">
					<DocumentReviewsContent showBookNotarizationActions />
				</TabsContent>

				<TabsContent value="notaries" className="mt-0">
					<NotaryDirectoryContent />
				</TabsContent>
			</Tabs>
		</div>
	)
}
