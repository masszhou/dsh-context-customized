## Install / Update

On hosts supporting custom indexes and Git updates, open Plugins → Discover and add `git+https://github.com/masszhou/dsh-plugin-index.git`. Install or update `dsh-context` from that index. The pinned release contains both bundles and runs no build scripts. The npm package belongs to upstream.

For older hosts or local development, use a checkout instead.

```sh
git clone https://github.com/masszhou/dsh-context-customized.git
cd dsh-context-customized
pnpm install
pnpm run build
pnpm run register
```

Update an existing checkout, then restart `dsh web`:

```sh
git pull
pnpm install
pnpm run build
```

## What's New

(The important user-facing changes)

### Features

- ** <Headline change N>**
  - <Key briefing 1>
  - <Key briefing 2>

### Fixes
- ...

### Changes
- ...

## Commits

- commit message ([commit_id](link_to_commit))
- commit message ([commit_id](link_to_commit))

[vPREV...vNEW](https://github.com/masszhou/dsh-context-customized/compare/vPREV...vNEW) · N commits

## Contributors

- @contributor1
- @contributor2
