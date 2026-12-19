import type { Metadata } from "next";
import { BrandMark } from "@/components/shell/BrandMark";
import { MfaVerifyForm } from "@/components/auth/MfaVerifyForm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Zwei-Faktor-Bestätigung",
};

export default function MfaVerifyPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>TOTP-Bestätigung</CardTitle>
            <CardDescription>
              Gib den aktuellen 6-stelligen Code aus deiner Authenticator-App
              ein.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MfaVerifyForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
