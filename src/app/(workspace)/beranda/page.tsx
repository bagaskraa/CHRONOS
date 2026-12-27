import { Shell } from "../_ui/shell";
import { Home } from "./home";

export const metadata = { title: "Beranda" };

export default function Page() {
  return <Shell><Home /></Shell>;
}
