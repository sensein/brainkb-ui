/**
 * Prometheus metrics for BrainKB's monitoring (sensein/monitor-braibkb-services): the Node.js
 * process behind the website (CPU, memory, heap, event-loop lag, garbage collection), from
 * prom-client's default metrics, prefixed `brainkb_ui_`.
 *
 * No login: deployments keep it off the public internet. The sandbox's load balancer answers 404
 * for /api/metrics; only the monitoring server reaches the UI's port directly.
 * METRICS_ENABLED=false turns it off.
 */
import { Registry, collectDefaultMetrics } from 'prom-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// One registry per process, kept across hot reloads and route re-evaluations.
const globalForMetrics = globalThis as unknown as { brainkbMetricsRegistry?: Registry };

function registry(): Registry {
    if (!globalForMetrics.brainkbMetricsRegistry) {
        const r = new Registry();
        collectDefaultMetrics({ register: r, prefix: 'brainkb_ui_' });
        globalForMetrics.brainkbMetricsRegistry = r;
    }
    return globalForMetrics.brainkbMetricsRegistry;
}

export async function GET() {
    if (['0', 'false', 'no', 'off'].includes((process.env.METRICS_ENABLED ?? 'true').trim().toLowerCase())) {
        return new Response('Not found', { status: 404 });
    }
    const r = registry();
    return new Response(await r.metrics(), {
        headers: { 'Content-Type': r.contentType, 'Cache-Control': 'no-store' },
    });
}
