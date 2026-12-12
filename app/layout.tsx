import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { product } from '../lib/product';
import './globals.css';

export const metadata: Metadata = {
  title: product.workspaceName,
  description: 'Private hiring operations for VerveSchool.',
  robots: {index:false,follow:false},
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
