# REST & WebSocket API Contract

Base URL: `/api/v1`

## Auth & Onboarding
- `POST /auth/otp/send` — `{ phone, countryCode }` → sends OTP (dev mode returns mock hint).
- `POST /auth/otp/verify` — `{ phone, otp, role?, displayName? }` → verifies account, returns `{ accessToken, refreshToken, user }`.
- `POST /auth/staff/login` — `{ email, password }` → Super Admin / Customer Support login.
- `GET /auth/me` — returns authenticated user profile, active restrictions, and premium status.

## Random Friends (Audio-Only)
- `POST /calls/random/join` — joins waiting queue (or Socket.IO `random:join`).
- `POST /calls/random/leave` — leaves waiting queue (or Socket.IO `random:leave`).
- `POST /calls/random/:sessionId/end` — ends active random audio call.
- `POST /calls/report` — `{ targetUserId, sessionId?, reason }` — safety report + optional auto-block.

## Location-Based Events & Tickets (Normal Users & Organizations)
- `GET /events?lat=&lng=&radiusKm=50&city=&q=` — lists approved upcoming events sorted by proximity.
- `GET /events/:id` — event details and ticket tiers.
- `POST /events` *(Organization)* — creates a new event with coordinates (`latitude`, `longitude`) & ticket tiers.
- `PATCH /events/:id` *(Organization)* — updates own event.
- `GET /events/org/mine` *(Organization)* — lists organization's posted events & booking stats.
- `POST /events/:id/book` *(Normal User)* — books ticket tier atomically and issues `qrCodeToken`.
- `GET /bookings/mine` *(Normal User)* — lists booked tickets & QR passes.

## Celebrities, Media & Premium Audio/Video Calling
- `GET /celebrities?category=&onlineOnly=` — lists verified celebrities with media preview.
- `GET /celebrities/:id` — full celebrity profile, photos/videos, availability, and call options.
- `PUT /celebrities/profile` *(Celebrity)* — updates bio, category, availability (`ONLINE` | `BUSY` | `OFFLINE`), audio/video call toggles, and slot/serial pricing.
- `POST /celebrities/media` *(Celebrity)* — adds photo/video item (`PHOTO` | `VIDEO`, `mediaUrl`, `thumbnailUrl`, `caption`).
- `DELETE /celebrities/media/:mediaId` *(Celebrity)* — deletes own media item.
- `POST /celebrities/:id/call` *(Normal User, Premium Only)* — `{ mode: "AUDIO" | "VIDEO", slotId? }` → verifies `isPremium`, creates RTC room with `canPublishVideo = (mode === "VIDEO")`, notifies celebrity.
- `POST /celebrities/calls/:sessionId/respond` *(Celebrity)* — `{ action: "ACCEPT" | "DECLINE" }`.

## Premium Subscriptions & Payments
- `GET /subscriptions/plans` — lists available Premium plans.
- `POST /subscriptions/checkout` — creates Razorpay/Stripe order or validates Apple/Google IAP receipt and activates `isPremium`.

## Customer Support (Text Chat & Audio Call Only — Normal User, Celebrity, Organization)
- `POST /support/tickets` — `{ subject, initialMessage }` — creates/opens a support ticket.
- `GET /support/tickets` — lists user's tickets (or all open/assigned tickets for Support Agents).
- `GET /support/tickets/:id/messages` — lists chat messages.
- `POST /support/tickets/:id/messages` — sends text chat message.
- `POST /support/tickets/:id/audio-call` — initiates **Audio-Only** RTC room with Customer Care.
- `POST /support/tickets/:id/resolve` *(Support Agent)* — resolves/escalates ticket.

## Super Admin Controls
- `GET /admin/users?role=&status=&q=` — searches all users.
- `PATCH /admin/users/:id/verify` — approves/rejects Celebrity or Organization verification.
- `POST /admin/users/:id/block` — blocks user and revokes active sessions.
- `DELETE /admin/users/:id` — soft-deletes user account.
- `POST /admin/users/:id/restrict` — applies granular restriction (`NO_RANDOM_CALLS`, `NO_CELEBRITY_CALLS`, `NO_EVENT_POSTING`, `NO_TICKET_BOOKING`, `NO_SUPPORT_CALLS`).
- `DELETE /admin/restrictions/:restrictionId` — lifts restriction.
- `GET /admin/analytics` — platform metrics & active reports.
