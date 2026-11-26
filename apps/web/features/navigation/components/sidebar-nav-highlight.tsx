"use client"

import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/core/lib/utils"

/** Item-local selected/hover classes. Do not change global `--sidebar-*` tokens. */
export const sidebarNavLinkClassName = cn(
	"relative h-9 overflow-visible rounded-lg transition-colors duration-150",
	"group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:[&>span[data-nav-label]]:hidden",
	"text-sidebar-foreground/80 hover:bg-[#F3F6FB] hover:text-sidebar-foreground",
	"dark:hover:bg-[#152445]",
	"active:bg-[#F3F6FB] dark:active:bg-[#152445]",
	"data-active:bg-transparent data-active:font-semibold data-active:text-white data-active:shadow-none data-active:ring-0",
	"data-active:hover:bg-transparent data-active:hover:text-white",
	"data-active:active:bg-transparent data-active:active:text-white",
	"dark:data-active:text-white dark:data-active:hover:text-white dark:data-active:active:text-white"
)

export function sidebarNavIconClassName(isActive: boolean) {
	return cn(
		"relative z-10 size-4 shrink-0 transition-colors",
		isActive ? "text-white" : "text-muted-foreground group-hover/menu-button:text-foreground"
	)
}

export const sidebarNavLabelClassName = "relative z-10"

const incomingSpring = { type: "spring" as const, stiffness: 500, damping: 34 }
const outgoingEase = { duration: 0.2, ease: "easeOut" as const }

/**
 * Per-item selected bubble: solid brand fill + 3px left accent.
 * Incoming scale 0.85 → 1 with a ~250ms spring (~6% overshoot);
 * outgoing fades and shrinks toward 0.85 (~0.88) in 200ms.
 * `useReducedMotion()` skips scale and snaps opacity.
 */
export function SidebarNavBubble({ isActive }: { isActive: boolean }) {
	const reduceMotion = Boolean(useReducedMotion())

	return (
		<motion.span
			aria-hidden
			data-sidebar-nav-bubble=""
			className={cn(
				"pointer-events-none absolute inset-0 z-0 rounded-lg bg-[#1F4FB8] dark:bg-[#3B6FD8]",
				"before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:rounded-l-lg before:bg-[#8FB4F5] before:content-[''] dark:before:bg-[#B7D0FF]",
				"group-data-[collapsible=icon]:before:hidden"
			)}
			initial={false}
			animate={
				reduceMotion
					? { opacity: isActive ? 1 : 0, scale: 1 }
					: { opacity: isActive ? 1 : 0, scale: isActive ? 1 : 0.85 }
			}
			transition={reduceMotion ? { duration: 0 } : isActive ? incomingSpring : outgoingEase}
			style={{ originX: 0.5, originY: 0.5 }}
		/>
	)
}
