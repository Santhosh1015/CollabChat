import {
  users,
  rooms,
  roomMembers,
  messages,
  type User,
  type InsertUser,
  type Room,
  type InsertRoom,
  type RoomMember,
  type InsertRoomMember,
  type Message,
  type InsertMessage,
  type RoomWithMembers,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, ilike, or } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Rooms
  getRoom(id: string): Promise<Room | undefined>;
  getRoomByCode(code: string): Promise<Room | undefined>;
  getRoomWithMembers(id: string): Promise<RoomWithMembers | undefined>;
  getUserRooms(userId: string): Promise<Room[]>;
  createRoom(room: InsertRoom & { code: string }): Promise<Room>;
  
  // Room Members
  addRoomMember(member: InsertRoomMember): Promise<RoomMember>;
  removeRoomMember(roomId: string, userId: string): Promise<void>;
  isRoomMember(roomId: string, userId: string): Promise<boolean>;
  getRoomMembers(roomId: string): Promise<(RoomMember & { user: User })[]>;
  
  // Messages
  getRoomMessages(roomId: string, limit?: number): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  searchMessages(roomId: string, query: string): Promise<Message[]>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  // Rooms
  async getRoom(id: string): Promise<Room | undefined> {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, id));
    return room || undefined;
  }

  async getRoomByCode(code: string): Promise<Room | undefined> {
    const [room] = await db.select().from(rooms).where(eq(rooms.code, code));
    return room || undefined;
  }

  async getRoomWithMembers(id: string): Promise<RoomWithMembers | undefined> {
    const room = await this.getRoom(id);
    if (!room) return undefined;

    const admin = await this.getUser(room.adminId);
    if (!admin) return undefined;

    const members = await this.getRoomMembers(id);

    return {
      ...room,
      admin,
      members,
    };
  }

  async getUserRooms(userId: string): Promise<Room[]> {
    const memberRooms = await db
      .select({ room: rooms })
      .from(roomMembers)
      .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
      .where(eq(roomMembers.userId, userId));

    return memberRooms.map((r) => r.room);
  }

  async createRoom(room: InsertRoom & { code: string }): Promise<Room> {
    const [newRoom] = await db.insert(rooms).values(room).returning();
    return newRoom;
  }

  // Room Members
  async addRoomMember(member: InsertRoomMember): Promise<RoomMember> {
    // Check if already a member
    const existing = await db
      .select()
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.roomId, member.roomId),
          eq(roomMembers.userId, member.userId)
        )
      );

    if (existing.length > 0) {
      return existing[0];
    }

    const [newMember] = await db.insert(roomMembers).values(member).returning();
    return newMember;
  }

  async removeRoomMember(roomId: string, userId: string): Promise<void> {
    await db
      .delete(roomMembers)
      .where(
        and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))
      );
  }

  async isRoomMember(roomId: string, userId: string): Promise<boolean> {
    const [member] = await db
      .select()
      .from(roomMembers)
      .where(
        and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))
      );
    return !!member;
  }

  async getRoomMembers(roomId: string): Promise<(RoomMember & { user: User })[]> {
    const members = await db
      .select()
      .from(roomMembers)
      .innerJoin(users, eq(roomMembers.userId, users.id))
      .where(eq(roomMembers.roomId, roomId));

    return members.map((m) => ({
      ...m.room_members,
      user: m.users,
    }));
  }

  // Messages
  async getRoomMessages(roomId: string, limit = 100): Promise<Message[]> {
    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.roomId, roomId))
      .orderBy(desc(messages.createdAt))
      .limit(limit);

    return msgs.reverse();
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [newMessage] = await db.insert(messages).values(message).returning();
    return newMessage;
  }

  async searchMessages(roomId: string, query: string): Promise<Message[]> {
    const msgs = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.roomId, roomId),
          or(
            ilike(messages.content, `%${query}%`),
            ilike(messages.senderName, `%${query}%`)
          )
        )
      )
      .orderBy(desc(messages.createdAt))
      .limit(50);

    return msgs.reverse();
  }
}

export const storage = new DatabaseStorage();
