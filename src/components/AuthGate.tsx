import type { ReactNode } from "react";

import { AUTH_REQUIRED } from "@/lib/supabase/access";

/**
 * 登录门的占位，现在没有挂到 App 上。
 * 启用步骤见 src/lib/supabase/access.ts。不要在这里做公开注册。
 */
export function AuthGate({ children }: { children: ReactNode }) {
  if (!AUTH_REQUIRED) return children;
  return (
    <div className="grid min-h-dvh place-items-center bg-[#e8eef2] px-6">
      <p className="max-w-md text-center text-sm leading-6 text-[#1c3144]">
        Sign-in is not connected. Set AUTH_REQUIRED back to false, or connect Supabase email and password sign-in in AuthGate. An administrator creates accounts. Do not add public sign-up.
      </p>
    </div>
  );
}
