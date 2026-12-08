import type { Express } from "express";
import bcrypt from "bcryptjs";
import crypto, { randomUUID } from "crypto";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { requireAuth, isAdminUser, type AuthRequest } from "./auth";
import { storage } from "./storage";
import { db } from "./db";
import { checkinStaff, events, users } from "@shared/schema";
import { sendCheckinStaffInviteEmail } from "./email";

export function registerCheckinStaffRoutes(app: Express) {
  // Only the event owner (or an admin) manages staff; staff cannot add staff.
  async function authorizeOwner(req: AuthRequest, res: any) {
    const id = String(req.params.eventId);
    const event = (await storage.getEventBySlug(id)) ?? (await storage.getEventById(id));
    if (!event) { res.status(404).json({ message: "Event not found" }); return null; }
    const organizer = await storage.getOrganizerByUserId(req.userId!);
    if (!isAdminUser(req.userRole) && (!organizer || organizer.id !== event.organizerId)) {
      res.status(403).json({ message: "Access denied" }); return null;
    }
    return event;
  }

  app.get("/api/events/:eventId/checkin-staff", requireAuth, async (req: AuthRequest, res) => {
    try {
      const event = await authorizeOwner(req, res);
      if (!event) return res;
      const rows = await db.select({ id: checkinStaff.id, userId: checkinStaff.userId, email: users.email, createdAt: checkinStaff.createdAt })
        .from(checkinStaff).innerJoin(users, eq(users.id, checkinStaff.userId))
        .where(eq(checkinStaff.eventId, event.id));
      return res.json({ staff: rows });
    } catch (err: any) { return res.status(500).json({ message: err.message }); }
  });

  app.post("/api/events/:eventId/checkin-staff", requireAuth, async (req: AuthRequest, res) => {
    try {
      const event = await authorizeOwner(req, res);
      if (!event) return res;
      const parsed = z.object({ email: z.string().email("Enter a valid email address") }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
      const email = parsed.data.email.toLowerCase();

      let target = await storage.getUserByEmail(email);
      const created = !target;
      if (!target) {
        // New account limited to check-in; the emailed link lets them set a password.
        const stubHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
        target = await storage.createUser(email, stubHash, "checkin_manager", "free");
        await storage.markEmailVerified(target.id);
      }
      if (target.suspended) return res.status(400).json({ message: "That account is suspended" });

      const [existing] = await db.select({ id: checkinStaff.id }).from(checkinStaff)
        .where(and(eq(checkinStaff.eventId, event.id), eq(checkinStaff.userId, target.id)));
      if (existing) return res.status(409).json({ message: "Already a check-in manager for this event" });

      const row = { id: randomUUID(), eventId: event.id, userId: target.id, addedBy: req.userId! };
      await db.insert(checkinStaff).values(row);

      const base = process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;
      let url = `${base}/login`;
      if (created) {
        const token = crypto.randomBytes(32).toString("hex");
        await storage.setPasswordResetToken(target.id, token, new Date(Date.now() + 48 * 60 * 60 * 1000));
        url = `${base}/reset-password?token=${token}`;
      }
      const inviter = await storage.getUserById(req.userId!);
      sendCheckinStaffInviteEmail({
        to: email, eventTitle: event.title, invitedBy: inviter?.email ?? "The organiser", url, setPassword: created,
      }).catch((e) => console.error("[checkin-staff] invite email failed:", e.message));

      return res.status(201).json({ staff: { id: row.id, userId: target.id, email } });
    } catch (err: any) { return res.status(500).json({ message: err.message }); }
  });

  app.delete("/api/events/:eventId/checkin-staff/:staffId", requireAuth, async (req: AuthRequest, res) => {
    try {
      const event = await authorizeOwner(req, res);
      if (!event) return res;
      await db.delete(checkinStaff).where(and(eq(checkinStaff.id, req.params.staffId), eq(checkinStaff.eventId, event.id)));
      return res.json({ ok: true });
    } catch (err: any) { return res.status(500).json({ message: err.message }); }
  });

  // Events the logged-in user can check guests in for (powers the /staff landing page)
  app.get("/api/checkin/my-events", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db.select({ eventId: checkinStaff.eventId }).from(checkinStaff).where(eq(checkinStaff.userId, req.userId!));
      if (!rows.length) return res.json({ events: [] });
      const list = await db.select({ id: events.id, slug: events.slug, title: events.title, date: events.date, location: events.location })
        .from(events).where(inArray(events.id, rows.map((r) => r.eventId)));
      return res.json({ events: list });
    } catch (err: any) { return res.status(500).json({ message: err.message }); }
  });
}
