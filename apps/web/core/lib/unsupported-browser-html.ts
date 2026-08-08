/**
 * Inline HTML for Safari / iOS WebKit below our minimum.
 * Returned directly from `proxy.ts` so we never rewrite to a public file
 * (rewrites to `public/*.html` can 500 in Next standalone / App Router).
 *
 * Colors match apps/web light theme primaries (`globals.css`: #4a0173 / #8b30ec).
 */
export const UNSUPPORTED_BROWSER_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<title>Update your browser | Quanby Legal</title>
		<style>
			:root {
				color-scheme: light;
				--bg: #faf9fc;
				--fg: #140c20;
				--muted: #5c5270;
				--card: #ffffff;
				--primary: #4a0173;
				--primary-bright: #8b30ec;
				--secondary: #e22c9a;
				--border: #e6e0ef;
				--ring: rgba(139, 48, 236, 0.35);
			}
			* { box-sizing: border-box; }
			html, body { height: 100%; }
			body {
				margin: 0;
				min-height: 100vh;
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-align: center;
				-ms-flex-align: center;
				align-items: center;
				-webkit-box-pack: center;
				-ms-flex-pack: center;
				justify-content: center;
				padding: 24px;
				font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
				color: var(--fg);
				background-color: var(--bg);
				background-image:
					radial-gradient(ellipse 80% 55% at 50% -10%, rgba(139, 48, 236, 0.22), transparent 55%),
					radial-gradient(ellipse 50% 40% at 100% 100%, rgba(226, 44, 154, 0.12), transparent 50%),
					radial-gradient(ellipse 40% 35% at 0% 90%, rgba(74, 1, 115, 0.1), transparent 45%);
			}
			.shell {
				width: 100%;
				max-width: 26rem;
			}
			.brand {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-align: center;
				-ms-flex-align: center;
				align-items: center;
				margin-bottom: 1.25rem;
				padding: 0 0.25rem;
			}
			.brand-mark {
				width: 2.25rem;
				height: 2.25rem;
				border-radius: 0.65rem;
				margin-right: 0.75rem;
				background: -webkit-linear-gradient(135deg, #8b30ec 0%, #4a0173 55%, #e22c9a 100%);
				background: linear-gradient(135deg, #8b30ec 0%, #4a0173 55%, #e22c9a 100%);
				-webkit-box-shadow: 0 10px 24px rgba(74, 1, 115, 0.28);
				box-shadow: 0 10px 24px rgba(74, 1, 115, 0.28);
			}
			.brand-name {
				font-size: 1.05rem;
				font-weight: 700;
				letter-spacing: -0.02em;
				color: var(--primary);
			}
			main {
				background: var(--card);
				border: 1px solid var(--border);
				border-radius: 1rem;
				padding: 1.75rem 1.5rem 1.5rem;
				-webkit-box-shadow: 0 24px 48px rgba(20, 12, 32, 0.08);
				box-shadow: 0 24px 48px rgba(20, 12, 32, 0.08);
			}
			.eyebrow {
				display: inline-block;
				margin: 0 0 0.85rem;
				padding: 0.28rem 0.65rem;
				border-radius: 999px;
				font-size: 0.7rem;
				font-weight: 700;
				letter-spacing: 0.1em;
				text-transform: uppercase;
				color: var(--primary-bright);
				background: rgba(139, 48, 236, 0.1);
				border: 1px solid rgba(139, 48, 236, 0.18);
			}
			h1 {
				margin: 0 0 0.85rem;
				font-size: 1.55rem;
				line-height: 1.25;
				letter-spacing: -0.03em;
				color: var(--fg);
			}
			p {
				margin: 0 0 0.85rem;
				font-size: 0.95rem;
				line-height: 1.55;
				color: var(--muted);
			}
			ul {
				margin: 0 0 1.35rem;
				padding-left: 1.15rem;
				color: var(--muted);
				font-size: 0.95rem;
				line-height: 1.55;
			}
			li + li { margin-top: 0.35rem; }
			strong { color: var(--fg); font-weight: 600; }
			.actions {
				display: -webkit-box;
				display: -ms-flexbox;
				display: flex;
				-webkit-box-orient: vertical;
				-webkit-box-direction: normal;
				-ms-flex-direction: column;
				flex-direction: column;
			}
			a.button {
				display: block;
				text-align: center;
				font-size: 0.95rem;
				font-weight: 600;
				color: #fff;
				text-decoration: none;
				padding: 0.8rem 1.1rem;
				border-radius: 0.7rem;
				background: -webkit-linear-gradient(90deg, #4a0173 0%, #8b30ec 100%);
				background: linear-gradient(90deg, #4a0173 0%, #8b30ec 100%);
				-webkit-box-shadow: 0 10px 22px rgba(74, 1, 115, 0.28);
				box-shadow: 0 10px 22px rgba(74, 1, 115, 0.28);
			}
			a.button:focus {
				outline: none;
				-webkit-box-shadow: 0 0 0 3px var(--ring), 0 10px 22px rgba(74, 1, 115, 0.28);
				box-shadow: 0 0 0 3px var(--ring), 0 10px 22px rgba(74, 1, 115, 0.28);
			}
			a.secondary {
				display: block;
				margin-top: 0.65rem;
				text-align: center;
				font-size: 0.85rem;
				font-weight: 600;
				color: var(--primary);
				text-decoration: none;
				padding: 0.55rem 0.75rem;
			}
			.footer-note {
				margin: 1.1rem 0 0;
				font-size: 0.78rem;
				line-height: 1.45;
				color: #7a718c;
				text-align: center;
			}
		</style>
	</head>
	<body>
		<div class="shell">
			<div class="brand">
				<div class="brand-mark" aria-hidden="true"></div>
				<div class="brand-name">Quanby Legal</div>
			</div>
			<main>
				<p class="eyebrow">Browser update needed</p>
				<h1>This browser cannot run Quanby Legal</h1>
				<p>
					Your Safari version is too old for this site. Please use Safari 15.1 or newer, or open
					the site in Chrome, Edge, or Firefox.
				</p>
				<p>What you can do:</p>
				<ul>
					<li>Open <strong>quanbylegal.com</strong> in Chrome, Edge, or Firefox</li>
					<li>Update Safari / macOS / iOS, then try again</li>
				</ul>
				<div class="actions">
					<a class="button" href="https://www.google.com/chrome/">Get Google Chrome</a>
					<a class="secondary" href="https://www.mozilla.org/firefox/">Or get Firefox</a>
				</div>
				<p class="footer-note">Need help? Contact your Quanby Legal administrator.</p>
			</main>
		</div>
	</body>
</html>
`
