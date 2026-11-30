import RequireSession from "@/src/features/auth/components/RequireSession";
import "@/src/features/dashboard/views/dashboard-navigation.css";
import AdminLayout from "@/src/features/admin/workspace/AdminLayout";
import "@/src/features/admin/workspace/admin.css";

export const metadata = { robots: { index: false, follow: false } };

export default function DashboardLayout({ children }) {
  return <RequireSession><AdminLayout>{children}</AdminLayout></RequireSession>;
}
