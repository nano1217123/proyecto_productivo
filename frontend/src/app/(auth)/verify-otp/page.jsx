"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import VerifyOtpPage from "@/src/features/auth/views/VerifyOtpPage";

function VerifyOtpContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  return <VerifyOtpPage email={email} gym={searchParams.get("gym")} conInvitacion={searchParams.get("invitacion") === "1"} />;
}

export default function VerifyOtpRoute() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center p-6 bg-[#171817]"><p className="text-sm text-[#a9afa7]">Cargando...</p></div>}>
      <VerifyOtpContent />
    </Suspense>
  );
}
