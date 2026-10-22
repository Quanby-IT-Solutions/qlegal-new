import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	buildProvisionRequests,
	formatProvisionResult,
	parseProvisionArgs,
	parseRotatePasswordArgs,
	PROVISION_HELP,
	ROTATE_PASSWORD_HELP,
} from "./operator-cli.ts"

describe("parseProvisionArgs", () => {
	it("parses role and email without exposing the password", () => {
		const parsed = parseProvisionArgs(["--role", "super_admin", "--email", "Owner@Example.com"])

		assert.deepEqual(parsed, {
			help: false,
			role: "super_admin",
			email: "owner@example.com",
		})
	})

	it("rejects unsupported roles", () => {
		assert.throws(
			() => parseProvisionArgs(["--role", "root", "--email", "owner@example.com"]),
			/Unsupported operator role/
		)
	})

	it("rejects invalid emails", () => {
		assert.throws(
			() => parseProvisionArgs(["--role", "admin", "--email", "not-an-email"]),
			/valid email/
		)
	})

	it("requires role and email together when either is provided", () => {
		assert.throws(() => parseProvisionArgs(["--role", "admin"]), /--email is required/)
		assert.throws(() => parseProvisionArgs(["--email", "admin@example.com"]), /--role is required/)
	})
})

describe("buildProvisionRequests", () => {
	it("uses OPERATOR_PASSWORD for explicit provisioning", () => {
		const requests = buildProvisionRequests(
			{ help: false, role: "super_admin", email: "owner@example.com" },
			{ OPERATOR_PASSWORD: "correct horse battery staple" }
		)

		assert.deepEqual(requests, [
			{
				role: "super_admin",
				email: "owner@example.com",
				password: "correct horse battery staple",
			},
		])
	})

	it("falls back to role-specific DEV password for explicit provisioning", () => {
		const requests = buildProvisionRequests(
			{ help: false, role: "admin", email: "admin@example.com" },
			{ DEV_ADMIN_PASSWORD: "admin password" }
		)

		assert.equal(requests[0]?.password, "admin password")
	})

	it("builds default local operators from configured DEV passwords", () => {
		const requests = buildProvisionRequests(
			{ help: false },
			{
				DEV_ADMIN_PASSWORD: "admin password",
				DEV_SUPER_ADMIN_PASSWORD: "super password",
			}
		)

		assert.deepEqual(
			requests.map(request => [request.role, request.email, request.password]),
			[
				["admin", "admin@qlegal.local", "admin password"],
				["super_admin", "superadmin@qlegal.local", "super password"],
			]
		)
	})

	it("requires a password source for explicit provisioning", () => {
		assert.throws(
			() =>
				buildProvisionRequests(
					{ help: false, role: "super_admin", email: "owner@example.com" },
					{}
				),
			/OPERATOR_PASSWORD/
		)
	})
})

describe("parseRotatePasswordArgs", () => {
	it("parses email and reads OPERATOR_PASSWORD", () => {
		const parsed = parseRotatePasswordArgs(["--email", "Owner@Example.com"], {
			OPERATOR_PASSWORD: "new password",
		})

		assert.deepEqual(parsed, {
			help: false,
			email: "owner@example.com",
			password: "new password",
		})
	})

	it("requires OPERATOR_PASSWORD", () => {
		assert.throws(
			() => parseRotatePasswordArgs(["--email", "owner@example.com"], {}),
			/OPERATOR_PASSWORD/
		)
	})
})

describe("safe operator CLI output", () => {
	it("does not include passwords in help or result output", () => {
		const secret = "correct horse battery staple"
		const output = [
			PROVISION_HELP,
			ROTATE_PASSWORD_HELP,
			formatProvisionResult({
				userId: "user-1",
				email: "owner@example.com",
				role: "super_admin",
				userCreated: true,
				credentialCreated: true,
				passwordChanged: true,
			}),
		].join("\n")

		assert.equal(output.includes(secret), false)
		assert.match(output, /OPERATOR_PASSWORD/)
		assert.match(output, /owner@example.com/)
	})
})
