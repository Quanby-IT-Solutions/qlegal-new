/** @type {import("eslint").Linter.RulesRecord} */
export const restrictedSqlRawRule = {
	"no-restricted-syntax": [
		"error",
		{
			selector:
				"CallExpression[callee.type='MemberExpression'][callee.object.name='sql'][callee.property.name='raw']",
			message:
				"sql.raw bypasses Drizzle parameterization. Use sql template placeholders, or add a reviewed eslint-disable with justification for static SQL.",
		},
	],
}
