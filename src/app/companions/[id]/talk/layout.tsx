import type { ReactNode } from "react";

// FREE-CHAT (#519): the free chat has the look of R1-C, so it uses the session skin, as /rest does.
export default function FreeChatLayout({ children }: { children: ReactNode }) {
  return <div className="try-shell skin-opp">{children}</div>;
}
