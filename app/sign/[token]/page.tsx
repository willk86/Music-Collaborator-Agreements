import { Suspense } from "react";
import SigningPageClient from "./SigningPageClient";

export default function SigningPage() {
  return (
    <Suspense
      fallback={
        <main style={{ padding: 40 }}>
          Loading signing page...
        </main>
      }
    >
      <SigningPageClient />
    </Suspense>
  );
}
