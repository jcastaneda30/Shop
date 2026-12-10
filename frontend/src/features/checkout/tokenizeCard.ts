import type { CardFields } from '@/lib/cardValidation';

// FE-04 stub: task 05 replaces this with the real tokenization against the payment gateway.
// It receives the card fields, uses them only for the call, and never stores or logs them.
export async function tokenizeCard(card: CardFields): Promise<void> {
  void card;
}
