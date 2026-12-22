import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user.entity';
import { streamAskResponse } from './ask-stream';
import {
  AnomaliesQueryDto,
  AskAiDto,
  CsvExportQueryDto,
  DatasetQueryDto,
  GenerateForecastDto,
  GenerateRecommendationsDto,
  GenerateReportDto,
  HistoryQueryDto,
} from './dto/insights.dto';
import { InsightsService } from './insights.service';

/**
 * Role policy for insights: generation/AI/export endpoints require
 * admin or analyst; plain GET reads stay open to viewers too.
 * RolesGuard re-reads the caller's current role from the database.
 */
const CAN_GENERATE = [UserRole.ADMIN, UserRole.ANALYST] as const;

@Controller('ai')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiController {
  constructor(private readonly insights: InsightsService) {}

  @Post('ask')
  @Roles(...CAN_GENERATE)
  ask(@Req() request: AuthenticatedRequest, @Body() dto: AskAiDto) {
    return this.insights.askAi(request.user!.id, dto.datasetId, dto.question, dto.conversationId);
  }

  /** Streaming version of ask (SSE: meta -> token... -> done | error). */
  @Post('ask/stream')
  @Roles(...CAN_GENERATE)
  askStream(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AskAiDto,
    @Res() response: Response,
  ) {
    return streamAskResponse(request, response, this.insights, dto);
  }

  @Get('history')
  history(@Req() request: AuthenticatedRequest, @Query() query: HistoryQueryDto) {
    return this.insights.aiHistory(request.user!.id, query.datasetId);
  }

  @Get('conversations/:id')
  conversation(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.insights.getConversation(request.user!.id, id);
  }
}

/**
 * Alias so the streaming endpoint is also reachable as
 * POST /api/insights/ask/stream (same handler, same DTO, same roles).
 */
@Controller('insights')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InsightsStreamController {
  constructor(private readonly insights: InsightsService) {}

  @Post('ask/stream')
  @Roles(...CAN_GENERATE)
  askStream(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AskAiDto,
    @Res() response: Response,
  ) {
    return streamAskResponse(request, response, this.insights, dto);
  }
}

@Controller('forecast')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ForecastController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  @Roles(...CAN_GENERATE)
  generate(@Req() request: AuthenticatedRequest, @Body() dto: GenerateForecastDto) {
    return this.insights.generateForecast(request.user!.id, dto.datasetId, dto.horizonMonths ?? 3);
  }

  @Get(':datasetId')
  latest(
    @Req() request: AuthenticatedRequest,
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
  ) {
    return this.insights.latestForecast(request.user!.id, datasetId, request.user!.role);
  }
}

@Controller('anomalies')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnomaliesController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: AnomaliesQueryDto) {
    // refresh=true re-runs detection and replaces the persisted run — that
    // is generation, so viewers (read-only) may not request it. Plain reads
    // (including the first-run auto-detect) stay available to all roles.
    if (query.refresh && request.user!.role === UserRole.VIEWER) {
      throw new ForbiddenException(
        'Your role (viewer) does not allow re-running anomaly detection. Required role: admin or analyst.',
      );
    }
    return this.insights.listAnomalies(
      request.user!.id,
      query.datasetId,
      query.severity,
      query.metric,
      query.refresh ?? false,
    );
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.insights.getAnomaly(request.user!.id, id);
  }
}

@Controller('recommendations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RecommendationsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  @Roles(...CAN_GENERATE)
  generate(
    @Req() request: AuthenticatedRequest,
    @Body() dto: GenerateRecommendationsDto,
  ) {
    return this.insights.generateRecommendations(request.user!.id, dto.datasetId);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: DatasetQueryDto) {
    return this.insights.listRecommendations(request.user!.id, query.datasetId, request.user!.role);
  }
}

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  @Roles(...CAN_GENERATE)
  generate(@Req() request: AuthenticatedRequest, @Body() dto: GenerateReportDto) {
    return this.insights.generateReport(
      request.user!.id,
      dto.datasetId,
      dto.type,
      request.user!.email,
    );
  }

  // Exports are GETs but still analyst/admin only (viewers are read-only
  // inside the app; downloading data out is not a plain read).
  // Declared before :id so "export" is never treated as a report id.
  @Get('export/csv')
  @Roles(...CAN_GENERATE)
  async exportCsv(
    @Req() request: AuthenticatedRequest,
    @Query() query: CsvExportQueryDto,
    @Res() response: Response,
  ) {
    const { fileName, csv } = await this.insights.csvExport(
      request.user!.id,
      query.datasetId,
      query.kind ?? 'records',
      request.user!.email,
    );
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.send(csv);
  }

  @Get('export/xlsx')
  @Roles(...CAN_GENERATE)
  async exportXlsx(
    @Req() request: AuthenticatedRequest,
    @Query() query: CsvExportQueryDto,
    @Res() response: Response,
  ) {
    const { fileName, buffer } = await this.insights.xlsxExport(
      request.user!.id,
      query.datasetId,
      query.kind ?? 'records',
      request.user!.email,
    );
    response.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.setHeader('Content-Length', String(buffer.length));
    response.send(buffer);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.insights.listReports(request.user!.id, request.user!.role);
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.insights.getReport(request.user!.id, id);
  }
}
