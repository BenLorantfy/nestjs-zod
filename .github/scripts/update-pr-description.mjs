// Adds the CI summary to the description of a pull request, replacing the
// summary from an earlier run.
import { readFileSync } from 'fs';

const START = '<!-- ci-summary:start -->';
const END = '<!-- ci-summary:end -->';
const SECTION = new RegExp(`${START}[\\s\\S]*?${END}`);

const { GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN, PR_NUMBER, HEAD_SHA } =
  process.env;
const url = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/pulls/${PR_NUMBER}`;
const summary = readFileSync(process.argv[2], 'utf8').trim();
const section = `${START}\n${summary}\n${END}`;

async function request(options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GH_TOKEN}`,
      ...options.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${await response.text()}`);
  }
  return response.json();
}

const pr = await request();

if (pr.state !== 'open' || pr.head.sha !== HEAD_SHA) {
  console.log('Skipping, since the pull request is closed or has new commits');
} else {
  const body = pr.body ?? '';
  const newBody = SECTION.test(body)
    ? body.replace(SECTION, () => section)
    : [body.trimEnd(), section].filter(Boolean).join('\n\n');

  if (newBody !== body) {
    await request({
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: newBody }),
    });
  }
}
