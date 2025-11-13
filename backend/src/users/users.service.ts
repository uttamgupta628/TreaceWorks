import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface User {
  id: number;
  email: string;
  password: string;
  name: string;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  async create(email: string, password: string, name: string): Promise<User> {
    const result = await this.db.query(
      'INSERT INTO users (email, password, name) VALUES ($1, $2, $3) RETURNING *',
      [email, password, name],
    );
    return result.rows[0];
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.db.query(
      'SELECT * FROM users WHERE email = $1',
      [email],
    );
    return result.rows[0] || null;
  }

  async findById(id: number): Promise<User | null> {
    const result = await this.db.query(
      'SELECT * FROM users WHERE id = $1',
      [id],
    );
    return result.rows[0] || null;
  }

  async saveRefreshToken(userId: number, token: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3) ON CONFLICT (user_id, token) DO UPDATE SET expires_at = $3',
      [userId, token, expiresAt],
    );
  }

  async findRefreshToken(userId: number, token: string): Promise<any> {
    const result = await this.db.query(
      'SELECT * FROM refresh_tokens WHERE user_id = $1 AND token = $2 AND expires_at > NOW()',
      [userId, token],
    );
    return result.rows[0] || null;
  }

  async deleteRefreshToken(userId: number, token: string): Promise<void> {
    await this.db.query(
      'DELETE FROM refresh_tokens WHERE user_id = $1 AND token = $2',
      [userId, token],
    );
  }

  async deleteAllRefreshTokens(userId: number): Promise<void> {
    await this.db.query(
      'DELETE FROM refresh_tokens WHERE user_id = $1',
      [userId],
    );
  }

  async cleanExpiredTokens(): Promise<void> {
    await this.db.query(
      'DELETE FROM refresh_tokens WHERE expires_at < NOW()',
    );
  }
}