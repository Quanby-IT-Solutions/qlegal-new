"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"
import { StartBookNotarizationTourButton } from "@/features/guided-tours/components/start-book-notarization-tour-button"
import { StartIenLivePrincipalQuoteTourButton } from "@/features/guided-tours/components/start-ien-live-principal-quote-tour-button"
import { StartRenPrincipalSessionTourButton } from "@/features/guided-tours/components/start-ren-principal-session-tour-button"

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

	const profileQ = useAuthProfileMeQuery()
	const isEnp = (profileQ.data as UserProfile | undefined)?.role === "enp"
	const showGuides = !isEnp && activeTab === "uploads"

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
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<TabsList>
						<TabsTrigger value="uploads">Uploads</TabsTrigger>
						<TabsTrigger value="notaries">Notaries</TabsTrigger>
					</TabsList>
					{showGuides ? (
						<div className="flex flex-wrap items-center gap-2 sm:justify-end">
							<StartBookNotarizationTourButton />
							<StartIenLivePrincipalQuoteTourButton />
							<StartRenPrincipalSessionTourButton />
						</div>
					) : null}
				</div>

				<TabsContent value="uploads" className="mt-0">
					<DocumentReviewsContent showBookNotarizationActions />
				</TabsContent>

				<TabsContent value="notaries" className="mt-0">
					<NotaryDirectoryContent />
				</TabsContent>
			</Tabs>

			{!isEnp ? <RenPrincipalSessionDemo /> : null}
		</div>
	)
}
