import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UploadDatasetDto {
  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  /** Optional JSON string, e.g. {"revenue":"Total Sales","orderDate":"Date"} */
  @IsOptional()
  @IsString()
  mapping?: string;
}
