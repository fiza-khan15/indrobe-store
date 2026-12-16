import { createFileRoute } from '@tanstack/react-router';
import { SignInPage } from '@/components/account-auth';
export const Route = createFileRoute('/auth')({ head: () => ({ meta: [{ title: 'Sign in | Indrobe' }, { name: 'description', content: 'Sign in to save and view your Indrobe profile.' }, { property: 'og:title', content: 'Sign in | Indrobe' }, { property: 'og:description', content: 'Sign in to save and view your Indrobe profile.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: SignInPage });
