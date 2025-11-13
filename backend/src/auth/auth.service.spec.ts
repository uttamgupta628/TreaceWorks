import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { CryptoUtil } from './crypto.util';

jest.mock('./crypto.util');

describe('AuthService', () => {
  let service: AuthService;
  let usersService: UsersService;

  const mockUsersService = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    saveRefreshToken: jest.fn(),
    findRefreshToken: jest.fn(),
    deleteRefreshToken: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get<UsersService>(UsersService);

    // Reset environment variables
    process.env.JWT_ACCESS_SECRET = 'test-access-secret';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
    process.env.JWT_ACCESS_EXPIRY = '15m';
    process.env.JWT_REFRESH_EXPIRY = '7d';
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('signUp', () => {
    const validSignUpCases = [
      {
        name: 'should successfully create user with valid data',
        dto: { email: 'test@example.com', password: 'password123', name: 'Test User' },
        hashedPassword: 'hashed_password',
        createdUser: { id: 1, email: 'test@example.com', name: 'Test User' },
        tokens: { accessToken: 'access_token', refreshToken: 'refresh_token' },
      },
      {
        name: 'should create user with long name',
        dto: { email: 'long@example.com', password: 'securePass', name: 'Very Long Name Here' },
        hashedPassword: 'hashed_long',
        createdUser: { id: 2, email: 'long@example.com', name: 'Very Long Name Here' },
        tokens: { accessToken: 'access_long', refreshToken: 'refresh_long' },
      },
    ];

    validSignUpCases.forEach(({ name, dto, hashedPassword, createdUser, tokens }) => {
      it(name, async () => {
        mockUsersService.findByEmail.mockResolvedValue(null);
        (CryptoUtil.hashPassword as jest.Mock).mockResolvedValue(hashedPassword);
        mockUsersService.create.mockResolvedValue(createdUser);
        (CryptoUtil.generateJWT as jest.Mock)
          .mockReturnValueOnce(tokens.accessToken)
          .mockReturnValueOnce(tokens.refreshToken);

        const result = await service.signUp(dto);

        expect(usersService.findByEmail).toHaveBeenCalledWith(dto.email);
        expect(CryptoUtil.hashPassword).toHaveBeenCalledWith(dto.password);
        expect(usersService.create).toHaveBeenCalledWith(dto.email, hashedPassword, dto.name);
        expect(result).toEqual({
          user: { id: createdUser.id, email: createdUser.email, name: createdUser.name },
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
      });
    });

    const invalidSignUpCases = [
      {
        name: 'should throw ConflictException if user already exists',
        dto: { email: 'existing@example.com', password: 'password', name: 'User' },
        existingUser: { id: 1, email: 'existing@example.com' },
        expectedError: ConflictException,
        expectedMessage: 'User with this email already exists',
      },
      {
        name: 'should throw ConflictException for invalid email',
        dto: { email: 'invalid-email', password: 'password123', name: 'User' },
        existingUser: null,
        expectedError: ConflictException,
        expectedMessage: 'Invalid email format',
      },
      {
        name: 'should throw ConflictException for short password',
        dto: { email: 'test@example.com', password: '123', name: 'User' },
        existingUser: null,
        expectedError: ConflictException,
        expectedMessage: 'Password must be at least 6 characters long',
      },
      {
        name: 'should throw ConflictException for short name',
        dto: { email: 'test@example.com', password: 'password123', name: 'A' },
        existingUser: null,
        expectedError: ConflictException,
        expectedMessage: 'Name must be at least 2 characters long',
      },
    ];

    invalidSignUpCases.forEach(({ name, dto, existingUser, expectedError, expectedMessage }) => {
      it(name, async () => {
        mockUsersService.findByEmail.mockResolvedValue(existingUser);

        await expect(service.signUp(dto)).rejects.toThrow(expectedError);
        await expect(service.signUp(dto)).rejects.toThrow(expectedMessage);
      });
    });
  });

  describe('signIn', () => {
    const validSignInCases = [
      {
        name: 'should successfully sign in with valid credentials',
        dto: { email: 'test@example.com', password: 'password123' },
        user: { id: 1, email: 'test@example.com', name: 'Test User', password: 'hashed_pass' },
        passwordValid: true,
        tokens: { accessToken: 'access_token', refreshToken: 'refresh_token' },
      },
      {
        name: 'should sign in user with complex password',
        dto: { email: 'complex@example.com', password: 'C0mpl3x!Pass' },
        user: { id: 2, email: 'complex@example.com', name: 'Complex', password: 'hashed_complex' },
        passwordValid: true,
        tokens: { accessToken: 'access_complex', refreshToken: 'refresh_complex' },
      },
    ];

    validSignInCases.forEach(({ name, dto, user, passwordValid, tokens }) => {
      it(name, async () => {
        mockUsersService.findByEmail.mockResolvedValue(user);
        (CryptoUtil.verifyPassword as jest.Mock).mockResolvedValue(passwordValid);
        (CryptoUtil.generateJWT as jest.Mock)
          .mockReturnValueOnce(tokens.accessToken)
          .mockReturnValueOnce(tokens.refreshToken);

        const result = await service.signIn(dto);

        expect(usersService.findByEmail).toHaveBeenCalledWith(dto.email);
        expect(CryptoUtil.verifyPassword).toHaveBeenCalledWith(dto.password, user.password);
        expect(result).toEqual({
          user: { id: user.id, email: user.email, name: user.name },
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
      });
    });

    const invalidSignInCases = [
      {
        name: 'should throw UnauthorizedException if user not found',
        dto: { email: 'notfound@example.com', password: 'password123' },
        user: null,
        expectedError: UnauthorizedException,
        expectedMessage: 'Invalid credentials',
      },
      {
        name: 'should throw UnauthorizedException for invalid password',
        dto: { email: 'test@example.com', password: 'wrongpassword' },
        user: { id: 1, email: 'test@example.com', password: 'hashed' },
        passwordValid: false,
        expectedError: UnauthorizedException,
        expectedMessage: 'Invalid credentials',
      },
    ];

    invalidSignInCases.forEach(({ name, dto, user, passwordValid, expectedError, expectedMessage }) => {
      it(name, async () => {
        mockUsersService.findByEmail.mockResolvedValue(user);
        if (user) {
          (CryptoUtil.verifyPassword as jest.Mock).mockResolvedValue(passwordValid);
        }

        await expect(service.signIn(dto)).rejects.toThrow(expectedError);
        await expect(service.signIn(dto)).rejects.toThrow(expectedMessage);
      });
    });
  });

  describe('refresh', () => {
    const validRefreshCases = [
      {
        name: 'should successfully refresh tokens',
        refreshToken: 'valid_refresh_token',
        payload: { sub: 1, email: 'test@example.com', type: 'refresh' },
        storedToken: { id: 1, user_id: 1, token: 'valid_refresh_token' },
        user: { id: 1, email: 'test@example.com', name: 'Test User' },
        newTokens: { accessToken: 'new_access', refreshToken: 'new_refresh' },
      },
    ];

    validRefreshCases.forEach(({ name, refreshToken, payload, storedToken, user, newTokens }) => {
      it(name, async () => {
        (CryptoUtil.verifyJWT as jest.Mock).mockReturnValue(payload);
        mockUsersService.findRefreshToken.mockResolvedValue(storedToken);
        mockUsersService.findById.mockResolvedValue(user);
        (CryptoUtil.generateJWT as jest.Mock)
          .mockReturnValueOnce(newTokens.accessToken)
          .mockReturnValueOnce(newTokens.refreshToken);

        const result = await service.refresh(refreshToken);

        expect(CryptoUtil.verifyJWT).toHaveBeenCalledWith(refreshToken, 'test-refresh-secret');
        expect(usersService.findRefreshToken).toHaveBeenCalledWith(payload.sub, refreshToken);
        expect(usersService.deleteRefreshToken).toHaveBeenCalledWith(user.id, refreshToken);
        expect(result).toEqual(newTokens);
      });
    });

    const invalidRefreshCases = [
      {
        name: 'should throw UnauthorizedException for invalid token',
        refreshToken: 'invalid_token',
        error: new Error('Invalid signature'),
      },
      {
        name: 'should throw UnauthorizedException for expired token',
        refreshToken: 'expired_token',
        error: new Error('Token expired'),
      },
    ];

    invalidRefreshCases.forEach(({ name, refreshToken, error }) => {
      it(name, async () => {
        (CryptoUtil.verifyJWT as jest.Mock).mockImplementation(() => {
          throw error;
        });

        await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
      });
    });
  });

  describe('validateAccessToken', () => {
    const validationCases = [
      {
        name: 'should successfully validate access token',
        token: 'valid_access_token',
        payload: { sub: 1, email: 'test@example.com', type: 'access' },
        user: { id: 1, email: 'test@example.com', name: 'Test' },
        shouldSucceed: true,
      },
      {
        name: 'should throw UnauthorizedException for invalid token',
        token: 'invalid_token',
        error: new Error('Invalid signature'),
        shouldSucceed: false,
      },
    ];

    validationCases.forEach(({ name, token, payload, user, error, shouldSucceed }) => {
      it(name, async () => {
        if (shouldSucceed) {
          (CryptoUtil.verifyJWT as jest.Mock).mockReturnValue(payload);
          mockUsersService.findById.mockResolvedValue(user);

          const result = await service.validateAccessToken(token);
          expect(result).toEqual(user);
        } else {
          (CryptoUtil.verifyJWT as jest.Mock).mockImplementation(() => {
            throw error;
          });

          await expect(service.validateAccessToken(token)).rejects.toThrow(UnauthorizedException);
        }
      });
    });
  });
});