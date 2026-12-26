import { Suspense } from "react";
import { Props } from "@/components/betting/Props";

export default function Page() {
  // The filters are read from the address, which only exists in the browser.
  return (
    <Suspense>
      <Props />
    </Suspense>
  );
}
