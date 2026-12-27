// Prints a Markdown summary of the jobs in a CI run. Reads the jobs from stdin,
// one JSON object per line, as returned by the GitHub API.
import { readFileSync } from 'fs';

const jobs = readFileSync(0, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  // Jobs from the reusable workflows are named like `packages / nestjs-zod`
  .filter(({ name }) => name.includes(' / '));

const e2e = [];
const others = [];
for (const job of jobs) {
  const match = /^e2e \/ zod (.+), nest (.+)$/.exec(job.name);
  if (match) {
    e2e.push({ ...job, zod: match[1], nest: match[2] });
  } else {
    others.push(job);
  }
}

const lines = ['## CI results', ''];

if (e2e.length) {
  const zodVersions = sortVersions(e2e.map(({ zod }) => zod));
  const nestVersions = sortVersions(e2e.map(({ nest }) => nest));
  lines.push(
    '### E2E',
    '',
    row(['', ...nestVersions.map((nest) => `nest ${nest}`)]),
    row(['---', ...nestVersions.map(() => '---')]),
    ...zodVersions.map((zod) =>
      row([
        `zod ${zod}`,
        ...nestVersions.map((nest) => {
          const job = e2e.find((job) => job.zod === zod && job.nest === nest);
          return job ? link(job, icon(job)) : '';
        }),
      ]),
    ),
    '',
  );
}

if (others.length) {
  others.sort((a, b) => a.name.localeCompare(b.name));
  lines.push(
    '### Packages',
    '',
    row(['Package', 'Result']),
    row(['---', '---']),
    ...others.map((job) =>
      row([
        job.name,
        link(job, `${icon(job)} ${job.conclusion ?? job.status}`),
      ]),
    ),
    '',
  );
}

const failed = jobs.filter(({ conclusion }) => conclusion !== 'success');
if (failed.length) {
  failed.sort((a, b) => a.name.localeCompare(b.name));
  lines.push(
    '### Failures',
    '',
    ...failed.map((job) => {
      const step = job.steps?.find(
        ({ conclusion }) => conclusion === 'failure',
      );
      const reason = step ? `failed at "${step.name}"` : job.conclusion;
      return `- ${link(job, job.name)} ${reason ?? job.status}`;
    }),
    '',
  );
}

console.log(lines.join('\n'));

function row(cells) {
  return `| ${cells.join(' | ')} |`;
}

function link({ html_url }, text) {
  return `[${text}](${html_url})`;
}

function icon({ conclusion }) {
  if (conclusion === 'success') return '✅';
  if (conclusion === 'failure') return '❌';
  return '⚪';
}

// Oldest first, with `latest` at the end
function sortVersions(versions) {
  return [...new Set(versions)].sort(
    (a, b) =>
      (a === 'latest') - (b === 'latest') ||
      a.localeCompare(b, 'en', { numeric: true }),
  );
}
