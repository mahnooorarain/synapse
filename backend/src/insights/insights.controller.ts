import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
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

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly insights: InsightsService) {}

  @Post('ask')
  ask(@Req() request: AuthenticatedRequest, @Body() dto: AskAiDto) {
    return this.insights.askAi(request.user!.id, dto.datasetId, dto.question, dto.conversationId);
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

@Controller('forecast')
@UseGuards(JwtAuthGuard)
export class ForecastController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  generate(@Req() request: AuthenticatedRequest, @Body() dto: GenerateForecastDto) {
    return this.insights.generateForecast(request.user!.id, dto.datasetId, dto.horizonMonths ?? 3);
  }

  @Get(':datasetId')
  latest(
    @Req() request: AuthenticatedRequest,
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
  ) {
    return this.insights.latestForecast(request.user!.id, datasetId);
  }
}

@Controller('anomalies')
@UseGuards(JwtAuthGuard)
export class AnomaliesController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: AnomaliesQueryDto) {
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
@UseGuards(JwtAuthGuard)
export class RecommendationsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  generate(
    @Req() request: AuthenticatedRequest,
    @Body() dto: GenerateRecommendationsDto,
  ) {
    return this.insights.generateRecommendations(request.user!.id, dto.datasetId);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: DatasetQueryDto) {
    return this.insights.listRecommendations(request.user!.id, query.datasetId);
  }
}

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly insights: InsightsService) {}

  @Post('generate')
  generate(@Req() request: AuthenticatedRequest, @Body() dto: GenerateReportDto) {
    return this.insights.generateReport(request.user!.id, dto.datasetId, dto.type);
  }

  // Declared before :id so "export" is never treated as a report id.
  @Get('export/csv')
  async exportCsv(
    @Req() request: AuthenticatedRequest,
    @Query() query: CsvExportQueryDto,
    @Res() response: Response,
  ) {
    const { fileName, csv } = await this.insights.csvExport(
      request.user!.id,
      query.datasetId,
      query.kind ?? 'records',
    );
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.send(csv);
  }

  @Get('export/xlsx')
  async exportXlsx(
    @Req() request: AuthenticatedRequest,
    @Query() query: CsvExportQueryDto,
    @Res() response: Response,
  ) {
    const { fileName, buffer } = await this.insights.xlsxExport(
      request.user!.id,
      query.datasetId,
      query.kind ?? 'records',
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
    return this.insights.listReports(request.user!.id);
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.insights.getReport(request.user!.id, id);
  }
}
