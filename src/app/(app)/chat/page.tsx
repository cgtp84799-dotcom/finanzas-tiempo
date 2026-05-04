import { ChatInterface } from "@/components/chat/ChatInterface";
import { createClient } from "@/lib/supabase/server";

interface PageProps {
  searchParams: { c?: string };
}

export default async function ChatPage({ searchParams }: PageProps) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Buscar conversación activa o la pasada por query param
  let conversationId = searchParams.c;

  if (!conversationId) {
    const { data: lastConv } = await supabase
      .from("conversations")
      .select("id, last_message_at")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lastConv) {
      const hoursAgo =
        (Date.now() - new Date(lastConv.last_message_at).getTime()) / 3600000;
      if (hoursAgo < 24) {
        conversationId = lastConv.id;
      }
    }
  }

  // Cargar últimos mensajes (solo de la conversación activa, máx 50 para UI)
  let history: Array<{ id: string; role: string; content: string; created_at: string }> = [];
  if (conversationId) {
    const { data } = await supabase
      .from("chat_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", conversationId)
      .in("role", ["user", "assistant"])
      .order("created_at", { ascending: true })
      .limit(50);
    history = data || [];
  }

  // Lista de conversaciones recientes para el sidebar
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, title, last_message_at, message_count")
    .eq("user_id", user.id)
    .eq("is_archived", false)
    .order("last_message_at", { ascending: false })
    .limit(20);

  return (
    <div className="-my-6 md:-my-10 -mx-4 md:-mx-8 h-[calc(100vh-3.5rem-4rem)] md:h-[calc(100vh-2.5rem)]">
      <ChatInterface
        initialMessages={history}
        initialConversationId={conversationId || null}
        conversations={conversations || []}
      />
    </div>
  );
}
