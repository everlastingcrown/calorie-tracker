const { execFileSync } = require('node:child_process');
const path = require('node:path');

function inspectExpoIosBuildOnlyContract(help) {
  return {
    supportsDevice: /(?:^|\s)--device(?:\s|\[|<)/m.test(help),
    supportsOutput: /(?:^|\s)--output(?:\s|\[|<)/m.test(help),
  };
}

function readInstalledContract() {
  const expoPackagePath = require.resolve('expo/package.json');
  const expoRoot = path.dirname(expoPackagePath);
  const expoCliPackagePath = require.resolve('@expo/cli/package.json', { paths: [expoRoot] });
  const expoCliPath = require.resolve('expo/bin/cli');
  const help = execFileSync(process.execPath, [expoCliPath, 'run:ios', '--help'], {
    encoding: 'utf8',
  });

  return {
    ...inspectExpoIosBuildOnlyContract(help),
    expoVersion: require(expoPackagePath).version,
    cliVersion: require(expoCliPackagePath).version,
  };
}

if (require.main === module) {
  const contract = readInstalledContract();
  const missing = [];
  if (!contract.supportsDevice) missing.push('--device generic');
  if (!contract.supportsOutput) missing.push('--output');

  if (missing.length > 0) {
    console.error(
      `Expo ${contract.expoVersion} (@expo/cli ${contract.cliVersion}) cannot use the approved iOS build-only command; missing CLI contract: ${missing.join(', ')}.`
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Expo ${contract.expoVersion} (@expo/cli ${contract.cliVersion}) exposes --device and --output.`
    );
  }
}

module.exports = { inspectExpoIosBuildOnlyContract, readInstalledContract };
