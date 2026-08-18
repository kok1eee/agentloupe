#!/usr/bin/env node
/**
 * CLI — design v0.4 §3.6.
 *
 * Five commands:
 *   - render    <spec> [-o PATH] [--stdin]
 *   - watch     <spec> [--out PATH]
 *   - new       [--preset NAME] [--out PATH] [--force]
 *   - schema    [--json | --md]
 *   - validate  <spec> [--json]
 *
 * Exit codes: 0 success / 1 spec error / 2 runtime/IO / 3 internal.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Command } from 'commander';
import * as YAML from 'yaml';
import { SpecError } from './errors.js';
import { getPreset, PRESETS } from './presets.js';
import { render, renderWithMeta } from './render_html.js';
import { buildSchema, buildSchemaMarkdown } from './schema.js';
import { loadSpec } from './spec.js';
import { VERSION } from './version.js';
import { startWatch } from './watch.js';

const program = new Command();

// Configure exitOverride BEFORE any subcommand is created. Commander copies
// `_exitCallback` at subcommand registration, so calling exitOverride()
// later would have no effect on subcommands (the subcommand's _exit
// would call process.exit directly).
program.exitOverride();

program
  .name('agentloupe')
  .description("Loop engineering — front-end engineer agent's eye. Iterative HTML+CSS layout.")
  .version(VERSION);

// Arg-count enforcement is done in each action handler (see below). The
// reason we don't use commander's preAction hook: commander's built-in
// `_checkNumberOfArguments` runs BEFORE preAction and preempts it with
// `commander.excessArguments` / `commander.missingArgument` errors that
// don't carry our locked `too_many_args` / `missing_spec` codes. We make
// `<spec>` optional in the .argument() definition below and validate it
// ourselves in the action.

program
  .command('render')
  .description('Render a spec to HTML')
  .argument('[spec...]', 'Path to spec file (YAML or JSON). Use "-" with --stdin.')
  .option('-o, --output <path>', 'Output path. Default: <spec-dir>/index.html, or "-" for stdout.')
  .option('--stdin', 'Read spec from stdin (auto-detect YAML/JSON)')
  .option('--source-comment', 'Embed source path + version in HTML comment')
  .action(
    async (
      spec: string[],
      opts: { output?: string; stdin?: boolean; sourceComment?: boolean },
      command: Command,
    ) => {
      try {
        // Variadic [spec...] — commander gives us the array. We enforce
        // exactly-one-spec semantics in enforceSingleArg.
        enforceSingleArg('render', command.args);
        const firstSpec = spec[0];
        // Validate spec arg count via the locked SpecError codes.
        if (!firstSpec) {
          throw new SpecError({
            code: 'missing_spec',
            path: '',
            value: null,
            expected: '1 <spec> argument for "render"',
            fix: opts.stdin
              ? 'Reading from stdin; pass "-" as <spec>.'
              : 'Provide a spec file path or use --stdin.',
          });
        }
        let content: string;
        let sourcePath: string | undefined;
        let specDir: string | undefined;
        if (opts.stdin) {
          content = await readStdin();
          sourcePath = undefined;
        } else if (firstSpec === '-') {
          content = await readStdin();
          sourcePath = undefined;
        } else {
          try {
            content = fs.readFileSync(firstSpec, 'utf-8');
          } catch (e) {
            throw new SpecError({
              code: 'spec_read_error',
              path: firstSpec,
              value: null,
              expected: 'readable file',
              fix: (e as Error).message,
            });
          }
          sourcePath = path.resolve(firstSpec);
          specDir = path.dirname(sourcePath);
        }

        const { spec: parsedSpec, errors } = loadSpec(content);
        if (errors.length > 0) {
          process.stderr.write(formatErrors(errors));
          process.exit(1);
        }

        const out = opts.sourceComment
          ? renderWithMeta(parsedSpec, { version: VERSION, sourcePath })
          : render(parsedSpec);

        if (opts.output === '-') {
          process.stdout.write(out.html);
        } else {
          const target =
            opts.output ?? (specDir ? path.join(specDir, 'index.html') : './index.html');
          try {
            fs.writeFileSync(target, out.html, 'utf-8');
            process.stdout.write(`[agentloupe] wrote ${target} (${out.html.length} bytes)\n`);
          } catch (e) {
            throw new SpecError({
              code: 'output_write_error',
              path: target,
              value: null,
              expected: 'writable path',
              fix: (e as Error).message,
            });
          }
        }
      } catch (e) {
        if (e instanceof SpecError) {
          process.stderr.write(`${e.toString()}\n`);
          process.exit(e.code === 'spec_read_error' || e.code === 'output_write_error' ? 2 : 1);
        }
        process.stderr.write(`[agentloupe] ${(e as Error).message}\n`);
        process.exit(3);
      }
    },
  );

program
  .command('watch')
  .description('Watch spec file and re-render on change')
  .argument('[spec...]', 'Path to spec file (YAML or JSON)')
  .option('--out <path>', 'Output path. Default: <spec-stem>.out.html')
  .action(async (spec: string[], opts: { out?: string }, command: Command) => {
    try {
      enforceSingleArg('watch', command.args);
      const firstSpec = spec[0];
      if (!firstSpec) {
        throw new SpecError({
          code: 'missing_spec',
          path: '',
          value: null,
          expected: '1 <spec> argument for "watch"',
          fix: 'Provide a spec file path.',
        });
      }
      const sourcePath = path.resolve(firstSpec);
      const out = opts.out ?? defaultWatchOutput(sourcePath);
      await startWatch({
        specPath: sourcePath,
        outputPath: out,
        version: VERSION,
      });
    } catch (e) {
      if (e instanceof SpecError) {
        process.stderr.write(`${e.toString()}\n`);
        process.exit(1);
      }
      process.stderr.write(`[agentloupe] ${(e as Error).message}\n`);
      process.exit(3);
    }
  });

program
  .command('new')
  .description('Generate a starter spec from a preset')
  .option('--preset <name>', 'Preset name. v0.1: card', 'card')
  .option('--out <path>', 'Output path. Default: ./loupe.yml')
  .option('--force', 'Overwrite existing file')
  .action((opts: { preset: string; out?: string; force?: boolean }) => {
    try {
      const preset = getPreset(opts.preset);
      if (!preset) {
        process.stderr.write(
          `[agentloupe] unknown preset "${opts.preset}". Available: ${PRESETS.join(', ')}\n`,
        );
        process.exit(1);
      }
      const target = opts.out ?? './loupe.yml';
      if (fs.existsSync(target) && !opts.force) {
        process.stderr.write(
          `[agentloupe] "${target}" exists. Use --force to overwrite, or choose --out.\n`,
        );
        process.exit(1);
      }
      const yaml = YAML.stringify(preset, { lineWidth: 0 });
      try {
        fs.writeFileSync(target, yaml, 'utf-8');
        process.stdout.write(`[agentloupe] wrote ${target} (preset: ${opts.preset})\n`);
      } catch (e) {
        process.stderr.write(`[agentloupe] cannot write: ${(e as Error).message}\n`);
        process.exit(2);
      }
    } catch (e) {
      process.stderr.write(`[agentloupe] ${(e as Error).message}\n`);
      process.exit(3);
    }
  });

program
  .command('schema')
  .description('Print the JSON Schema for the spec')
  .option('--json', 'Emit JSON Schema (default)', true)
  .option('--md', 'Emit Markdown table for human reference')
  .action((opts: { json?: boolean; md?: boolean }) => {
    try {
      if (opts.md) {
        process.stdout.write(`${buildSchemaMarkdown()}\n`);
      } else {
        process.stdout.write(`${JSON.stringify(buildSchema(), null, 2)}\n`);
      }
    } catch (e) {
      process.stderr.write(`[agentloupe] ${(e as Error).message}\n`);
      process.exit(3);
    }
  });

program
  .command('validate')
  .description('Validate a spec without rendering')
  .argument('[spec...]', 'Path to spec file (YAML or JSON)')
  .option('--json', 'Emit JSON output')
  .action((spec: string[], opts: { json?: boolean }, command: Command) => {
    try {
      enforceSingleArg('validate', command.args);
      const firstSpec = spec[0];
      if (!firstSpec) {
        throw new SpecError({
          code: 'missing_spec',
          path: '',
          value: null,
          expected: '1 <spec> argument for "validate"',
          fix: 'Provide a spec file path.',
        });
      }
      let content: string;
      try {
        content = fs.readFileSync(firstSpec, 'utf-8');
      } catch (e) {
        throw new SpecError({
          code: 'spec_read_error',
          path: firstSpec,
          value: null,
          expected: 'readable file',
          fix: (e as Error).message,
        });
      }
      const { errors } = loadSpec(content);
      const result = {
        valid: errors.length === 0,
        level: errors.length === 0 ? ('ok' as const) : ('error' as const),
        errors: errors.map((e) => e.toJSON()),
      };
      if (opts.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        if (result.valid) {
          process.stdout.write('OK: spec is valid\n');
        } else {
          process.stdout.write(`FAIL: ${errors.length} error(s)\n`);
          for (const e of errors) {
            process.stdout.write(`${e.toString()}\n`);
          }
        }
      }
      if (errors.length > 0) process.exit(1);
    } catch (e) {
      if (e instanceof SpecError) {
        process.stderr.write(`${e.toString()}\n`);
        process.exit(e.code === 'spec_read_error' ? 2 : 1);
      }
      throw e;
    }
  });

// Enforce single positional arg for spec-taking commands. Expressly
// disallowed to receive 2+ positional args (design v0.4 §4.1.2).
//
// Called by the action handler with the raw `actionCommand.args` so
// commander doesn't preempt us with its own arg-count check.
function enforceSingleArg(cmd: string, args: string[]): void {
  if (args.length > 1) {
    throw new SpecError({
      code: 'too_many_args',
      path: '',
      value: args,
      expected: `exactly 1 <spec> argument for "${cmd}"`,
      fix: `Provide exactly one spec file. Got ${args.length}: ${args.join(', ')}.`,
    });
  }
}

/**
 * Read all of stdin as a string.
 */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    process.stdin.on('error', reject);
  });
}

/**
 * Default watch output: <spec-stem>.out.html next to the spec.
 */
function defaultWatchOutput(specPath: string): string {
  const dir = path.dirname(specPath);
  const stem = path.basename(specPath, path.extname(specPath));
  return path.join(dir, `${stem}.out.html`);
}

/**
 * Format SpecError[] for stderr output.
 */
function formatErrors(errors: SpecError[]): string {
  return `${errors.map((e) => e.toString()).join('\n')}\n`;
}

export function main(argv: string[]): void {
  // Configure commander to allow our spec errors to propagate (otherwise
  // commander calls process.exit(1) and swallows them).
  program.exitOverride();
  // Catch any SpecError thrown from action handlers (which may be async).
  process.on('uncaughtException', (e) => {
    if (e instanceof SpecError) {
      process.stderr.write(`${e.toString()}\n`);
      process.exit(1);
    }
    process.stderr.write(`[agentloupe] ${(e as Error).message}\n`);
    process.exit(3);
  });
  process.on('unhandledRejection', (reason) => {
    if (reason instanceof SpecError) {
      process.stderr.write(`${reason.toString()}\n`);
      process.exit(1);
    }
    if (reason instanceof Error) {
      process.stderr.write(`[agentloupe] ${reason.message}\n`);
      process.exit(3);
    }
    process.exit(3);
  });

  try {
    program.parse(argv);
  } catch (e) {
    if (e instanceof SpecError) {
      process.stderr.write(`${e.toString()}\n`);
      process.exit(1);
    }
    // commander errors with exitOverride are caught here.
    const err = e as { code?: string; message?: string };
    // help and version are "successful" commander exits — code 0.
    // Note: real codes are commander.helpDisplayed, commander.help,
    // commander.version. We accept all of them defensively.
    if (
      err.code === 'commander.helpDisplayed' ||
      err.code === 'commander.help' ||
      err.code === 'commander.version'
    ) {
      process.exit(0);
    }
    if (err.code === 'commander.excessArguments' || err.code === 'commander.missingArgument') {
      // We shouldn't reach here because we use [spec...] (variadic) + enforce
      // in action. But just in case commander somehow preempts, emit a
      // generic error and exit 1.
      process.stderr.write(`[agentloupe] ${err.message ?? 'arg error'}\n`);
      process.exit(1);
    }
    if (e instanceof Error) {
      process.stderr.write(`[agentloupe] ${e.message}\n`);
      process.exit(3);
    }
    throw e;
  }
}

// Allow direct execution: `bun run src/cli.ts ...`
if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv);
}
