import { redirect } from "next/navigation";

/** The old hub: its cards are now the navigation of the summary. */
export default function Page() {
  redirect("/");
}
