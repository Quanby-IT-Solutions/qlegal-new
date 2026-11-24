import { brand } from "@/core/brand/brand"
import type { UnsupportedBrowser } from "@/core/lib/browser-support"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

/**
 * Inline HTML for browsers below our minimum (see `browser-support.ts`).
 * Returned directly from `proxy.ts` so we never rewrite to a public file
 * (rewrites to `public/*.html` can 500 in Next standalone / App Router).
 *
 * The CSS here is deliberately old-browser-safe — `-webkit-box` flex fallbacks,
 * plain hex, no `dvh`/`oklch()`/`color-mix()`. It is the one page that must render
 * correctly on the browsers everything else fails on.
 */

type NoticeCopy = {
	lede: string
	detected: string | null
	whatHappened: string
	requirement: string
	requirementNote: string
	actions: string
	panelTitle: string
	/**
	 * The four-browser grid. Hidden when the OS is the blocker: offering browsers
	 * the user physically cannot install is worse than offering nothing. Also hidden
	 * on Android, where the grid's desktop-shaped advice does not apply.
	 */
	showBrowserList: boolean
	steps: string[]
	/** Third trust item. Phones are told to update, not to switch browsers. */
	continuityNote: string
	/** Footer links, matched to what the user can actually install on this device. */
	footerLinks: string
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}

const CHROME_CTA = `<a class="button button-primary" href="https://www.google.com/chrome/">Get Google Chrome</a>`
const FIREFOX_CTA = `<a class="button button-secondary" href="https://www.mozilla.org/firefox/">Get Firefox</a>`
const MACOS_CTA = `<a class="button button-primary" href="https://support.apple.com/en-ph/HT201541">How to update macOS</a>`

/** Apple's "update your iPhone or iPad" article. */
const IOS_CTA = `<a class="button button-primary" href="https://support.apple.com/en-ph/HT204204">How to update iOS</a>`

/**
 * Store listings, not desktop installer pages. A phone sent to google.com/chrome gets
 * a download page it cannot act on; the Play Store listing has the Update button.
 */
const PLAY_CHROME_CTA = `<a class="button button-primary" href="https://play.google.com/store/apps/details?id=com.android.chrome">Update Chrome</a>`
const PLAY_FIREFOX_CTA = `<a class="button button-secondary" href="https://play.google.com/store/apps/details?id=org.mozilla.firefox">Get Firefox</a>`

const DESKTOP_FOOTER_LINKS = `<a href="https://www.google.com/chrome/">Chrome</a> / <a href="https://www.mozilla.org/firefox/">Firefox</a>`
const PLAY_FOOTER_LINKS = `<a href="https://play.google.com/store/apps/details?id=com.android.chrome">Chrome</a> / <a href="https://play.google.com/store/apps/details?id=org.mozilla.firefox">Firefox</a>`
const IOS_FOOTER_LINKS = `<a href="https://support.apple.com/en-ph/HT204204">How to update iOS</a>`

const SWITCH_BROWSER_NOTE = "Switch browsers and sign in again to continue your work."
const UPDATE_DEVICE_NOTE = "Sign in again after updating to pick up where you left off."

const GENERIC_COPY: NoticeCopy = {
	lede: `This browser is older than ${brand.name} supports. Please use a current version of <strong>Chrome, Edge, or Firefox</strong>, or <strong>Safari 15.1 or newer</strong>.`,
	detected: null,
	whatHappened: `${brand.name} needs browser features your version does not provide. Updating keeps document review, identity checks, signing, and notarization workflows reliable.`,
	requirement: "Chrome 111+",
	requirementNote: "Or Edge 111+, Firefox 111+, or Safari 15.1+.",
	actions: `${CHROME_CTA}${FIREFOX_CTA}`,
	panelTitle: "Use one of these supported browser options to continue.",
	showBrowserList: true,
	steps: [
		`Open <strong>${brand.appUrl.replace(/^https?:\/\//, "")}</strong> in an up-to-date browser.`,
		"Or update your current browser, then try again.",
		`Need help? Contact <strong>${brand.supportEmail}</strong>.`,
	],
	continuityNote: SWITCH_BROWSER_NOTE,
	footerLinks: DESKTOP_FOOTER_LINKS,
}

/** "Chrome 103 on Android 9", "Safari on iOS 14.6", "Chrome 103 on macOS 10.11". */
function describeDetected(info: UnsupportedBrowser, name: string): string {
	const version = escapeHtml(info.version)
	const osVersion = info.osVersion ? escapeHtml(info.osVersion) : null

	if (info.platform === "ios")
		return osVersion ? `${name} on iOS ${osVersion}` : `${name} ${version}`
	if (info.platform === "android") {
		return osVersion ? `${name} ${version} on Android ${osVersion}` : `${name} ${version}`
	}
	return osVersion ? `${name} ${version} on macOS ${osVersion}` : `${name} ${version}`
}

/**
 * Copy is tailored to *why* the browser is blocked, because the remedy differs and
 * the wrong remedy is worse than none. Three dead ends this avoids:
 *
 * - An outdated Chrome on a pre-10.15 Mac cannot be updated at all (Chrome 104
 *   dropped macOS 10.11/10.12), so "download Chrome" sends the user in a circle.
 * - On iPhone and iPad every browser is WebKit, so "install Chrome" changes nothing
 *   whatsoever — only an iOS update moves the version.
 * - On Android the fix is a Play Store update, and a desktop installer link is noise.
 */
function buildCopy(info: UnsupportedBrowser | null): NoticeCopy {
	if (!info) return GENERIC_COPY

	const name = escapeHtml(info.name)
	const detected = describeDetected(info, name)

	if (info.platform === "ios") {
		const iosVersion = info.osVersion ? `iOS ${escapeHtml(info.osVersion)}` : "this version of iOS"
		return {
			lede: `You are running <strong>${detected}</strong>. On iPhone and iPad every browser — Chrome and Firefox included — uses Apple's built-in engine, so installing a different browser will not help. <strong>iOS itself must be updated.</strong>`,
			detected,
			whatHappened: `${brand.name} is built with layout and colour features that ${iosVersion} does not support, which is why the page appears broken rather than simply refusing to load. Apple ties the browser engine to the operating system, so on this device the iOS version is what decides.`,
			requirement: "iOS 15.1 or newer",
			requirementNote: "Applies to every browser on iPhone and iPad.",
			actions: IOS_CTA,
			panelTitle: "Update iOS, then reopen this page.",
			showBrowserList: false,
			steps: [
				"Open <strong>Settings &rsaquo; General &rsaquo; Software Update</strong> and install the latest version.",
				"Reopen this page once the update finishes.",
				`If this device cannot be updated, use another phone, tablet, or computer to reach ${brand.name}.`,
			],
			continuityNote: UPDATE_DEVICE_NOTE,
			footerLinks: IOS_FOOTER_LINKS,
		}
	}

	if (info.platform === "android") {
		return {
			lede: `You are running <strong>${detected}</strong>. ${brand.name} needs <strong>${name} 111 or newer</strong>. Updating from the Play Store takes about a minute.`,
			detected,
			whatHappened: `${brand.name} is built with layout and colour features added in Chrome 111, which is why the page appears broken rather than simply refusing to load. On Android the browser updates separately from the phone, so this is almost always fixed by updating the app rather than the device.`,
			requirement: `${name} 111+`,
			requirementNote: "Update from the Play Store, then reload this page.",
			actions: `${PLAY_CHROME_CTA}${PLAY_FIREFOX_CTA}`,
			panelTitle: "Update your browser from the Play Store.",
			showBrowserList: false,
			steps: [
				"Open the <strong>Play Store</strong>, search for <strong>Chrome</strong>, and tap <strong>Update</strong>.",
				"Reopen this page once the update finishes.",
				`If the Play Store reports that this phone is too old to update, use another device, or contact <strong>${brand.supportEmail}</strong>.`,
			],
			continuityNote: UPDATE_DEVICE_NOTE,
			footerLinks: PLAY_FOOTER_LINKS,
		}
	}

	if (info.osIsBlocker) {
		return {
			lede: `You are running <strong>${detected}</strong>. This version of macOS can no longer install a browser new enough for ${brand.name} — so updating ${name} alone will not fix it. <strong>macOS must be updated first.</strong>`,
			detected,
			whatHappened: `${brand.name} is built with layout and colour features that ${name} ${escapeHtml(info.version)} does not support, which is why the page appears broken rather than simply refusing to load. The last ${name} release for macOS ${escapeHtml(info.osVersion ?? "")} predates those features, so no browser available on this Mac can display the platform correctly.`,
			requirement: "macOS 11 or newer",
			requirementNote: "Required before a supported browser can be installed.",
			actions: MACOS_CTA,
			panelTitle: "Update macOS, then install a current browser.",
			showBrowserList: false,
			steps: [
				"Update macOS to <strong>11 (Big Sur) or newer</strong> — most Macs from 2014 onward support this.",
				`Then install the latest <strong>${name}</strong> and reopen this site.`,
				`If this Mac cannot be updated, use another computer, phone, or tablet to access ${brand.name}.`,
			],
			continuityNote: UPDATE_DEVICE_NOTE,
			footerLinks: DESKTOP_FOOTER_LINKS,
		}
	}

	if (info.engine === "chromium") {
		return {
			lede: `You are running <strong>${detected}</strong>. ${brand.name} needs <strong>${name} 111 or newer</strong>. Updating takes about a minute.`,
			detected,
			whatHappened: `${brand.name} is built with layout and colour features added in ${name} 111, which is why the page appears broken rather than simply refusing to load. Updating restores document review, identity checks, signing, and notarization workflows.`,
			requirement: `${name} 111+`,
			requirementNote: "Update from the browser menu, then reload this page.",
			actions: `${CHROME_CTA}${FIREFOX_CTA}`,
			panelTitle: "Update your browser to continue.",
			showBrowserList: true,
			steps: [
				`Open <strong>${name} &rsaquo; About ${name}</strong> to install the latest update.`,
				"Restart the browser, then reopen this site.",
				`If the installer reports your operating system is too old, update it first, or contact your ${brand.name} administrator.`,
			],
			continuityNote: SWITCH_BROWSER_NOTE,
			footerLinks: DESKTOP_FOOTER_LINKS,
		}
	}

	return {
		lede: `You are running <strong>${detected}</strong>. Please use <strong>Safari 15.1 or newer</strong>, or open the site in <strong>Chrome, Edge, or Firefox</strong>.`,
		detected,
		whatHappened: `${brand.name} detected an outdated Safari browser. Updating your browser helps keep document review, identity checks, signing, and notarization workflows reliable.`,
		requirement: "Safari 15.1+",
		requirementNote: "Required for Apple devices using Safari or WebKit.",
		actions: `${CHROME_CTA}${FIREFOX_CTA}`,
		panelTitle: "Use one of these supported browser options to continue.",
		showBrowserList: true,
		steps: [
			// Still names iOS: an iPad with "Request Desktop Website" on sends a Macintosh
			// UA that is indistinguishable from a Mac, so this branch can be an iPad.
			"Update macOS or iOS to get a newer Safari, then try again.",
			"Or open this site in Chrome, Edge, or Firefox.",
			`Need help? Contact your ${brand.name} administrator.`,
		],
		continuityNote: SWITCH_BROWSER_NOTE,
		footerLinks: DESKTOP_FOOTER_LINKS,
	}
}

function renderPage(copy: NoticeCopy): string {
	return `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<title>Update your browser | ${brand.name}</title>
		<style>
			:root {
				color-scheme: light;
				--bg: #eef1f6;
				--fg: #0b2a68;
				--muted: #3a3f4b;
				--soft: #5a6475;
				--card: #ffffff;
				--primary: #0b2a68;
				--primary-2: #2f6bff;
				--accent: #d71920;
				--gold: #eef1f6;
				--border: #d5dce8;
				--border-strong: #b8c4d8;
				--ring: rgba(47, 107, 255, 0.35);
				--shadow: 0 28px 70px rgba(11, 42, 104, 0.12);
			}
			* {
				box-sizing: border-box;
			}
			html,
			body {
				min-height: 100%;
			}
			body {
				margin: 0;
				font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
				color: var(--fg);
				background:
					linear-gradient(135deg, rgba(47, 107, 255, 0.08) 0%, rgba(255, 255, 255, 0) 36%),
					linear-gradient(180deg, #ffffff 0%, var(--bg) 48%, #e8eef8 100%);
			}
			a {
				color: inherit;
			}
			.page {
				position: relative;
				overflow: hidden;
				min-height: 100vh;
			}
			.page:before {
				content: "";
				position: absolute;
				top: -160px;
				right: -160px;
				width: 520px;
				height: 520px;
				border-radius: 999px;
				background: rgba(139, 48, 236, 0.12);
			}
			.page:after {
				content: "";
				position: absolute;
				left: -180px;
				bottom: -220px;
				width: 520px;
				height: 520px;
				border-radius: 999px;
				background: rgba(217, 31, 140, 0.09);
			}
			.shell {
				position: relative;
				z-index: 1;
				width: 100%;
				max-width: 1180px;
				margin: 0 auto;
				padding: 26px 24px 34px;
			}
			.nav {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-align: center;
				-ms-flex-align: center;
				align-items: center;
				-webkit-box-pack: justify;
				-ms-flex-pack: justify;
				justify-content: space-between;
				padding: 10px 0;
			}
			.logo {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-align: center;
				-ms-flex-align: center;
				align-items: center;
				min-width: 0;
			}
			.logo-mark {
				width: 48px;
				height: 48px;
				margin-right: 12px;
				border-radius: 14px;
				background: #ffffff;
				border: 1px solid rgba(74, 1, 115, 0.1);
				box-shadow: 0 12px 28px rgba(74, 1, 115, 0.12);
				-o-object-fit: contain;
				object-fit: contain;
			}
			.logo-wordmark {
				width: 164px;
				height: auto;
				display: block;
			}
			.nav-note {
				margin: 0;
				font-size: 0.86rem;
				font-weight: 700;
				color: var(--primary);
				text-align: right;
			}
			.hero {
				display: grid;
				grid-template-columns: minmax(0, 1.06fr) minmax(340px, 0.94fr);
				gap: 48px;
				-webkit-box-align: center;
				-ms-flex-align: center;
				align-items: center;
				min-height: calc(100vh - 132px);
				padding: 42px 0 34px;
			}
			.eyebrow {
				display: inline-block;
				margin: 0 0 18px;
				padding: 7px 11px;
				border: 1px solid rgba(139, 48, 236, 0.22);
				border-radius: 999px;
				background: rgba(255, 255, 255, 0.74);
				color: var(--primary);
				font-size: 0.75rem;
				font-weight: 800;
				letter-spacing: 0.08em;
				text-transform: uppercase;
			}
			h1 {
				max-width: 760px;
				margin: 0;
				font-size: clamp(2.55rem, 6vw, 5.15rem);
				line-height: 0.98;
				letter-spacing: 0;
				color: var(--fg);
			}
			.lede {
				max-width: 650px;
				margin: 24px 0 0;
				color: var(--muted);
				font-size: 1.15rem;
				line-height: 1.68;
			}
			.lede strong {
				color: var(--fg);
				font-weight: 750;
			}
			.actions {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-ms-flex-wrap: wrap;
				flex-wrap: wrap;
				gap: 12px;
				margin-top: 32px;
			}
			.button {
				display: inline-block;
				min-width: 164px;
				padding: 14px 20px;
				border-radius: 8px;
				text-align: center;
				text-decoration: none;
				font-size: 0.98rem;
				font-weight: 800;
				border: 1px solid transparent;
			}
			.button-primary {
				color: #ffffff;
				background: #0b2a68;
				box-shadow: 0 16px 34px rgba(74, 1, 115, 0.22);
			}
			.button-secondary {
				color: var(--primary);
				background: rgba(255, 255, 255, 0.82);
				border-color: var(--border-strong);
			}
			.button:focus {
				outline: none;
				box-shadow: 0 0 0 4px var(--ring);
			}
			.trust-row {
				display: grid;
				grid-template-columns: repeat(3, minmax(0, 1fr));
				gap: 14px;
				max-width: 660px;
				margin-top: 46px;
			}
			.trust-item {
				padding-top: 14px;
				border-top: 1px solid var(--border);
			}
			.trust-value {
				display: block;
				color: var(--primary);
				font-size: 0.92rem;
				font-weight: 850;
			}
			.trust-label {
				display: block;
				margin-top: 5px;
				color: var(--soft);
				font-size: 0.82rem;
				line-height: 1.45;
			}
			.panel {
				position: relative;
				background: rgba(255, 255, 255, 0.88);
				border: 1px solid rgba(232, 225, 240, 0.92);
				border-radius: 18px;
				box-shadow: var(--shadow);
				overflow: hidden;
			}
			.panel-top {
				padding: 24px 26px;
				background:
					linear-gradient(135deg, rgba(74, 1, 115, 0.96) 0%, rgba(139, 48, 236, 0.92) 72%),
					#0b2a68;
				color: #ffffff;
			}
			.panel-kicker {
				margin: 0 0 10px;
				color: rgba(255, 255, 255, 0.72);
				font-size: 0.77rem;
				font-weight: 800;
				letter-spacing: 0.08em;
				text-transform: uppercase;
			}
			.panel-title {
				margin: 0;
				font-size: 1.55rem;
				line-height: 1.2;
				font-weight: 850;
			}
			.status-card {
				margin: 22px 26px 0;
				padding: 18px;
				border: 1px solid var(--border);
				border-radius: 12px;
				background: #ffffff;
			}
			.status-label {
				margin: 0;
				color: var(--primary);
				font-size: 0.82rem;
				font-weight: 850;
				text-transform: uppercase;
				letter-spacing: 0.06em;
			}
			.status-copy {
				margin: 8px 0 0;
				color: var(--muted);
				font-size: 0.96rem;
				line-height: 1.55;
			}
			.browser-list {
				display: grid;
				grid-template-columns: repeat(2, minmax(0, 1fr));
				gap: 12px;
				padding: 22px 26px 8px;
			}
			.browser {
				min-height: 108px;
				padding: 16px;
				border: 1px solid var(--border);
				border-radius: 12px;
				background: #ffffff;
			}
			.browser-logo {
				display: block;
				width: 34px;
				height: 34px;
				margin-bottom: 14px;
			}
			.browser-logo circle,
			.browser-logo path {
				vector-effect: non-scaling-stroke;
			}
			.browser-name {
				display: block;
				color: var(--fg);
				font-size: 0.96rem;
				font-weight: 850;
			}
			.browser-detail {
				display: block;
				margin-top: 4px;
				color: var(--soft);
				font-size: 0.82rem;
				line-height: 1.35;
			}
			.steps {
				margin: 8px 26px 26px;
				padding: 18px 18px 18px 38px;
				border-radius: 12px;
				background: #faf8fd;
				color: var(--muted);
				font-size: 0.94rem;
				line-height: 1.58;
			}
			.steps li + li {
				margin-top: 8px;
			}
			.steps strong {
				color: var(--fg);
				font-weight: 750;
			}
			.footer {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-pack: justify;
				-ms-flex-pack: justify;
				justify-content: space-between;
				gap: 18px;
				padding-top: 22px;
				border-top: 1px solid rgba(232, 225, 240, 0.9);
				color: var(--soft);
				font-size: 0.84rem;
				line-height: 1.5;
			}
			.footer p {
				margin: 0;
			}
			.footer a {
				color: var(--primary);
				font-weight: 800;
				text-decoration: none;
			}
			@media (max-width: 860px) {
				.shell {
					padding: 18px 18px 28px;
				}
				.nav {
					-webkit-box-align: start;
					-ms-flex-align: start;
					align-items: flex-start;
					gap: 16px;
				}
				.logo-wordmark {
					width: 138px;
				}
				.nav-note {
					font-size: 0.78rem;
				}
				.hero {
					display: block;
					min-height: 0;
					padding: 34px 0 26px;
				}
				h1 {
					font-size: clamp(2.35rem, 13vw, 4rem);
				}
				.lede {
					font-size: 1.02rem;
				}
				.trust-row {
					grid-template-columns: 1fr;
					margin: 34px 0;
				}
				.panel {
					margin-top: 8px;
				}
			}
			@media (max-width: 560px) {
				.page:before,
				.page:after {
					display: none;
				}
				.shell {
					padding: 16px;
				}
				.nav {
					display: block;
				}
				.nav-note {
					margin-top: 12px;
					text-align: left;
				}
				.actions {
					display: block;
				}
				.button {
					display: block;
					width: 100%;
				}
				.button + .button {
					margin-top: 10px;
				}
				.panel-top,
				.status-card,
				.browser-list,
				.steps {
					margin-left: 18px;
					margin-right: 18px;
				}
				.panel-top {
					margin: 0;
					padding: 22px 18px;
				}
				.browser-list {
					grid-template-columns: 1fr;
					padding-left: 0;
					padding-right: 0;
				}
				.status-card {
					margin-top: 18px;
				}
				.steps {
					padding-left: 34px;
					margin-bottom: 18px;
				}
				.footer {
					display: block;
				}
				.footer p + p {
					margin-top: 8px;
				}
			}
		</style>
	</head>
	<body>
		<div class="page">
			<div class="shell">
				<header class="nav" aria-label="${brand.name} browser support notice">
					<div class="logo">
						<img class="logo-mark" src="${LANDING_BRAND.markSrc}" alt="" />
						<img class="logo-wordmark" src="${LANDING_BRAND.logoSrcDark}" alt="${brand.name}" />
					</div>
					<p class="nav-note">Secure electronic notarization works best on a modern browser.</p>
				</header>

				<main class="hero">
					<section aria-labelledby="page-title">
						<p class="eyebrow">Browser update needed</p>
						<h1 id="page-title">This browser cannot run ${brand.name}</h1>
						<p class="lede">${copy.lede}</p>

						<div class="actions" aria-label="Browser download links">
							${copy.actions}
						</div>

						<div class="trust-row" aria-label="Platform requirements">
							<div class="trust-item">
								<span class="trust-value">${copy.requirement}</span>
								<span class="trust-label">${copy.requirementNote}</span>
							</div>
							<div class="trust-item">
								<span class="trust-value">Modern security</span>
								<span class="trust-label">Updated browsers support the features used by the platform.</span>
							</div>
							<div class="trust-item">
								<span class="trust-value">Same account</span>
								<span class="trust-label">${copy.continuityNote}</span>
							</div>
						</div>
					</section>

					<aside class="panel" aria-label="Recommended browser options">
						<div class="panel-top">
							<p class="panel-kicker">Compatibility check</p>
							<h2 class="panel-title">${copy.panelTitle}</h2>
						</div>

						<div class="status-card">
							<p class="status-label">What happened</p>
							<p class="status-copy">${copy.whatHappened}</p>
							${copy.detected ? `<p class="status-copy"><strong>Detected:</strong> ${copy.detected}</p>` : ""}
						</div>

${
	copy.showBrowserList
		? `
						<div class="browser-list">
							<div class="browser">
								<svg class="browser-logo" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
									<circle cx="24" cy="24" r="21" fill="#ffffff" />
									<path d="M24 3a21 21 0 0 1 18.2 10.5H24a10.5 10.5 0 0 0-9.1 5.25L8.6 7.9A20.9 20.9 0 0 1 24 3Z" fill="#ea4335" />
									<path d="M42.2 13.5A21 21 0 0 1 24 45l9.1-15.75A10.5 10.5 0 0 0 24 13.5h18.2Z" fill="#fbbc05" />
									<path d="M24 45A21 21 0 0 1 8.6 7.9l9.1 15.75A10.5 10.5 0 0 0 33.1 29.25L24 45Z" fill="#34a853" />
									<circle cx="24" cy="24" r="9.2" fill="#4285f4" stroke="#ffffff" stroke-width="2" />
								</svg>
								<span class="browser-name">Google Chrome</span>
								<span class="browser-detail">Recommended for desktop and mobile access.</span>
							</div>
							<div class="browser">
								<svg class="browser-logo" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
									<defs>
										<linearGradient id="edge-a" x1="9" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
											<stop offset="0" stop-color="#27d3d2" />
											<stop offset="0.5" stop-color="#0aa6df" />
											<stop offset="1" stop-color="#0a55c7" />
										</linearGradient>
									</defs>
									<path d="M43 27.3c0 9.8-7.5 17.7-18.2 17.7C14.4 45 5 37.9 5 25.2 5 13.1 14.4 3 26.3 3 36.6 3 43 10.4 43 18.7c0 3.2-1 5.7-2.9 7.5-2.2-5.5-7.1-8.1-12.6-8.1-7.1 0-12.4 4.8-13.7 11.5 2.9-3.6 7.3-5.1 12.3-4.2 4.2.7 7.4 2.9 10.8 2.9 2.5 0 4.5-.8 6.1-1Z" fill="url(#edge-a)" />
									<path d="M40.1 26.2c-2.1 2.5-5.4 3.8-9.4 3.8h-16c1.7 5.2 6.3 8.1 11.9 8.1 5.5 0 10.1-2.4 13.5-6.8A17.6 17.6 0 0 1 24.8 45C14.4 45 5 37.9 5 25.2c0 9 7.1 15.9 15.9 15.9 8.6 0 15.6-6.6 19.2-14.9Z" fill="#0b7bd3" opacity="0.88" />
								</svg>
								<span class="browser-name">Microsoft Edge</span>
								<span class="browser-detail">Supported on current Windows and macOS versions.</span>
							</div>
							<div class="browser">
								<svg class="browser-logo" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
									<defs>
										<linearGradient id="firefox-a" x1="11" y1="7" x2="38" y2="43" gradientUnits="userSpaceOnUse">
											<stop offset="0" stop-color="#7f37ff" />
											<stop offset="0.55" stop-color="#ff3d77" />
											<stop offset="1" stop-color="#ffb000" />
										</linearGradient>
									</defs>
									<circle cx="24" cy="25" r="18.5" fill="url(#firefox-a)" />
									<path d="M39.1 15.2c3 6.6 1.3 14.9-4.6 20.2-6.5 5.9-16.6 5.8-23-.3-4.3-4.1-6.1-9.9-5.1-15.3 1.5 4.3 5.5 7.1 10.2 7.1h8.2c3.2 0 5.9-2.5 5.9-5.7 0-2.8-2-5-4.7-5.6 3.4-.9 6.5-.6 9.2.9l-1.7-7c2.3 1.2 4.2 3.1 5.6 5.7Z" fill="#ff8f00" />
									<path d="M14.4 11.1c-4 3.3-6 8.4-5.1 13.5 1.2 6.8 7.2 11.8 14.2 11.8 6.9 0 12.6-4.8 13.9-11.2.7 7.5-5.2 14.9-13.7 15.5-9 .7-16.6-6.2-16.6-15.1 0-6.5 3.8-12.1 9.2-14.5h-1.9Z" fill="#ffd05a" opacity="0.9" />
								</svg>
								<span class="browser-name">Mozilla Firefox</span>
								<span class="browser-detail">A supported alternative for most workflows.</span>
							</div>
							<div class="browser">
								<svg class="browser-logo" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
									<circle cx="24" cy="24" r="20" fill="#f7fbff" stroke="#1f8bff" stroke-width="3" />
									<circle cx="24" cy="24" r="14.5" fill="#ffffff" stroke="#dbeafe" stroke-width="1.5" />
									<path d="M29.8 18.2 25.7 27.7 16.2 31.8 20.3 22.3 29.8 18.2Z" fill="#ef4444" />
									<path d="M20.3 22.3 25.7 27.7 16.2 31.8 20.3 22.3Z" fill="#2563eb" />
									<circle cx="24" cy="24" r="2.2" fill="#ffffff" stroke="#1f8bff" stroke-width="1" />
									<path d="M24 7.5v3.8M24 36.7v3.8M7.5 24h3.8M36.7 24h3.8" stroke="#1f8bff" stroke-width="1.5" stroke-linecap="round" />
								</svg>
								<span class="browser-name">Safari 15.1+</span>
								<span class="browser-detail">Update macOS or iOS, then reopen this site.</span>
							</div>
						</div>
`
		: ""
}
						<ol class="steps">
							${copy.steps.map(step => `<li>${step}</li>`).join("\n\t\t\t\t\t\t\t")}
						</ol>
					</aside>
				</main>

				<footer class="footer">
					<p>&copy; 2026 ${brand.name}. All rights reserved.</p>
					<p>${copy.footerLinks}</p>
				</footer>
			</div>
		</div>
	</body>
</html>
`
}

/**
 * Renders the notice, tailored to the detected browser when we have one.
 * Pass `null` for direct visits to `/unsupported-browser`, which get generic copy.
 */
export function renderUnsupportedBrowserHtml(info: UnsupportedBrowser | null = null): string {
	return renderPage(buildCopy(info))
}

/** Generic notice, for callers with no user-agent to work from. */
export const UNSUPPORTED_BROWSER_HTML = renderUnsupportedBrowserHtml(null)
