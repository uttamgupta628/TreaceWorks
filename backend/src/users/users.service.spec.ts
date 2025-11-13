import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { DatabaseService } from '../database/database.service';

describe('UsersService', () => {
  let service: UsersService;
  let dbService: DatabaseService;

  const mockDatabaseService = {
    query: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: DatabaseService,
          useValue: mockDatabaseService,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    dbService = module.get<DatabaseService>(DatabaseService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const testCases = [
      {
        name: 'should create user with valid data',
        email: 'test@example.com',
        password: 'hashedPassword123',
        userName: 'Test User',
        expectedResult: {
          id: 1,
          email: 'test@example.com',
          password: 'hashedPassword123',
          name: 'Test User',
        },
      },
      {
        name: 'should create user with special characters in name',
        email: 'special@example.com',
        password: 'hashed456',
        userName: "O'Brien-Smith",
        expectedResult: {
          id: 2,
          email: 'special@example.com',
          password: 'hashed456',
          name: "O'Brien-Smith",
        },
      },
    ];

    testCases.forEach(({ name, email, password, userName, expectedResult }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue({ rows: [expectedResult] });

        const result = await service.create(email, password, userName);

        expect(dbService.query).toHaveBeenCalledWith(
          'INSERT INTO users (email, password, name) VALUES ($1, $2, $3) RETURNING *',
          [email, password, userName],
        );
        expect(result).toEqual(expectedResult);
      });
    });
  });

  describe('findByEmail', () => {
    const testCases = [
      {
        name: 'should return user when found',
        email: 'found@example.com',
        dbResponse: {
          rows: [{ id: 1, email: 'found@example.com', name: 'Found User' }],
        },
        expectedResult: { id: 1, email: 'found@example.com', name: 'Found User' },
      },
      {
        name: 'should return null when user not found',
        email: 'notfound@example.com',
        dbResponse: { rows: [] },
        expectedResult: null,
      },
    ];

    testCases.forEach(({ name, email, dbResponse, expectedResult }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue(dbResponse);

        const result = await service.findByEmail(email);

        expect(dbService.query).toHaveBeenCalledWith(
          'SELECT * FROM users WHERE email = $1',
          [email],
        );
        expect(result).toEqual(expectedResult);
      });
    });
  });

  describe('findById', () => {
    const testCases = [
      {
        name: 'should return user when found by id',
        userId: 1,
        dbResponse: { rows: [{ id: 1, email: 'user@example.com' }] },
        expectedResult: { id: 1, email: 'user@example.com' },
      },
      {
        name: 'should return null when user not found by id',
        userId: 999,
        dbResponse: { rows: [] },
        expectedResult: null,
      },
    ];

    testCases.forEach(({ name, userId, dbResponse, expectedResult }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue(dbResponse);

        const result = await service.findById(userId);

        expect(dbService.query).toHaveBeenCalledWith(
          'SELECT * FROM users WHERE id = $1',
          [userId],
        );
        expect(result).toEqual(expectedResult);
      });
    });
  });

  describe('saveRefreshToken', () => {
    const testCases = [
      {
        name: 'should save new refresh token',
        userId: 1,
        token: 'token123',
        expiresAt: new Date('2025-12-31'),
      },
      {
        name: 'should update existing refresh token',
        userId: 2,
        token: 'token456',
        expiresAt: new Date('2026-01-01'),
      },
    ];

    testCases.forEach(({ name, userId, token, expiresAt }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue({ rows: [] });

        await service.saveRefreshToken(userId, token, expiresAt);

        expect(dbService.query).toHaveBeenCalledWith(
          'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3) ON CONFLICT (user_id, token) DO UPDATE SET expires_at = $3',
          [userId, token, expiresAt],
        );
      });
    });
  });

  describe('findRefreshToken', () => {
    const testCases = [
      {
        name: 'should return valid refresh token',
        userId: 1,
        token: 'validToken',
        dbResponse: { rows: [{ id: 1, user_id: 1, token: 'validToken' }] },
        expectedResult: { id: 1, user_id: 1, token: 'validToken' },
      },
      {
        name: 'should return null for expired token',
        userId: 1,
        token: 'expiredToken',
        dbResponse: { rows: [] },
        expectedResult: null,
      },
      {
        name: 'should return null for non-existent token',
        userId: 1,
        token: 'nonExistentToken',
        dbResponse: { rows: [] },
        expectedResult: null,
      },
    ];

    testCases.forEach(({ name, userId, token, dbResponse, expectedResult }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue(dbResponse);

        const result = await service.findRefreshToken(userId, token);

        expect(dbService.query).toHaveBeenCalledWith(
          'SELECT * FROM refresh_tokens WHERE user_id = $1 AND token = $2 AND expires_at > NOW()',
          [userId, token],
        );
        expect(result).toEqual(expectedResult);
      });
    });
  });

  describe('deleteRefreshToken', () => {
    const testCases = [
      { name: 'should delete specific refresh token', userId: 1, token: 'token123' },
      { name: 'should handle deletion of non-existent token', userId: 2, token: 'nonExistent' },
    ];

    testCases.forEach(({ name, userId, token }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue({ rows: [] });

        await service.deleteRefreshToken(userId, token);

        expect(dbService.query).toHaveBeenCalledWith(
          'DELETE FROM refresh_tokens WHERE user_id = $1 AND token = $2',
          [userId, token],
        );
      });
    });
  });

  describe('deleteAllRefreshTokens', () => {
    const testCases = [
      { name: 'should delete all tokens for user with id 1', userId: 1 },
      { name: 'should delete all tokens for user with id 2', userId: 2 },
      { name: 'should handle user with no tokens', userId: 999 },
    ];

    testCases.forEach(({ name, userId }) => {
      it(name, async () => {
        mockDatabaseService.query.mockResolvedValue({ rows: [] });

        await service.deleteAllRefreshTokens(userId);

        expect(dbService.query).toHaveBeenCalledWith(
          'DELETE FROM refresh_tokens WHERE user_id = $1',
          [userId],
        );
      });
    });
  });

  describe('cleanExpiredTokens', () => {
    it('should clean all expired tokens', async () => {
      mockDatabaseService.query.mockResolvedValue({ rows: [] });

      await service.cleanExpiredTokens();

      expect(dbService.query).toHaveBeenCalledWith(
        'DELETE FROM refresh_tokens WHERE expires_at < NOW()',
      );
    });
  });
});