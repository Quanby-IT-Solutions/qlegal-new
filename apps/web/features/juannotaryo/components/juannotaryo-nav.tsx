"use client"

import type { Route } from "next"
import Link from "next/link"

import { JnImage, JUANNOTARYO_LOGO_ALT } from "./juannotaryo-brand"

export type JuanNotaryoScreen = "landing" | "enp" | "lawyers" | "auth"

/** A booking the visitor started before signing in: who, and where to land afterwards. */
export type PendingBooking = { label: string; path: string }

export const HELP_HREF = "/#faqs" as Route
export const FOR_ENPS_HREF = "/enp-partner-network" as Route

export function SignInButton({ onClick }: { onClick: () => void }) {
	return (
		<button
			type="button"
			className="jn-signin"
			onClick={onClick}
			aria-label="Sign in or sign up to JuanNotaryo"
		>
			<JnImage asset="mark" alt="" />
			<span>
				<b>Juan</b>
				<em>Notaryo</em> · Sign in / Sign up
			</span>
		</button>
	)
}

export function SiteNav({ go }: { go: (screen: JuanNotaryoScreen, section?: string) => void }) {
	return (
		<header className="site-nav d-only">
			<div className="site-nav-in">
				<a
					className="brand"
					href="#/landing"
					onClick={event => {
						event.preventDefault()
						go("landing")
					}}
				>
					<JnImage asset="logo" alt={JUANNOTARYO_LOGO_ALT} priority />
				</a>
				<nav className="nav-links" aria-label="Primary">
					<a
						href="#/landing?section=how"
						onClick={event => {
							event.preventDefault()
							go("landing", "how")
						}}
					>
						How it works
					</a>
					<Link href={FOR_ENPS_HREF}>For ENPs</Link>
					<Link href={HELP_HREF}>Help</Link>
				</nav>
				<SignInButton onClick={() => go("auth")} />
			</div>
		</header>
	)
}

