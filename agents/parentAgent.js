// Parent Agent: Sales Manager (Team Lead Orchestrator)
// Supports 7 orchestration patterns, auto-parses project directives,
// and synthesizes decisions across all 4 Company Databases.

window.SalesRelayAgents = window.SalesRelayAgents || {};

window.SalesRelayAgents.ParentSalesManager = {
  name: 'Parent (Sales Manager)',

  decomposeDirective(text, metrics, employees) {
    const lower = text.toLowerCase();
    const hasPriceCut = /price|discount|cut|cheaper|competitor/.test(lower);
    const hasUrgency = /sprint|end-of-quarter|urgent|crisis|emergency|closing|renewal|quick|fast/.test(lower);

    let scenarioType = 'general';
    if (/churn|retention|cancel|at-risk|renew/.test(lower)) scenarioType = 'churn';
    else if (/conver|funnel|not converting|drop-off|stalled lead/.test(lower)) scenarioType = 'conversion';
    else if (/expand|expansion|new market|enter|territory/.test(lower)) scenarioType = 'expansion';
    else if (/overload|burnout|rebalance|capacity/.test(lower)) scenarioType = 'overload';
    else if (/quarterly|target crisis|revenue gap/.test(lower)) scenarioType = 'quarterly';

    const industry = /health|clinic|med/.test(lower)
      ? 'Healthcare'
      : /fin|bank|insur/.test(lower)
        ? 'FinTech'
        : /retail|ecom|commerce/.test(lower)
          ? 'Retail & E-Commerce'
          : /ai|cloud|saas|tech/.test(lower)
            ? 'Enterprise AI & SaaS'
            : 'B2B Commercial';

    const mentionedEmployees = [];
    const roster = employees.map((emp) => {
      const copy = { ...emp, isMentioned: false };
      const firstName = emp.name.split(/\s+/)[0].toLowerCase();
      const fullName = emp.name.toLowerCase();

      if (lower.includes(fullName) || (firstName.length >= 3 && lower.includes(firstName))) {
        copy.isMentioned = true;
        mentionedEmployees.push(emp.name);

        if (new RegExp(`${firstName}[^.]{0,35}(leave|pto|off|unavailable)`).test(lower)) {
          copy.baseLoad = 100;
          copy.status = 'On Leave / Unavailable';
        } else if (new RegExp(`${firstName}[^.]{0,35}(overload|capacity|burnout)`).test(lower)) {
          copy.baseLoad = Math.max(copy.baseLoad, 88);
          copy.status = 'Near capacity';
        }
      }
      return copy;
    });

    return {
      text,
      leads: metrics.leads,
      dealValue: metrics.dealValue,
      highPriorityPct: metrics.highPriorityPct,
      conversionTarget: metrics.conversionTarget,
      region: metrics.region,
      scenarioType,
      industry,
      hasPriceCut,
      hasUrgency,
      mentionedEmployees,
      roster,
    };
  },

  synthesizePlan(ctx, pattern, marketRes, distRes, trackRes) {
    const topRep = [...distRes.allocations].sort((a, b) => b.assigned - a.assigned)[0];
    const pipeline = (ctx.leads * ctx.dealValue).toLocaleString();
    const consensusAvg = Math.round(((marketRes.score + distRes.score + trackRes.score) / 3) * 100);

    let extra = '';
    if (pattern === 'consensus') {
      extra = `Consensus Score: ${consensusAvg}% agreement across all 3 child agents. `;
    } else if (pattern === 'hierarchical') {
      extra = `Hierarchical Delegation: Parent delegated sub-coordination to Child 2 Lead before final sign-off. `;
    } else if (pattern === 'conditional') {
      extra = `Conditional Routing: Triggered only the relevant child agents for "${ctx.scenarioType}" conditions. `;
    } else if (pattern === 'event') {
      extra = `Event-Driven Trigger: Threshold breach (${ctx.scenarioType}) automatically fired remediation agents. `;
    }

    return (
      `${extra}Sales Manager coordinated ${ctx.leads} leads ($${pipeline} pipeline, ${ctx.highPriorityPct}% high-priority, ${ctx.conversionTarget}% target) in ${ctx.region}. ` +
      `${marketRes.bullets[0]} ` +
      `Top allocation: ${topRep?.name || 'Team'} (${topRep?.assigned || 0} leads). ` +
      (trackRes.conflictDetected
        ? `Conflict Resolved: Overloaded reps were capped and work rebalanced across available capacity.`
        : `All SLA and capacity checks passed.`)
    );
  },

  async callGroq(apiKey, agentRole, instruction, ctx, onFallback) {
    if (!apiKey) return null;
    const model = window.SALESRELAY_CONFIG?.GROQ_MODEL || 'llama-3.3-70b-versatile';
    try {
      const dbSummary = ctx.roster.map((r) => `${r.name} (${r.role}, ${r.region}, load:${r.baseLoad}%)`).join('; ');
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 260,
          messages: [
            {
              role: 'system',
              content: `You are ${agentRole} in a Sales Manager multi-agent system. Respond concisely in 2-3 short plain-text bullet points.`,
            },
            {
              role: 'user',
              content: `Directive: "${ctx.text}"\nMetrics: ${ctx.leads} leads, $${ctx.dealValue} avg deal, ${ctx.highPriorityPct}% high priority, ${ctx.conversionTarget}% conversion target, Region: ${ctx.region}.\nEmployees: ${dbSummary}\nInstruction: ${instruction}`,
            },
          ],
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content?.trim() || null;
    } catch (err) {
      if (onFallback) onFallback(agentRole, err.message);
      return null;
    }
  },
};
