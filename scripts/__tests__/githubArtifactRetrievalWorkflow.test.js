const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

describe('GitHub artifact retrieval workflow', () => {
  const workflow = fs.readFileSync(
    path.join(process.cwd(), '.github/workflows/e2e-maestro.yml'),
    'utf8'
  );

  it('uses the shared throttle for every custom GitHub Actions API request', () => {
    expect(workflow).toContain('GithubArtifactThrottle');
    expect(workflow.match(/await githubArtifactRequest/g)).toHaveLength(4);
    expect(workflow).not.toContain('github.paginate');
  });

  it('bounds lookup pages and keeps the artifact download single-fetch', () => {
    expect(workflow).toContain('per_page: 20');
    expect(workflow).toContain('per_page: 100');
    expect(workflow.match(/actions\/download-artifact/g)).toHaveLength(1);
  });
});
