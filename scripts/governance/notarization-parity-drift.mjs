import { pathToFileURL } from "node:url"

import { loadManifest, validateManifest } from "./notarization-parity-manifest.mjs"

/**
 * notarization-parity-drift.mjs — NPQ-1's gate.
 *
 * NPF-2 built the manifest and a validator that asks whether it is *well formed*. That is a
 * different question from the one NPQ-1 has to answer, which is whether the manifest still
 * describes two clients that can do the same things.
 *
 * Alignment drifts silently. A web action gets an owner and its mobile counterpart quietly
 * points at a file nobody wrote; a platform exception is granted "until March" and is still
 * there in September. Neither breaks a test, and neither is visible in a diff unless someone
 * goes looking. This goes looking.
 */

/** A transition or action is one-sided when either client has no owner for it. */
function oneSidedOwners(rows, kind) {
	const issues = []
	for (const row of rows) {
		const web = typeof row.webOwner === "string" && row.webOwner.trim().length > 0
		const mobile = typeof row.mobileOwner === "string" && row.mobileOwner.trim().length > 0
		if (web && mobile) continue
		issues.push({
			code: "ONE_SIDED_TRANSITION",
			path: `${kind}:${row.id}`,
			detail: `no ${web ? "mobile" : "web"} owner`,
		})
	}
	return issues
}

/**
 * A platform exception is only an exception while it is in date.
 *
 * NPQ-1 requires a one-sided transition to fail *or* carry "a reviewed platform-specific
 * exclusion with reason and expiry". An exception with no reason was never reviewed, and one
 * whose date has passed is no longer an exception — it is the drift it was granted to cover,
 * wearing the paperwork of a decision somebody made a year ago.
 */
function expiredExceptions(transitions, today) {
	const issues = []
	for (const row of transitions) {
		const exception = row.platformException
		if (!exception || typeof exception !== "object") continue
		const reason = typeof exception.reason === "string" ? exception.reason.trim() : ""
		if (reason.length === 0) {
			issues.push({
				code: "UNREVIEWED_PLATFORM_EXCEPTION",
				path: row.id,
				detail: "an exception with no reason was never reviewed",
			})
		}
		if (typeof exception.expiresOn === "string" && exception.expiresOn < today) {
			issues.push({
				code: "EXPIRED_PLATFORM_EXCEPTION",
				path: row.id,
				detail: `expired on ${exception.expiresOn}`,
			})
		}
	}
	return issues
}

/** Every declared gap must name a ticket that is still a ticket, not a note to self. */
function unownedGaps(transitions) {
	const issues = []
	for (const row of transitions) {
		if (row.implementationStatus !== "gap") continue
		if (!/^NP[QRF]-\d+$/u.test(row.followUpTicket ?? "")) {
			issues.push({
				code: "GAP_WITHOUT_TICKET",
				path: row.id,
				detail: `followUpTicket ${JSON.stringify(row.followUpTicket)} is not a ticket id`,
			})
		}
	}
	return issues
}

/**
 * Every action a transition allows must be reachable on both clients.
 *
 * The validator already refuses an allowed action with no definition. This is the next
 * question: an action defined with a mobile owner that no transition allows is dead weight,
 * and an action allowed in a state whose own owners are one-sided is a control one client
 * cannot offer.
 */
function unreachableActions(manifest) {
	const issues = []
	const byId = new Map(manifest.actions.map(action => [action.id, action]))
	for (const row of manifest.transitions) {
		for (const id of row.allowedActions ?? []) {
			const action = byId.get(id)
			if (!action) continue
			const web = (action.webOwner ?? "").trim().length > 0
			const mobile = (action.mobileOwner ?? "").trim().length > 0
			if (web && mobile) continue
			issues.push({
				code: "ONE_SIDED_ACTION_ALLOWED",
				path: `${row.id} → ${id}`,
				detail: `action has no ${web ? "mobile" : "web"} owner`,
			})
		}
	}
	return issues
}

export function checkDrift(manifest, { today }) {
	const structural = validateManifest(manifest)
	if (structural.length > 0) {
		return structural.map(issue => ({ ...issue, detail: "manifest is not well formed" }))
	}
	return [
		...oneSidedOwners(manifest.transitions, "transition"),
		...oneSidedOwners(manifest.actions, "action"),
		...unreachableActions(manifest),
		...expiredExceptions(manifest.transitions, today),
		...unownedGaps(manifest.transitions),
	]
}

/** A short census, so a passing run still says what it covered. */
export function summarise(manifest) {
	const gaps = manifest.transitions.filter(row => row.implementationStatus === "gap")
	const byTicket = new Map()
	for (const row of gaps) {
		byTicket.set(row.followUpTicket, (byTicket.get(row.followUpTicket) ?? 0) + 1)
	}
	return {
		transitions: manifest.transitions.length,
		actions: manifest.actions.length,
		refreshSources: manifest.refreshSources.length,
		implemented: manifest.transitions.length - gaps.length,
		gaps: gaps.length,
		openTickets: [...byTicket.entries()].sort(([a], [b]) => a.localeCompare(b)),
	}
}

async function main() {
	const path = process.argv[2] ?? "docs/governance/notarization-parity-manifest.json"
	// Passed in rather than read from the clock, so a CI failure is reproducible locally on
	// the same manifest without waiting for a date to roll over.
	const today = process.env.PARITY_TODAY ?? new Date().toISOString().slice(0, 10)

	const manifest = await loadManifest(path)
	const issues = checkDrift(manifest, { today })
	const census = summarise(manifest)

	if (issues.length > 0) {
		for (const issue of issues) {
			process.stderr.write(`${issue.code}: ${issue.path} — ${issue.detail}\n`)
		}
		process.stderr.write(
			`\nNotarization parity drift check failed with ${issues.length} issue(s).\n` +
				"Every included state and action needs a shared contract owner and BOTH client owners,\n" +
				"or a reviewed platform exception carrying a reason and a future expiry date.\n"
		)
		process.exitCode = 1
		return
	}

	const open = census.openTickets.map(([ticket, n]) => `${ticket} ${n}`).join(", ")
	process.stdout.write(
		`✓ Notarization parity — no drift. ${census.transitions} transitions ` +
			`(${census.implemented} implemented, ${census.gaps} open), ` +
			`${census.actions} actions, ${census.refreshSources} refresh sources.\n` +
			(open.length > 0 ? `  Open gaps by ticket: ${open}\n` : "  No open gaps.\n")
	)
}

const entrypoint = process.argv[1]
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) await main()
