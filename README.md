# New Friends App — Multi-Platform Social, Events & Celebrity Connect

A complete multi-platform application ecosystem built for **Web**, **Native Android (Kotlin / Jetpack Compose)**, and **Native iOS (Swift / SwiftUI)** backed by a unified **TypeScript / Express / Socket.IO / Prisma / PostgreSQL + PostGIS / Redis** backend.

## Roles & Core Capabilities

1. **Normal Users**
   - Mobile Number + OTP login & verification.
   - **Random Friends Connect (Audio Call Only)**: Join online waiting queue and connect with random online friends over live WebRTC/RTC audio.
   - **Location-Based Events**: Discover events near current GPS/city location and book tickets with QR passes.
   - **Celebrity Profiles & Audio/Video Calls (Premium Only)**: Browse celebrity photos & videos; upgrade to Premium to place **Audio Calls** and **2-Way HD Video Calls**.
   - **Customer Care**: Live Text Chat & Audio Call support.
2. **Organization Users**
   - Organization onboarding & verification.
   - Post & manage events (location coordinates, ticket tiers, capacity) and inspect bookings.
   - Customer Care via Text Chat & Audio Call.
3. **Celebrity Users**
   - Celebrity profile creation, verification, photo & video uploads.
   - Availability toggle (`ONLINE` / `BUSY` / `OFFLINE`) and call options (instant or scheduled/queue slots) to receive **Audio & Video Calls** from Premium users.
   - Customer Care via Text Chat & Audio Call.
4. **Super Admin**
   - Web dashboard to verify Celebrities & Organizations, **block**, **delete**, or apply granular **restrictions** on any user, manage events, and oversee platform safety & revenue.
5. **Customer Support (Customer Care)**
   - Web console to answer incoming **Text Chats** and **Audio Calls** from Normal Users, Celebrities, and Organizations, and escalate issues to Super Admin.

## Repository Structure

```text
.
├── backend/       # Express + TypeScript REST API, Prisma (PostgreSQL + PostGIS), Redis, Socket.IO & RTC token service
├── web/           # Next.js (App Router) + TypeScript + Tailwind CSS Web App (All roles + Admin + Support)
├── android/       # Native Android App (Kotlin + Jetpack Compose + Hilt + Retrofit + Camera/Audio RTC)
├── ios/           # Native iOS App (Swift + SwiftUI + CallKit + AVFoundation + CoreLocation)
└── docs/          # API reference & setup guide
```

## Communication Policy (Enforced Server-Side)

| Path | Text Chat | Audio Call | Video Call |
| :--- | :---: | :---: | :---: |
| Normal User ↔ Normal User (Random Connect) | ❌ | ✅ | ❌ |
| Premium Normal User ↔ Celebrity | ❌ | ✅ | ✅ |
| Normal User / Celebrity / Organization ↔ Customer Care | ✅ | ✅ | ❌ |
