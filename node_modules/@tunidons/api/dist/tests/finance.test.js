import { describe, expect, it } from "vitest";
import { calculateAvailableBalance, calculateCommission, computeGoalPercent } from "../utils/finance.js";
describe("finance utilities", () => {
    it("calculates 3 percent commission with 3 decimals", () => {
        expect(calculateCommission(1000)).toBe(30);
        expect(calculateCommission(10.555)).toBe(0.317);
    });
    it("computes available balance", () => {
        expect(calculateAvailableBalance({
            confirmedDonations: 5000,
            approvedExpenses: 1200,
            commission: 150
        })).toBe(3650);
    });
    it("computes goal percentage", () => {
        expect(computeGoalPercent(2500, 10000)).toBe(25);
    });
});
