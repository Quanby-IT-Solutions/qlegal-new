#!/usr/bin/env node
/**
 * shell-gate.mjs — FND-6: the shell's absolute rules, enforced rather than reviewed.
 *
 * Usage:
 *   node scripts/mobile/shell-gate.mjs
 *
 * Four of FND-6's requirements are absolute — they admit no per-screen judgement — and
 * each is one careless line away from being broken invisibly. A Dart test proves the
 * shell behaves; these assertions prove nothing *else* has quietly opted out of it.
 *
 *   1. **SF-23's five-minute floor is five minutes.** "No step anywhere may impose a
 *      timeout shorter than 5 minutes" is not a default to be tuned. `StepTimeout`
 *      refuses a shorter duration at construction — but only while the constant it
 *      compares against still says five minutes, and relaxing a constant is a one-line
 *      change that looks like configuration.
 *
 *   2. **No write verb is auto-retryable.** NFR-OFF-07 forbids repeating a
 *      non-idempotent operation without explicit confirmation, "notably payment". The
 *      policy is an allow-list, so breaking it means *adding* `POST` to a set — small,
 *      plausible-looking, and catastrophic.
 *
 *   3. **Nothing outside the shell handles a `DioException`.** FR-GEN-05 bans raw codes
 *      and provider messages from reaching the user. That holds only while the mapping
 *      boundary is the single place protocol errors are seen; one `catch (DioException e)`
 *      in a screen re-opens the path this whole layer exists to close.
 *
 *   4. **Every failure kind has copy.** The Dart switch is exhaustive, so a kind without
 *      copy will not compile — but a *catalogue key* deleted while the getter survives
 *      generation would still ship a blank error. The two lists must agree.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles, stripComments } from "./design-token-gate.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

export const SHELL_DIR = "lib/core/shell/"
export const TIMEOUT_PATH = join(MOBILE_DIR, SHELL_DIR, "step_timeout.dart")
export const POLICY_PATH = join(MOBILE_DIR, SHELL_DIR, "network_policy.dart")
export const FAILURE_PATH = join(MOBILE_DIR, SHELL_DIR, "failure.dart")
export const ARB_PATH = join(MOBILE_DIR, "lib", "core", "l10n", "arb", "app_en.arb")

/** SF-23's floor, in minutes. Not configurable — that is the point. */
export const REQUIRED_MINIMUM_MINUTES = 5

/** Verbs that change state and must never be repeated on the user's behalf. */
export const WRITE_METHODS = ["POST", "PUT", "PATCH", "DELETE"]

/**
 * Files allowed to name `DioException`.
 *
 * The shell maps it; `api_client.dart` builds the client the shell's interceptor is
 * attached to. Anywhere else is a screen or a repository reaching past the boundary.
 */
export const PROTOCOL_ALLOWED = [SHELL_DIR, "lib/services/api/api_client.dart"]

/**
 * An interceptor is the network layer, wherever it lives.
 *
 * The rule above exists to stop **a screen or a repository** reaching past the mapping
 * boundary — its own comment says so. A Dio interceptor is neither: its `onError` signature
 * takes a `DioException` because that is the framework's contract, and a file cannot
 * implement one without naming the type.
 *
 * Widened at WIR-7, which added an observer in the auth layer — FND-6 must not learn what
 * MFA is, so the interceptor cannot live in the shell directory. The allowance is narrow on
 * purpose: the file must actually declare an interceptor, so a repository cannot buy an
 * exemption by importing the base class.
 *
 * An interceptor may still only **observe** a mapped failure. Mapping stays the shell's, and
 * `findProtocolLeaks` is not the check that enforces that — reading a response body to
 * decide behaviour is caught by review, and WIR-7's own MFA client was rejected for it.
 */
export function declaresInterceptor(source) {
	return /class\s+\w+\s+extends\s+Interceptor\b/.test(source)
}

export function readMinimumTimeoutMinutes(source) {
	const match = /const Duration kMinimumStepTimeout = Duration\(minutes: (\d+)\)/.exec(source)
	return match ? Number(match[1]) : null
}

export function readIdempotentMethods(source) {
	const match = /idempotentMethods = <String>\{([^}]*)\}/.exec(source)
	if (!match) return null
	return [...match[1].matchAll(/'([A-Z]+)'/g)].map(m => m[1])
}

/** Failure kinds declared in the Dart enum. */
export function readFailureKinds(source) {
	const block = /enum FailureKind \{([\s\S]*?)\n\}/.exec(source)
	if (!block) return []
	return [...block[1].matchAll(/^\s{2}(\w+),?$/gm)].map(m => m[1])
}

/**
 * Sources outside the boundary that name a protocol-level exception.
 *
 * Comments are stripped first. A doc comment explaining *why* a file no longer catches
 * `DioException` is the opposite of a violation, and a gate that fires on its own
 * rationale is a gate people delete.
 */
export function findProtocolLeaks(files) {
	return files
		.filter(entry => !PROTOCOL_ALLOWED.some(prefix => entry.path.startsWith(prefix)))
		.filter(entry => !declaresInterceptor(stripComments(entry.source)))
		.filter(entry => /DioException|SocketException/.test(stripComments(entry.source)))
		.map(entry => entry.path)
}

/** Failure kinds with no title in the catalogue. */
export function findKindsWithoutCopy(kinds, arb) {
	// `unauthorized` is presented as a session message and `notFound`/`conflict` read
	// differently from their enum names, so the mapping is declared rather than derived —
	// a derived key would silently pass by matching nothing.
	const keys = {
		offline: "shellErrorOfflineTitle",
		timeout: "shellErrorTimeoutTitle",
		server: "shellErrorServerTitle",
		unauthorized: "shellErrorSessionTitle",
		forbidden: "shellErrorForbiddenTitle",
		termsRequired: "shellErrorTermsTitle",
		identityUnverified: "shellErrorIdentityTitle",
		notFound: "shellErrorNotFoundTitle",
		conflict: "shellErrorConflictTitle",
		validation: "shellErrorValidationTitle",
		unknown: "shellErrorUnknownTitle",
	}
	const catalogue = JSON.parse(arb)
	return kinds.filter(kind => {
		const key = keys[kind]
		return !key || typeof catalogue[key] !== "string" || catalogue[key].trim() === ""
	})
}

export function evaluate({ timeoutSource, policySource, failureSource, files, arb }) {
	const minutes = readMinimumTimeoutMinutes(timeoutSource)
	const methods = readIdempotentMethods(policySource)
	const kinds = readFailureKinds(failureSource)

	const result = {
		minutes,
		methods,
		kinds,
		floorHolds: minutes === REQUIRED_MINIMUM_MINUTES,
		retryableWrites: (methods ?? []).filter(m => WRITE_METHODS.includes(m)),
		protocolLeaks: findProtocolLeaks(files),
		kindsWithoutCopy: kinds.length === 0 ? ["<none declared>"] : findKindsWithoutCopy(kinds, arb),
	}
	result.clean =
		result.floorHolds &&
		methods !== null &&
		result.retryableWrites.length === 0 &&
		result.protocolLeaks.length === 0 &&
		result.kindsWithoutCopy.length === 0
	return result
}

function main() {
	const result = evaluate({
		timeoutSource: readFileSync(TIMEOUT_PATH, "utf8"),
		policySource: readFileSync(POLICY_PATH, "utf8"),
		failureSource: readFileSync(FAILURE_PATH, "utf8"),
		files: collectDartFiles({ excludeDirs: [] }),
		arb: readFileSync(ARB_PATH, "utf8"),
	})

	if (!result.clean) {
		console.error("\n✗ FND-6 shell gate failed\n")
		if (!result.floorHolds) {
			console.error(
				`  ✗ kMinimumStepTimeout is ${result.minutes} minute(s); SF-23 fixes it at ` +
					`${REQUIRED_MINIMUM_MINUTES}.\n` +
					"    This is not a tunable default. A senior user reading a form is not idle.\n"
			)
		}
		for (const method of result.retryableWrites) {
			console.error(
				`  ✗ ${method} is in NetworkPolicy.idempotentMethods.\n` +
					"    NFR-OFF-07: non-idempotent operations — payment above all — are never\n" +
					"    retried without explicit user confirmation.\n"
			)
		}
		for (const path of result.protocolLeaks) {
			console.error(
				`  ✗ ${path} handles a protocol-level exception.\n` +
					"    FR-GEN-05 holds only while the mapping boundary is the one place these are\n" +
					"    seen. Catch the QFailure the shell already produced instead.\n"
			)
		}
		for (const kind of result.kindsWithoutCopy) {
			console.error(
				`  ✗ FailureKind.${kind} has no catalogue copy.\n` +
					"    It would reach a user as a blank error with a reference code.\n"
			)
		}
		process.exit(1)
	}

	console.log(
		`✓ SF-23 / NFR-OFF-07 / FR-GEN-05 — ${result.minutes}-minute floor held, ` +
			`0 retryable write verbs, ${result.kinds.length} failure kinds all with copy, ` +
			"0 protocol leaks outside the shell"
	)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
