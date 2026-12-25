import { Suspense } from "react";
import { Bets } from "@/components/betting/Bets";

export default function Page() {
  return (
    <Suspense>
      <Bets />
    </Suspense>
  );
}
