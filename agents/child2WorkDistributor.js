// Child Agent 2: Work Distributor
// Allocates leads, high-priority deals, and churn follow-ups based on employee
// availability, expertise/skills, region match, and historical win rate.

window.SalesRelayAgents = window.SalesRelayAgents || {};

window.SalesRelayAgents.WorkDistributor = {
  name: 'Child 2 (Work Distributor)',

  distribute(ctx, dbs, rebalanceMode = false) {
    const highPriorityLeads = Math.round(ctx.leads * (ctx.highPriorityPct / 100));
    const standardLeads = Math.max(0, ctx.leads - highPriorityLeads);
    const atRiskCustomers = (dbs.customers || []).filter((c) => /high|critical/i.test(c.churnRisk) || c.healthScore < 65);

    const eligible = ctx.roster.map((rep) => {
      const isUnavailable = /leave|unavailable/i.test(rep.status) || rep.baseLoad >= 98;
      const isOverloaded = rep.baseLoad >= 80;
      const regionMatch = rep.region.toLowerCase() === ctx.region.toLowerCase() || rep.region === 'Global';
      const perf = (dbs.sales || []).find((s) => s.rep.toLowerCase() === rep.name.toLowerCase());
      const winBonus = perf && perf.winRate >= 28 ? 1.25 : 1.0;

      let weight = isUnavailable ? 0 : isOverloaded ? (rebalanceMode ? 0.05 : 0.2) : ((100 - rep.baseLoad) / 100) * winBonus;
      if (regionMatch && !isUnavailable) weight *= 1.2;
      if (rep.isMentioned && !isUnavailable && !isOverloaded) weight *= 1.3;
      return { ...rep, weight, isUnavailable, regionMatch };
    });

    const totalWeight = eligible.reduce((s, r) => s + r.weight, 0) || 1;
    let remHigh = highPriorityLeads;
    let remStd = standardLeads;

    const allocations = eligible.map((rep, idx) => {
      let hp = 0;
      let std = 0;
      if (rep.weight > 0) {
        const share = rep.weight / totalWeight;
        hp = idx === eligible.length - 1 ? remHigh : Math.min(remHigh, Math.round(share * highPriorityLeads));
        std = idx === eligible.length - 1 ? remStd : Math.min(remStd, Math.round(share * standardLeads));
        remHigh -= hp;
        remStd -= std;
      }

      const assigned = hp + std;
      const estValue = assigned * ctx.dealValue;
      const newLoad = rep.isUnavailable ? rep.baseLoad : Math.min(100, Math.round(rep.baseLoad + assigned * 0.32));

      let task = `${rep.region} • ${rep.skills}`;
      if (rep.isUnavailable) {
        task = `Unavailable (${rep.status}) — 0 leads assigned`;
      } else if (ctx.scenarioType === 'churn' && atRiskCustomers.length > 0) {
        const cust = atRiskCustomers[idx % atRiskCustomers.length];
        task = `Churn Follow-up: ${cust.name} ($${(cust.arr || 0).toLocaleString()} ARR) + ${assigned} leads`;
      } else if (ctx.scenarioType === 'conversion') {
        task = `Conversion Rescue: ${hp} high-priority + ${std} nurture leads`;
      } else if (rep.baseLoad >= 80 && rebalanceMode) {
        task = `Protected from overload: close ${rep.stalledDeals} stalled deals (${assigned} new leads)`;
      } else {
        task = `${hp} high-priority + ${std} standard leads (${rep.skills})`;
      }

      return {
        name: rep.name,
        role: rep.role,
        region: rep.region,
        assigned,
        highPriority: hp,
        standard: std,
        estValue,
        newLoad,
        task,
      };
    });

    if (remHigh + remStd > 0) {
      const best = allocations.find((a) => a.newLoad < 95) || allocations[0];
      if (best) {
        best.highPriority += remHigh;
        best.standard += remStd;
        best.assigned += remHigh + remStd;
        best.estValue = best.assigned * ctx.dealValue;
      }
    }

    return {
      summary: rebalanceMode
        ? `Rebalanced ${ctx.leads} leads across ${ctx.roster.length} reps.`
        : `Assigned ${ctx.leads} leads ($${(ctx.leads * ctx.dealValue).toLocaleString()} pipeline).`,
      allocations,
      score: allocations.some((a) => a.newLoad >= 90) ? 0.65 : 0.92,
    };
  },
};
