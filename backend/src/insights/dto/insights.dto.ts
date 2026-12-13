import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { REPORT_TYPES, ReportType } from '../entities';

export class AskAiDto {
  @IsUUID()
  datasetId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  question!: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;
}

export class HistoryQueryDto {
  @IsOptional()
  @IsUUID()
  datasetId?: string;
}

export class GenerateForecastDto {
  @IsUUID()
  datasetId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  horizonMonths?: number;
}

export class DatasetQueryDto {
  @IsUUID()
  datasetId!: string;
}

export class AnomaliesQueryDto {
  @IsUUID()
  datasetId!: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'critical'])
  severity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  metric?: string;

  /** Force re-running detection instead of returning the persisted run. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  refresh?: boolean;
}

export class GenerateRecommendationsDto {
  @IsUUID()
  datasetId!: string;
}

export class GenerateReportDto {
  @IsUUID()
  datasetId!: string;

  @IsIn(REPORT_TYPES as unknown as string[])
  type!: ReportType;
}

export class CsvExportQueryDto {
  @IsUUID()
  datasetId!: string;

  @IsOptional()
  @IsIn(['records', 'products', 'categories', 'revenue'])
  kind?: 'records' | 'products' | 'categories' | 'revenue';
}
