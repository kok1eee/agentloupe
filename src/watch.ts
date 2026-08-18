/**
 * watch mode — design v0.4 §4.2.
 *
 * chokidar watches the spec file (mtime-based, 100ms debounce).
 * On change: parse → render → write output. On parse error: keep last
 * good output, dump SpecError[] to stderr.
 *
 * No HTTP server, no SSE, no live-reload script in v0.1.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import chokidar from 'chokidar';
import { renderWithMeta } from './render_html.js';
import { loadSpec } from './spec.js';

const DEBOUNCE_MS = 100;

export interface WatchOptions {
  specPath: string;
  outputPath: string;
  version: string;
}

/**
 * Start watching the spec file. Returns when the watcher closes.
 */
export async function startWatch(opts: WatchOptions): Promise<void> {
  const { specPath, outputPath, version } = opts;
  if (!fs.existsSync(specPath)) {
    process.stderr.write(`[agentloupe] spec file not found: ${specPath}\n`);
    process.exit(2);
  }

  // Initial render
  await renderOnce(specPath, outputPath, version);

  const watcher = chokidar.watch(specPath, {
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: DEBOUNCE_MS,
      pollInterval: 50,
    },
  });

  let debounceTimer: NodeJS.Timeout | null = null;
  const trigger = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      renderOnce(specPath, outputPath, version).catch((e) => {
        process.stderr.write(`[agentloupe] render failed: ${(e as Error).message}\n`);
      });
    }, DEBOUNCE_MS);
  };

  watcher.on('change', trigger);
  watcher.on('add', trigger);
  watcher.on('unlink', () => {
    process.stderr.write(`[agentloupe] spec file deleted: ${specPath}\n`);
  });
  watcher.on('error', (e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    process.stderr.write(`[agentloupe] watch error: ${msg}\n`);
  });

  process.stdout.write(`[agentloupe] watching ${specPath} → ${outputPath} (Ctrl-C to stop)\n`);

  // Graceful shutdown
  const shutdown = async () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    await watcher.close();
    process.stdout.write('\n[agentloupe] stopped\n');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Keep alive
  await new Promise(() => {});
}

/**
 * Render the spec once. On error, dump to stderr and KEEP the last output.
 */
export async function renderOnce(
  specPath: string,
  outputPath: string,
  version: string,
): Promise<void> {
  let content: string;
  try {
    content = fs.readFileSync(specPath, 'utf-8');
  } catch (e) {
    process.stderr.write(`[agentloupe] read failed: ${(e as Error).message}\n`);
    return;
  }

  const { spec, errors } = loadSpec(content);
  if (errors.length > 0) {
    // Per design v0.4 §5.1: emit SpecError[] as JSON to stderr so the
    // orchestrator can parse it.
    const errorJson = JSON.stringify(errors.map((e) => e.toJSON()));
    process.stderr.write(
      `[agentloupe] ${errors.length} error(s) in ${path.basename(specPath)}: ${errorJson}\n`,
    );
    return; // do NOT overwrite last good output
  }

  const { html } = renderWithMeta(spec, {
    version,
    sourcePath: specPath,
  });

  try {
    fs.writeFileSync(outputPath, html, 'utf-8');
    process.stdout.write(`[agentloupe] ${new Date().toISOString()} rendered → ${outputPath}\n`);
  } catch (e) {
    process.stderr.write(`[agentloupe] write failed: ${(e as Error).message}\n`);
  }
}
