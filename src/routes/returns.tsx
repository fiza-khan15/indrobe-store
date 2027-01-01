import { createFileRoute } from '@tanstack/react-router';
import { ReturnsPage } from '@/components/policy-pages';
export const Route = createFileRoute('/returns')({ head: () => ({ meta: [{ title: 'Returns and refunds | Indrobe' }, { name: 'description', content: 'Returns and refunds for buying and selling on Indrobe.' }] }), component: ReturnsPage });
