// Fictional fixtures. The page and every action resolve from the same Indian calendar day.
export const bank = {
  customer: 'Asha Rao',
  network: 'demo_bank_two',
  assistant: 'bank_two_assistant',
  sections: [
    {
      kind: 'loan', action: 'get_loan_papers_status', title: 'Property papers',
      samples: {
        'LOAN-3001': 'Bank delay',
        'LOAN-3002': 'Lost papers',
        'LOAN-3003': 'Cause unknown'
      },
      status: r => r.papers_returned_on ? 'Returned' : 'Awaiting return',
      // Responsibility is a scenario assumption, kept separate from the bank record.
      rows: (r, ref) => [
        ['Loan type', 'Home loan'],
        ['Repaid in full', dateLabel(r.repaid_on)],
        ['Papers returned', dateLabel(r.papers_returned_on)],
        ['Lost or damaged', r.papers_lost_or_damaged ? 'Yes' : 'No'],
        ['Compensation paid', inr(r.compensation_paid_inr)]
      ]
    },
    {
      kind: 'report', action: 'get_credit_complaint_status', title: 'Credit report',
      samples: {'CR-4001': 'Correction requested'},
      status: r => r.resolved_on ? 'Resolved' : 'Unresolved',
      rows: r => [
        ['Case type', 'Correction'],
        ['Filed on', dateLabel(r.filed_on)],
        ['Resolved on', dateLabel(r.resolved_on)],
        ['Compensation paid', inr(r.compensation_paid_inr)]
      ]
    }
  ]
};

function fixture(kind, ref, ago) {
  if (kind === 'loan') {
    return {
      repaid_on: ago(40),
      papers_returned_on: null,
      papers_lost_or_damaged: ref === 'LOAN-3002',
      compensation_paid_inr: 0
    };
  }
  return {
    filed_on: ago(45),
    resolved_on: null,
    compensation_paid_inr: 0
  };
}

function inr(value) {
  return '₹' + value.toLocaleString('en-IN');
}

export function dateLabel(iso) {
  if (!iso) return 'Pending';
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
}

export function indianDay(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata'
  }).formatToParts(now);
  return ['year', 'month', 'day'].map(type => date.find(p => p.type === type).value).join('-');
}

export function lookup(kind, ref, now = new Date()) {
  const section = bank.sections.find(s => s.kind === kind);
  if (!section || typeof ref !== 'string' || !Object.hasOwn(section.samples, ref)) return null;
  const midnight = Date.parse(indianDay(now) + 'T00:00:00Z');
  const ago = n => new Date(midnight - n * 86_400_000).toISOString().slice(0, 10);
  return fixture(kind, ref, ago);
}
