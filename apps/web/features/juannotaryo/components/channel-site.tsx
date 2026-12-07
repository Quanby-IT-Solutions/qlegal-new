"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { ChannelBrand } from "../lib/channel-brand"
import { ChannelBrandProvider, useChannelBrand } from "./channel-brand-context"
import { JuanNotaryoAuth } from "./juannotaryo-auth"
import { JnImage, NOTARIOPH_ALT } from "./juannotaryo-brand"
import { ChatIcon, CheckIcon, DocumentCheckIcon } from "./juannotaryo-icons"
import { JuanNotaryoList } from "./juannotaryo-list"
import {
	FOR_ENPS_HREF,
	HELP_HREF,
	SignInButton,
	SiteNav,
	type JuanNotaryoScreen,
	type PendingBooking,
} from "./juannotaryo-nav"

type HashState = { screen: JuanNotaryoScreen; signUp: boolean; section: string | null }

/** `#/landing`, `#/enp`, `#/lawyers`, `#/auth`, `#/auth?mode=up`, `#/landing?section=how`. */
export function parseJuanNotaryoHash(hash: string): HashState {
	const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?")
	const params = new URLSearchParams(query)
	const screen: JuanNotaryoScreen =
		path === "enp" || path === "lawyers" || path === "auth" ? path : "landing"
	return {
		screen,
		signUp: screen === "auth" && params.get("mode") === "up",
		section: params.get("section"),
	}
}

export function juanNotaryoHash(screen: JuanNotaryoScreen, signUp = false): string {
	return `#/${screen}${screen === "auth" && signUp ? "?mode=up" : ""}`
}

function Seal() {
	return (
		<div className="seal" aria-hidden="true">
			<CheckIcon strokeWidth={3.2} stroke="#fff" />
		</div>
	)
}

function Landing({ go }: { go: (screen: JuanNotaryoScreen, section?: string) => void }) {
	const brand = useChannelBrand()
	const partners = brand.notariophOnly
		? "Powered by NotarioPH, operated by Quanby Legal"
		: `${brand.partnerKicker} ${brand.partnerName} and NotarioPH`
	return (
		<section className="screen active" id="s-landing" aria-label={`${brand.name} welcome`}>
			<SiteNav go={go} />

			<div className="hero-band">
				<div className="blob b1" />
				<div className="blob b2" />
				<div className="blob b3" />
				<span className="spark s1" />
				<span className="spark s2" />
				<span className="spark s3" />
				<span className="spark s4" />
				<div className="land-wrap">
					<div className="land-top m-only">
						<SignInButton onClick={() => go("auth")} />
					</div>
					<div className="land-main">
						<div className="land-copy">
							<div className="land-logo-col">
								<div className="logo-card">
									<JnImage asset="logo" alt={brand.logoAlt} className="jn-hero" priority />
									<div className="shine" />
									<Seal />
								</div>
							</div>
							<h1 className="headline" aria-label={`Kumusta! Welcome to ${brand.name}.`}>
								<span className="w" style={{ "--i": 0 } as React.CSSProperties}>
									Kumusta!
								</span>{" "}
								<span className="w" style={{ "--i": 1 } as React.CSSProperties}>
									Welcome
								</span>{" "}
								<span className="w" style={{ "--i": 2 } as React.CSSProperties}>
									to
								</span>
								<br />
								<span className="w hl" style={{ "--i": 3 } as React.CSSProperties}>
									{brand.name}.
								</span>
							</h1>
							<p className="lead">
								Notarize your documents online, from anywhere in the Philippines — and soon, abroad.
								Fast, secure, no long lines.
							</p>
							<div className="chips" aria-hidden="true">
								{["100% online", "Secure", "Anywhere in PH"].map((chip, i) => (
									<span key={chip} className="chip" style={{ "--i": i } as React.CSSProperties}>
										<i />
										{chip}
									</span>
								))}
							</div>
							<div className="cta">
								{/* Entrance delays are ~62% of the prototype's 2.9s / 3.15s. */}
								<button
									type="button"
									className="btn btn-lime btn-pop"
									style={{ "--d": "1.8s" } as React.CSSProperties}
									onClick={() => go("enp")}
								>
									<DocumentCheckIcon />
									Book Notarization
								</button>
								<button
									type="button"
									className="btn btn-glass btn-pop"
									style={{ "--d": "1.95s" } as React.CSSProperties}
									onClick={() => go("lawyers")}
								>
									<ChatIcon />
									Book Consultation
								</button>
							</div>
						</div>
						<div className="land-art" aria-hidden="true">
							<div className="logo-card logo-float d-only">
								<JnImage asset="logo" alt="" className="jn-hero" />
								<div className="shine" />
								<Seal />
							</div>
							<div className="doc">
								<div className="ttl" />
								<div className="ln" />
								<div className="ln" />
								<div className="ln s" />
								<div className="ln" />
								<div className="ln" />
								<div className="ln s" />
								<div className="sig">J. dela Cruz</div>
								<div className="sigline" />
								<div className="stamp">
									<div>
										<CheckIcon strokeWidth={3} />
										NOTARIZED
										<br />
										ONLINE
									</div>
								</div>
							</div>
						</div>
					</div>
					<div className="partner m-only" aria-label={partners}>
						<p className="pt-title">
							{brand.notariophOnly ? (
								<>
									Powered by <b>NotarioPH</b>, operated by Quanby Legal
								</>
							) : (
								<>
									{brand.partnerKicker} <b>{brand.partnerName}</b> and <b>NotarioPH</b>
								</>
							)}
						</p>
						<div className="pt-logos">
							{brand.notariophOnly ? null : (
								<>
									<span className="plogo">
										<JnImage asset="partner" alt={brand.partnerAlt} className="jp" />
									</span>
									<span className="sep" aria-hidden="true" />
								</>
							)}
							<span className="plogo">
								<JnImage asset="notarioph" alt={NOTARIOPH_ALT} className="np" />
							</span>
						</div>
					</div>
				</div>
			</div>

			<div className="partner d-only" id="partner" aria-label={partners}>
				<div className="pt-text">
					<p className="pt-kick">{brand.notariophOnly ? "Powered by" : brand.partnerKicker}</p>
					<p className="pt-big">
						{brand.notariophOnly ? (
							<span>NotarioPH</span>
						) : (
							<>
								<span>{brand.partnerName}</span> and <span>NotarioPH</span>
							</>
						)}
					</p>
					<p className="pt-sub">
						{brand.notariophOnly ? "Operated by Quanby Legal" : brand.partnerSub}
					</p>
				</div>
				<div className="pt-logos">
					{brand.notariophOnly ? null : (
						<>
							<span className="plogo">
								<JnImage asset="partner" alt={brand.partnerAlt} className="jp" />
							</span>
							<span className="sep" aria-hidden="true" />
						</>
					)}
					<span className="plogo">
						<JnImage asset="notarioph" alt={NOTARIOPH_ALT} className="np" />
					</span>
				</div>
			</div>

			<section className="how d-only" id="how">
				<div className="how-wrap">
					<p className="how-kicker">How it works</p>
					<h2>Notarize in three simple steps</h2>
					<div className="how-steps">
						<article className="step">
							<span className="num">1</span>
							<h3>Choose a service</h3>
							<p>
								Book a notarization with an Electronic Notary Public, or book a consultation with a
								lawyer.
							</p>
						</article>
						<article className="step">
							<span className="num">2</span>
							<h3>Pick your professional</h3>
							<p>
								Browse available ENPs or lawyers, see their sessions and reviews, and choose the
								right one for you.
							</p>
						</article>
						<article className="step">
							<span className="num">3</span>
							<h3>Sign in and meet online</h3>
							<p>
								Create your {brand.name} account, then finish your session securely from anywhere in
								the Philippines.
							</p>
						</article>
					</div>
				</div>
			</section>

			<footer className="site-foot d-only">
				<div className="site-foot-in">
					<div className="sf-text">
						<p className="sf-kick">{brand.notariophOnly ? "Powered by" : brand.partnerKicker}</p>
						<p className="sf-big">
							{brand.notariophOnly ? "NotarioPH" : `${brand.partnerName} and NotarioPH`}
						</p>
						<p className="sf-sub">
							{brand.notariophOnly
								? "Operated by Quanby Legal."
								: "NotarioPH is operated by Quanby Legal."}
						</p>
					</div>
					<div className="sf-logos">
						{brand.notariophOnly ? null : (
							<span className="chip-w">
								<JnImage asset="partner" alt={brand.partnerAlt} className="jp" />
							</span>
						)}
						<span className="chip-w">
							<JnImage asset="notarioph" alt={NOTARIOPH_ALT} className="np" />
						</span>
					</div>
					<nav className="sf-links" aria-label="Footer">
						<button type="button" onClick={() => go("landing", "how")}>
							How it works
						</button>
						<Link href={FOR_ENPS_HREF}>For ENPs</Link>
						<Link href={HELP_HREF}>Help</Link>
						<Link href={"/terms-of-use" as Route}>Terms</Link>
						<Link href={"/privacy-policy" as Route}>Privacy</Link>
					</nav>
					<p className="note">
						© {brand.name} · {partners}
					</p>
				</div>
			</footer>
		</section>
	)
}

/**
 * A partner QR website (JuanNotaryo at `/juannotaryo`, PRC at `/prc`, DFA at `/dfa`): landing, the ENP
 * and lawyer lists from the live public directory, and sign in / sign up on the app's real auth.
 * Screens switch on the URL hash like the approved prototype, so the browser's Back works.
 * The brand supplies the name, copy, artwork, signup channel and the root class its stylesheet is
 * scoped to; the caller imports that stylesheet.
 */
export function ChannelSite({ brand }: { brand: ChannelBrand }) {
	const [state, setState] = React.useState<HashState>({
		screen: "landing",
		signUp: false,
		section: null,
	})
	const [pending, setPending] = React.useState<PendingBooking | null>(null)
	const previousList = React.useRef<JuanNotaryoScreen>("landing")

	React.useEffect(() => {
		const sync = () => setState(parseJuanNotaryoHash(window.location.hash))
		sync()
		window.addEventListener("hashchange", sync)
		return () => window.removeEventListener("hashchange", sync)
	}, [])

	React.useEffect(() => {
		if (state.screen === "enp" || state.screen === "lawyers") previousList.current = state.screen
		if (state.screen === "landing") {
			previousList.current = "landing"
			setPending(null)
		}
		if (state.screen === "landing" && state.section === "how") {
			requestAnimationFrame(() =>
				document.getElementById("how")?.scrollIntoView({ behavior: "smooth", block: "start" })
			)
		} else {
			window.scrollTo(0, 0)
		}
	}, [state])

	const go = React.useCallback((screen: JuanNotaryoScreen, section?: string) => {
		// Plain "Sign in" carries no booking; only a card's Book button sets one.
		if (screen === "auth") setPending(null)
		window.location.hash =
			screen === "landing" && section ? `#/landing?section=${section}` : juanNotaryoHash(screen)
	}, [])

	const book = React.useCallback((booking: PendingBooking) => {
		setPending(booking)
		window.location.hash = juanNotaryoHash("auth")
	}, [])

	return (
		<ChannelBrandProvider brand={brand}>
			<div className={brand.rootClassName}>
				{state.screen === "landing" ? <Landing go={go} /> : null}
				{state.screen === "enp" || state.screen === "lawyers" ? (
					<JuanNotaryoList key={state.screen} mode={state.screen} go={go} onBook={book} />
				) : null}
				{state.screen === "auth" ? (
					<JuanNotaryoAuth
						signUp={state.signUp}
						pending={pending}
						onBack={() => go(previousList.current)}
						onModeChange={signUp => {
							window.location.hash = juanNotaryoHash("auth", signUp)
						}}
					/>
				) : null}
			</div>
		</ChannelBrandProvider>
	)
}
