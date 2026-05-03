import { ChatInterface } from "@/components/chat/ChatInterface";
import { createClient } from "@/lib/supabase/server";

export default async function ChatPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: history } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(40);

  return (
    <div className="-my-6 md:-my-10 -mx-4 md:-mx-8 h-[calc(100vh-3.5rem-4rem)] md:h-[calc(100vh-2.5rem)]">
      <ChatInterface initialMessages={history || []} />
    </div>
  );
}
