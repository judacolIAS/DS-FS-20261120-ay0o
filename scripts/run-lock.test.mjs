import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { acquireLock, EXIT_BUSY, releaseLock } from './run-lock.mjs';

const lockModule = new URL('./run-lock.mjs', import.meta.url).href;

/** A pid that is certainly not running: spawn a process, wait for it to exit, reuse its pid. */
function deadPid() {
  const finished = spawnSync(process.execPath, ['-e', '']);
  return finished.pid;
}

describe('run lock', () => {
  let dir;
  let lockPath;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'run-lock-'));
    lockPath = join(dir, 'run.lock');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('acquires a free lock with its content and releases it', () => {
    assert.deepEqual(acquireLock(lockPath), { acquired: true });
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, process.pid);
    releaseLock(lockPath);
    assert.equal(existsSync(lockPath), false);
  });

  it('refuses while a live process holds the lock and leaves it untouched', () => {
    const live = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)']);
    try {
      writeFileSync(lockPath, JSON.stringify({ pid: live.pid, startedAt: 'x' }));
      const before = readFileSync(lockPath, 'utf8');
      const result = acquireLock(lockPath);
      assert.equal(result.acquired, false);
      assert.equal(result.holder.pid, live.pid);
      assert.equal(readFileSync(lockPath, 'utf8'), before);
    } finally {
      live.kill();
    }
  });

  it('replaces a stale lock whose processes are gone', () => {
    writeFileSync(lockPath, JSON.stringify({ pid: deadPid(), childPid: deadPid() }));
    assert.deepEqual(acquireLock(lockPath), { acquired: true });
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, process.pid);
  });

  it('replaces an unreadable lock file', () => {
    writeFileSync(lockPath, 'not json');
    assert.deepEqual(acquireLock(lockPath), { acquired: true });
  });

  it('stays locked while the guarded command is alive even if the guard died', () => {
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)']);
    try {
      writeFileSync(lockPath, JSON.stringify({ pid: deadPid(), childPid: child.pid }));
      assert.equal(acquireLock(lockPath).acquired, false);
    } finally {
      child.kill();
    }
  });

  it('does not remove a lock owned by another process', () => {
    writeFileSync(lockPath, JSON.stringify({ pid: process.pid + 1 }));
    releaseLock(lockPath);
    assert.equal(existsSync(lockPath), true);
  });
});

describe('guarded execution (reproduces the concurrent-run defect)', () => {
  it('a second invocation exits with EXIT_BUSY, starts nothing and leaves the first run intact', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'run-guard-'));
    const lockPath = join(dir, 'run.lock');
    const marker = join(dir, 'second-ran');
    const sharedArtifact = join(dir, 'artifact.txt');
    const launcher = (command) => `
      import { runWithLock } from ${JSON.stringify(lockModule)};
      runWithLock({ lockPath: ${JSON.stringify(lockPath)}, label: 'test', command: process.execPath,
        args: ['-e', ${JSON.stringify(command)}] });`;

    // First run: writes its shared artifact, stays alive until told to finish, then verifies it.
    const first = spawn(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        launcher(
          `const fs = require('node:fs');
           fs.writeFileSync(${JSON.stringify(sharedArtifact)}, 'first-run-data');
           const wait = setInterval(() => { if (fs.existsSync(${JSON.stringify(join(dir, 'finish'))})) { clearInterval(wait); } }, 50);`,
        ),
      ],
      { stdio: 'ignore' },
    );
    const firstExit = new Promise((resolve) => first.on('exit', resolve));
    try {
      const deadline = Date.now() + 10_000;
      while (!existsSync(sharedArtifact)) {
        assert.ok(Date.now() < deadline, 'first run did not start');
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      const second = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          launcher(`require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'x')`),
        ],
        { encoding: 'utf8' },
      );
      assert.equal(second.status, EXIT_BUSY);
      assert.match(second.stderr, /already active/);
      assert.equal(existsSync(marker), false, 'second command must not start');
      assert.equal(readFileSync(sharedArtifact, 'utf8'), 'first-run-data');
    } finally {
      writeFileSync(join(dir, 'finish'), '');
    }
    assert.equal(await firstExit, 0);
    assert.equal(existsSync(lockPath), false, 'lock released after the first run ends');

    // After normal termination a new run can start.
    const third = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        launcher(`require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'x')`),
      ],
      { encoding: 'utf8' },
    );
    assert.equal(third.status, 0);
    assert.equal(existsSync(marker), true);
    rmSync(dir, { recursive: true, force: true });
  });
});
