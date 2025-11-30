import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import session from "express-session";
import MemoryStore from "memorystore";
import { parse as parseCookie } from "cookie";
import { unsign } from "cookie-signature";
import { storage } from "./storage";
import { generateAIResponse } from "./gemini";
import type { User, Message } from "@shared/schema";

// Extend session type
declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

// Generate a random 6-character room code
function generateRoomCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Track online users per room
const roomUsers = new Map<string, Map<string, { user: User; ws: WebSocket }>>();

// Rate limiting for AI requests per room
const aiRateLimits = new Map<string, { lastRequest: number; count: number }>();
const AI_RATE_LIMIT_WINDOW = 60000; // 1 minute
const AI_RATE_LIMIT_MAX = 10; // Max 10 requests per minute per room

function isAIRateLimited(roomId: string): boolean {
  const limit = aiRateLimits.get(roomId);
  const now = Date.now();
  
  if (!limit || now - limit.lastRequest > AI_RATE_LIMIT_WINDOW) {
    aiRateLimits.set(roomId, { lastRequest: now, count: 1 });
    return false;
  }
  
  if (limit.count >= AI_RATE_LIMIT_MAX) {
    return true;
  }
  
  limit.count++;
  return false;
}

// Broadcast to all users in a room
function broadcastToRoom(roomId: string, message: object, excludeUserId?: string) {
  const users = roomUsers.get(roomId);
  if (!users) return;

  const data = JSON.stringify(message);
  users.forEach((userData, oderId) => {
    if (excludeUserId && oderId === excludeUserId) return;
    if (userData.ws.readyState === WebSocket.OPEN) {
      userData.ws.send(data);
    }
  });
}

// Send online users list to all users in a room
function broadcastOnlineUsers(roomId: string) {
  const users = roomUsers.get(roomId);
  if (!users) return;

  const onlineUsers = Array.from(users.values()).map((u) => u.user);
  broadcastToRoom(roomId, {
    type: "users_online",
    payload: { users: onlineUsers },
  });
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Session configuration
  const sessionSecret = process.env.SESSION_SECRET || "collab-chat-secret-key-change-in-prod";
  const MemoryStoreSession = MemoryStore(session);
  const store = new MemoryStoreSession({
    checkPeriod: 86400000, // prune expired entries every 24h
  });
  
  const sessionMiddleware = session({
    secret: sessionSecret,
    store: store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  });
  
  app.use(sessionMiddleware);

  // Auth middleware
  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    (req as any).user = user;
    next();
  };

  // Auth routes
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, name } = req.body;
      if (!email || !name) {
        return res.status(400).json({ message: "Email and name are required" });
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ message: "Invalid email format" });
      }

      // Sanitize name
      const sanitizedName = name.trim().slice(0, 100);
      if (sanitizedName.length < 1) {
        return res.status(400).json({ message: "Name is required" });
      }

      let user = await storage.getUserByEmail(email);
      if (!user) {
        user = await storage.createUser({ email, name: sanitizedName });
      }

      req.session.userId = user.id;
      res.json({ user });
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    res.json({ user });
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ success: true });
    });
  });

  // Room routes
  app.get("/api/rooms", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user as User;
      const rooms = await storage.getUserRooms(user.id);
      res.json(rooms);
    } catch (error: any) {
      console.error("Get rooms error:", error);
      res.status(500).json({ message: "Failed to get rooms" });
    }
  });

  app.get("/api/rooms/:id", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user as User;
      const roomId = req.params.id;

      // Verify user is a member
      const isMember = await storage.isRoomMember(roomId, user.id);
      if (!isMember) {
        return res.status(403).json({ message: "Not a member of this room" });
      }

      const room = await storage.getRoomWithMembers(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      res.json(room);
    } catch (error: any) {
      console.error("Get room error:", error);
      res.status(500).json({ message: "Failed to get room" });
    }
  });

  app.post("/api/rooms", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user as User;
      const { name } = req.body;
      
      if (!name || typeof name !== "string") {
        return res.status(400).json({ message: "Room name is required" });
      }

      const sanitizedName = name.trim().slice(0, 100);
      if (sanitizedName.length < 1) {
        return res.status(400).json({ message: "Room name is required" });
      }

      // Generate unique room code
      let code = generateRoomCode();
      let attempts = 0;
      while ((await storage.getRoomByCode(code)) && attempts < 10) {
        code = generateRoomCode();
        attempts++;
      }

      const room = await storage.createRoom({
        name: sanitizedName,
        code,
        adminId: user.id,
      });

      // Add creator as a member
      await storage.addRoomMember({
        roomId: room.id,
        userId: user.id,
      });

      res.json(room);
    } catch (error: any) {
      console.error("Create room error:", error);
      res.status(500).json({ message: "Failed to create room" });
    }
  });

  app.post("/api/rooms/join", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user as User;
      const { code } = req.body;
      
      if (!code || typeof code !== "string") {
        return res.status(400).json({ message: "Room code is required" });
      }

      const sanitizedCode = code.trim().toUpperCase();
      if (sanitizedCode.length !== 6) {
        return res.status(400).json({ message: "Invalid room code format" });
      }

      const room = await storage.getRoomByCode(sanitizedCode);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // addRoomMember handles deduplication internally
      await storage.addRoomMember({
        roomId: room.id,
        userId: user.id,
      });

      res.json(room);
    } catch (error: any) {
      console.error("Join room error:", error);
      res.status(500).json({ message: "Failed to join room" });
    }
  });

  // Messages routes
  app.get("/api/rooms/:id/messages", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user as User;
      const roomId = req.params.id;

      const isMember = await storage.isRoomMember(roomId, user.id);
      if (!isMember) {
        return res.status(403).json({ message: "Not a member of this room" });
      }

      const messages = await storage.getRoomMessages(roomId);
      res.json(messages);
    } catch (error: any) {
      console.error("Get messages error:", error);
      res.status(500).json({ message: "Failed to get messages" });
    }
  });

  // Helper function to get session from cookie
  function getSessionFromCookie(cookieHeader: string | undefined): Promise<{ userId: string; user: User } | null> {
    return new Promise((resolve) => {
      if (!cookieHeader) {
        resolve(null);
        return;
      }
      
      try {
        const cookies = parseCookie(cookieHeader);
        let sessionCookie = cookies["connect.sid"];
        if (!sessionCookie) {
          resolve(null);
          return;
        }

        // Handle URL-encoded cookie
        sessionCookie = decodeURIComponent(sessionCookie);

        // Extract session ID from signed cookie (format: s:sessionId.signature)
        let sessionId: string | false = sessionCookie;
        if (sessionCookie.startsWith("s:")) {
          sessionId = unsign(sessionCookie.slice(2), sessionSecret);
        }

        if (!sessionId) {
          resolve(null);
          return;
        }

        store.get(sessionId, async (err, sess) => {
          if (err || !sess || !sess.userId) {
            resolve(null);
            return;
          }
          const user = await storage.getUser(sess.userId);
          if (!user) {
            resolve(null);
            return;
          }
          resolve({ userId: sess.userId, user });
        });
      } catch (error) {
        console.error("Session parse error:", error);
        resolve(null);
      }
    });
  }

  // WebSocket server with session authentication
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", async (ws, req) => {
    // Authenticate WebSocket connection via session cookie
    const sessionData = await getSessionFromCookie(req.headers.cookie);
    
    if (!sessionData) {
      ws.close(4001, "Unauthorized");
      return;
    }

    let authenticatedUser: User = sessionData.user;
    let currentRoomId: string | null = null;

    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());
        const { type, payload } = message;

        switch (type) {
          case "join_room": {
            const { roomId } = payload;
            
            // Verify user is a member of this room
            const isMember = await storage.isRoomMember(roomId, authenticatedUser.id);
            if (!isMember) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Not a member of this room" }
              }));
              return;
            }

            // Leave previous room if any
            if (currentRoomId && currentRoomId !== roomId) {
              const prevUsers = roomUsers.get(currentRoomId);
              if (prevUsers) {
                prevUsers.delete(authenticatedUser.id);
                if (prevUsers.size === 0) {
                  roomUsers.delete(currentRoomId);
                } else {
                  broadcastToRoom(currentRoomId, {
                    type: "user_left",
                    payload: { userId: authenticatedUser.id },
                  });
                  broadcastOnlineUsers(currentRoomId);
                }
              }
            }

            currentRoomId = roomId;

            // Add to room users
            if (!roomUsers.has(roomId)) {
              roomUsers.set(roomId, new Map());
            }
            roomUsers.get(roomId)!.set(authenticatedUser.id, { user: authenticatedUser, ws });

            // Broadcast user joined
            broadcastToRoom(roomId, {
              type: "user_joined",
              payload: { user: authenticatedUser },
            });
            broadcastOnlineUsers(roomId);
            break;
          }

          case "leave_room": {
            if (currentRoomId) {
              const users = roomUsers.get(currentRoomId);
              if (users) {
                users.delete(authenticatedUser.id);
                if (users.size === 0) {
                  roomUsers.delete(currentRoomId);
                } else {
                  broadcastToRoom(currentRoomId, {
                    type: "user_left",
                    payload: { userId: authenticatedUser.id },
                  });
                  broadcastOnlineUsers(currentRoomId);
                }
              }
              currentRoomId = null;
            }
            break;
          }

          case "send_message": {
            if (!currentRoomId) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Not in a room" }
              }));
              return;
            }

            // Verify still a member
            const isMember = await storage.isRoomMember(currentRoomId, authenticatedUser.id);
            if (!isMember) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Not a member of this room" }
              }));
              return;
            }

            const { content } = payload;
            if (!content || typeof content !== "string" || content.trim().length === 0) {
              return;
            }

            const sanitizedContent = content.trim().slice(0, 10000); // Max message length

            const newMessage = await storage.createMessage({
              roomId: currentRoomId,
              senderId: authenticatedUser.id,
              senderName: authenticatedUser.name,
              content: sanitizedContent,
              isAI: false,
            });

            broadcastToRoom(currentRoomId, {
              type: "message",
              payload: newMessage,
            });
            break;
          }

          case "ask_ai": {
            if (!currentRoomId) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Not in a room" }
              }));
              return;
            }

            // Verify still a member
            const isAIMember = await storage.isRoomMember(currentRoomId, authenticatedUser.id);
            if (!isAIMember) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Not a member of this room" }
              }));
              return;
            }

            // Check rate limiting
            if (isAIRateLimited(currentRoomId)) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "AI rate limit exceeded. Please wait a moment." }
              }));
              return;
            }

            // Check if Gemini API key is configured
            if (!process.env.GEMINI_API_KEY) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "AI is not configured. Please add GEMINI_API_KEY." }
              }));
              return;
            }

            try {
              // Get recent messages for context
              const recentMessages = await storage.getRoomMessages(currentRoomId, 10);
              const context = recentMessages
                .map((m) => `${m.senderName}: ${m.content}`)
                .join("\n");

              // Generate AI response
              const aiResponse = await generateAIResponse(context);

              // Only save if we got a valid response
              if (aiResponse && !aiResponse.includes("error") && !aiResponse.includes("API key")) {
                const aiMessage = await storage.createMessage({
                  roomId: currentRoomId,
                  senderId: null,
                  senderName: "Gemini AI",
                  content: aiResponse,
                  isAI: true,
                });

                broadcastToRoom(currentRoomId, {
                  type: "message",
                  payload: aiMessage,
                });
              } else {
                ws.send(JSON.stringify({
                  type: "error",
                  payload: { message: "AI encountered an error. Please try again." }
                }));
              }
            } catch (error) {
              console.error("AI generation error:", error);
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "AI encountered an error. Please try again." }
              }));
            }
            break;
          }

          case "remove_user": {
            if (!currentRoomId) return;

            const { userId } = payload;
            if (!userId || typeof userId !== "string") return;

            const room = await storage.getRoom(currentRoomId);
            
            // Only admin can remove users
            if (!room || room.adminId !== authenticatedUser.id) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Only room admin can remove users" }
              }));
              return;
            }

            // Can't remove yourself
            if (userId === authenticatedUser.id) {
              ws.send(JSON.stringify({
                type: "error",
                payload: { message: "Cannot remove yourself" }
              }));
              return;
            }

            await storage.removeRoomMember(currentRoomId, userId);

            // Notify the removed user
            const users = roomUsers.get(currentRoomId);
            if (users) {
              const removedUserData = users.get(userId);
              if (removedUserData && removedUserData.ws.readyState === WebSocket.OPEN) {
                removedUserData.ws.send(
                  JSON.stringify({
                    type: "user_removed",
                    payload: { userId },
                  })
                );
              }
              users.delete(userId);
            }

            broadcastToRoom(currentRoomId, {
              type: "user_removed",
              payload: { userId },
            });
            broadcastOnlineUsers(currentRoomId);
            break;
          }
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
      }
    });

    ws.on("close", () => {
      if (currentRoomId && authenticatedUser) {
        const users = roomUsers.get(currentRoomId);
        if (users) {
          users.delete(authenticatedUser.id);
          if (users.size === 0) {
            roomUsers.delete(currentRoomId);
          } else {
            broadcastToRoom(currentRoomId, {
              type: "user_left",
              payload: { userId: authenticatedUser.id },
            });
            broadcastOnlineUsers(currentRoomId);
          }
        }
      }
    });
  });

  return httpServer;
}
