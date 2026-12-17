import axe from 'axe-core';

/** WCAG 2.0/2.1/2.2 A and AA rule sets. Automated rules cover only part of WCAG. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export interface AxeViolationSummary {
  id: string;
  impact: string | null | undefined;
  help: string;
  nodes: string[];
}

/**
 * Runs axe against a rendered subtree. `color-contrast` is disabled because
 * jsdom has no layout/paint; contrast is covered by the Playwright axe run.
 */
export async function runAxe(container: Element): Promise<AxeViolationSummary[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: WCAG_TAGS },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.html),
  }));
}
