import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { CryptoUtil } from './crypto.util';
import { SignUpDto, SignInDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiry: string;
  private readonly refreshExpiry: string;

  constructor(private readonly usersService: UsersService) {
    this.accessSecret = process.env.JWT_ACCESS_SECRET || 'access-secret';
    this.refreshSecret = process.env.JWT_REFRESH_SECRET || 'refresh-secret';
    this.accessExpiry = process.env.JWT_ACCESS_EXPIRY || '15m';
    this.refreshExpiry = process.env.JWT_REFRESH_EXPIRY || '7d';
  }

  async signUp(dto: SignUpDto) {
    // Validate input
    this.validateEmail(dto.email);
    this.validatePassword(dto.password);
    this.validateName(dto.name);

    // Check if user exists
    const existingUser = await this.usersService.findByEmail(dto.email);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Hash password
    const hashedPassword = await CryptoUtil.hashPassword(dto.password);

    // Create user
    const user = await this.usersService.create(dto.email, hashedPassword, dto.name);

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user.id, user.email);

    // Save refresh token
    const refreshExpiresAt = this.getRefreshTokenExpiry();
    await this.usersService.saveRefreshToken(user.id, refreshToken, refreshExpiresAt);

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      accessToken,
      refreshToken,
    };
  }

  async signIn(dto: SignInDto) {
    // Validate input
    this.validateEmail(dto.email);
    this.validatePassword(dto.password);

    // Find user
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify password
    const isPasswordValid = await CryptoUtil.verifyPassword(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user.id, user.email);

    // Save refresh token
    const refreshExpiresAt = this.getRefreshTokenExpiry();
    await this.usersService.saveRefreshToken(user.id, refreshToken, refreshExpiresAt);

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      accessToken,
      refreshToken,
    };
  }

  async refresh(refreshToken: string) {
    try {
      // Verify refresh token
      const payload = CryptoUtil.verifyJWT(refreshToken, this.refreshSecret);

      // Check if token exists in database
      const storedToken = await this.usersService.findRefreshToken(payload.sub, refreshToken);
      if (!storedToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Get user
      const user = await this.usersService.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // Generate new tokens
      const tokens = this.generateTokens(user.id, user.email);

      // Save new refresh token and delete old one
      const refreshExpiresAt = this.getRefreshTokenExpiry();
      await this.usersService.deleteRefreshToken(user.id, refreshToken);
      await this.usersService.saveRefreshToken(user.id, tokens.refreshToken, refreshExpiresAt);

      return {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async signOut(userId: number, refreshToken: string) {
    await this.usersService.deleteRefreshToken(userId, refreshToken);
  }

  async validateAccessToken(token: string) {
    try {
      const payload = CryptoUtil.verifyJWT(token, this.accessSecret);
      const user = await this.usersService.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException('User not found');
      }
      return user;
    } catch (error) {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  private generateTokens(userId: number, email: string) {
    const accessPayload = { sub: userId, email, type: 'access' };
    const refreshPayload = { sub: userId, email, type: 'refresh' };

    const accessToken = CryptoUtil.generateJWT(accessPayload, this.accessSecret, this.accessExpiry);
    const refreshToken = CryptoUtil.generateJWT(refreshPayload, this.refreshSecret, this.refreshExpiry);

    return { accessToken, refreshToken };
  }

  private getRefreshTokenExpiry(): Date {
    const expiry = this.parseExpiry(this.refreshExpiry);
    return new Date(Date.now() + expiry * 1000);
  }

  private parseExpiry(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 604800; // 7 days default

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's': return value;
      case 'm': return value * 60;
      case 'h': return value * 3600;
      case 'd': return value * 86400;
      default: return 604800;
    }
  }

  private validateEmail(email: string): void {
    if (!email || typeof email !== 'string') {
      throw new ConflictException('Email is required');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ConflictException('Invalid email format');
    }
  }

  private validatePassword(password: string): void {
    if (!password || typeof password !== 'string') {
      throw new ConflictException('Password is required');
    }
    if (password.length < 6) {
      throw new ConflictException('Password must be at least 6 characters long');
    }
  }

  private validateName(name: string): void {
    if (!name || typeof name !== 'string') {
      throw new ConflictException('Name is required');
    }
    if (name.trim().length < 2) {
      throw new ConflictException('Name must be at least 2 characters long');
    }
  }
}