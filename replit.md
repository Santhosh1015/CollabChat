# Collaborative AI Chatbot Platform

## Overview

A real-time collaborative chat application that enables multiple users to communicate in shared chat rooms with integrated AI assistance. Users can create or join rooms using unique codes, send messages to other participants, and interact with an AI assistant powered by Google's Gemini API. The platform features a modern black and white UI inspired by Linear, Slack, and Discord design patterns.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool

**UI Component System**: shadcn/ui (Radix UI primitives) with Tailwind CSS for styling
- Component library configured in "new-york" style with custom theme tokens
- Design system emphasizes clean minimalism with clear information hierarchy
- Responsive layout system with dedicated mobile breakpoints (768px)
- Custom spacing primitives using Tailwind units (2, 4, 6, 8, 12, 16)

**State Management**:
- TanStack Query (React Query) for server state and caching
- React Context API for authentication state and WebSocket connections
- Custom hooks for mobile detection and toast notifications

**Routing**: wouter (lightweight client-side router)

**Real-time Communication**: WebSocket client that connects to backend WS server
- Maintains persistent connection for live updates
- Auto-reconnection logic with 3-second timeout
- Event subscription system for message broadcasts, user presence, and typing indicators

**Key Design Patterns**:
- Three-column layout for chat rooms (rooms sidebar, main chat, online users sidebar)
- Centered card layouts for login and dashboard
- Mobile-first approach with drawer navigation for small screens
- Protected routes requiring authentication

### Backend Architecture

**Framework**: Express.js with TypeScript running on Node.js

**Session Management**: express-session with configurable storage
- Session-based authentication (no OAuth implementation despite design documents)
- User sessions stored server-side with cookie-based client identification

**WebSocket Server**: ws library integrated with HTTP server
- Room-based message broadcasting
- Per-room user tracking with online presence
- Handles message relay, AI requests, and user management events

**API Structure**:
- RESTful endpoints for room and user operations
- Separate WebSocket protocol for real-time features
- Session middleware applied to all API routes

**Key Architectural Decisions**:
- Monolithic server handling both HTTP and WebSocket connections
- In-memory tracking of active WebSocket connections per room
- Stateful server design requiring session affinity for scaling

### Data Storage

**Database**: PostgreSQL accessed via Neon serverless driver

**ORM**: Drizzle ORM with type-safe schema definitions
- Schema-first approach with TypeScript type generation
- Migrations managed through drizzle-kit

**Schema Design**:
- `users`: Stores user profiles (id, email, name, imageUrl)
- `rooms`: Chat room definitions with unique 6-character codes and admin assignment
- `roomMembers`: Junction table tracking room memberships
- `messages`: Chat history with sender information and AI flag

**Relationships**:
- Users can own multiple rooms (admin role)
- Users can be members of multiple rooms (many-to-many via roomMembers)
- Messages reference rooms and optionally reference users (AI messages have null sender)
- Cascade deletes configured for room removal

**Design Rationale**:
- Normalized schema to prevent data duplication
- Room codes enable easy joining without complex invitation system
- Separate AI message flag allows filtering and special UI treatment
- Timestamps on all entities for audit trail

### Authentication System

**Current Implementation**: Simple email-based authentication
- Users provide email and name to create/login
- No password or OAuth despite initial requirements
- Session-based with server-side user lookup

**Session Storage**: Configurable between in-memory (development) and PostgreSQL (production) using connect-pg-simple

**Design Note**: The actual implementation differs from the initial Spring Boot + OAuth requirements found in attached assets. The application uses a simpler Express-based approach.

## External Dependencies

### AI Integration

**Service**: Google Gemini API (via @google/genai package)
- Model: gemini-2.5-flash
- Context-aware responses incorporating recent chat history
- Configurable via GEMINI_API_KEY environment variable
- Graceful degradation with user-friendly error messages when API key is missing

### Database Provider

**Service**: Neon (PostgreSQL-compatible serverless database)
- WebSocket-based connection using @neondatabase/serverless
- Connection pooling for performance
- Configured via DATABASE_URL environment variable

### UI Component Libraries

**Radix UI**: Headless component primitives for accessibility
- 25+ primitive components imported (dialogs, dropdowns, tooltips, etc.)
- Fully accessible with keyboard navigation and ARIA attributes

**Tailwind CSS**: Utility-first CSS framework
- Custom theme extending base configuration
- CSS variables for theme tokens enabling dark mode
- PostCSS for processing

### Development Tools

**Build System**:
- Vite for frontend bundling with HMR
- esbuild for server-side bundling in production
- Custom build script that bundles server dependencies to reduce cold start times

**Replit Integration**:
- @replit/vite-plugin-runtime-error-modal for development error overlays
- @replit/vite-plugin-cartographer for code exploration
- @replit/vite-plugin-dev-banner for development environment indication

### Type Safety

**Validation**: Zod schemas with drizzle-zod integration
- Runtime validation of API inputs
- Type-safe database operations
- Shared schema definitions between client and server