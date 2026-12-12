/**
 * For future references:
 *
 * Origin: https://github.com/ftzi/eslint-config-biome/issues/5#issuecomment-2399547365
 * Rules Metadata: https://biomejs.dev/metadata/rules.json
 * JSON Schema: https://biomejs.dev/metadata/schema.json
 * Tool to TS type, then requires manual changes: https://transform.tools/json-schema-to-typescript
 * Helper: https://10015.io/tools/json-tree-viewer
 */

import { z } from "zod"

const FixKindSchema = z.enum(["none", "safe", "unsafe"])
const RuleSourceKindSchema = z.enum(["sameLogic", "inspired"])

// Schema for rule source object (e.g., { "eslint": "no-console" })
const RuleSourceObjectSchema = z.record(z.string(), z.string())

// Schema for new Biome v2 rule source format
const RuleSourceSchema = z.object({
  kind: RuleSourceKindSchema,
  source: RuleSourceObjectSchema,
})

// Schema for individual rule
const RuleSchema = z.object({
  deprecated: z.boolean().optional(),
  version: z.string(),
  name: z.string(),
  link: z.string(),
  recommended: z.boolean(),
  fixKind: FixKindSchema,
  sources: z.array(RuleSourceSchema).optional(),
})

// Schema for the nested structure
const LanguageRulesSchema = z.record(
  z.string(),
  z.record(z.string(), RuleSchema),
)
const LintsSchema = z.object({
  languages: z.record(z.string(), LanguageRulesSchema),
})
const RulesMetadataSchema = z.object({
  lints: LintsSchema,
})

// Update RuleMetadata to match the new Zod schema
type RuleMetadata = z.infer<typeof RuleSchema>

/**
 * The ESLint plugin namespace of each Biome rule source, as Biome itself names it in `RuleSource::namespace`:
 * https://github.com/biomejs/biome/blob/main/crates/biome_analyze/src/rule.rs
 */
const ruleSourceToPrefix: Record<string, string> = {
  eslint: "",
  eslintAstro: "astro/",
  eslintBarrelFiles: "barrel-files/",
  eslintBetterTailwindcss: "better-tailwindcss/",
  eslintConvex: "@convex-dev/",
  eslintCss: "css/",
  eslintDrizzle: "drizzle/",
  eslintE18e: "e18e/",
  eslintGraphql: "@graphql-eslint/",
  eslintImport: "import/",
  eslintImportAccess: "import-access/",
  eslintJest: "jest/",
  eslintJsDoc: "jsdoc/",
  eslintJson: "json/",
  eslintJsxA11y: "jsx-a11y/",
  eslintMarkdown: "markdown/",
  eslintMysticatea: "@mysticatea/",
  eslintN: "n/",
  eslintNext: "@next/next/",
  eslintNoSecrets: "no-secrets/",
  eslintPackageJson: "package-json/",
  eslintPackageJsonDependencies: "package-json-dependencies/",
  eslintPerfectionist: "perfectionist/",
  eslintPlaywright: "playwright/",
  eslintPromise: "promise/",
  eslintQwik: "qwik/",
  eslintReact: "react/",
  eslintReactDom: "react-dom/",
  eslintReactHooks: "react-hooks/",
  eslintReactJsx: "react-jsx/",
  eslintReactNamingConvention: "react-naming-convention/",
  eslintReactNative: "@react-native/",
  eslintReactNativeIntellicode: "react-native/",
  eslintReactPreferFunctionComponent: "react-prefer-function-component/",
  eslintReactRefresh: "react-refresh/",
  eslintReactRsc: "react-rsc/",
  eslintReactX: "react-x/",
  eslintReactXyz: "@eslint-react/",
  eslintRegexp: "regexp/",
  eslintShadcn: "shadcn/",
  eslintSolid: "solid/",
  eslintSonarJs: "sonarjs/",
  eslintStylistic: "@stylistic/",
  eslintSvelte: "svelte/",
  eslintTailwindcss: "tailwindcss/",
  eslintTanstackQuery: "@tanstack/query/",
  eslintTurbo: "turbo/",
  eslintTypeScript: "@typescript-eslint/",
  eslintTypescriptSortKeys: "typescript-sort-keys/",
  eslintUnicorn: "unicorn/",
  eslintUnusedImports: "unused-imports/",
  eslintVitest: "vitest/",
  eslintVueJs: "vue/",
  eslintYml: "yml/",
  htmlEslint: "@html-eslint/",
}

/** Rule sources from linters other than ESLint, so there is no ESLint rule to disable. */
const nonEslintRuleSources = new Set([
  "clippy",
  "denoLint",
  "graphqlSchemaLinter",
  "markdownLint",
  "oxc",
  "sherif",
  "sortPackageJson",
  "stylelint",
  "stylelintScss",
])

const usedRulesSources = new Set<string>()

const getEslintRulePrefix = (
  ruleSource: string,
  ruleName: string,
): string | undefined => {
  const rulePrefix = ruleSourceToPrefix[ruleSource]

  if (rulePrefix === undefined) {
    if (nonEslintRuleSources.has(ruleSource)) return undefined

    // A new Biome release added a rule source. Failing here keeps its rules from being silently left out.
    throw new Error(
      `Unknown Biome rule source "${ruleSource}". Add its ESLint plugin namespace to ruleSourceToPrefix, or add it to nonEslintRuleSources if it is not an ESLint plugin.`,
    )
  }

  usedRulesSources.add(ruleSource)

  return `${rulePrefix}${ruleName}`
}

// Export the Zod-based type as RuleMetadata
export type { RuleMetadata }

const getAllRules = async (): Promise<Array<RuleMetadata>> => {
  const response = await fetch("https://biomejs.dev/metadata/rules.json")
  const rawData = await response.json()

  // Parse using Zod schema for type safety
  const parsedData = RulesMetadataSchema.parse(rawData)

  // Extract rules from nested structure
  const rules: Array<RuleMetadata> = []

  Object.values(parsedData.lints.languages).forEach((language) => {
    Object.values(language).forEach((category) => {
      Object.values(category).forEach((rule) => {
        rules.push(rule)
      })
    })
  })

  return rules
}

export const getRulesFromJsonMetadata = async (): Promise<Array<string>> => {
  const allRules = await getAllRules()

  const filteredRules = allRules.filter(
    (rule) => rule.recommended && rule.sources?.length,
  )

  const rulesToDisable: Array<string> = []

  filteredRules.forEach((rule) => {
    rule.sources?.forEach((ruleSource) => {
      // Handle new Biome v2 format with kind and source properties
      const sourceObj = ruleSource.source
      const key = Object.keys(sourceObj)[0]

      if (!key) throw new Error("Rule source has no key!")

      const val = sourceObj[key]

      if (!val) throw new Error("Rule source has no value!")

      const ruleToDisable = getEslintRulePrefix(key, val)

      if (ruleToDisable) rulesToDisable.push(ruleToDisable)
    })
  })

  console.info(
    "Used the following rule sources:",
    [...usedRulesSources.values()].sort(),
  )

  return rulesToDisable
}
