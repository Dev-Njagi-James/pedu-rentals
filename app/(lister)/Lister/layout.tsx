import { Suspense } from "react";
import Navbar from "@/app/(user)/navigation/nav.jsx";
import Footer from "@/app/(user)/navigation/footer.jsx";
import WelcomeBanner from "./components/WelcomeMessage";
import { Providers } from "@/components/RefreshProvider";

export default function ListerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Providers>
      <Suspense fallback={null}>
        <Navbar />
      </Suspense>
      {children}
      {/*<WelcomeBanner /> */}
      <Footer />
    </Providers>
  );
}
