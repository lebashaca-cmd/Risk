import { redirect } from "next/navigation";
import { SUPPORT_URL } from "@/lib/links";

export default function SupportPage() {
  redirect(SUPPORT_URL);
}
