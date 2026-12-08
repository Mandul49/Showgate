import { useState } from "react";
import { Trash2, UserCog, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getToken } from "@/lib/auth";

type Staff = { id: string; email: string };

export function CheckinStaffButton({ eventId, title }: { eventId: string; title: string }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const headers = () => ({ Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" });
  const base = `/api/events/${eventId}/checkin-staff`;

  async function load() {
    setOpen(true);
    try {
      const res = await fetch(base, { headers: headers() });
      if (res.ok) setStaff((await res.json()).staff);
    } catch {}
  }

  async function add() {
    const e = email.trim();
    if (!e) return;
    setBusy(true);
    try {
      const res = await fetch(base, { method: "POST", headers: headers(), body: JSON.stringify({ email: e }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message);
      setStaff((s) => [...s, json.staff]);
      setEmail("");
      toast({ title: "Check-in manager added", description: `We emailed ${json.staff.email}.` });
    } catch (err: any) {
      toast({ title: "Could not add check-in manager", description: err.message, variant: "destructive" });
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`${base}/${id}`, { method: "DELETE", headers: headers() });
      if (!res.ok) throw new Error((await res.json()).message);
      setStaff((s) => s.filter((x) => x.id !== id));
    } catch (err: any) {
      toast({ title: "Could not remove", description: err.message, variant: "destructive" });
    } finally { setBusy(false); }
  }

  return (
    <>
      <button onClick={load} title="Check-in managers"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold transition-colors hover:border-amber-400/50 text-zinc-400 hover:text-amber-400">
        <UserCog className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Check-in Managers</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-1">
              <h3 className="text-white font-bold flex items-center gap-2"><UserCog className="w-4 h-4 text-amber-400" /> Check-in managers</h3>
              <button onClick={() => setOpen(false)} className="text-zinc-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-zinc-500 text-xs mb-4">{title}. They can only open this event's check-in page, nothing else.</p>
            <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2 mb-4">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="manager@email.com" autoFocus
                className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/50" />
              <button type="submit" disabled={busy || !email.trim()}
                className="px-3 py-2 rounded-lg bg-amber-400 text-black text-sm font-semibold disabled:opacity-50">Add</button>
            </form>
            {staff.length === 0 ? (
              <p className="text-zinc-600 text-sm text-center py-3">No check-in managers yet.</p>
            ) : (
              <ul className="space-y-2 max-h-64 overflow-y-auto">
                {staff.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2">
                    <span className="flex-1 min-w-0 truncate text-sm text-white">{s.email}</span>
                    <button disabled={busy} onClick={() => remove(s.id)} title="Remove" className="text-zinc-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
