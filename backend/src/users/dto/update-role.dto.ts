import { IsEnum } from 'class-validator';
import { UserRole } from '../user.entity';

export class UpdateRoleDto {
  @IsEnum(UserRole, { message: 'Role must be one of: admin, analyst, viewer.' })
  role!: UserRole;
}
