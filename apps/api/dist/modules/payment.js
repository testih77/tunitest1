export class MockPaymentProvider {
    async confirmPayment(input) {
        const providerRef = `mock_${input.donationId.slice(0, 8)}_${Date.now()}`;
        return { providerRef, status: "CONFIRMED" };
    }
}
export const paymentProvider = new MockPaymentProvider();
