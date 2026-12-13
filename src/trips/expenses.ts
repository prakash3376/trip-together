export type Debt = { fromId: string; toId: string; amountPaise: number };

export type Ledger = {
  trip: { name: string; budgetPaise: number; timeZone: string };
  totalPaise: number;
  members: { id: string; name: string; spentPaise: number }[];
  expenses: {
    id: string; description: string; amountPaise: number; date: string; payerId: string;
    shares: { memberId: string; amountPaise: number }[];
  }[];
  balances: Debt[];
  repayments: (Debt & { id: string; recordedAt: string })[];
};
