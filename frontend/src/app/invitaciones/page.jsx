import InvitacionPage from "@/src/features/invitaciones/InvitacionPage";

export const metadata = {
  title: "Invitación al gimnasio",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <InvitacionPage />;
}
