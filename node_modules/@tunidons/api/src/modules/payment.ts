export type PaymentProviderResult = {
  providerRef: string;
  status: "CONFIRMED" | "FAILED";
};

export interface PaymentProvider {
  confirmPayment(input: {
    donationId: string;
    amount: number;
    currency: "TND";
  }): Promise<PaymentProviderResult>;
}

export class MockPaymentProvider implements PaymentProvider {
  async confirmPayment(input: { donationId: string; amount: number; currency: "TND" }) {
    const providerRef = `mock_${input.donationId.slice(0, 8)}_${Date.now()}`;
    return { providerRef, status: "CONFIRMED" as const };
  }
}

export const paymentProvider: PaymentProvider = new MockPaymentProvider();
