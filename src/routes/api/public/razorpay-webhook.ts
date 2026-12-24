import { createFileRoute } from '@tanstack/react-router';

// Razorpay calls this address itself when a payment succeeds, even if the buyer closed the page.
// Its signature is checked before any payment state is changed.
export const Route = createFileRoute('/api/public/razorpay-webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { webhookFlow, paymentEnv, makePaymentDb } = await import('@/lib/payments.server');
        let env;
        try { env = paymentEnv(); } catch { return new Response('Payments are not configured', { status: 500 }); }
        const rawBody = await request.text();
        const signature = request.headers.get('x-razorpay-signature') ?? '';
        try {
          const result = await webhookFlow(await makePaymentDb(), env, rawBody, signature);
          return new Response(result.body, { status: result.status });
        } catch (cause) {
          console.error('[Payments] webhook failed', cause instanceof Error ? cause.message : cause);
          return new Response('Try again', { status: 500 });
        }
      },
    },
  },
});
