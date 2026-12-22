"use client";

import PosApp from "@/components/pos/PosApp";
import { ErrorScreen, LoadingScreen, NoAccessScreen, PinScreen } from "@/components/pos/AuthScreens";
import { usePosAuth } from "@/lib/pos/auth";

export default function BanHangPage() {
  const { state } = usePosAuth();

  switch (state.status) {
    case "loading":
      return <LoadingScreen />;
    case "signed-out":
      return <PinScreen />;
    case "no-access":
      return <NoAccessScreen uid={state.uid} email={state.email} />;
    case "error":
      return <ErrorScreen message={state.message} />;
    case "ready":
      return <PosApp staffName={state.name} />;
  }
}
