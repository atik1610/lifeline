import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Lifeline — Give blood. Keep someone’s story going.', description: 'A thoughtful way to find blood donors and support urgent requests.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" data-theme="light"><body>{children}</body></html>; }
