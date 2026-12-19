import type { Metadata } from "next";
import LoginScreen from "@/features/auth/login";

export const metadata: Metadata = { title: "Sign in · Jubeline" };

export default function LoginPage() {
  return <LoginScreen />;
}
