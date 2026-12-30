import { ListTodo } from "lucide-react";
import { TodoBoard } from "@/components/todos/TodoBoard";
import { TodoReminderBanner } from "@/components/todos/TodoReminderBanner";

/** My to-do list (Dec 18 2026): one per login, private to its owner; admins can open anyone's. */
export default function TodosPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-1">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><ListTodo className="h-6 w-6 text-sky-300" />My to-do list</h1>
        <p className="mt-1 text-sm text-white/55">Your own list. Unticked items carry over to the next day; suggestions from NewLight's AI are highlighted. Only you (and NewLight's admins) can see it.</p>
      </div>
      <TodoReminderBanner />
      <TodoBoard />
    </div>
  );
}
