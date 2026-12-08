import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { UserCheck, LogOut } from "lucide-react";
import { authHeaders, isAuthenticated, signOut } from "@/lib/auth";

type Ev = { id: string; slug: string | null; title: string; date: string; location: string };

export default function Staff() {
  const [, navigate] = useLocation();
  useEffect(() => { if (!isAuthenticated()) navigate("/login"); }, []);
  const { data, isLoading, isError } = useQuery<{ events: Ev[] }>({
    queryKey: ["/api/checkin/my-events"],
    queryFn: async () => {
      const res = await fetch("/api/checkin/my-events", { headers: authHeaders() });
      if (!res.ok) throw new Error("Could not load events");
      return res.json();
    },
  });

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="border-b border-zinc-800 bg-zinc-900">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="flex items-center gap-2 text-white font-semibold text-sm"><UserCheck className="w-4 h-4 text-amber-400" /> Check-in</span>
          <button onClick={() => signOut()} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-300 text-sm"><LogOut className="w-4 h-4" /> Log out</button>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-3">
        <h1 className="text-2xl font-black text-white">Your events</h1>
        {isLoading && <p className="text-zinc-500 text-sm">Loading…</p>}
        {isError && <p className="text-red-400 text-sm">Could not load your events.</p>}
        {data && data.events.length === 0 && <p className="text-zinc-600 text-sm">You haven't been assigned to any events yet.</p>}
        <ul className="space-y-2">
          {data?.events.map((e) => (
            <li key={e.id}>
              <a href={`/analytics/${e.slug || e.id}/checkin`}
                className="block rounded-xl border border-zinc-800 bg-zinc-900 hover:border-amber-400/40 px-4 py-3">
                <p className="font-semibold text-white">{e.title}</p>
                <p className="text-xs text-zinc-500 mt-0.5">{e.date} · {e.location}</p>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
