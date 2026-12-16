import { bank, lookup } from './records.js';

export function definition({ kind, action, title }) {
  const input = kind + '_ref';
  const output = kind + '_record';
  return {
    name: action,
    description: 'Check the selected ' + title.toLowerCase() +
      ' record. Use empty arguments. Reference and record travel privately.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    slyData: { reads: [input], writes: [output] },
    execute(_args, { slyData = {} } = {}) {
      const record = lookup(kind, slyData[input]);
      // Only these generic receipts can enter the model context.
      if (!record) return { found: false, summary: title + ' record unavailable or unselected.' };
      return {
        found: true,
        summary: title + ' record found.',
        sly_data: { [output]: record }
      };
    }
  };
}

export function registerActions(actions) {
  for (const section of bank.sections) actions.register(definition(section));
}
