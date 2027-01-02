import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkAndRecordAdminAttempt,
  hashPasscode,
  isPasscodeConfigured,
  issueAdminSessionToken,
  resetAdminAttemptBucketsForTests,
  setupInitialPasscode,
  verifyAdminPasscode,
  verifyAdminSessionToken,
  verifyPasscodeAgainstRecord,
} from './admin-auth';

describe('admin-auth passcode & token security', () => {
  let tmpDir: string;
  const originalEnvPass = process.env.ADMIN_FEEDBACK_PASSCODE;

  beforeEach(() => {
    delete process.env.ADMIN_FEEDBACK_PASSCODE;
    resetAdminAttemptBucketsForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'glyphink-admin-test-'));
  });

  afterEach(() => {
    if (originalEnvPass !== undefined) {
      process.env.ADMIN_FEEDBACK_PASSCODE = originalEnvPass;
    } else {
      delete process.env.ADMIN_FEEDBACK_PASSCODE;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hashes with scrypt and rejects mismatches safely', () => {
    const record = hashPasscode('SuperSecret#2027');
    assert.equal(verifyPasscodeAgainstRecord('SuperSecret#2027', record), true);
    assert.equal(verifyPasscodeAgainstRecord('WrongPasscode123', record), false);
  });

  it('allows atomic initial setup once and verifies against stored file', () => {
    assert.equal(isPasscodeConfigured(tmpDir), false);
    const short = setupInitialPasscode('short', tmpDir);
    assert.equal(short.ok, false);

    const created = setupInitialPasscode('VaultKey#9876', tmpDir);
    assert.equal(created.ok, true);
    assert.equal(isPasscodeConfigured(tmpDir), true);

    const second = setupInitialPasscode('AnotherKey#1234', tmpDir);
    assert.equal(second.ok, false);

    assert.equal(verifyAdminPasscode('VaultKey#9876', tmpDir), true);
    assert.equal(verifyAdminPasscode('BadKey#9876', tmpDir), false);
  });

  it('issues and validates signed admin session tokens with expiry check', () => {
    const now = 1_700_000_000_000;
    const token = issueAdminSessionToken(now);
    assert.equal(verifyAdminSessionToken(token, now + 1000), true);
    assert.equal(verifyAdminSessionToken(`${token}tampered`, now + 1000), false);
    assert.equal(verifyAdminSessionToken(token, now + 3 * 60 * 60 * 1000), false);
  });

  it('locks out brute force attempts after 8 tries', () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 8; i++) {
      assert.equal(checkAndRecordAdminAttempt('127.0.0.1', now + i).allowed, true);
    }
    const blocked = checkAndRecordAdminAttempt('127.0.0.1', now + 50);
    assert.equal(blocked.allowed, false);
    assert.ok((blocked.retryAfterSec ?? 0) > 0);
  });
});
