const fs = require('node:fs');
const path = require('node:path');
const { buildCandidateMetadata, sha256File } = require('./release/releaseCommon');

const AAB_GLOB = 'app-release.aab';
const MAPPING_RELATIVE_PATH = path.join(
  'android',
  'app',
  'build',
  'outputs',
  'mapping',
  'release',
  'mapping.txt'
);

function readJson(projectRoot, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), 'utf8'));
}

function isR8Enabled(projectRoot) {
  const appConfig = readJson(projectRoot, 'app.json');
  const plugins = appConfig.expo?.plugins ?? [];
  const buildProperties = plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
  );
  return buildProperties?.[1]?.android?.enableMinifyInReleaseBuilds === true;
}

function sha256(filePath) {
  return sha256File(filePath);
}

function findReleaseAab(projectRoot) {
  const buildDir = path.join(projectRoot, 'android', 'app', 'build');
  if (!fs.existsSync(buildDir)) {
    return null;
  }
  const matches = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name === AAB_GLOB) {
        matches.push(fullPath);
      }
    }
  };
  walk(buildDir);
  matches.sort();
  return matches[0] ?? null;
}

function collectCandidateArtifacts({ projectRoot = process.cwd(), checkOnly = false } = {}) {
  const aabPath = findReleaseAab(projectRoot);
  if (!aabPath) {
    throw new Error('No release AAB was produced.');
  }

  const r8Enabled = isR8Enabled(projectRoot);
  const mappingPath = path.join(projectRoot, MAPPING_RELATIVE_PATH);
  const mappingExists = fs.existsSync(mappingPath);

  if (r8Enabled && !mappingExists) {
    throw new Error(
      `R8 is enabled but the release mapping is missing at ${MAPPING_RELATIVE_PATH}.`
    );
  }

  if (checkOnly) {
    return { aabPath, aabSha256: null, mappingSha256: null, mappingPath, r8Enabled };
  }

  const aabSha256 = sha256(aabPath);
  const mappingSha256 = mappingExists ? sha256(mappingPath) : null;

  return { aabPath, aabSha256, mappingSha256, mappingPath, r8Enabled };
}

function writeCandidateMetadata({ projectRoot = process.cwd() } = {}) {
  const candidate = collectCandidateArtifacts({ projectRoot });
  const identity = buildCandidateMetadata({
    artifactPath: candidate.aabPath,
    platform: 'android',
    version: process.env.VERSION,
    buildNumber: process.env.VERSION_CODE,
    commitSha: process.env.SOURCE_SHA || process.env.GITHUB_SHA,
  });
  const candidateJson = {
    ...identity,
    commit: identity.commitSha,
    aabSha256: identity.sha256,
    mappingSha256: candidate.mappingSha256,
    version: identity.version,
    versionCode: Number(identity.buildNumber),
    workflowRun: process.env.GITHUB_RUN_ID,
    workflowUrl: `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
  };
  fs.writeFileSync(
    path.join(projectRoot, 'android-candidate.json'),
    `${JSON.stringify(candidateJson, null, 2)}\n`
  );
  return candidate;
}

if (require.main === module) {
  const checkOnly = process.argv.includes('--check-only');
  try {
    const candidate = collectCandidateArtifacts({ checkOnly });

    if (checkOnly) {
      process.stdout.write(`R8 mapping check passed for ${candidate.aabPath}\n`);
    } else {
      writeCandidateMetadata();
      process.stdout.write(`AAB_PATH=${candidate.aabPath}\n`);
      process.stdout.write(`AAB_SHA256=${candidate.aabSha256}\n`);
      process.stdout.write(`MAPPING_PATH=${candidate.mappingPath}\n`);
      process.stdout.write(`MAPPING_SHA256=${candidate.mappingSha256 ?? ''}\n`);
    }
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { collectCandidateArtifacts, isR8Enabled, findReleaseAab, writeCandidateMetadata };
