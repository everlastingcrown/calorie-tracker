const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { describe, expect, it } = require('@jest/globals');
function workflow(name) {
  return yaml.load(fs.readFileSync(path.join(process.cwd(), '.github/workflows', name), 'utf8'));
}
describe.each(['android', 'ios'])('%s hotfix workflow invariants', (platform) => {
  const creation = workflow(`create-${platform}-release.yml`);
  const candidate = workflow(`release-${platform}.yml`);
  it('defaults to preview and keeps normal and hotfix publication separate', () => {
    expect(creation.on.workflow_dispatch.inputs.dry_run.default).toBe(true);
    expect(creation.on.workflow_dispatch.inputs.mode.default).toBe('normal');
    const hotfix = creation.jobs['create-release'].steps.find(
      (s) => s.name === 'Preview or publish isolated hotfix'
    );
    expect(hotfix.if).toBe("inputs.mode == 'hotfix'");
    expect(hotfix.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(hotfix.env.RELEASE_TAG_TOKEN).toBe(
      '${{ !inputs.dry_run && secrets.' + platform.toUpperCase() + "_RELEASE_TOKEN || '' }}"
    );
    const steps = creation.jobs['create-release'].steps;
    const validation = steps.find((s) => s.name === 'Validate release token');
    expect(validation.if).toBe('inputs.dry_run == false');
    expect(steps.indexOf(validation)).toBeLessThan(steps.indexOf(hotfix));
    expect(hotfix.env.EXPECTED_SOURCE_SHA).toBe('${{ inputs.expected_source_sha }}');
    expect(creation.permissions.actions).toBe('write');
    expect(candidate.on.workflow_dispatch.inputs.action.default).toBe('validate');
  });
  it('uses the immutable source checkout for every app verification and build job', () => {
    for (const name of ['verify', 'dry-build', 'build-and-upload']) {
      const job = candidate.jobs[name];
      expect(job.defaults.run['working-directory']).toBe('source');
      const checkouts = job.steps.filter((s) => s.uses === 'actions/checkout@v7');
      expect(checkouts.map((s) => s.with.ref)).toEqual([
        '${{ needs.resolve.outputs.orchestration_sha }}',
        '${{ needs.resolve.outputs.source_sha }}',
      ]);
      expect(checkouts[1].with.path).toBe('source');
      expect(job.steps.some((s) => s.run?.includes('checkReleaseSourceCompatibility.js'))).toBe(
        true
      );
      if (name !== 'verify')
        expect(job.env.SOURCE_SHA).toBe('${{ needs.resolve.outputs.source_sha }}');
    }
  });
  it('binds tag validation, metadata and archive reuse to the same source', () => {
    const resolve = candidate.jobs.resolve;
    expect(resolve.outputs.source_sha).toBe('${{ steps.source.outputs.source_sha }}');
    expect(resolve.steps.find((s) => s.id === 'source').run).toContain('resolveReleaseSource.js');
    const build = candidate.jobs['build-and-upload'];
    expect(build.env.BASE_TAG).toBe('${{ needs.resolve.outputs.base_tag }}');
    if (platform === 'ios') {
      const cache = build.steps.find((s) => s.id === 'restore-ios-archive');
      expect(cache.with.key).toContain('needs.resolve.outputs.source_sha');
      expect(cache.with.key).toContain('needs.resolve.outputs.orchestration_sha');
      expect(cache.with.key).toContain('steps.archive-cache-compatibility.outputs.value');
      expect(cache.with.key).toContain('source/package-lock.json');
    }
  });
});
