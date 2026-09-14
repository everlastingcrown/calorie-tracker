const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Buffer } = require('node:buffer');
const { execFileSync, spawnSync } = require('node:child_process');
const { afterEach, describe, expect, it } = require('@jest/globals');

const repositoryRoot = process.cwd();
const generateScript = path.join(repositoryRoot, 'scripts/ios-release/generate-signing-request.sh');
const packageScript = path.join(repositoryRoot, 'scripts/ios-release/package-release-secrets.sh');
const temporaryDirectories = [];

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
}

function runWithDiagnostics(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} exited with ${result.status}: ${result.stderr}`);
  }
  return `${result.stdout}${result.stderr}`;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('Linux iOS signing setup scripts', () => {
  it('generates an encrypted private key and a verifiable CSR', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ios-signing-request-'));
    temporaryDirectories.push(root);
    const output = path.join(root, 'request');
    const env = { ...process.env, IOS_SIGNING_CERTIFICATE_PASSWORD: 'test-password' };

    run(
      'bash',
      [
        generateScript,
        '--common-name',
        'Release Test',
        '--email',
        'release@example.com',
        '--output-dir',
        output,
      ],
      { env }
    );

    const privateKey = path.join(output, 'apple-distribution-private-key.pem');
    const csr = path.join(output, 'apple-distribution.csr');
    expect(fs.statSync(privateKey).mode & 0o077).toBe(0);
    expect(fs.statSync(csr).mode & 0o077).toBe(0);
    run('openssl', ['pkey', '-in', privateKey, '-passin', 'pass:test-password', '-noout']);
    expect(run('openssl', ['req', '-in', csr, '-noout', '-subject'])).toMatch(
      /CN\s*=\s*Release Test/
    );
  });

  it('validates and packages Apple-shaped inputs into workflow secret values', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ios-release-secrets-'));
    temporaryDirectories.push(root);
    const request = path.join(root, 'request');
    const output = path.join(root, 'output');
    const password = 'test-password';
    const env = { ...process.env, IOS_SIGNING_CERTIFICATE_PASSWORD: password };

    run(
      'bash',
      [
        generateScript,
        '--common-name',
        'Apple Distribution: Release Test (ABCDE12345)',
        '--email',
        'release@example.com',
        '--output-dir',
        request,
      ],
      { env }
    );

    const privateKey = path.join(request, 'apple-distribution-private-key.pem');
    const csr = path.join(request, 'apple-distribution.csr');
    const certificate = path.join(root, 'distribution.cer');
    run('openssl', [
      'x509',
      '-req',
      '-in',
      csr,
      '-signkey',
      privateKey,
      '-passin',
      `pass:${password}`,
      '-days',
      '1',
      '-outform',
      'DER',
      '-out',
      certificate,
    ]);
    const signingCertificate = path.join(root, 'distribution.pem');
    run('openssl', ['x509', '-inform', 'DER', '-in', certificate, '-out', signingCertificate]);

    const profilePlist = path.join(root, 'profile.plist');
    fs.writeFileSync(
      profilePlist,
      '<?xml version="1.0"?><plist><dict><key>TeamIdentifier</key><array>' +
        '<string>ABCDE12345</string></array><key>application-identifier</key>' +
        '<string>ABCDE12345.com.github.everlastingcrown.calorietracker</string></dict></plist>'
    );
    const profile = path.join(root, 'profile.mobileprovision');
    run('openssl', [
      'cms',
      '-sign',
      '-binary',
      '-in',
      profilePlist,
      '-signer',
      signingCertificate,
      '-inkey',
      privateKey,
      '-passin',
      `pass:${password}`,
      '-outform',
      'DER',
      '-nodetach',
      '-out',
      profile,
    ]);

    const apiKey = path.join(root, 'AuthKey_TEST.p8');
    run('openssl', [
      'genpkey',
      '-algorithm',
      'EC',
      '-pkeyopt',
      'ec_paramgen_curve:P-256',
      '-out',
      apiKey,
    ]);

    run(
      'bash',
      [
        packageScript,
        '--private-key',
        privateKey,
        '--certificate',
        certificate,
        '--profile',
        profile,
        '--api-key',
        apiKey,
        '--team-id',
        'ABCDE12345',
        '--bundle-id',
        'com.github.everlastingcrown.calorietracker',
        '--output-dir',
        output,
      ],
      { env }
    );

    const encodedP12 = fs.readFileSync(
      path.join(output, 'IOS_SIGNING_CERTIFICATE_BASE64.txt'),
      'utf8'
    );
    const encodedProfile = fs.readFileSync(
      path.join(output, 'IOS_PROVISIONING_PROFILE_BASE64.txt'),
      'utf8'
    );
    const encodedApiKey = fs.readFileSync(
      path.join(output, 'APP_STORE_CONNECT_API_KEY_BASE64.txt'),
      'utf8'
    );
    expect(Buffer.from(encodedProfile, 'base64')).toEqual(fs.readFileSync(profile));
    expect(Buffer.from(encodedApiKey, 'base64')).toEqual(fs.readFileSync(apiKey));

    const p12 = path.join(root, 'decoded.p12');
    fs.writeFileSync(p12, Buffer.from(encodedP12, 'base64'));
    const p12Diagnostics = runWithDiagnostics('openssl', [
      'pkcs12',
      '-legacy',
      '-in',
      p12,
      '-passin',
      `pass:${password}`,
      '-info',
      '-noout',
    ]);
    expect(p12Diagnostics).toContain('MAC: sha1');
    expect(p12Diagnostics).toContain('pbeWithSHA1And3-KeyTripleDES-CBC');
    expect(p12Diagnostics).not.toContain('MAC: sha256');
    expect(p12Diagnostics).not.toContain('PBES2');
  });
});
