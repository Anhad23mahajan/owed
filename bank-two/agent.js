import { Engine } from './runtime/engine.js';
import { isPlaceholderModel, normalizeModelName } from './runtime/model.js';
import { bank, lookup } from './records.js';

// Build a fresh engine for each lookup. No profiles in cookies or browser storage.
export function modelOptions(config, router) {
  if (!config) return {};
  const url = new URL(config.url);
  // Match hostnames, including the fully qualified form and alternate ports.
  const hostname = address => new URL(address).hostname.replace(/\.$/, '');
  const disallowed = [
    location.origin,
    'https://owed-desk.pages.dev',
    'https://owed-bank-one.pages.dev',
    'https://owed-bank-two.pages.dev',
    router.base_url
  ];
  const model = normalizeModelName(config.model);
  const key = config.key.trim();
  if (url.protocol !== 'https:' || disallowed.some(address => hostname(address) === hostname(url)) ||
      url.search || url.hash || url.username || url.password ||
      isPlaceholderModel(model) || !key || key === 'demo' || model.includes(key) ||
      url.href.includes(key) || /\s/.test(key)) {
    throw new Error('Invalid model settings.');
  }
  return { routerOverride: url.href.replace(/\/$/, ''), modelOverride: model, byokKey: key };
}

export async function verifyStatement(selected, config, router, signal) {
  const options = modelOptions(config, router);
  const engine = new Engine({ originUrl: location.origin, ...options });
  engine.onConsent = async () => 'decline';
  const seen = new Set();
  let limited = false;
  engine.trace.addEventListener('event', ({ detail }) => {
    if (detail.kind === 'sly_data_written') seen.add(detail.action);
    if (detail.httpStatus === 429) limited = true;
  });
  try {
    signal?.throwIfAborted();
    const { manifest, network } = await engine.loadTop();
    signal?.throwIfAborted();
    const { llm } = engine.top;
    // Do not send a visitor credential if the engine switched the endpoint.
    if (network.name !== bank.network || network.findFrontMan() !== bank.assistant ||
        manifest.llm_router.base_url !== router.base_url ||
        Boolean(manifest.llm_router.publisher_funded) !== Boolean(router.publisher_funded) ||
        llm.baseUrl !== (options.routerOverride || router.base_url) ||
        (config && (llm.mock || llm.publisherFunded)) ||
        (!config && !llm.mock && !llm.publisherFunded)) {
      throw new Error('Unexpected model or network.');
    }
    // Bound streamed model calls as well as the runtime's normal agent budget.
    const timeout = AbortSignal.timeout(75_000);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const chat = llm.chat.bind(llm);
    llm.chat = request => {
      deadline.throwIfAborted();
      return chat({ ...request, signal: deadline });
    };
    const slyData = Object.fromEntries(selected.map(s => [s.kind + '_ref', s.ref]));
    const result = await engine.runTurn('Read both selected sample records.', { slyData });
    deadline.throwIfAborted();
    // The model's prose is never a receipt. Verify both private reads against this page.
    const now = new Date();
    if (!bank.sections.every(({ action, kind }) => {
      const record = lookup(kind, slyData[kind + '_ref'], now);
      return record && seen.has(action) &&
        JSON.stringify(result.slyData?.[kind + '_record']) === JSON.stringify(record);
    })) throw new Error('Incomplete lookup.');
    return { success: true };
  } catch (error) {
    // Upstream errors may contain private provider information. Never render them.
    return { success: false, limited: limited || error?.status === 429 };
  } finally {
    engine.resetHistory();
  }
}
