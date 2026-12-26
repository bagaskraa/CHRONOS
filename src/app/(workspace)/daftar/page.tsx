import { Auth } from "../_ui/auth";
import { Shell } from "../_ui/shell";

export const metadata = { title: "Daftar" };

export default function Page() {
  return <Shell><Auth signup /></Shell>;
}
