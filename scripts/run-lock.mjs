import { spawn } from 'node:child_process';
import { linkSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';

/** Exit code used when another run holds the lock (nothing else is touched). */
export const EXIT_BUSY = 2;

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0); // signal 0 only tests for existence (works on Windows too)
    return true;
  } catch (error) {
    return error.code === 'EPERM'; // exists, but owned by someone else
  }
}

function readLock(lockPath) {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8'));
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null; // missing or unreadable: not a live lock
  }
}

/** A lock is live while the guard process or the command it started is still running. */
function isHeld(lock) {
  return lock !== null && (isAlive(lock.pid) || isAlive(lock.childPid));
}

function writeAtomically(path, data) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data));
  return tmp;
}

/**
 * Atomically creates the lock file with its content (hard link of a fully written temp file, so
 * no reader can ever see a half-written lock). Returns `{ acquired: true }` or the current holder.
 * A lock whose processes are gone (crash, kill) is replaced.
 */
export function acquireLock(lockPath, owner = {}) {
  const info = { pid: process.pid, startedAt: new Date().toISOString(), ...owner };
  const tmp = writeAtomically(lockPath, info);
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        linkSync(tmp, lockPath);
        return { acquired: true };
      } catch (error) {
        if (error.code !== 'EEXIST') {
          throw error;
        }
      }
      const holder = readLock(lockPath);
      if (isHeld(holder)) {
        return { acquired: false, holder };
      }
      try {
        unlinkSync(lockPath); // stale: remove, then retry the atomic create
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      }
    }
    return { acquired: false, holder: readLock(lockPath) };
  } finally {
    unlinkSync(tmp);
  }
}

/** Records the child's pid so the lock stays valid even if the guard itself is killed. */
function updateLock(lockPath, data) {
  const tmp = writeAtomically(lockPath, data);
  renameSync(tmp, lockPath);
}

/** Removes the lock only if this process still owns it. */
export function releaseLock(lockPath) {
  const lock = readLock(lockPath);
  if (lock !== null && lock.pid === process.pid) {
    try {
      unlinkSync(lockPath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }
}

/**
 * Runs `command` while holding the lock. Exits with EXIT_BUSY, without starting the command,
 * if another live run holds it. Interrupts are forwarded to the child; the lock is released once
 * the child has exited.
 */
export function runWithLock({ lockPath, label, command, args }) {
  const result = acquireLock(lockPath);
  if (!result.acquired) {
    const { holder } = result;
    process.stderr.write(
      `Another ${label} run is already active in this checkout` +
        (holder ? ` (pid ${holder.pid}, started ${holder.startedAt})` : '') +
        `.\nNothing was started or modified. Wait for it to finish; if you are sure no run is active, ` +
        `delete ${lockPath}.\n`,
    );
    process.exit(EXIT_BUSY);
  }

  const child = spawn(command, args, { stdio: 'inherit' });
  const self = { pid: process.pid, startedAt: new Date().toISOString() };
  updateLock(lockPath, { ...self, childPid: child.pid });

  const forward = (signal) => () => child.kill(signal);
  process.on('SIGINT', forward('SIGINT'));
  process.on('SIGTERM', forward('SIGTERM'));

  child.on('error', (error) => {
    releaseLock(lockPath);
    process.stderr.write(`Could not start ${label}: ${error.message}\n`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    releaseLock(lockPath);
    process.exit(code ?? (signal ? 1 : 0));
  });
}
