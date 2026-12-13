import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { DataRecord } from './datasets/data-record.entity';
import { Dataset } from './datasets/dataset.entity';
import { DatasetsModule } from './datasets/datasets.module';
import { Workspace } from './workspaces/workspace.entity';
import { WorkspaceMember } from './workspaces/workspace-member.entity';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { HealthController } from './health.controller';
import {
  AIConversation,
  AIMessage,
  Anomaly,
  Forecast,
  Recommendation,
  Report,
} from './insights/entities';
import { InsightsModule } from './insights/insights.module';
import { User } from './users/user.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        const sslEnabled = config.get<string>('DATABASE_SSL', 'true') === 'true';
        return {
          type: 'postgres' as const,
          // Supabase PostgreSQL connection string. Without it the API cannot
          // start — set DATABASE_URL in backend/.env (see .env.example).
          url: databaseUrl,
          entities: [
            User, Workspace, WorkspaceMember, Dataset, DataRecord,
            AIConversation, AIMessage, Forecast, Anomaly, Recommendation, Report,
          ],
          // Off by default. Set DATABASE_SYNCHRONIZE=true only for first local
          // setup; production schema changes should use migrations.
          synchronize: config.get<string>('DATABASE_SYNCHRONIZE', 'false') === 'true',
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          autoLoadEntities: true,
        };
      },
    }),
    AuthModule,
    WorkspacesModule,
    DatasetsModule,
    AnalyticsModule,
    // AI analyst, forecasting, anomalies, recommendations, reports.
    InsightsModule,
    // Still planned (see docs/ARCHITECTURE.md): NotificationsModule,
    // ActivityLogsModule.
  ],
  controllers: [HealthController],
})
export class AppModule {}
