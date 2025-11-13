import { Controller, Post, Get, Body, Res, Req, UseGuards, HttpCode } from '@nestjs/common';
import { Response, Request } from 'express';
import { AuthService } from './auth.service';
import { SignUpDto, SignInDto } from './dto/auth.dto';
import { JwtAuthGuard } from './guards/jwt.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  async signUp(@Body() dto: SignUpDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.signUp(dto);

    // Set cookies
    this.setAuthCookies(res, result.accessToken, result.refreshToken);

    return {
      message: 'User created successfully',
      user: result.user,
    };
  }

  @Post('signin')
  @HttpCode(200)
  async signIn(@Body() dto: SignInDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.signIn(dto);

    // Set cookies
    this.setAuthCookies(res, result.accessToken, result.refreshToken);

    return {
      message: 'Signed in successfully',
      user: result.user,
    };
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.refreshToken;
    
    if (!refreshToken) {
      throw new Error('No refresh token provided');
    }

    const result = await this.authService.refresh(refreshToken);

    // Set new cookies
    this.setAuthCookies(res, result.accessToken, result.refreshToken);

    return {
      message: 'Tokens refreshed successfully',
    };
  }

  @Post('signout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = req['user'];
    const refreshToken = req.cookies?.refreshToken;

    if (refreshToken) {
      await this.authService.signOut(user.id, refreshToken);
    }

    // Clear cookies
    res.clearCookie('accessToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    });

    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    });

    return {
      message: 'Signed out successfully',
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: Request) {
    const user = req['user'];
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    };
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    // Access token cookie - 15 minutes
    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    // Refresh token cookie - 7 days
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }
}