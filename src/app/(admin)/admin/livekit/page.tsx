import { redirect } from "next/navigation";

/** The voice is on the page « En direct », with the tables. */
export default function AdminLiveKitPage() {
  redirect("/admin/rooms");
}
