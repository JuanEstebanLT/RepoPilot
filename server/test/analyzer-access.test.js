import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRepository } from '../src/services/analyzerService.js';
import {
  assertRepositoryAccess, hasRepositoryWritePermission, mapRepository, repositoryCapabilities,
} from '../src/services/githubService.js';

function mockOctokit(permissions) {
  const repo = { id: 1, name: 'demo', full_name: 'owner/demo', owner: { login: 'owner' }, private: false, description: '', language: 'JavaScript', stargazers_count: 0, forks_count: 0, open_issues_count: 0, default_branch: 'main', updated_at: '', created_at: '', pushed_at: '', html_url: 'https://github.com/owner/demo', permissions };
  const octokit = { rest: {
    repos: {
      get: async () => ({ data: repo }), listLanguages: async () => ({ data: { JavaScript: 10 } }),
      listBranches: async () => ({ data: [] }), listCommits: async () => ({ data: [] }),
      getContent: async () => { throw Object.assign(new Error('Not Found'), { status: 404 }); },
      getReadme: async () => { throw Object.assign(new Error('Not Found'), { status: 404 }); },
    },
    search: { issuesAndPullRequests: async () => ({ data: { total_count: 0, items: [] } }) },
  } };
  return octokit;
}

test('analizador habilita escritura para repositorio con permiso push', async () => {
  const result = await analyzeRepository('owner', 'demo', mockOctokit({ pull: true, push: true }));
  assert.equal(result.mode, 'write');
  assert.equal(result.access.canWrite, true);
});

test('analizador acepta público externo en modo solo lectura', async () => {
  const result = await analyzeRepository('external', 'demo', mockOctokit(undefined));
  assert.equal(result.mode, 'read-only');
  assert.equal(result.access.canWrite, false);
});

test('backend bloquea escritura cuando GitHub no concede permisos', async () => {
  await assert.rejects(
    () => assertRepositoryAccess('external', 'demo', { write: true, octokit: mockOctokit({ pull: true, push: false }) }),
    (error) => error.status === 403 && error.code === 'WRITE_PERMISSION_REQUIRED'
  );
});

for (const permission of ['push', 'admin', 'maintain']) {
  test(`permiso ${permission} es consistente entre frontend y backend`, async () => {
    const permissions = { pull: true, push: false, admin: false, maintain: false, [permission]: true };
    const octokit = mockOctokit(permissions);
    const repository = (await octokit.rest.repos.get()).data;

    assert.equal(hasRepositoryWritePermission(permissions), true);
    assert.equal(repositoryCapabilities(repository).canWrite, true);
    assert.equal(mapRepository(repository).canWrite, true);
    await assert.doesNotReject(() => assertRepositoryAccess('owner', 'demo', { write: true, octokit }));
  });
}

test('permiso de lectura no habilita controles ni operaciones de escritura', async () => {
  const permissions = { pull: true, push: false, admin: false, maintain: false };
  const octokit = mockOctokit(permissions);
  const repository = (await octokit.rest.repos.get()).data;

  assert.equal(hasRepositoryWritePermission(permissions), false);
  assert.equal(repositoryCapabilities(repository).canWrite, false);
  assert.equal(repositoryCapabilities(repository).mode, 'read-only');
  assert.equal(mapRepository(repository).canWrite, false);
  await assert.rejects(
    () => assertRepositoryAccess('owner', 'demo', { write: true, octokit }),
    (error) => error.status === 403 && error.code === 'WRITE_PERMISSION_REQUIRED'
  );
});
