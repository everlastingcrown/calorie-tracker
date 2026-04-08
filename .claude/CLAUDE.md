# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Calorie Tracker is a local-first app for tracking calories from food intake and calorie burn. Primary platform is Android, with web and iOS planned. The app has no server dependency — all data is stored locally on the user's device. See `docs/VISION.md` for the full vision.

Key design principles:
- **Do one thing well** — calorie tracking, not a full nutrition/fitness suite
- **Local-first** — works offline, no account required, user owns their data
- **Low friction** — logging a meal should take seconds, not minutes

## Project Status

This is a greenfield project. The tech stack has been chosen (see `docs/adr/0001-tech-stack.md`):
- **Framework**: React Native + Expo SDK 52
- **Navigation**: Expo Router
- **Storage**: expo-sqlite (via repository pattern)
- **State**: Zustand
- **Styling**: NativeWind (Tailwind for React Native)
- **Health**: `react-native-health` (iOS) + `react-native-health-connect` (Android)

Project scaffolding is tracked in issue #2. Check GitHub milestones and issues labelled `mvp` for current roadmap priorities.

## Agent Orchestrator

This repo uses an agent orchestrator (`agent-orchestrator.yaml`) to manage parallel Claude Code worker sessions. Worker sessions run in tmux with git worktrees. The orchestrator session (prefix `ct`) coordinates but never writes code directly.

- Dashboard: port 3000
- Worker setup script: `scripts/setup.sh` — runs on worktree creation, add build/install commands here as the project develops
- Slack notifications route to `#orchestrator`

## Commands

- **Install dependencies**: `npm install`
- **Dev server (web)**: `npx expo start --web`
- **Dev server (all platforms)**: `npx expo start`
- **Run on Android**: `npx expo run:android`
- **Run on iOS**: `npx expo run:ios`
- **Run all tests**: `npm test`
- **Run a single test file**: `npm test -- <filename>`
- **Type check**: `npx tsc --noEmit`
- **Build Android APK (local)**: `eas build --platform android --local`
