/**
 * scripts/build_examples.ts
 *
 * Gallery regression: for every examples/*.loupe.yml, render to HTML and
 * compare against examples/_expected/<name>.html byte-identical.
 *
 * `--update` flag: regenerate expected files instead of asserting match.
 *
 * Reference: design v0.4 §8.
 */

import * as fs from 'fs';
import * as path from 'path';
import { loadSpec } from '../src/spec.js';
import { render } from '../src/render_html.js';

const EXAMPLES_DIR = path.resolve(__dirname, '../examples');
const EXPECTED_DIR = path.join(EXAMPLES_DIR, '_expected');

function main(): void {
  const update = process.argv.includes('--update');
  if (!fs.existsSync(EXAMPLES_DIR)) {
    process.stderr.write(`[build_examples] examples dir not found: ${EXAMPLES_DIR}\n`);
    process.exit(2);
  }

  if (update && !fs.existsSync(EXPECTED_DIR)) {
    fs.mkdirSync(EXPECTED_DIR, { recursive: true });
  }

  const examples = fs
    .readdirSync(EXAMPLES_DIR)
    .filter((f) => f.endsWith('.loupe.yml') || f.endsWith('.loupe.json'));

  if (examples.length === 0) {
    process.stdout.write('[build_examples] no examples found\n');
    return;
  }

  let failed = 0;
  for (const file of examples) {
    const specPath = path.join(EXAMPLES_DIR, file);
    const expectedPath = path.join(EXPECTED_DIR, file.replace(/\.loupe\.(yml|json)$/, '.html'));
    const content = fs.readFileSync(specPath, 'utf-8');
    const { spec, errors } = loadSpec(content);
    if (errors.length > 0) {
      process.stderr.write(`[build_examples] ${file} failed validation:\n`);
      for (const e of errors) process.stderr.write('  ' + e.toString() + '\n');
      failed++;
      continue;
    }

    const { html } = render(spec);

    if (update) {
      fs.writeFileSync(expectedPath, html, 'utf-8');
      process.stdout.write(`[build_examples] updated ${expectedPath}\n`);
    } else {
      if (!fs.existsSync(expectedPath)) {
        process.stderr.write(`[build_examples] missing expected: ${expectedPath}. Run with --update.\n`);
        failed++;
        continue;
      }
      const expected = fs.readFileSync(expectedPath, 'utf-8');
      if (html !== expected) {
        process.stderr.write(`[build_examples] ${file} output differs from expected.\n`);
        failed++;
      } else {
        process.stdout.write(`[build_examples] OK ${file}\n`);
      }
    }
  }

  if (failed > 0) {
    process.stderr.write(`[build_examples] ${failed} failure(s)\n`);
    process.exit(1);
  }
}

main();
