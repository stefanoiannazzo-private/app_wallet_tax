import Stripe from 'stripe';

export type StripeClient = Stripe;

export function createStripe(secretKey: string | undefined): Stripe | null {
  return secretKey ? new Stripe(secretKey) : null;
}
