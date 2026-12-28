import { redirect } from "next/navigation";
import { INVITE_URL } from "@/lib/links";

export default function InvitePage() {
  redirect(INVITE_URL);
}
