export function buildReadmePreviewPayload(owner, repo, content) {
  return { owner, repo, action: 'upsert_readme', content };
}
