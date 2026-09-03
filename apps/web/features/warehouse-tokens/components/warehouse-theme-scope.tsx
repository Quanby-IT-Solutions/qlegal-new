"use client"

import * as React from "react"

import { cn } from "@/core/lib/utils"

/**
 * Applies Quanby Legal tokens on warehouse routes only.
 * Sets `html.warehouse-quanby` so portaled menus/toasts inherit the same palette.
 */
export function WarehouseThemeScope({
	children,
	className,
}: {
	children: React.ReactNode
	className?: string
}) {
	React.useLayoutEffect(() => {
		const root = document.documentElement
		root.classList.add("warehouse-quanby")
		return () => {
			root.classList.remove("warehouse-quanby")
		}
	}, [])

	return <div className={cn("warehouse-quanby", className)}>{children}</div>
}
