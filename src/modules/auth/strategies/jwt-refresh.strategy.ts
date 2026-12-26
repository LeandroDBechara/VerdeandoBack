import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload } from 'src/common/interfaces';

export interface RefreshableUser {
  userId: string;
  role: string;
  exp?: number;
}

// Verifica la firma del token pero acepta los vencidos, para poder renovarlos.
@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: true,
      secretOrKey: configService.get<string>('JWT_SECRET_KEY'),
    });
  }

  async validate(payload: JwtPayload & { exp?: number }): Promise<RefreshableUser> {
    return { userId: payload.id, role: payload.role, exp: payload.exp };
  }
}
