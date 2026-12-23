// Child Agent 1: Market Trend & Funnel Analyst
// Analyzes market opportunities, customer churn signals, and lead conversion blockers
// using the Customer DB, Sales Performance DB, and Lead DB.

window.SalesPulseAgents = window.SalesPulseAgents || {};

window.SalesPulseAgents.MarketTrendAnalyst = {
  name: 'Child 1 (Market & Funnel Analyst)',

  analyze(ctx, dbs) {
    const pipelineValue = ctx.leads * ctx.dealValue;
    const expectedRevenue = Math.round(pipelineValue * (ctx.conversionTarget / 100));
    const atRiskCustomers = (dbs.customers || []).filter((c) => /high|critical/i.test(c.churnRisk) || c.healthScore < 65);
    const stalledLeads = (dbs.leads || []).filter((l) => l.stalledReason && !/none/i.test(l.stalledReason));

    const bullets = [];

    if (ctx.scenarioType === 'churn') {
      bullets.push(`Churn Alert: ${atRiskCustomers.length} accounts at high churn risk (e.g., ${atRiskCustomers[0]?.name || 'Key Accounts'}).`);
      bullets.push(`Retention Opportunity: Protect $${atRiskCustomers.reduce((s, c) => s + (c.arr || 0), 0).toLocaleString()} ARR via executive check-ins.`);
    } else if (ctx.scenarioType === 'conversion') {
      const reasons = [...new Set(stalledLeads.map((l) => l.stalledReason))].slice(0, 2).join(' & ') || 'slow follow-up & pricing objections';
      bullets.push(`Conversion Root Cause: Leads stalling due to ${reasons}.`);
      bullets.push(`Improvement Plan: Add 24h SLA auto-follow-up & ROI calculator to lift conversion toward ${ctx.conversionTarget}%.`);
    } else if (ctx.scenarioType === 'expansion') {
      bullets.push(`Market Expansion (${ctx.region}): High-growth ${ctx.industry} demand; projected pipeline $${pipelineValue.toLocaleString()}.`);
      bullets.push(`Opportunity Sizing: ${ctx.highPriorityPct}% high-priority leads can yield ~$${expectedRevenue.toLocaleString()} at ${ctx.conversionTarget}% conversion.`);
    } else {
      bullets.push(`Pipeline Sizing (${ctx.region}): ${ctx.leads} leads @ $${ctx.dealValue.toLocaleString()} avg = $${pipelineValue.toLocaleString()} total.`);
      bullets.push(`Target Revenue: $${expectedRevenue.toLocaleString()} at ${ctx.conversionTarget}% conversion (${ctx.highPriorityPct}% high-priority).`);
    }

    const avgWinRate = (dbs.sales || []).length
      ? Math.round(dbs.sales.reduce((s, r) => s + (r.winRate || 0), 0) / dbs.sales.length)
      : 22;
    bullets.push(`Historical Benchmark: Team avg win rate is ${avgWinRate}% across ${(dbs.sales || []).length} tracked performance records.`);

    return {
      summary: `Analyzed ${ctx.region} ${ctx.industry} ($${expectedRevenue.toLocaleString()} target).`,
      bullets,
      score: ctx.conversionTarget <= avgWinRate + 5 ? 0.9 : 0.72,
    };
  },
};
