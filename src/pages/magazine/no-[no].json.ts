/** /magazine/no-2.json: what one issue of the magazine on /archive/ contains (see src/lib/magazine.ts). */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getIssues, type Issue } from '../../lib/issues';
import { issueData } from '../../lib/magazine';

export const getStaticPaths = (async () => {
  const all = await getIssues();
  return all.map((issue) => ({ params: { no: String(issue.no) }, props: { issue, all } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { issue, all } = props as { issue: Issue; all: Issue[] };
  return new Response(JSON.stringify(await issueData(issue, all)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
