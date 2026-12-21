import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuthModule } from '../auth/auth.module';
import { DatasetsModule } from '../datasets/datasets.module';
import {
  AIConversation,
  AIMessage,
  Anomaly,
  Forecast,
  Recommendation,
  Report,
} from './entities';
import { GeminiClient } from './gemini.client';
import {
  AiController,
  AnomaliesController,
  ForecastController,
  InsightsStreamController,
  RecommendationsController,
  ReportsController,
} from './insights.controller';
import { InsightsService } from './insights.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AIConversation,
      AIMessage,
      Forecast,
      Anomaly,
      Recommendation,
      Report,
    ]),
    AuthModule,
    DatasetsModule,
    AnalyticsModule,
  ],
  controllers: [
    AiController,
    InsightsStreamController,
    ForecastController,
    AnomaliesController,
    RecommendationsController,
    ReportsController,
  ],
  providers: [InsightsService, GeminiClient],
  exports: [InsightsService],
})
export class InsightsModule {}
