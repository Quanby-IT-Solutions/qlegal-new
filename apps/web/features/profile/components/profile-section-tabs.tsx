"use client"

import type { ReactNode } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { profileTabItems, type ProfileTabId } from "@/features/profile/lib/profile-tabs"

export function ProfileSectionTabs({
	tabs,
	value,
	onValueChange,
	panels,
	className,
}: {
	tabs: readonly ProfileTabId[]
	value: ProfileTabId
	onValueChange: (tab: ProfileTabId) => void
	panels: Partial<Record<ProfileTabId, ReactNode>>
	className?: string
}) {
	const items = profileTabItems(tabs)

	return (
		<Tabs
			value={value}
			onValueChange={next => {
				if (tabs.includes(next as ProfileTabId)) onValueChange(next as ProfileTabId)
			}}
			className={cn("gap-6", className)}
			data-testid="profile-section-tabs"
		>
			<TabsList
				variant="line"
				activateOnFocus
				aria-label="Profile sections"
				className="h-auto w-full max-w-full flex-nowrap justify-start overflow-x-auto rounded-none p-0"
			>
				{items.map(item => (
					<TabsTrigger
						key={item.id}
						value={item.id}
						id={`profile-tab-${item.id}`}
						className="h-auto flex-none shrink-0 px-3 py-2.5"
					>
						{item.label}
					</TabsTrigger>
				))}
			</TabsList>
			{items.map(item => (
				<TabsContent
					key={item.id}
					value={item.id}
					id={`profile-tabpanel-${item.id}`}
					aria-labelledby={`profile-tab-${item.id}`}
					className="outline-none"
				>
					{panels[item.id]}
				</TabsContent>
			))}
		</Tabs>
	)
}
