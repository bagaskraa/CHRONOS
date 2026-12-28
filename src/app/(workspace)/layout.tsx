import { Chlono } from "./_chlono/chlono";
import { Workspace } from "./_ui/workspace";
import "./workspace.css";

export const metadata = { title: { default: "Ruang usaha · Chronos", template: "%s · Chronos" } };

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <div className="desk"><Workspace><Chlono>{children}</Chlono></Workspace></div>;
}
