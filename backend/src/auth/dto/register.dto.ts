import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole } from '../../users/user.entity';

export class RegisterDto {
  @IsString()
  @MinLength(2, { message: 'Name must be at least 2 characters.' })
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(255)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters.' })
  @MaxLength(72)
  password!: string;

  /**
   * Role chosen at registration (admin / analyst / viewer).
   * Optional — defaults to analyst. Exception: the very first account ever
   * created is always forced to admin (bootstrap), whatever is sent here.
   */
  @IsOptional()
  @IsEnum(UserRole, { message: 'Role must be one of: admin, analyst, viewer.' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  role?: UserRole;
}
