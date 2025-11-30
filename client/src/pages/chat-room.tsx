import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/auth";
import { useWebSocket } from "@/lib/websocket";
import { useToast } from "@/hooks/use-toast";
import { ThemeToggle } from "@/components/theme-toggle";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Room, Message, User, RoomWithMembers } from "@shared/schema";
import {
  ArrowLeft,
  Send,
  Sparkles,
  Users,
  Copy,
  Check,
  X,
  Search,
  MessageSquare,
  Loader2,
  Crown,
  Circle,
} from "lucide-react";

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatTime(date: Date | string) {
  const d = new Date(date);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(date: Date | string) {
  const d = new Date(date);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (d.toDateString() === today.toDateString()) {
    return "Today";
  } else if (d.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

interface MessageCardProps {
  message: Message;
  isOwn: boolean;
  showAvatar: boolean;
}

function MessageCard({ message, isOwn, showAvatar }: MessageCardProps) {
  if (message.isAI) {
    return (
      <div 
        className="flex gap-3 py-3 px-4 rounded-xl border-2 border-primary/20 bg-primary/5 max-w-3xl"
        data-testid={`message-ai-${message.id}`}
      >
        <div className="flex-shrink-0">
          <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-medium text-sm">Gemini AI</span>
            <span className="text-xs text-muted-foreground">{formatTime(message.createdAt)}</span>
          </div>
          <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex gap-3 ${isOwn ? "flex-row-reverse" : ""}`}
      data-testid={`message-${message.id}`}
    >
      {showAvatar ? (
        <Avatar className="h-8 w-8 flex-shrink-0">
          <AvatarFallback className="text-xs">
            {getInitials(message.senderName)}
          </AvatarFallback>
        </Avatar>
      ) : (
        <div className="w-8" />
      )}
      <div className={`max-w-md ${isOwn ? "items-end" : "items-start"}`}>
        {showAvatar && (
          <div className={`flex items-center gap-2 mb-1 ${isOwn ? "flex-row-reverse" : ""}`}>
            <span className="font-medium text-sm">{message.senderName}</span>
            <span className="text-xs text-muted-foreground">{formatTime(message.createdAt)}</span>
          </div>
        )}
        <div
          className={`rounded-lg px-3 py-2 ${
            isOwn
              ? "bg-primary text-primary-foreground"
              : "bg-muted"
          }`}
        >
          <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    </div>
  );
}

interface OnlineUserProps {
  user: User;
  isAdmin: boolean;
  isCurrentUser: boolean;
  canRemove: boolean;
  onRemove: () => void;
}

function OnlineUser({ user, isAdmin, isCurrentUser, canRemove, onRemove }: OnlineUserProps) {
  return (
    <div className="flex items-center justify-between gap-2 p-2 rounded-md hover-elevate">
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="text-xs">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <Circle className="absolute -bottom-0.5 -right-0.5 h-3 w-3 fill-status-online text-status-online" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium truncate">
              {user.name}
              {isCurrentUser && " (you)"}
            </span>
            {isAdmin && (
              <Crown className="h-3 w-3 text-amber-500 flex-shrink-0" />
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate block">
            {user.email}
          </span>
        </div>
      </div>
      {canRemove && !isCurrentUser && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
              data-testid={`button-remove-user-${user.id}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove user</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to remove {user.name} from this room?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onRemove}>Remove</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

export default function ChatRoom() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const {
    isConnected,
    onlineUsers,
    sendMessage,
    askAI,
    joinRoom,
    leaveRoom,
    removeUser,
    subscribe,
  } = useWebSocket();

  const [message, setMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isAILoading, setIsAILoading] = useState(false);
  const [localMessages, setLocalMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: room, isLoading: roomLoading } = useQuery<RoomWithMembers>({
    queryKey: ["/api/rooms", id],
    enabled: !!id,
  });

  const { data: messages = [], isLoading: messagesLoading } = useQuery<Message[]>({
    queryKey: ["/api/rooms", id, "messages"],
    enabled: !!id,
  });

  // Combine server messages with local optimistic updates
  const allMessages = [...messages, ...localMessages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  // Filter messages by search
  const filteredMessages = searchQuery
    ? allMessages.filter(
        (m) =>
          m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.senderName.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : allMessages;

  // Subscribe to WebSocket events
  useEffect(() => {
    if (!id || !user) return;

    joinRoom(id);

    const unsubMessage = subscribe("message", (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms", id, "messages"] });
      setLocalMessages([]);
    });

    const unsubUserJoined = subscribe("user_joined", () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms", id] });
    });

    const unsubUserLeft = subscribe("user_left", () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rooms", id] });
    });

    const unsubRemoved = subscribe("user_removed", (data) => {
      if (data.userId === user.id) {
        toast({
          title: "Removed from room",
          description: "You have been removed from this room",
          variant: "destructive",
        });
        navigate("/dashboard");
      }
      queryClient.invalidateQueries({ queryKey: ["/api/rooms", id] });
    });

    return () => {
      leaveRoom(id);
      unsubMessage();
      unsubUserJoined();
      unsubUserLeft();
      unsubRemoved();
    };
  }, [id, user, joinRoom, leaveRoom, subscribe, navigate, toast]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [filteredMessages.length]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !id || !user) return;

    // Optimistic update
    const optimisticMessage: Message = {
      id: `temp-${Date.now()}`,
      roomId: id,
      senderId: user.id,
      senderName: user.name,
      content: message.trim(),
      isAI: false,
      createdAt: new Date(),
    };
    setLocalMessages((prev) => [...prev, optimisticMessage]);

    sendMessage(id, message.trim());
    setMessage("");
    inputRef.current?.focus();
  };

  const handleAskAI = () => {
    if (!id || isAILoading) return;
    setIsAILoading(true);
    askAI(id);
    
    // AI response comes through WebSocket, we'll reset loading when message arrives
    const timeout = setTimeout(() => setIsAILoading(false), 30000);
    const unsub = subscribe("message", (data) => {
      if (data.isAI) {
        setIsAILoading(false);
        clearTimeout(timeout);
        unsub();
      }
    });
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast({
        title: "Failed to copy",
        description: "Please copy manually",
        variant: "destructive",
      });
    }
  };

  const handleRemoveUser = (userId: string) => {
    if (!id) return;
    removeUser(id, userId);
  };

  const handleLeaveRoom = () => {
    navigate("/dashboard");
  };

  if (!user) {
    navigate("/");
    return null;
  }

  const isAdmin = room?.adminId === user.id;
  const roomOnlineUsers = Array.from(onlineUsers.values());

  // Group messages by date
  const messagesByDate = filteredMessages.reduce((acc, msg) => {
    const date = formatDate(msg.createdAt);
    if (!acc[date]) acc[date] = [];
    acc[date].push(msg);
    return acc;
  }, {} as Record<string, Message[]>);

  if (roomLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4">
        <MessageSquare className="h-12 w-12 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Room not found</h1>
        <Button onClick={() => navigate("/dashboard")} data-testid="button-back-dashboard">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b flex-shrink-0">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLeaveRoom}
              data-testid="button-leave-room"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <h1 className="font-semibold truncate">{room.name}</h1>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <button
                  onClick={handleCopyCode}
                  className="font-mono flex items-center gap-1 hover:text-foreground transition-colors"
                  data-testid="button-copy-room-code"
                >
                  {room.code}
                  {copiedCode ? (
                    <Check className="h-3 w-3 text-green-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
                <span className="text-muted-foreground/50">|</span>
                <span>{roomOnlineUsers.length} online</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowSearch(!showSearch)}
              data-testid="button-toggle-search"
            >
              <Search className="h-5 w-5" />
            </Button>
            <ThemeToggle />
            
            {/* Mobile users sheet */}
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  data-testid="button-show-users-mobile"
                >
                  <Users className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Online Users ({roomOnlineUsers.length})</SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-1">
                  {roomOnlineUsers.map((u) => (
                    <div key={u.id} className="group">
                      <OnlineUser
                        user={u}
                        isAdmin={u.id === room.adminId}
                        isCurrentUser={u.id === user.id}
                        canRemove={isAdmin}
                        onRemove={() => handleRemoveUser(u.id)}
                      />
                    </div>
                  ))}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {/* Search bar */}
        {showSearch && (
          <div className="px-4 pb-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search messages..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-messages"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setSearchQuery("")}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Messages area */}
        <div className="flex-1 flex flex-col">
          <ScrollArea className="flex-1 px-4">
            <div className="py-4 space-y-4">
              {messagesLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-3">
                      <Skeleton className="h-8 w-8 rounded-full" />
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-16 w-64 rounded-lg" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-12 text-center">
                  <div className="p-4 rounded-full bg-muted mb-4">
                    <MessageSquare className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <h3 className="font-medium mb-1">
                    {searchQuery ? "No messages found" : "No messages yet"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {searchQuery
                      ? "Try a different search term"
                      : "Start the conversation or ask the AI!"}
                  </p>
                </div>
              ) : (
                Object.entries(messagesByDate).map(([date, msgs]) => (
                  <div key={date}>
                    <div className="flex items-center gap-4 my-4">
                      <div className="flex-1 border-t" />
                      <span className="text-xs text-muted-foreground px-2">{date}</span>
                      <div className="flex-1 border-t" />
                    </div>
                    <div className="space-y-3">
                      {msgs.map((msg, idx) => {
                        const prevMsg = msgs[idx - 1];
                        const showAvatar =
                          !prevMsg ||
                          prevMsg.senderId !== msg.senderId ||
                          msg.isAI ||
                          prevMsg.isAI;
                        return (
                          <MessageCard
                            key={msg.id}
                            message={msg}
                            isOwn={msg.senderId === user.id}
                            showAvatar={showAvatar}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Message input */}
          <div className="border-t p-4">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleAskAI}
                disabled={isAILoading || !isConnected}
                className="flex-shrink-0"
                data-testid="button-ask-ai"
              >
                {isAILoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span className="ml-2 hidden sm:inline">Ask AI</span>
              </Button>
              <Input
                ref={inputRef}
                placeholder="Type a message..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={!isConnected}
                data-testid="input-message"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!message.trim() || !isConnected}
                data-testid="button-send-message"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
            {!isConnected && (
              <p className="text-xs text-amber-500 mt-2 flex items-center gap-1">
                <Circle className="h-2 w-2 fill-current" />
                Reconnecting...
              </p>
            )}
          </div>
        </div>

        {/* Desktop online users sidebar */}
        <aside className="hidden lg:flex w-64 border-l flex-col">
          <div className="p-4 border-b">
            <h2 className="font-semibold text-sm">Online Users ({roomOnlineUsers.length})</h2>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {roomOnlineUsers.map((u) => (
                <div key={u.id} className="group">
                  <OnlineUser
                    user={u}
                    isAdmin={u.id === room.adminId}
                    isCurrentUser={u.id === user.id}
                    canRemove={isAdmin}
                    onRemove={() => handleRemoveUser(u.id)}
                  />
                </div>
              ))}
            </div>
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}
