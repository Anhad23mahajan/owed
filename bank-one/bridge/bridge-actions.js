import { registerActions as registerReads } from '../site-actions.js';

export function registerActions(actions) {
  registerReads({
    register(action) {
      actions.register({
        ...action,
        availability: 'bridge',
        callerOrigins: ['https://owed-desk.pages.dev']
      });
    }
  });
}
