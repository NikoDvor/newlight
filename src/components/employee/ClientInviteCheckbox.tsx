import { Checkbox } from "@/components/ui/checkbox";

/**
 * "Send the client the confirmation and reminders" on the forms where a salesman adds a meeting by hand.
 * ON (default): the client gets the meeting texts + emails (confirmation, reminders, Zoom link 2 hours before).
 * OFF: the Zoom link is still created and emailed to the salesman, the client hears nothing.
 * Saved on the meeting as metadata.notify_client.
 */
export default function ClientInviteCheckbox({ checked, onChange, disabled, hint, id = "client-zoom-invite" }: {
  checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string; id?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : "cursor-pointer"}`}>
        <Checkbox id={id} checked={checked && !disabled} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} />
        <span>Send the client the confirmation and reminders</span>
      </label>
      <p className="text-[11px] text-muted-foreground pl-6">
        {hint || (checked
          ? "They get a text and email now, reminders before the meeting, and the Zoom link 2 hours before. You get the link by email too."
          : "A Zoom link is still made and emailed to you. The client gets no texts or emails about this meeting.")}
      </p>
    </div>
  );
}
