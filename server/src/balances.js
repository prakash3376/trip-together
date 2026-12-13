export function splitPaise(amountPaise, participantIds) {
  const orderedIds = [...participantIds].sort();
  const remainder = amountPaise % orderedIds.length;
  const base = (amountPaise - remainder) / orderedIds.length;
  return orderedIds.map((memberId, index) => ({ memberId, amountPaise: base + (index < remainder ? 1 : 0) }));
}

export function getBalances({ expenses, repayments }) {
  const pairs = new Map();

  function addDebt(fromId, toId, paise) {
    if (fromId === toId) return;
    const [first, second] = fromId < toId ? [fromId, toId] : [toId, fromId];
    const key = `${first}:${second}`;
    const previous = pairs.get(key) ?? 0;
    pairs.set(key, previous + (fromId === first ? paise : -paise));
  }

  for (const expense of expenses) {
    for (const share of expense.shares) addDebt(String(share.memberId), String(expense.payerId), share.amountPaise);
  }
  for (const repayment of repayments) {
    addDebt(String(repayment.toId), String(repayment.fromId), repayment.amountPaise);
  }

  const balances = [];
  for (const [key, signedAmount] of pairs) {
    if (signedAmount === 0) continue;
    const [first, second] = key.split(':');
    const [fromId, toId] = signedAmount > 0 ? [first, second] : [second, first];
    balances.push({ fromId, toId, amountPaise: Math.abs(signedAmount) });
  }
  return balances;
}

export function getSpending(expenses) {
  const byMember = new Map();
  let totalPaise = 0;
  for (const expense of expenses) {
    totalPaise += expense.amountPaise;
    for (const share of expense.shares) {
      const memberId = String(share.memberId);
      byMember.set(memberId, (byMember.get(memberId) ?? 0) + share.amountPaise);
    }
  }
  return { totalPaise, byMember };
}
