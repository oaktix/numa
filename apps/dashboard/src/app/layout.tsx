import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { SmoothScrollProvider } from '@/components/SmoothScrollProvider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Numa — Multi-Number WhatsApp Messaging Infrastructure',
  description:
    'Centralized, multi-number WhatsApp Linked Devices gateway with a unified REST API, durable queues, and signed webhooks.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <SmoothScrollProvider>{children}</SmoothScrollProvider>
      </body>
    </html>
  );
}
