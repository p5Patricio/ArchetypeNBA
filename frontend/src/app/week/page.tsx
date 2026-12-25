import { Suspense } from "react";
import { Games } from "@/components/betting/Games";

export default function Page() {
  // The filters are read from the address, which only exists in the browser.
  return (
    <Suspense>
      <Games />
    </Suspense>
  );
}
