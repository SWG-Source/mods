// Copy a stopped Outpost community database to a fresh private file.
// The same command creates a backup or prepares a separate restore candidate.
import { backup, DatabaseSync } from 'node:sqlite';
import { closeSync, lstatSync, openSync, realpathSync, unlinkSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function privateEntry(path, directory) {
  const entry = lstatSync(path);
  check(directory ? entry.isDirectory() : entry.isFile() && entry.nlink === 1,
    'Use ordinary files in private directories, without links.');
  check(process.platform === 'win32' || (entry.uid === process.getuid() && !(entry.mode & 0o077)),
    'Use a directory owned by this account with mode 0700 and files with mode 0600.');
}

function inspect(db, origin) {
  db.exec('PRAGMA trusted_schema=OFF');
  check(db.prepare('PRAGMA application_id').get().application_id === 0x4f505354 &&
    db.prepare('PRAGMA user_version').get().user_version === 1,
    'Expected a version 1 Outpost community database.');
  check(db.prepare('SELECT origin FROM settings WHERE id=1').get()?.origin === origin,
    'The database belongs to a different catalog origin.');
  check(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok',
    'The database failed the SQLite integrity check.');
}

async function copy() {
  const [origin, source, target] = process.argv.slice(2);
  check(process.argv.length === 5 && isAbsolute(source) && isAbsolute(target),
    'Run node hosting/copy-community.mjs ORIGIN ABSOLUTE_SOURCE ABSOLUTE_NEW_COPY');
  for (const path of [source, target]) {
    privateEntry(dirname(path), true);
    const rel = relative(resolve(import.meta.dirname, '..'), realpathSync(dirname(path)));
    check(isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep),
      'Keep the community database and its backups outside the registry checkout.');
  }
  privateEntry(source, false);
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    inspect(db, origin);
    closeSync(openSync(target, 'wx', 0o600));
    try {
      await backup(db, target);
      privateEntry(target, false);
      const saved = new DatabaseSync(target, { readOnly: true });
      try { inspect(saved, origin); }
      finally { saved.close(); }
    } catch (error) {
      unlinkSync(target);
      throw error;
    }
  } finally { db.close(); }
  console.log('Created a separate copy. The origin and SQLite integrity checks passed.');
}

copy().catch(error => {
  console.error('Community copy:', error.message);
  process.exitCode = 1;
});
