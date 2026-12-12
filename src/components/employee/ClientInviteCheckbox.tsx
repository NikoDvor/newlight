import { Checkbox } from "@/components/ui/checkbox";

/**
 * "Email the client a Zoom invite" on the forms where a salesman adds a meeting by hand.
 * ON (default): the client gets the confirmation email with the Zoom link and a calendar file.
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
        <span>Email the client a Zoom invite</span>
      </label>
      <p className="text-[11px] text-muted-foreground pl-6">
        {hint || (checked
          ? "They get the confirmation, the Zoom link and reminders. You get the link by email too."
          : "A Zoom link is still made and emailed to you. The client is not emailed.")}
      </p>
    </div>
  );
}
