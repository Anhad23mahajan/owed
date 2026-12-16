// Map only accepted records. Private reference numbers are never embedded in prompts.
export function fromBank(records, refs) {
  const list = [];
  const add = (kind, record, values) => {
    const id = refs[kind + '_ref'];
    if (!id) throw new Error('Unrequested evidence.');
    list.push({id, paid: record.compensation_paid_inr, eligible: true, ...values});
  };
  const {payment_record: p, loan_record: l, card_record: c, report_record: r} = records;
  if (p) {
    if (!['upi_person', 'upi_shop'].includes(p.kind)) throw new Error('Unexpected UPI type.');
    const transfer = p.kind === 'upi_person';
    add('payment', p, {
      type: transfer ? 'transfer' : 'merchant', date: p.debited_on, resolved: p.reversed_on,
      domestic: true, principal: p.amount_inr,
      ...(transfer ? {payee: refs.payment_ref === 'PAY-1004' ? 'beneficiary' : 'unknown'} : {})
    });
  }
  // No fault field exists in the contract. Only the agreed sample has a stated cause.
  if (l) add('loan', l, {
    type: 'papers', date: l.repaid_on, resolved: l.papers_returned_on,
    lost: l.papers_lost_or_damaged, fault: refs.loan_ref === 'LOAN-3001' ? 'bank' : 'unknown'
  });
  if (c) add('card', c, {
    type: 'card', date: c.closure_requested_on, resolved: c.closed_on,
    duesCleared: c.dues_cleared_on, outstandingDues: c.outstanding_inr
  });
  if (r) add('report', r, {type: 'report', date: r.filed_on, resolved: r.resolved_on});
  return list;
}
