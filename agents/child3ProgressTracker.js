// Child Agent 3: Progress & Update Tracker
// Monitors employee capacity, stalled deals, churn follow-up urgency, and conversion gaps.

window.SalesPulseAgents = window.SalesPulseAgents || {};

window.SalesPulseAgents.ProgressTracker = {
  name: 'Child 3 (Progress & Update Tracker)',

  track(ctx, allocations, dbs) {
    const alerts = [];
    let conflictDetected = false;

    if (ctx.mentionedEmployees.length > 0) {
      alerts.push(`Tracking requested employees: ${ctx.mentionedEmployees.join(', ')}.`);
    }

    allocations.forEach((a) => {
      if (a.newLoad >= 88 && a.assigned > 0) {
        conflictDetected = true;
        alerts.push(`Overload Risk: ${a.name} projected at ${a.newLoad}% capacity.`);
      }
    });

    const totalStalled = ctx.roster.reduce((s, r) => s + r.stalledDeals, 0);
    if (totalStalled > 0) {
      alerts.push(`${totalStalled} stalled deals flagged for manager unblock.`);
    }

    const highChurn = (dbs.customers || []).filter((c) => /high|critical/i.test(c.churnRisk));
    if (ctx.scenarioType === 'churn' || highChurn.length > 0) {
      alerts.push(`${highChurn.length} customer accounts need urgent retention follow-ups.`);
    }

    const stalledLeads = (dbs.leads || []).filter((l) => l.stalledReason && !/none/i.test(l.stalledReason));
    if (ctx.scenarioType === 'conversion' || stalledLeads.length > 0) {
      alerts.push(`${stalledLeads.length} leads in Lead DB flagged for conversion drop-off.`);
    }

    return {
      conflictDetected,
      summary: conflictDetected
        ? 'Capacity conflict flagged! Escalating to Sales Manager.'
        : 'All tracked updates & SLAs within healthy thresholds.',
      alerts,
      score: conflictDetected ? 0.6 : 0.9,
    };
  },
};
