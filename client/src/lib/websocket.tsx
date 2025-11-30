import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import type { Message, User } from "@shared/schema";

interface WebSocketMessage {
  type: "message" | "user_joined" | "user_left" | "users_online" | "user_removed" | "typing";
  payload: any;
}

interface WebSocketContextType {
  isConnected: boolean;
  onlineUsers: Map<string, User>;
  sendMessage: (roomId: string, content: string) => void;
  askAI: (roomId: string) => void;
  joinRoom: (roomId: string) => void;
  leaveRoom: (roomId: string) => void;
  removeUser: (roomId: string, userId: string) => void;
  subscribe: (event: string, callback: (data: any) => void) => () => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const ws = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<Map<string, User>>(new Map());
  const subscribers = useRef<Map<string, Set<(data: any) => void>>>(new Map());
  const reconnectTimeout = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      setIsConnected(true);
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
        reconnectTimeout.current = null;
      }
    };

    ws.current.onclose = () => {
      setIsConnected(false);
      // Attempt to reconnect after 3 seconds
      reconnectTimeout.current = setTimeout(connect, 3000);
    };

    ws.current.onerror = () => {
      setIsConnected(false);
    };

    ws.current.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        
        if (message.type === "users_online") {
          const users = new Map<string, User>();
          message.payload.users.forEach((u: User) => users.set(u.id, u));
          setOnlineUsers(users);
        }

        // Notify subscribers
        const eventSubscribers = subscribers.current.get(message.type);
        if (eventSubscribers) {
          eventSubscribers.forEach((callback) => callback(message.payload));
        }
      } catch (e) {
        console.error("WebSocket message parse error:", e);
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
      }
      ws.current?.close();
    };
  }, [connect]);

  const send = useCallback((type: string, payload: any) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  const sendMessage = useCallback((roomId: string, content: string) => {
    send("send_message", { roomId, content });
  }, [send]);

  const askAI = useCallback((roomId: string) => {
    send("ask_ai", { roomId });
  }, [send]);

  const joinRoom = useCallback((roomId: string) => {
    send("join_room", { roomId });
  }, [send]);

  const leaveRoom = useCallback((roomId: string) => {
    send("leave_room", { roomId });
  }, [send]);

  const removeUser = useCallback((roomId: string, userId: string) => {
    send("remove_user", { roomId, userId });
  }, [send]);

  const subscribe = useCallback((event: string, callback: (data: any) => void) => {
    if (!subscribers.current.has(event)) {
      subscribers.current.set(event, new Set());
    }
    subscribers.current.get(event)!.add(callback);
    
    return () => {
      subscribers.current.get(event)?.delete(callback);
    };
  }, []);

  return (
    <WebSocketContext.Provider
      value={{
        isConnected,
        onlineUsers,
        sendMessage,
        askAI,
        joinRoom,
        leaveRoom,
        removeUser,
        subscribe,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error("useWebSocket must be used within a WebSocketProvider");
  }
  return context;
}
