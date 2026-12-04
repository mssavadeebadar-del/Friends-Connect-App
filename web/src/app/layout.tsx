import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'New Friends App — Random Audio Connect, Events & Celebrity Calls',
  description:
    'Connect with random friends over audio, discover nearby events, and make Premium Audio & Video calls with Celebrities.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
