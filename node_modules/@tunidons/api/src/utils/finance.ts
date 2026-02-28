export const PLATFORM_COMMISSION_RATE = 0.03;

export function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function calculateCommission(amount: number) {
  return round3(amount * PLATFORM_COMMISSION_RATE);
}

export function calculateAvailableBalance(input: {
  confirmedDonations: number;
  approvedExpenses: number;
  commission: number;
}) {
  return round3(input.confirmedDonations - input.approvedExpenses - input.commission);
}

export function computeGoalPercent(collected: number, goal: number) {
  if (goal <= 0) {
    return 0;
  }
  return round3((collected / goal) * 100);
}
