# Environment & Setup Guide

## Prerequisites

- **Backend & Web**: Node.js `>= 20`, npm `>= 10`, PostgreSQL `15+` with **PostGIS** extension, Redis `7+`, and a LiveKit/WebRTC media server (or development token mode).
- **Android Native**: JDK `17`, Android Studio Jellyfish+ / Android SDK `34+`, Gradle `8.x`.
- **iOS Native**: macOS with Xcode `15+` and iOS `16+` SDK.

## Quick Start (Backend & Web)

1. Configure environment variables:
   - Copy `backend/.env.example` to `backend/.env`
   - Copy `web/.env.example` to `web/.env.local`
2. Start PostgreSQL (with PostGIS) and Redis, or run:
   ```bash
   docker compose up -d postgres redis
   ```
3. Initialize Backend:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   npm run dev
   ```
4. Start Web App:
   ```bash
   cd web
   npm install
   npm run dev
   ```

## Mobile Setup

- **Android**: Open `android/` in Android Studio, set `API_BASE_URL` in `app/build.gradle.kts`, and run on an emulator or physical device.
- **iOS**: Open `ios/` in Xcode (on macOS), configure `AppConfig.swift` base URL, enable **Microphone**, **Camera**, **Location**, and **Push Notifications / CallKit** capabilities, and build.
