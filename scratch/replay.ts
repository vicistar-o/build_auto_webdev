import { readFileSync } from 'node:fs';
import { runScopingTurn } from '../worker/services/openrouter';

const key = readFileSync('.dev.vars', 'utf8')
  .split(/\r?\n/)
  .find((l) => l.startsWith('OPENROUTER_API_KEY='))!
  .split('=')
  .slice(1)
  .join('=')
  .trim()
  .replace(/^["']|["']$/g, '');

const inputs = [
  'I need a special app, that will work offline for my school in which we can have past waec ,NECO and UTME and we can still run our CBT offline.',
  'They have their individual system and school also has her own computer lab. Yes exactly what I want, but we will have already questions and answers for waec, Neco and UTME.',
  'Students will use school-issued scratch PINs, no online payment',
  "I don't have a name yet",
];

(async () => {
  const config: any = { scoping_model: 'openai/gpt-oss-20b', ai_mode: 'hybrid' };
  let history: any[] = [];
  let spec: any = {};
  let readiness = 25;
  const latencies: number[] = [];

  for (let i = 0; i < inputs.length; i++) {
    const t0 = performance.now();
    const r: any = await runScopingTurn({
      apiKey: key,
      config,
      projectType: 'mobile_app',
      history,
      userMessage: inputs[i],
      prevSpec: spec,
      prevReadiness: readiness,
      visitorCountry: 'NG',
    });
    const elapsedMs = Math.round(performance.now() - t0);
    latencies.push(elapsedMs);

    console.log(
      `T${i + 1} USER: ${inputs[i]}\n` +
        `   AI: ${r.replies.join(' | ')}\n` +
        `   latency=${elapsedMs}ms (${(elapsedMs / 1000).toFixed(2)}s) chips=${JSON.stringify(r.suggestedReplies)} ready%=${r.readinessPercent} ready=${r.isReadyForPreview} engine=${r.engineSource} name="${r.extractedSpec.businessName}" ind="${r.extractedSpec.industry}" plt="${r.extractedSpec.platforms}"\n` +
        `   pillars=${JSON.stringify(r.extractedSpec.scopingPillars)} src=${r.extractedSpec.scopingSource} modules=${JSON.stringify(r.extractedSpec.keyModules)}\n`
    );

    history.push(
      { role: 'user', content: inputs[i] },
      { role: 'assistant', content: r.replies.join('\n\n') }
    );
    spec = r.extractedSpec;
    readiness = r.readinessPercent;
  }

  const totalMs = latencies.reduce((a, b) => a + b, 0);
  const avgMs = Math.round(totalMs / Math.max(1, latencies.length));
  const minMs = Math.min(...latencies);
  const maxMs = Math.max(...latencies);
  console.log(
    `SUMMARY: turns=${latencies.length} total=${totalMs}ms (${(totalMs / 1000).toFixed(2)}s) avg=${avgMs}ms (${(avgMs / 1000).toFixed(2)}s) min=${minMs}ms max=${maxMs}ms`
  );
})();
