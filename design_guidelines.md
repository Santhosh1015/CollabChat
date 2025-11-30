# Design Guidelines: Collaborative AI Chatbot Platform

## Design Approach

**Selected Approach:** Design System + Reference-Based Hybrid

**References:** Linear (clean minimalism), Slack (chat interface patterns), Discord (room/channel organization)

**Rationale:** This is a utility-focused communication tool requiring efficient information hierarchy, clear message threading, and intuitive real-time collaboration patterns. The specified black & white aesthetic demands strong typography and spatial design.

---

## Core Design Principles

1. **Clarity Over Decoration:** Every element serves a functional purpose
2. **Immediate Context:** Users should always know where they are (room, online users, AI status)
3. **Message Hierarchy:** Clear visual distinction between user messages, AI responses, and system notifications
4. **Scannable Information:** Quick identification of senders, timestamps, and message types

---

## Layout System

**Spacing Primitives:** Tailwind units of 2, 4, 6, 8, 12, 16
- Tight spacing: p-2, gap-2 (within components)
- Standard spacing: p-4, gap-4, m-4 (component padding)
- Section spacing: p-6, py-8, gap-8 (major sections)
- Large spacing: p-12, py-16 (page-level separation)

**Grid Structure:**
- Login/Dashboard: Centered card layouts (max-w-md to max-w-4xl)
- ChatRoom: Three-column layout on desktop
  - Left sidebar: 64-80 width units (rooms/navigation)
  - Main chat: Flexible grow
  - Right sidebar: 64-72 width units (online users)
- Mobile: Stack to single column with drawer navigation

---

## Typography

**Font Families:**
- Primary: Inter or System UI (-apple-system, BlinkMacSystemFont, "Segoe UI")
- Monospace: JetBrains Mono (for room codes, technical elements)

**Hierarchy:**
- Page Titles: text-3xl font-bold
- Section Headers: text-xl font-semibold
- Message Sender Names: text-sm font-medium
- Message Content: text-base font-normal
- Timestamps/Metadata: text-xs font-normal
- Button Text: text-sm font-medium
- Room Codes: text-lg font-mono font-semibold

**Line Heights:**
- Headings: leading-tight
- Body/Messages: leading-relaxed
- Compact UI elements: leading-none

---

## Component Library

### Authentication (Login Page)
- Centered card (max-w-md)
- Large heading with tagline
- Google OAuth button (w-full, rounded-lg, p-3)
- Subtle branding/logo at top
- Footer with terms/privacy links

### Dashboard
- Welcome header with user profile (avatar + name)
- Two-column grid (md:grid-cols-2, gap-4)
  - "Create Room" card with form input + generate button
  - "Join Room" card with code input + join button
- Recent/Active rooms list below (if any)
- Logout button in header

### Chat Room Layout (Desktop)

**Left Sidebar (fixed):**
- Room name at top (truncate with ellipsis)
- Room code display (monospace, copyable)
- Leave room button at bottom
- Collapse toggle for mobile

**Main Chat Area:**
- Fixed header showing room name + online count
- Scrollable message container (flex-col-reverse for auto-scroll to bottom)
- Message composition at bottom:
  - Text input (flex-grow)
  - "Ask AI" button (distinct styling)
  - Send button

**Right Sidebar (fixed):**
- "Online Users" header
- Scrollable user list with avatars
- Admin badge for room creator
- Remove user action (admin only)

### Message Card

**User Messages:**
- Sender avatar (8x8, rounded-full)
- Sender name + timestamp in header
- Message content in readable width
- Padding: p-3 to p-4
- Rounded corners: rounded-lg

**AI Messages (Distinct Treatment):**
- AI icon instead of avatar
- "Gemini AI" label
- Border treatment (border-2)
- Different border radius (rounded-xl)
- Slightly wider max-width for better readability

**Message Layout:**
- Own messages: ml-auto, max-w-md to max-w-lg
- Others' messages: mr-auto, max-w-md to max-w-lg
- AI messages: full-width or max-w-3xl (centered or left-aligned)

### Online Users Component
- User cards in vertical list (space-y-2)
- Each card: flex items-center gap-3, p-2, rounded-md
- Avatar (6x6) + name
- Online indicator (green dot, absolute positioning)
- Remove button for admin (hover reveal)

### Buttons

**Primary Actions:** rounded-lg, px-4, py-2, font-medium
**Secondary Actions:** rounded-md, px-3, py-1.5, font-normal
**Icon Buttons:** p-2, rounded-md
**Ask AI Button:** rounded-lg, px-6, py-2, distinctive border

### Form Inputs
- Text inputs: rounded-md, px-3, py-2, border
- Focus states: ring-2, ring-offset-2
- Labels: text-sm, font-medium, mb-1.5
- Error states: border treatment + text-sm error message below

### Cards
- Standard: rounded-lg, border, p-6
- Compact: rounded-md, border, p-4
- Shadow: Use sparingly (shadow-sm on hover)

---

## Interaction Patterns

### Real-time Feedback
- Typing indicators: "User is typing..." (text-xs, animated ellipsis)
- Message sending: Optimistic UI update
- New message: Subtle slide-in animation
- User join/leave: System notification in chat

### Navigation
- Room transitions: Instant (no page reload feel)
- Sidebar collapse: Smooth slide transition
- Modal overlays: Fade + scale for create/join forms

### Hover States
- Buttons: Subtle opacity change (hover:opacity-90)
- Message cards: Very subtle treatment (hover:bg-opacity-5)
- User list items: Reveal remove button on hover
- Links: Underline on hover

### Copy/Paste Actions
- Room code: Click-to-copy with visual feedback
- Messages: Right-click context menu support

---

## Responsive Behavior

**Mobile (<768px):**
- Single column layout
- Hamburger menu for left sidebar (drawer overlay)
- Online users: Bottom sheet or swipe-up panel
- Message composition: Fixed bottom bar
- Reduced padding: p-2 to p-4 instead of p-6 to p-8

**Tablet (768px-1024px):**
- Two-column: Main chat + collapsible sidebar
- Toggle online users visibility
- Standard padding maintained

**Desktop (>1024px):**
- Full three-column layout
- All information visible simultaneously
- Generous spacing for comfortable reading

---

## Accessibility Standards

- Keyboard navigation: Tab through all interactive elements
- Focus indicators: ring-2 with sufficient contrast
- ARIA labels for icon buttons
- Alt text for avatars
- Screen reader announcements for new messages
- Color contrast: Ensure 4.5:1 minimum ratio
- Skip-to-content links
- Semantic HTML: <nav>, <main>, <aside>, <article> for messages

---

## Icons

**Library:** Heroicons (via CDN)
**Usage:**
- Send: paper-airplane icon
- AI: sparkles or cpu-chip icon
- Users: user-group icon
- Settings: cog icon
- Logout: arrow-right-on-rectangle icon
- Copy: clipboard icon
- Close/Delete: x-mark icon
- Menu: bars-3 icon

Icon sizes: 4x4 (inline), 5x5 (buttons), 6x6 (headers)

---

## Special Considerations

**AI Integration Visual Cues:**
- "Ask AI" button: Always visible in message composition
- AI thinking state: Animated icon while processing
- AI response: Streams in word-by-word for natural feel
- Context indicator: Show last N messages being sent to AI

**Room Codes:**
- Generate: 6-character alphanumeric
- Display: Large, monospace, letterspaced
- Copy button: Adjacent with success feedback

**Admin Controls:**
- Visual badge distinguishing admin user
- Remove user: Confirmation modal
- Room settings: Accessible from room header

**Performance:**
- Virtual scrolling for long message history
- Lazy load old messages on scroll-up
- Optimize re-renders with message windowing