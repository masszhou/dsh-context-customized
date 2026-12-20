import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const target = '.tmp/distribution'
mkdirSync(target, { recursive: true })
assert.deepEqual(readdirSync(target).filter(name => name !== '.git'), [], 'Use a fresh distribution directory')

const tracked = execFileSync('git', ['ls-files', '-z', '--', ...manifest.files], { encoding: 'utf8' })
const files = new Set(tracked.split('\0').filter(Boolean))
for (const path of manifest.files) {
  if (!path.includes('*')) files.add(path)
}
for (const path of files) {
  if (!path.startsWith('README')) continue
  for (const [, asset] of readFileSync(path, 'utf8').matchAll(/\]\((docs\/[\w.-]+)\)/g)) files.add(asset)
}

for (const path of files) {
  const output = join(target, path)
  mkdirSync(dirname(output), { recursive: true })
  copyFileSync(path, output)
}
delete manifest.scripts
delete manifest.devDependencies
delete manifest.devEngines
writeFileSync(join(target, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
