import { Geist, Geist_Mono, Inter } from 'next/font/google';
import './globals.css';
import VercelAnalytics from "@/lib/analytics/VercelAnalytics";
import { Toaster } from 'sonner';
import Script from 'next/script';
import { ClerkProvider, GoogleOneTap } from "@clerk/nextjs";
import { PostHogProvider } from '@/lib/analytics/PostHogProvider';
import Providers from './providers';
import OnboardingGate from "./OnboardingGate";
import FeedbackBanner from './FeedbackBanner';
import SafeGoogleTap from './safeGoogleTap'
import PostHogIdentify from "@/lib/analytics/PostHogIdentify";

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const clerkAppearance = {
  variables: {
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
    fontFamilyButtons: "var(--font-geist-sans), system-ui, sans-serif",
    fontSize: "0.9rem",
  },
  userProfile: {
    elements: {
      cardBox: { width: "720px", maxWidth: "95vw", height: "520px", maxHeight: "90vh" },
    },
  },
};

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

export const metadata = {
  title: 'Pedu Rentals',
  description: 'Lets find your future home',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.hugeicons.com/font/hgi-stroke-rounded.css"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "Pedu Rentals",
              url: "https://www.pedurentals.com",
              logo: "https://www.pedurentals.com/logo2.png",
            }),
          }}
        />
      </head>
      <body
        data-scroll-behavior="smooth"
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} antialiased`}>
        <PostHogProvider>
          <ClerkProvider appearance={clerkAppearance}>
            <SafeGoogleTap />
            <VercelAnalytics />
            <PostHogIdentify />
            <Toaster position="top-right" duration={4000} richColors />
            <main>
              <Providers>
                {children}
                <OnboardingGate />
              </Providers>
            </main>

            <Script
              src="https://tally.so/widgets/embed.js"
              strategy="lazyOnload"
            />
          </ClerkProvider>
        </PostHogProvider>
      </body>
    </html>
  );
}
