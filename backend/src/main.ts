import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

// Manual cookie parser implementation
function parseCookies(cookieHeader: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  cookieHeader.split(';').forEach(cookie => {
    const [name, ...rest] = cookie.split('=');
    const value = rest.join('=').trim();
    if (name && value) {
      cookies[name.trim()] = decodeURIComponent(value);
    }
  });

  return cookies;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Manual cookie parsing middleware
  app.use((req: any, res: any, next: any) => {
    const cookieHeader = req.headers.cookie;
    req.cookies = parseCookies(cookieHeader || '');
    next();
  });

  // Enable CORS with credentials
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`🚀 Backend running on http://localhost:${port}`);
}

bootstrap();