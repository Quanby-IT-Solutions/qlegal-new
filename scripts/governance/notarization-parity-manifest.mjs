import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"

export const parityDomains = [
	"review",
	"offer",
	"payment",
	"appointment",
	"session",
	"signing",
	"delivery",
	"ctc",
	"void",
	"rating",
]

const exceptionSurfaces = new Set(["web", "mobile"])
const requiredEntryContexts = ["marketplace", "direct_enp", "firm_restricted"]
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/u

function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function nonEmptyText(value) {
	return typeof value === "string" && value.trim().length > 0
}

function rows(value) {
	return Array.isArray(value) ? value.filter(isRecord) : []
}

function duplicateIds(items) {
	const seen = new Set()
	const duplicates = new Set()
	for (const item of items) {
		if (!nonEmptyText(item.id)) continue
		if (seen.has(item.id)) duplicates.add(item.id)
		seen.add(item.id)
	}
	return duplicates
}

function issue(code, path) {
	return { code, path }
}

function validateTransition(row, index, actionIds, refreshIds) {
	const issues = []
	const path = `transitions[${index}]`
	if (!nonEmptyText(row.serverPredicate)) issues.push(issue("EMPTY_SERVER_PREDICATE", path))
	if (!nonEmptyText(row.webOwner)) issues.push(issue("MISSING_WEB_OWNER", path))
	if (!nonEmptyText(row.mobileOwner)) issues.push(issue("MISSING_MOBILE_OWNER", path))
	if (!new Set(["implemented", "gap"]).has(row.implementationStatus)) {
		issues.push(issue("INVALID_IMPLEMENTATION_STATUS", `${path}.implementationStatus`))
	}
	if (row.implementationStatus === "gap" && !nonEmptyText(row.followUpTicket)) {
		issues.push(issue("MISSING_GAP_FOLLOW_UP_TICKET", `${path}.followUpTicket`))
	}

	for (const action of Array.isArray(row.allowedActions) ? row.allowedActions : []) {
		if (!actionIds.has(action)) issues.push(issue("UNKNOWN_ACTION_OWNER", `${path}.allowedActions`))
	}
	for (const trigger of Array.isArray(row.refreshTriggers) ? row.refreshTriggers : []) {
		if (!refreshIds.has(trigger)) {
			issues.push(issue("UNKNOWN_REFRESH_SOURCE", `${path}.refreshTriggers`))
		}
	}

	if (row.platformException !== null) {
		const exception = isRecord(row.platformException) ? row.platformException : {}
		if (!exceptionSurfaces.has(exception.surface)) {
			issues.push(issue("INVALID_EXCEPTION_SURFACE", `${path}.platformException.surface`))
		}
		if (!nonEmptyText(exception.expiresOn) || !isoDatePattern.test(exception.expiresOn)) {
			issues.push(issue("INVALID_EXCEPTION_DATE", `${path}.platformException.expiresOn`))
		}
	}
	return issues
}

function validateUnknownFallbacks(transitions) {
	const issues = []
	for (const domain of parityDomains) {
		const fallback = transitions.find(row => row.id === `${domain}.unknown`)
		if (!fallback) {
			issues.push(issue("MISSING_UNKNOWN_FALLBACK", domain))
			continue
		}
		const mapsToUnavailable = fallback.clientState === "unavailable_refresh"
		const mapsWildcard = Array.isArray(fallback.serverStates) && fallback.serverStates.includes("*")
		if (!mapsToUnavailable || !mapsWildcard) {
			issues.push(issue("UNKNOWN_FALLBACK_MAPS_TO_SUCCESS", `${domain}.unknown`))
		}
	}
	return issues
}

export function validateManifest(manifest) {
	if (!isRecord(manifest)) return [issue("INVALID_MANIFEST", "$")]

	const transitions = rows(manifest.transitions)
	const actions = rows(manifest.actions)
	const refreshSources = rows(manifest.refreshSources)
	const entryContexts = rows(manifest.entryContexts)
	const issues = []

	for (const id of duplicateIds(transitions)) {
		issues.push(issue("DUPLICATE_TRANSITION_ID", id))
	}
	for (const id of duplicateIds(actions)) issues.push(issue("DUPLICATE_ACTION_ID", id))
	for (const id of duplicateIds(refreshSources)) {
		issues.push(issue("DUPLICATE_REFRESH_SOURCE_ID", id))
	}

	const actionIds = new Set(actions.map(row => row.id).filter(nonEmptyText))
	const refreshIds = new Set(refreshSources.map(row => row.id).filter(nonEmptyText))
	for (const [index, action] of actions.entries()) {
		const path = `actions[${index}]`
		if (!nonEmptyText(action.serverPredicate)) {
			issues.push(issue("EMPTY_ACTION_SERVER_PREDICATE", path))
		}
		for (const [field, code] of [
			["contractOwner", "MISSING_ACTION_CONTRACT_OWNER"],
			["serverOwner", "MISSING_ACTION_SERVER_OWNER"],
			["webOwner", "MISSING_ACTION_WEB_OWNER"],
			["mobileOwner", "MISSING_ACTION_MOBILE_OWNER"],
		]) {
			if (!nonEmptyText(action[field])) issues.push(issue(code, path))
		}
	}
	for (const [index, row] of transitions.entries()) {
		issues.push(...validateTransition(row, index, actionIds, refreshIds))
	}
	for (const [index, source] of refreshSources.entries()) {
		if (!nonEmptyText(source.resumeTarget)) {
			issues.push(issue("MISSING_REFRESH_RESUME_TARGET", `refreshSources[${index}]`))
		}
		if (!Array.isArray(source.invalidatesDomains) || source.invalidatesDomains.length === 0) {
			issues.push(issue("MISSING_REFRESH_INVALIDATION", `refreshSources[${index}]`))
		}
	}
	const entryContextIds = new Set(entryContexts.map(row => row.id).filter(nonEmptyText))
	for (const context of requiredEntryContexts) {
		if (!entryContextIds.has(context)) {
			issues.push(issue(`MISSING_${context.toUpperCase()}_ENTRY_CONTEXT`, "entryContexts"))
		}
	}
	issues.push(...validateUnknownFallbacks(transitions))
	return issues
}

export async function loadManifest(path) {
	return JSON.parse(await readFile(path, "utf8"))
}

async function main() {
	const path = process.argv[2] ?? "docs/governance/notarization-parity-manifest.json"
	const manifest = await loadManifest(path)
	const issues = validateManifest(manifest)
	if (issues.length === 0) {
		process.stdout.write(`Notarization parity manifest valid (${manifest.transitions.length} transitions).\n`)
		return
	}
	for (const item of issues) process.stderr.write(`${item.code}: ${item.path}\n`)
	process.exitCode = 1
}

const entrypoint = process.argv[1]
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) await main()
