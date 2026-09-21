/**
 * Tests for the FND-6 shell gate.
 *
 * Run: pnpm mobile:gates:test
 *
 * Each assertion from both directions: it fires on the input it exists to catch, and it
 * stays quiet on the repo's real state.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"

import { collectDartFiles } from "./design-token-gate.mjs"
import {
	ARB_PATH,
	FAILURE_PATH,
	POLICY_PATH,
	REQUIRED_MINIMUM_MINUTES,
	TIMEOUT_PATH,
	evaluate,
	findKindsWithoutCopy,
	findProtocolLeaks,
	readFailureKinds,
	readIdempotentMethods,
	readMinimumTimeoutMinutes,
} from "./shell-gate.mjs"

const realInputs = () => ({
	timeoutSource: readFileSync(TIMEOUT_PATH, "utf8"),
	policySource: readFileSync(POLICY_PATH, "utf8"),
	failureSource: readFileSync(FAILURE_PATH, "utf8"),
	files: collectDartFiles({ excludeDirs: [] }),
	arb: readFileSync(ARB_PATH, "utf8"),
})

describe("FND-6 — SF-23's five-minute floor", () => {
	it("reads the constant", () => {
		assert.equal(
			readMinimumTimeoutMinutes("const Duration kMinimumStepTimeout = Duration(minutes: 5);"),
			5
		)
	})

	it("fires when the floor is relaxed", () => {
		const result = evaluate({
			...realInputs(),
			timeoutSource: "const Duration kMinimumStepTimeout = Duration(minutes: 2);",
		})
		assert.equal(result.clean, false)
		assert.equal(result.floorHolds, false)
	})

	it("the repo holds it at five", () => {
		assert.equal(readMinimumTimeoutMinutes(readFileSync(TIMEOUT_PATH, "utf8")), REQUIRED_MINIMUM_MINUTES)
	})
})

describe("FND-6 — NFR-OFF-07: no write verb is auto-retryable", () => {
	it("reads the allow-list", () => {
		assert.deepEqual(
			readIdempotentMethods("static const Set<String> idempotentMethods = <String>{'GET', 'HEAD'};"),
			["GET", "HEAD"]
		)
	})

	it("fires the moment POST is added", () => {
		const result = evaluate({
			...realInputs(),
			policySource: "idempotentMethods = <String>{'GET', 'POST'}",
		})
		assert.equal(result.clean, false)
		assert.deepEqual(result.retryableWrites, ["POST"])
	})

	it("fires for a payment-shaped mistake specifically", () => {
		const result = evaluate({
			...realInputs(),
			policySource: "idempotentMethods = <String>{'GET', 'PUT', 'PATCH', 'DELETE'}",
		})
		assert.deepEqual(result.retryableWrites, ["PUT", "PATCH", "DELETE"])
	})

	it("the repo allows only safe verbs", () => {
		assert.deepEqual(evaluate(realInputs()).retryableWrites, [])
	})
})

describe("FND-6 — FR-GEN-05: the mapping boundary holds", () => {
	it("flags a screen that catches a protocol exception", () => {
		assert.deepEqual(
			findProtocolLeaks([
				{ path: "lib/features/x/screen.dart", source: "on DioException catch (e) {}" },
			]),
			["lib/features/x/screen.dart"]
		)
	})

	it("ignores the shell and the client that the shell is attached to", () => {
		assert.deepEqual(
			findProtocolLeaks([
				{ path: "lib/core/shell/failure_mapper.dart", source: "DioException" },
				{ path: "lib/services/api/api_client.dart", source: "DioException" },
			]),
			[]
		)
	})

	it("ignores a comment explaining why a file no longer catches one", () => {
		assert.deepEqual(
			findProtocolLeaks([
				{
					path: "lib/features/x/repo.dart",
					source: "// Catching Object rather than DioException closes the gap.\nreturn null;",
				},
			]),
			[],
			"a gate that fires on its own rationale is a gate people delete"
		)
	})

	it("the repo has no leak outside the boundary", () => {
		assert.deepEqual(findProtocolLeaks(collectDartFiles({ excludeDirs: [] })), [])
	})
})

describe("FND-6 — every failure kind has words", () => {
	it("reads the kinds from the enum", () => {
		const kinds = readFailureKinds(readFileSync(FAILURE_PATH, "utf8"))
		assert.ok(kinds.includes("offline"))
		assert.ok(kinds.includes("unknown"))
		assert.equal(kinds.length, 9)
	})

	it("fires when a kind's copy is blank", () => {
		const arb = JSON.stringify({ shellErrorOfflineTitle: "   " })
		assert.ok(findKindsWithoutCopy(["offline"], arb).includes("offline"))
	})

	it("fires when a kind's key is missing entirely", () => {
		assert.ok(findKindsWithoutCopy(["offline"], "{}").includes("offline"))
	})

	it("the repo has copy for all nine", () => {
		assert.deepEqual(evaluate(realInputs()).kindsWithoutCopy, [])
	})
})

describe("FND-6 — the repo passes its own gate", () => {
	it("clean against the real inputs", () => {
		const result = evaluate(realInputs())
		assert.equal(result.clean, true, JSON.stringify(result, null, 2))
	})
})
