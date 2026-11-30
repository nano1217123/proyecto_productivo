"use client";

import { Suspense } from "react";
import AdminShell from "./AdminShell";

export default function AdminLayout({ children }) {
  return <Suspense fallback={null}><AdminShell workspace={(_, content) => content}>{children}</AdminShell></Suspense>;
}
