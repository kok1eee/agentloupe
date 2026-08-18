import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';

const CLI = path.resolve(__dirname, '../src/cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[]): RunResult {
  const result = spawnSync('bun', [CLI, ...args], {
    encoding: 'utf-8',
    timeout: 10000,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

let tmpDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentloupe-cli-'));
});
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('CLI exit codes (design v0.4 §3.6, §4.1.2)', () => {
  it('render with --help exits 0', () => {
    const r = run(['render', '--help']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Usage');
  });

  it('validate --help exits 0', () => {
    const r = run(['validate', '--help']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Usage');
  });

  it('render with too many args emits too_many_args and exits 1', () => {
    const r = run(['render', 'a.yml', 'b.yml']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[too_many_args]');
  });

  it('validate with too many args emits too_many_args and exits 1', () => {
    const r = run(['validate', 'a.yml', 'b.yml']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[too_many_args]');
  });

  it('watch with too many args emits too_many_args and exits 1', () => {
    const r = run(['watch', 'a.yml', 'b.yml']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[too_many_args]');
  });

  it('render with no args emits missing_spec and exits 1', () => {
    const r = run(['render']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[missing_spec]');
  });

  it('validate with no args emits missing_spec and exits 1', () => {
    const r = run(['validate']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('[missing_spec]');
  });

  it('render with nonexistent file emits spec_read_error and exits 2', () => {
    const r = run(['render', '/nonexistent/path/spec.yml']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('[spec_read_error]');
  });

  it('validate with nonexistent file emits spec_read_error and exits 2', () => {
    const r = run(['validate', '/nonexistent/path/spec.yml']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('[spec_read_error]');
  });
});

describe('CLI end-to-end (render + validate)', () => {
  it('render writes HTML for valid spec', () => {
    const spec = path.join(tmpDir, 'spec.yml');
    const out = path.join(tmpDir, 'out.html');
    fs.writeFileSync(
      spec,
      `layers:\n  - type: heading\n    text: "hello"\n`,
      'utf-8',
    );
    const r = run(['render', spec, '-o', out]);
    expect(r.status).toBe(0);
    expect(fs.existsSync(out)).toBe(true);
    const html = fs.readFileSync(out, 'utf-8');
    expect(html).toContain('<h2');
    expect(html).toContain('hello');
  });

  it('render accepts --output (long form) and works', () => {
    const spec = path.join(tmpDir, 'spec.yml');
    const out = path.join(tmpDir, 'out.html');
    fs.writeFileSync(
      spec,
      `layers:\n  - type: heading\n    text: "long-flag"\n`,
      'utf-8',
    );
    const r = run(['render', spec, '--output', out]);
    expect(r.status).toBe(0);
    expect(fs.existsSync(out)).toBe(true);
  });

  it('validate exits 0 for valid spec', () => {
    const spec = path.join(tmpDir, 'spec.yml');
    fs.writeFileSync(
      spec,
      `layers:\n  - type: heading\n    text: "ok"\n`,
      'utf-8',
    );
    const r = run(['validate', spec]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('OK');
  });

  it('validate --json exits 1 with errors for invalid spec', () => {
    const spec = path.join(tmpDir, 'spec.yml');
    fs.writeFileSync(
      spec,
      `layers:\n  - type: unknown_type\n    text: "x"\n`,
      'utf-8',
    );
    const r = run(['validate', spec, '--json']);
    expect(r.status).toBe(1);
    const json = JSON.parse(r.stdout);
    expect(json.valid).toBe(false);
    expect(json.errors.length).toBeGreaterThan(0);
  });

  it('schema --json emits valid JSON Schema', () => {
    const r = run(['schema', '--json']);
    expect(r.status).toBe(0);
    const json = JSON.parse(r.stdout);
    expect(json.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(json.$defs).toBeDefined();
    expect(json.$defs.layer).toBeDefined();
  });

  it('schema --md emits Markdown table', () => {
    const r = run(['schema', '--md']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('# agentloupe');
    expect(r.stdout).toContain('| box |');
  });

  it('new --preset card writes loupe.yml', () => {
    const out = path.join(tmpDir, 'loupe.yml');
    const r = run(['new', '--preset', 'card', '--out', out]);
    expect(r.status).toBe(0);
    expect(fs.existsSync(out)).toBe(true);
    const content = fs.readFileSync(out, 'utf-8');
    expect(content).toContain('type: box');
    expect(content).toContain('type: heading');
  });
});
