import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppNav } from "@/components/AppNav";
import { OnboardingModal } from "@/components/onboarding/OnboardingModal";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, monthly_salary, onboarding_completed")
    .eq("id", user.id)
    .single();

  const needsOnboarding = profile && !profile.onboarding_completed;

  return (
    <>
      <AppNav
        user={{
          email: profile?.email || user.email,
          name: profile?.full_name || null,
        }}
      />
      <main className="md:pl-60">
        <div className="px-4 md:px-8 py-6 md:py-10 pb-24 md:pb-10 min-h-screen">
          {children}
        </div>
      </main>
      {needsOnboarding && (
        <OnboardingModal
          initialName={profile?.full_name || ""}
          initialSalary={Number(profile?.monthly_salary) || 0}
        />
      )}
    </>
  );
}
