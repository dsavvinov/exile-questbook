# exile-questbook

Context-aware Path of Exile loot filter manager.

## Development

Requires Node.js >= 22.12. pnpm is pinned via `packageManager`; run it through corepack
(`corepack pnpm <cmd>`, or `corepack enable` once to get a plain `pnpm`).

```sh
corepack pnpm install
corepack pnpm check   # typecheck (tsc -b), lint, format check, tests
```

### Golden-file tests

`expectGolden(actual, path)` from `@questbook/test-support` always writes the actual output to
`testData/<path>` and fails if the file was missing or differed. Review the change with `git diff`
and commit it if it is correct.

`testData/` is excluded from line-ending conversion (`.gitattributes`), so files stay byte-for-byte
as committed.
