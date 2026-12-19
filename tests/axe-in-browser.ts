// For the local Vite preview only. Do not bundle this test library in production.
import axe from 'axe-core';
export async function runAccessibilityReview() {
  const result = await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  });
  return {
    passes: result.passes.length,
    incomplete: result.incomplete.map((x) => ({
      id: x.id,
      nodes: x.nodes.map((v) => v.target).slice(0, 12),
      reason: x.nodes[0]?.failureSummary,
    })),
    violations: result.violations.map((v) => ({
      id: v.id,
      reason: v.help,
      nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 8),
      example: v.nodes[0]?.failureSummary,
    })),
  };
}
