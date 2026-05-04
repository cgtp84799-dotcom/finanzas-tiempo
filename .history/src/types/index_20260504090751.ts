export type TransactionType = "expense" | "income";
export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type EventType = "event" | "meeting" | "work_block" | "personal" | "reminder";

export type MemoryCategory =
  | "identity"
  | "financial"
  | "preferences"
  | "goals"
  | "context"
  | "relationships"
  | "faith";

export type MemorySource = "extracted" | "user_set" | "inferred";

export type AllocationType = "tithe" | "needs" | "wants" | "savings" | "custom";
export type TitheBase = "gross" | "net";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  currency: string;
  monthly_salary: number;
  timezone: string;
  budget_rule_id: string | null;
  tithe_enabled: boolean;
  tithe_percentage: number;
  tithe_base: TitheBase;
  church_name: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  monthly_budget: number;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  description: string | null;
  notes: string | null;
  date: string;
  is_recurring: boolean;
  recurring_frequency: string | null;
  source: string;
  created_at: string;
  category?: Category | null;
}

export interface Goal {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  icon: string;
  color: string;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  tags: string[];
  source: string;
  completed_at: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  type: EventType;
  color: string;
  is_all_day: boolean;
  source: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  conversation_id: string | null;
  role: "user" | "assistant" | "system";
  content: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  summary: string | null;
  last_message_at: string;
  message_count: number;
  is_archived: boolean;
  created_at: string;
}

export interface UserMemory {
  id: string;
  user_id: string;
  category: MemoryCategory;
  fact: string;
  source: MemorySource;
  confidence: number;
  is_pinned: boolean;
  last_used_at: string;
  created_at: string;
  updated_at: string;
}

export interface BudgetAllocation {
  key: string;
  label: string;
  percent: number;
  color: string;
  icon: string;
  type: AllocationType;
  categories?: string[];
}

export interface BudgetRule {
  id: string;
  user_id: string;
  name: string;
  is_active: boolean;
  allocations: BudgetAllocation[];
  created_at: string;
  updated_at: string;
}

export interface TithePayment {
  id: string;
  user_id: string;
  month: string;
  due_amount: number;
  paid_amount: number;
  paid_to: string | null;
  payment_date: string | null;
  notes: string | null;
  is_complete: boolean;
  created_at: string;
  updated_at: string;
}
