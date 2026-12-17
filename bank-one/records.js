// Fictional fixtures. The page and every action resolve from the same Indian calendar day.
export const bank = {
  customer: 'Asha Rao',
  network: 'demo_bank_one',
  assistant: 'bank_one_assistant',
  sections: [
    {
      kind: 'payment', action: 'get_payment_status', title: 'UPI payment',
      samples: {
        'PAY-1001': 'Shop payment',
        'PAY-1002': 'Late reversal',
        'PAY-1003': 'Partly compensated',
        'PAY-1004': 'Money sent to you'
      },
      // PAY-1004 is money another person sent to the customer, so it reads from the receiver's side.
      status: r => r.reversed_on ? 'Reversed' : r.kind === 'upi_person' ? 'Not yet credited' : 'Awaiting reversal',
      rows: r => [
        ['Payment type', r.kind === 'upi_person' ? 'From a person, to you' : 'To a shop'],
        [r.kind === 'upi_person' ? 'Amount sent to you' : 'Amount debited', inr(r.amount_inr)],
        [r.kind === 'upi_person' ? 'Sent on' : 'Debited on', dateLabel(r.debited_on)],
        [r.kind === 'upi_person' ? 'Credited or returned on' : 'Reversed on', dateLabel(r.reversed_on)],
        ['Compensation paid', inr(r.compensation_paid_inr)]
      ]
    },
    {
      kind: 'card', action: 'get_card_status', title: 'Credit card closure',
      samples: {'CARD-2001': 'Closure requested'},
      status: r => r.closed_on ? 'Closed' : 'Still open',
      rows: r => [
        ['Closure requested', dateLabel(r.closure_requested_on)],
        ['Dues cleared', dateLabel(r.dues_cleared_on)],
        ['Outstanding', inr(r.outstanding_inr)],
        ['Closed on', dateLabel(r.closed_on)],
        ['Compensation paid', inr(r.compensation_paid_inr)]
      ]
    }
  ]
};

function fixture(kind, ref, ago) {
  if (kind === 'payment') {
    const person = ref === 'PAY-1004';
    return {
      kind: person ? 'upi_person' : 'upi_shop',
      amount_inr: person ? 600 : 1200,
      debited_on: ago(person ? 2 : 9),
      reversed_on: ref === 'PAY-1002' ? ago(2) : null,
      compensation_paid_inr: ref === 'PAY-1003' ? 100 : 0
    };
  }
  return {
    closure_requested_on: ago(30),
    dues_cleared_on: ago(30),
    closed_on: null,
    outstanding_inr: 0,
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
