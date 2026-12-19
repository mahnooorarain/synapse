import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { ColumnMapping } from '../data-processing';
import { MAX_MANUAL_ROWS, MAX_PASTE_BYTES } from '../dataset-sources';

export class PasteDatasetDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  /** Tab-separated (Excel/Sheets copy) or CSV text, header row included. */
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASTE_BYTES)
  content!: string;

  /**
   * Optional column mapping: either an object
   * ({"revenue":"Total Sales"}) or the same as a JSON string, matching the
   * upload endpoint. Shape is validated in the service (parseMappingInput).
   */
  @IsOptional()
  mapping?: ColumnMapping | string;
}

export class GoogleSheetsDatasetDto {
  /** https://docs.google.com/spreadsheets/d/<id>/... link (validated server-side). */
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsUUID()
  workspaceId?: string;
}

export class SampleDatasetDto {
  @IsOptional()
  @IsUUID()
  workspaceId?: string;
}

export class ManualRowDto {
  @IsDateString()
  date!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  product!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  customer?: string;

  @IsNumber()
  @IsPositive()
  quantity!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;

  /** Total cost for this row (not per unit), matching the upload pipeline. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;
}

export class ManualDatasetDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_MANUAL_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ManualRowDto)
  rows!: ManualRowDto[];
}

export class AppendManualRowsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_MANUAL_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ManualRowDto)
  rows!: ManualRowDto[];
}
